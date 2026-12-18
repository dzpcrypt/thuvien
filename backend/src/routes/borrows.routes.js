const express = require('express');
const db = require('../config/db');
const { authenticate, requireRole } = require('../middleware/auth');
const { AppError } = require('../middleware/errorHandler');
const { parsePositiveInt, parsePaginationAndSort, isValidDateString } = require('../utils/pagination');

const router = express.Router();

const SORT_COLUMNS = {
  slip_id: 'bs.slip_id',
  borrow_date: 'bs.borrow_date',
  due_date: 'bs.due_date',
  status: 'bs.status',
};

const VALID_SLIP_STATUSES = ['borrowing', 'returned', 'overdue', 'cancelled'];

async function fetchSlipById(client, slipId) {
  const res = await client.query(
    `SELECT bs.slip_id, bs.reader_id, u_r.full_name AS reader_name, r.card_number,
            bs.librarian_id, u_l.full_name AS librarian_name, l.employee_code,
            bs.borrow_date, bs.due_date, bs.status, bs.note, bs.created_at,
            COALESCE(
              json_agg(
                json_build_object(
                  'book_id', bd.book_id,
                  'isbn', b.isbn,
                  'title', b.title,
                  'quantity', bd.quantity,
                  'returned_at', bd.returned_at,
                  'item_status', bd.item_status
                )
                ORDER BY bd.book_id
              ) FILTER (WHERE bd.book_id IS NOT NULL),
              '[]'::json
            ) AS items
     FROM borrow_slips bs
     JOIN readers r ON r.user_id = bs.reader_id
     JOIN users u_r ON u_r.user_id = r.user_id
     JOIN librarians l ON l.user_id = bs.librarian_id
     JOIN users u_l ON u_l.user_id = l.user_id
     LEFT JOIN borrow_details bd ON bd.slip_id = bs.slip_id
     LEFT JOIN books b ON b.book_id = bd.book_id
     WHERE bs.slip_id = $1
     GROUP BY bs.slip_id, u_r.full_name, r.card_number, u_l.full_name, l.employee_code`,
    [slipId]
  );
  return res.rows[0] || null;
}

// GET /api/borrows
router.get('/', authenticate, async (req, res, next) => {
  try {
    const { page, limit, offset, orderByClause } = parsePaginationAndSort(
      req.query,
      SORT_COLUMNS,
      'slip_id'
    );

    const conditions = [];
    const params = [];

    // Phân quyền: Độc giả chỉ xem phiếu mượn của chính mình
    if (req.user.role === 'reader') {
      params.push(req.user.user_id);
      conditions.push(`bs.reader_id = $${params.length}`);
    } else if (req.query.reader_id !== undefined && req.query.reader_id !== '') {
      const readerId = parsePositiveInt(req.query.reader_id, 'reader_id');
      params.push(readerId);
      conditions.push(`bs.reader_id = $${params.length}`);
    }

    if (req.query.status && String(req.query.status).trim() !== '') {
      const status = String(req.query.status).trim();
      if (!VALID_SLIP_STATUSES.includes(status)) {
        throw new AppError(400, `status chỉ nhận: ${VALID_SLIP_STATUSES.join(', ')}`);
      }
      params.push(status);
      conditions.push(`bs.status = $${params.length}`);
    }

    if (req.query.from && String(req.query.from).trim() !== '') {
      if (!isValidDateString(req.query.from)) {
        throw new AppError(400, 'Tham số from phải có định dạng YYYY-MM-DD');
      }
      params.push(req.query.from);
      conditions.push(`bs.borrow_date >= $${params.length}::DATE`);
    }

    if (req.query.to && String(req.query.to).trim() !== '') {
      if (!isValidDateString(req.query.to)) {
        throw new AppError(400, 'Tham số to phải có định dạng YYYY-MM-DD');
      }
      params.push(req.query.to);
      conditions.push(`bs.borrow_date <= $${params.length}::DATE`);
    }

    if (req.query.q && String(req.query.q).trim() !== '') {
      params.push(`%${String(req.query.q).trim()}%`);
      const idx = params.length;
      conditions.push(`(
        u_r.full_name ILIKE $${idx}
        OR r.card_number ILIKE $${idx}
        OR COALESCE(bs.note, '') ILIKE $${idx}
        OR EXISTS (
          SELECT 1 FROM borrow_details bd2
          JOIN books b2 ON b2.book_id = bd2.book_id
          WHERE bd2.slip_id = bs.slip_id AND b2.title ILIKE $${idx}
        )
      )`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countRes = await db.query(
      `SELECT COUNT(*)::INT AS total
       FROM borrow_slips bs
       JOIN readers r ON r.user_id = bs.reader_id
       JOIN users u_r ON u_r.user_id = r.user_id
       ${whereClause}`,
      params
    );
    const total = countRes.rows[0].total;

    const listParams = [...params, limit, offset];
    const dataRes = await db.query(
      `SELECT bs.slip_id, bs.reader_id, u_r.full_name AS reader_name, r.card_number,
              bs.librarian_id, u_l.full_name AS librarian_name, l.employee_code,
              bs.borrow_date, bs.due_date, bs.status, bs.note, bs.created_at,
              COALESCE(
                json_agg(
                  json_build_object(
                    'book_id', bd.book_id,
                    'isbn', b.isbn,
                    'title', b.title,
                    'quantity', bd.quantity,
                    'returned_at', bd.returned_at,
                    'item_status', bd.item_status
                  )
                  ORDER BY bd.book_id
                ) FILTER (WHERE bd.book_id IS NOT NULL),
                '[]'::json
              ) AS items
       FROM borrow_slips bs
       JOIN readers r ON r.user_id = bs.reader_id
       JOIN users u_r ON u_r.user_id = r.user_id
       JOIN librarians l ON l.user_id = bs.librarian_id
       JOIN users u_l ON u_l.user_id = l.user_id
       LEFT JOIN borrow_details bd ON bd.slip_id = bs.slip_id
       LEFT JOIN books b ON b.book_id = bd.book_id
       ${whereClause}
       GROUP BY bs.slip_id, u_r.full_name, r.card_number, u_l.full_name, l.employee_code
       ORDER BY ${orderByClause}
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      listParams
    );

    return res.status(200).json({
      data: dataRes.rows,
      pagination: {
        page,
        limit,
        total,
        total_pages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/borrows/:id
router.get('/:id', authenticate, async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'id');
    const slip = await fetchSlipById(db, id);
    if (!slip) {
      throw new AppError(404, `Không tìm thấy phiếu mượn có mã ${id}`);
    }
    if (req.user.role === 'reader' && slip.reader_id !== req.user.user_id) {
      throw new AppError(403, 'Bạn chỉ được xem phiếu mượn của chính mình');
    }
    return res.status(200).json({ data: slip });
  } catch (err) {
    return next(err);
  }
});

// POST /api/borrows (Gọi Stored Procedure sp_create_borrow_slip trong Transaction)
router.post('/', authenticate, requireRole('librarian'), async (req, res, next) => {
  try {
    const { reader_id, book_ids, due_days, note } = req.body || {};

    const readerId = parsePositiveInt(reader_id, 'reader_id');
    if (!Array.isArray(book_ids) || book_ids.length === 0) {
      throw new AppError(400, 'book_ids phải là mảng gồm ít nhất 1 mã sách');
    }
    const parsedBookIds = book_ids.map((b) => parsePositiveInt(b, 'book_ids[]'));
    const days = due_days !== undefined ? Number(due_days) : 14;
    if (!Number.isInteger(days) || days < 1 || days > 60) {
      throw new AppError(400, 'due_days phải là số nguyên từ 1 đến 60');
    }

    const createdSlip = await db.withTransaction(async (client) => {
      const callRes = await client.query(
        'CALL sp_create_borrow_slip($1::INT, $2::INT, $3::INT[], $4::INT, $5::TEXT, NULL::INT)',
        [readerId, req.user.user_id, parsedBookIds, days, note ? String(note).trim() : null]
      );
      const newSlipId = callRes.rows[0].p_slip_id;
      return fetchSlipById(client, newSlipId);
    });

    return res
      .status(201)
      .location(`/api/v1/borrows/${createdSlip.slip_id}`)
      .json({ data: createdSlip });
  } catch (err) {
    return next(err);
  }
});

// PUT /api/borrows/:id (Trả sách qua sp_return_borrow_slip hoặc cập nhật hạn trả/ghi chú)
router.put('/:id', authenticate, requireRole('librarian'), async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'id');
    const { action, book_id, due_date, note, status } = req.body || {};

    if (action === 'return') {
      const targetBookId = book_id !== undefined && book_id !== null
        ? parsePositiveInt(book_id, 'book_id')
        : null;

      const updatedSlip = await db.withTransaction(async (client) => {
        await client.query('CALL sp_return_borrow_slip($1::INT, $2::INT)', [id, targetBookId]);
        return fetchSlipById(client, id);
      });

      return res.status(200).json({ data: updatedSlip });
    }

    // Chế độ cập nhật thông tin phiếu mượn (due_date, note, status)
    if (due_date !== undefined && !isValidDateString(due_date)) {
      throw new AppError(400, 'due_date phải có định dạng YYYY-MM-DD');
    }
    if (status !== undefined && !VALID_SLIP_STATUSES.includes(status)) {
      throw new AppError(400, `status chỉ nhận: ${VALID_SLIP_STATUSES.join(', ')}`);
    }
    if (due_date === undefined && note === undefined && status === undefined) {
      throw new AppError(400, 'Cần cung cấp action="return" hoặc ít nhất một trường (due_date, note, status) để cập nhật');
    }

    const updatedSlip = await db.withTransaction(async (client) => {
      const existing = await client.query(
        'SELECT slip_id, borrow_date, due_date, note, status FROM borrow_slips WHERE slip_id = $1 FOR UPDATE',
        [id]
      );
      if (existing.rowCount === 0) {
        throw new AppError(404, `Không tìm thấy phiếu mượn có mã ${id}`);
      }

      const row = existing.rows[0];
      const nextDueDate = due_date !== undefined ? due_date : row.due_date;
      const nextNote = note !== undefined ? (note === null ? null : String(note).trim()) : row.note;
      const nextStatus = status !== undefined ? status : row.status;

      await client.query(
        `UPDATE borrow_slips
         SET due_date = $1, note = $2, status = $3
         WHERE slip_id = $4`,
        [nextDueDate, nextNote, nextStatus, id]
      );

      return fetchSlipById(client, id);
    });

    return res.status(200).json({ data: updatedSlip });
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/borrows/:id (Xóa phiếu mượn và hoàn lại tồn kho cho các sách chưa trả trong Transaction)
router.delete('/:id', authenticate, requireRole('librarian'), async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'id');

    await db.withTransaction(async (client) => {
      const existing = await client.query(
        'SELECT slip_id FROM borrow_slips WHERE slip_id = $1 FOR UPDATE',
        [id]
      );
      if (existing.rowCount === 0) {
        throw new AppError(404, `Không tìm thấy phiếu mượn có mã ${id}`);
      }

      // Hoàn lại số bản sách đang mượn trước khi xóa phiếu
      const activeItems = await client.query(
        `SELECT book_id, quantity
         FROM borrow_details
         WHERE slip_id = $1 AND item_status = 'borrowing'
         ORDER BY book_id ASC`,
        [id]
      );

      for (const item of activeItems.rows) {
        await client.query(
          `UPDATE books
           SET available_copies = LEAST(total_copies, available_copies + $1)
           WHERE book_id = $2`,
          [item.quantity, item.book_id]
        );
      }

      await client.query('DELETE FROM borrow_slips WHERE slip_id = $1', [id]);
    });

    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
