const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'library_project_secret_key_change_in_prod';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '8h';

// Danh sách token đã đăng xuất (revoked) lưu trong bộ nhớ
const revokedTokens = new Set();

function signToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

function revokeToken(token) {
  if (token) revokedTokens.add(token);
}

function extractBearerToken(req) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  return authHeader.slice(7).trim() || null;
}

function authenticate(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập để tiếp tục (thiếu Bearer token)' });
  }
  if (revokedTokens.has(token)) {
    return res.status(401).json({ error: 'Phiên đăng nhập đã kết thúc, vui lòng đăng nhập lại' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    req.token = token;
    return next();
  } catch {
    return res.status(401).json({ error: 'Token không hợp lệ hoặc đã hết hạn' });
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Chưa xác thực người dùng' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Bạn không có quyền thực hiện thao tác này (yêu cầu vai trò: ${allowedRoles.join(', ')})`,
      });
    }
    return next();
  };
}

module.exports = {
  signToken,
  revokeToken,
  extractBearerToken,
  authenticate,
  requireRole,
};
