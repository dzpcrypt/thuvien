const express = require('express');
const db = require('../config/db');
const { authenticate, requireRole } = require('../middleware/auth');
const { AppError } = require('../middleware/errorHandler');
const { parsePositiveInt, parsePaginationAndSort } = require('../utils/pagination');

const router = express.Router();

const SORT_COLUMNS = {
  category_id: 'c.category_id',
  name: 'c.name',
  created_at: 'c.created_at',
  book_count: 'book_count',
};

// GET /api/categories
router.get('/', authenticate, async (req, res, next) => {
  try {
    const { page, limit, offset, orderByClause } = parsePaginationAndSort(
      req.query,
      SORT_COLUMNS,
      'category_id'
    );

    const conditions = [];
    const params = [];

    if (req.query.q && String(req.query.q).trim() !== '') {
      params.push(`%${String(req.query.q).trim()}%`);
      conditions.push(`(c.name ILIKE $${params.length} OR COALESCE(c.description, '') ILIKE $${params.length})`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countRes = await db.query(
      `SELECT COUNT(*)::INT AS total FROM categories c ${whereClause}`,
      params
    );
    const total = countRes.rows[0].total;

    const listParams = [...params, limit, offset];
    const dataRes = await db.query(
      `SELECT c.category_id, c.name, c.description, c.created_at,
              COUNT(b.book_id)::INT AS book_count
       FROM categories c
       LEFT JOIN books b ON b.category_id = c.category_id
       ${whereClause}
       GROUP BY c.category_id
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

// GET /api/categories/:id
router.get('/:id', authenticate, async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'id');
    const result = await db.query(
      `SELECT c.category_id, c.name, c.description, c.created_at,
              COUNT(b.book_id)::INT AS book_count
       FROM categories c
       LEFT JOIN books b ON b.category_id = c.category_id
       WHERE c.category_id = $1
       GROUP BY c.category_id`,
      [id]
    );
    if (result.rowCount === 0) {
      throw new AppError(404, `Không tìm thấy thể loại có mã ${id}`);
    }
    return res.status(200).json({ data: result.rows[0] });
  } catch (err) {
    return next(err);
  }
});

// POST /api/categories
router.post('/', authenticate, requireRole('librarian'), async (req, res, next) => {
  try {
    const { name, description } = req.body || {};
    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      throw new AppError(400, 'Tên thể loại là bắt buộc và phải có ít nhất 2 ký tự');
    }

    const result = await db.query(
      `INSERT INTO categories (name, description)
       VALUES ($1, $2)
       RETURNING category_id, name, description, created_at`,
      [name.trim(), description ? String(description).trim() : null]
    );

    const created = result.rows[0];
    return res
      .status(201)
      .location(`/api/v1/categories/${created.category_id}`)
      .json({ data: created });
  } catch (err) {
    return next(err);
  }
});

// PUT /api/categories/:id
router.put('/:id', authenticate, requireRole('librarian'), async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'id');
    const { name, description } = req.body || {};
    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      throw new AppError(400, 'Tên thể loại là bắt buộc và phải có ít nhất 2 ký tự');
    }

    const result = await db.query(
      `UPDATE categories
       SET name = $1, description = $2
       WHERE category_id = $3
       RETURNING category_id, name, description, created_at`,
      [name.trim(), description !== undefined && description !== null ? String(description).trim() : null, id]
    );

    if (result.rowCount === 0) {
      throw new AppError(404, `Không tìm thấy thể loại có mã ${id}`);
    }
    return res.status(200).json({ data: result.rows[0] });
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/categories/:id
router.delete('/:id', authenticate, requireRole('librarian'), async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'id');
    const result = await db.query(
      'DELETE FROM categories WHERE category_id = $1 RETURNING category_id',
      [id]
    );
    if (result.rowCount === 0) {
      throw new AppError(404, `Không tìm thấy thể loại có mã ${id}`);
    }
    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
