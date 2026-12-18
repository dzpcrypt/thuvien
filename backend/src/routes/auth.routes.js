const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { authenticate, signToken, revokeToken } = require('../middleware/auth');
const { AppError } = require('../middleware/errorHandler');

const router = express.Router();

async function getUserProfileById(userId) {
  const userRes = await db.query(
    `SELECT u.user_id, u.username, u.full_name, u.email, u.phone, u.role, u.is_active, u.created_at,
            l.employee_code, l.department, l.hire_date,
            r.card_number, r.date_of_birth, r.address, r.max_borrow_limit, r.card_status, r.joined_date,
            CASE WHEN u.role = 'reader' THEN fn_count_active_borrows(u.user_id) ELSE NULL END AS active_borrows
     FROM users u
     LEFT JOIN librarians l ON l.user_id = u.user_id
     LEFT JOIN readers r ON r.user_id = u.user_id
     WHERE u.user_id = $1`,
    [userId]
  );
  if (userRes.rowCount === 0) return null;
  const row = userRes.rows[0];
  const base = {
    user_id: row.user_id,
    username: row.username,
    full_name: row.full_name,
    email: row.email,
    phone: row.phone,
    role: row.role,
    is_active: row.is_active,
    created_at: row.created_at,
  };
  if (row.role === 'librarian') {
    base.librarian = {
      employee_code: row.employee_code,
      department: row.department,
      hire_date: row.hire_date,
    };
  } else {
    base.reader = {
      card_number: row.card_number,
      date_of_birth: row.date_of_birth,
      address: row.address,
      max_borrow_limit: row.max_borrow_limit,
      card_status: row.card_status,
      joined_date: row.joined_date,
      active_borrows: row.active_borrows,
    };
  }
  return base;
}

// POST /api/auth/login
router.post('/login', async (req, res, next) => {
  try {
    const { username, password } = req.body || {};
    if (!username || !password || typeof username !== 'string' || typeof password !== 'string') {
      throw new AppError(400, 'Vui lòng nhập đầy đủ username và password');
    }

    const result = await db.query(
      `SELECT user_id, username, password_hash, role, is_active
       FROM users
       WHERE username = $1`,
      [username.trim()]
    );

    if (result.rowCount === 0) {
      throw new AppError(401, 'Tên đăng nhập hoặc mật khẩu không đúng');
    }

    const user = result.rows[0];
    if (!user.is_active) {
      throw new AppError(403, 'Tài khoản đã bị khóa');
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      throw new AppError(401, 'Tên đăng nhập hoặc mật khẩu không đúng');
    }

    const token = signToken({
      user_id: user.user_id,
      username: user.username,
      role: user.role,
    });

    const profile = await getUserProfileById(user.user_id);
    return res.status(200).json({ token, user: profile });
  } catch (err) {
    return next(err);
  }
});

// POST /api/auth/logout
router.post('/logout', authenticate, (req, res) => {
  revokeToken(req.token);
  return res.status(200).json({ message: 'Đăng xuất thành công' });
});

// GET /api/auth/me
router.get('/me', authenticate, async (req, res, next) => {
  try {
    const profile = await getUserProfileById(req.user.user_id);
    if (!profile) {
      throw new AppError(404, 'Không tìm thấy tài khoản người dùng');
    }
    return res.status(200).json({ data: profile });
  } catch (err) {
    return next(err);
  }
});

// PUT /api/auth/password
router.put('/password', authenticate, async (req, res, next) => {
  try {
    const { current_password, new_password } = req.body || {};
    if (!current_password || !new_password) {
      throw new AppError(400, 'Vui lòng nhập mật khẩu hiện tại và mật khẩu mới');
    }
    if (typeof new_password !== 'string' || new_password.length < 6) {
      throw new AppError(400, 'Mật khẩu mới phải có ít nhất 6 ký tự');
    }
    if (current_password === new_password) {
      throw new AppError(400, 'Mật khẩu mới không được trùng mật khẩu hiện tại');
    }

    const userRes = await db.query(
      'SELECT password_hash FROM users WHERE user_id = $1',
      [req.user.user_id]
    );
    if (userRes.rowCount === 0) {
      throw new AppError(404, 'Không tìm thấy tài khoản');
    }

    const valid = await bcrypt.compare(current_password, userRes.rows[0].password_hash);
    if (!valid) {
      throw new AppError(401, 'Mật khẩu hiện tại không đúng');
    }

    const newHash = await bcrypt.hash(new_password, 10);
    await db.query('UPDATE users SET password_hash = $1 WHERE user_id = $2', [
      newHash,
      req.user.user_id,
    ]);

    return res.status(200).json({ message: 'Đổi mật khẩu thành công' });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
