const express = require('express');
const db = require('../config/db');
const { authenticate, requireRole } = require('../middleware/auth');
const { AppError } = require('../middleware/errorHandler');

const router = express.Router();

// GET /api/authors (hỗ trợ danh sách chọn tác giả khi tạo/sửa sách)
router.get('/', authenticate, async (req, res, next) => {
  try {
    const result = await db.query(
      'SELECT author_id, full_name, nationality, birth_year FROM authors ORDER BY full_name ASC'
    );
    return res.status(200).json({ data: result.rows });
  } catch (err) {
    return next(err);
  }
});

// POST /api/authors
router.post('/', authenticate, requireRole('librarian'), async (req, res, next) => {
  try {
    const { full_name, nationality, birth_year } = req.body || {};
    if (!full_name || typeof full_name !== 'string' || full_name.trim().length < 2) {
      throw new AppError(400, 'Tên tác giả phải có ít nhất 2 ký tự');
    }
    const result = await db.query(
      `INSERT INTO authors (full_name, nationality, birth_year)
       VALUES ($1, $2, $3)
       RETURNING author_id, full_name, nationality, birth_year`,
      [full_name.trim(), nationality ? String(nationality).trim() : null, birth_year || null]
    );
    const created = result.rows[0];
    return res
      .status(201)
      .location(`/api/v1/authors/${created.author_id}`)
      .json({ data: created });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
