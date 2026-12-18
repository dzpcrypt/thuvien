const express = require('express');
const db = require('../config/db');
const { authenticate, requireRole } = require('../middleware/auth');
const { AppError } = require('../middleware/errorHandler');
const { parsePositiveInt, isValidDateString } = require('../utils/pagination');

const router = express.Router();

function parseDateFilters(query, conditions, params, dateColumn = 'bs.borrow_date') {
  if (query.from && String(query.from).trim() !== '') {
    if (!isValidDateString(query.from)) {
      throw new AppError(400, 'Tham số from phải có định dạng YYYY-MM-DD');
    }
    params.push(query.from);
    conditions.push(`${dateColumn} >= $${params.length}::DATE`);
  }
  if (query.to && String(query.to).trim() !== '') {
    if (!isValidDateString(query.to)) {
      throw new AppError(400, 'Tham số to phải có định dạng YYYY-MM-DD');
    }
    params.push(query.to);
    conditions.push(`${dateColumn} <= $${params.length}::DATE`);
  }
  if (query.from && query.to && query.from > query.to) {
    throw new AppError(400, 'Ngày bắt đầu (from) không được lớn hơn ngày kết thúc (to)');
  }
}

// 1. GET /api/reports/top-books (JOIN + GROUP BY, lọc theo khoảng thời gian & thể loại)
router.get('/top-books', authenticate, requireRole('librarian'), async (req, res, next) => {
  try {
    const conditions = ["bs.status <> 'cancelled'"];
    const params = [];

    parseDateFilters(req.query, conditions, params, 'bs.borrow_date');

    if (req.query.category_id !== undefined && req.query.category_id !== '') {
      const catId = parsePositiveInt(req.query.category_id, 'category_id');
      params.push(catId);
      conditions.push(`b.category_id = $${params.length}`);
    }

    const limit = req.query.limit !== undefined ? Number(req.query.limit) : 10;
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
      throw new AppError(400, 'Tham số limit phải là số nguyên từ 1 đến 50');
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;
    params.push(limit);

    const result = await db.query(
      `SELECT b.book_id, b.isbn, b.title,
              c.category_id, c.name AS category_name,
              b.total_copies, b.available_copies,
              COUNT(DISTINCT bs.slip_id)::INT AS borrow_slips_count,
              SUM(bd.quantity)::INT AS total_borrowed
       FROM borrow_details bd
       JOIN borrow_slips bs ON bs.slip_id = bd.slip_id
       JOIN books b ON b.book_id = bd.book_id
       JOIN categories c ON c.category_id = b.category_id
       ${whereClause}
       GROUP BY b.book_id, b.isbn, b.title, c.category_id, c.name, b.total_copies, b.available_copies
       ORDER BY total_borrowed DESC, borrow_slips_count DESC, b.title ASC
       LIMIT $${params.length}`,
      params
    );

    return res.status(200).json({
      filters: {
        from: req.query.from || null,
        to: req.query.to || null,
        category_id: req.query.category_id ? Number(req.query.category_id) : null,
        limit,
      },
      data: result.rows,
    });
  } catch (err) {
    return next(err);
  }
});

// 2. GET /api/reports/monthly-borrows (JOIN + GROUP BY theo tháng, lọc theo thời gian & thể loại)
router.get('/monthly-borrows', authenticate, requireRole('librarian'), async (req, res, next) => {
  try {
    const conditions = ["bs.status <> 'cancelled'"];
    const params = [];

    parseDateFilters(req.query, conditions, params, 'bs.borrow_date');

    if (req.query.category_id !== undefined && req.query.category_id !== '') {
      const catId = parsePositiveInt(req.query.category_id, 'category_id');
      params.push(catId);
      conditions.push(`b.category_id = $${params.length}`);
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;

    const result = await db.query(
      `SELECT TO_CHAR(bs.borrow_date, 'YYYY-MM') AS month,
              COUNT(DISTINCT bs.slip_id)::INT AS total_slips,
              COALESCE(SUM(bd.quantity), 0)::INT AS total_books_borrowed,
              COALESCE(SUM(CASE WHEN bd.item_status = 'returned' THEN bd.quantity ELSE 0 END), 0)::INT AS returned_books,
              COALESCE(SUM(CASE WHEN bd.item_status = 'borrowing' THEN bd.quantity ELSE 0 END), 0)::INT AS active_books,
              COUNT(DISTINCT CASE WHEN bs.status = 'overdue' OR (bs.status = 'borrowing' AND bs.due_date < CURRENT_DATE) THEN bs.slip_id END)::INT AS overdue_slips
       FROM borrow_slips bs
       JOIN borrow_details bd ON bd.slip_id = bs.slip_id
       JOIN books b ON b.book_id = bd.book_id
       ${whereClause}
       GROUP BY TO_CHAR(bs.borrow_date, 'YYYY-MM')
       ORDER BY month DESC`,
      params
    );

    return res.status(200).json({
      filters: {
        from: req.query.from || null,
        to: req.query.to || null,
        category_id: req.query.category_id ? Number(req.query.category_id) : null,
      },
      data: result.rows,
    });
  } catch (err) {
    return next(err);
  }
});

// 3. GET /api/reports/overdue-readers (JOIN + GROUP BY độc giả đang quá hạn)
router.get('/overdue-readers', authenticate, requireRole('librarian'), async (req, res, next) => {
  try {
    const conditions = [
      "bs.status IN ('borrowing', 'overdue')",
      "bd.item_status = 'borrowing'",
      'bs.due_date < CURRENT_DATE',
    ];
    const params = [];

    parseDateFilters(req.query, conditions, params, 'bs.borrow_date');

    let minOverdueDays = 0;
    if (req.query.min_overdue_days !== undefined && req.query.min_overdue_days !== '') {
      minOverdueDays = Number(req.query.min_overdue_days);
      if (!Number.isInteger(minOverdueDays) || minOverdueDays < 0) {
        throw new AppError(400, 'Tham số min_overdue_days phải là số nguyên >= 0');
      }
      params.push(minOverdueDays);
      conditions.push(`(CURRENT_DATE - bs.due_date) >= $${params.length}`);
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;

    const result = await db.query(
      `SELECT u.user_id AS reader_id, u.full_name, u.email, u.phone,
              r.card_number, r.card_status,
              COUNT(DISTINCT bs.slip_id)::INT AS overdue_slips,
              SUM(bd.quantity)::INT AS overdue_books,
              MIN(bs.due_date) AS earliest_due_date,
              MAX(CURRENT_DATE - bs.due_date)::INT AS max_overdue_days
       FROM borrow_slips bs
       JOIN borrow_details bd ON bd.slip_id = bs.slip_id
       JOIN readers r ON r.user_id = bs.reader_id
       JOIN users u ON u.user_id = r.user_id
       ${whereClause}
       GROUP BY u.user_id, u.full_name, u.email, u.phone, r.card_number, r.card_status
       ORDER BY max_overdue_days DESC, overdue_books DESC`,
      params
    );

    return res.status(200).json({
      filters: {
        from: req.query.from || null,
        to: req.query.to || null,
        min_overdue_days: minOverdueDays,
      },
      data: result.rows,
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
