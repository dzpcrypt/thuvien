const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { authenticate, requireRole } = require('../middleware/auth');
const { AppError } = require('../middleware/errorHandler');
const { parsePositiveInt, parsePaginationAndSort, isValidDateString } = require('../utils/pagination');

const router = express.Router();

const SORT_COLUMNS = {
  user_id: 'u.user_id',
  full_name: 'u.full_name',
  card_number: 'r.card_number',
  joined_date: 'r.joined_date',
  active_borrows: 'active_borrows',
};

const VALID_CARD_STATUSES = ['active', 'suspended', 'expired'];

async function fetchReaderById(client, userId) {
  const res = await client.query(
    `SELECT u.user_id, u.username, u.full_name, u.email, u.phone, u.is_active, u.created_at,
            r.card_number, r.date_of_birth, r.address, r.max_borrow_limit, r.card_status, r.joined_date,
            fn_count_active_borrows(u.user_id) AS active_borrows
     FROM users u
     JOIN readers r ON r.user_id = u.user_id
     WHERE u.user_id = $1 AND u.role = 'reader'`,
    [userId]
  );
  return res.rows[0] || null;
}

// GET /api/readers
router.get('/', authenticate, requireRole('librarian'), async (req, res, next) => {
  try {
    const { page, limit, offset, orderByClause } = parsePaginationAndSort(
      req.query,
      SORT_COLUMNS,
      'user_id'
    );

    const conditions = ["u.role = 'reader'"];
    const params = [];

    if (req.query.q && String(req.query.q).trim() !== '') {
      params.push(`%${String(req.query.q).trim()}%`);
      const idx = params.length;
      conditions.push(`(
        u.full_name ILIKE $${idx}
        OR u.username ILIKE $${idx}
        OR u.email ILIKE $${idx}
        OR r.card_number ILIKE $${idx}
        OR COALESCE(u.phone, '') ILIKE $${idx}
      )`);
    }

    if (req.query.card_status && String(req.query.card_status).trim() !== '') {
      const status = String(req.query.card_status).trim();
      if (!VALID_CARD_STATUSES.includes(status)) {
        throw new AppError(400, `card_status chỉ nhận: ${VALID_CARD_STATUSES.join(', ')}`);
      }
      params.push(status);
      conditions.push(`r.card_status = $${params.length}`);
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;

    const countRes = await db.query(
      `SELECT COUNT(*)::INT AS total
       FROM users u
       JOIN readers r ON r.user_id = u.user_id
       ${whereClause}`,
      params
    );
    const total = countRes.rows[0].total;

    const listParams = [...params, limit, offset];
    const dataRes = await db.query(
      `SELECT u.user_id, u.username, u.full_name, u.email, u.phone, u.is_active, u.created_at,
              r.card_number, r.date_of_birth, r.address, r.max_borrow_limit, r.card_status, r.joined_date,
              fn_count_active_borrows(u.user_id) AS active_borrows
       FROM users u
       JOIN readers r ON r.user_id = u.user_id
       ${whereClause}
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

// GET /api/readers/:id
router.get('/:id', authenticate, async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'id');
    if (req.user.role === 'reader' && req.user.user_id !== id) {
      throw new AppError(403, 'Độc giả chỉ được xem hồ sơ của chính mình');
    }

    const reader = await fetchReaderById(db, id);
    if (!reader) {
      throw new AppError(404, `Không tìm thấy độc giả có mã ${id}`);
    }
    return res.status(200).json({ data: reader });
  } catch (err) {
    return next(err);
  }
});

// POST /api/readers
router.post('/', authenticate, requireRole('librarian'), async (req, res, next) => {
  try {
    const {
      username,
      password,
      full_name,
      email,
      phone,
      card_number,
      date_of_birth,
      address,
      max_borrow_limit,
      card_status,
    } = req.body || {};

    if (!username || typeof username !== 'string' || username.trim().length < 3) {
      throw new AppError(400, 'username là bắt buộc và phải có ít nhất 3 ký tự');
    }
    if (!password || typeof password !== 'string' || password.length < 6) {
      throw new AppError(400, 'password là bắt buộc và phải có ít nhất 6 ký tự');
    }
    if (!full_name || typeof full_name !== 'string' || full_name.trim().length < 2) {
      throw new AppError(400, 'full_name là bắt buộc');
    }
    if (!email || typeof email !== 'string' || !email.includes('@')) {
      throw new AppError(400, 'email không hợp lệ');
    }
    if (!card_number || typeof card_number !== 'string' || card_number.trim().length < 3) {
      throw new AppError(400, 'card_number là bắt buộc');
    }
    if (date_of_birth && !isValidDateString(date_of_birth)) {
      throw new AppError(400, 'date_of_birth phải có định dạng YYYY-MM-DD');
    }
    const maxLimit = max_borrow_limit !== undefined ? Number(max_borrow_limit) : 5;
    if (!Number.isInteger(maxLimit) || maxLimit < 1 || maxLimit > 20) {
      throw new AppError(400, 'max_borrow_limit phải là số nguyên từ 1 đến 20');
    }
    const status = card_status || 'active';
    if (!VALID_CARD_STATUSES.includes(status)) {
      throw new AppError(400, `card_status chỉ nhận: ${VALID_CARD_STATUSES.join(', ')}`);
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const created = await db.withTransaction(async (client) => {
      const userRes = await client.query(
        `INSERT INTO users (username, password_hash, full_name, email, phone, role)
         VALUES ($1, $2, $3, $4, $5, 'reader')
         RETURNING user_id`,
        [
          username.trim(),
          passwordHash,
          full_name.trim(),
          email.trim().toLowerCase(),
          phone ? String(phone).trim() : null,
        ]
      );
      const userId = userRes.rows[0].user_id;

      await client.query(
        `INSERT INTO readers (user_id, card_number, date_of_birth, address, max_borrow_limit, card_status)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          userId,
          card_number.trim(),
          date_of_birth || null,
          address ? String(address).trim() : null,
          maxLimit,
          status,
        ]
      );

      return fetchReaderById(client, userId);
    });

    return res
      .status(201)
      .location(`/api/v1/readers/${created.user_id}`)
      .json({ data: created });
  } catch (err) {
    return next(err);
  }
});

// PUT /api/readers/:id
router.put('/:id', authenticate, requireRole('librarian'), async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'id');
    const {
      full_name,
      email,
      phone,
      is_active,
      card_number,
      date_of_birth,
      address,
      max_borrow_limit,
      card_status,
    } = req.body || {};

    if (!full_name || typeof full_name !== 'string' || full_name.trim().length < 2) {
      throw new AppError(400, 'full_name là bắt buộc');
    }
    if (!email || typeof email !== 'string' || !email.includes('@')) {
      throw new AppError(400, 'email không hợp lệ');
    }
    if (!card_number || typeof card_number !== 'string' || card_number.trim().length < 3) {
      throw new AppError(400, 'card_number là bắt buộc');
    }
    if (date_of_birth && !isValidDateString(date_of_birth)) {
      throw new AppError(400, 'date_of_birth phải có định dạng YYYY-MM-DD');
    }
    const maxLimit = max_borrow_limit !== undefined ? Number(max_borrow_limit) : 5;
    if (!Number.isInteger(maxLimit) || maxLimit < 1 || maxLimit > 20) {
      throw new AppError(400, 'max_borrow_limit phải là số nguyên từ 1 đến 20');
    }
    const status = card_status || 'active';
    if (!VALID_CARD_STATUSES.includes(status)) {
      throw new AppError(400, `card_status chỉ nhận: ${VALID_CARD_STATUSES.join(', ')}`);
    }

    const updated = await db.withTransaction(async (client) => {
      const check = await client.query(
        "SELECT user_id FROM users WHERE user_id = $1 AND role = 'reader'",
        [id]
      );
      if (check.rowCount === 0) {
        throw new AppError(404, `Không tìm thấy độc giả có mã ${id}`);
      }

      await client.query(
        `UPDATE users
         SET full_name = $1, email = $2, phone = $3, is_active = COALESCE($4, is_active)
         WHERE user_id = $5`,
        [
          full_name.trim(),
          email.trim().toLowerCase(),
          phone !== undefined && phone !== null ? String(phone).trim() : null,
          typeof is_active === 'boolean' ? is_active : null,
          id,
        ]
      );

      await client.query(
        `UPDATE readers
         SET card_number = $1, date_of_birth = $2, address = $3, max_borrow_limit = $4, card_status = $5
         WHERE user_id = $6`,
        [
          card_number.trim(),
          date_of_birth || null,
          address !== undefined && address !== null ? String(address).trim() : null,
          maxLimit,
          status,
          id,
        ]
      );

      return fetchReaderById(client, id);
    });

    return res.status(200).json({ data: updated });
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/readers/:id
router.delete('/:id', authenticate, requireRole('librarian'), async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'id');
    const result = await db.query(
      "DELETE FROM users WHERE user_id = $1 AND role = 'reader' RETURNING user_id",
      [id]
    );
    if (result.rowCount === 0) {
      throw new AppError(404, `Không tìm thấy độc giả có mã ${id}`);
    }
    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
