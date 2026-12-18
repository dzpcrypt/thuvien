const { AppError } = require('../middleware/errorHandler');

/**
 * Kiểm tra tham số ID nguyên dương (tránh SQL injection và trả 400 rõ ràng).
 */
function parsePositiveInt(value, fieldName = 'id') {
  if (value === undefined || value === null || !/^\d+$/.test(String(value))) {
    throw new AppError(400, `Tham số ${fieldName} phải là số nguyên dương`);
  }
  const num = Number(value);
  if (!Number.isSafeInteger(num) || num <= 0) {
    throw new AppError(400, `Tham số ${fieldName} phải là số nguyên dương`);
  }
  return num;
}

/**
 * Tách tham số phân trang và sắp xếp an toàn (chỉ cho phép cột nằm trong whitelist).
 */
function parsePaginationAndSort(query, allowedSortColumns, defaultSortKey) {
  const page = query.page !== undefined ? Number(query.page) : 1;
  const limit = query.limit !== undefined ? Number(query.limit) : 10;

  if (!Number.isInteger(page) || page < 1) {
    throw new AppError(400, 'Tham số page phải là số nguyên >= 1');
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new AppError(400, 'Tham số limit phải là số nguyên từ 1 đến 100');
  }

  const sortKey = query.sortBy || defaultSortKey;
  const sortExpr = allowedSortColumns[sortKey];
  if (!sortExpr) {
    throw new AppError(
      400,
      `Trường sắp xếp không hợp lệ. Cho phép: ${Object.keys(allowedSortColumns).join(', ')}`
    );
  }

  const orderRaw = String(query.order || 'asc').toLowerCase();
  if (orderRaw !== 'asc' && orderRaw !== 'desc') {
    throw new AppError(400, 'Tham số order chỉ nhận "asc" hoặc "desc"');
  }

  return {
    page,
    limit,
    offset: (page - 1) * limit,
    orderByClause: `${sortExpr} ${orderRaw.toUpperCase()}`,
  };
}

function isValidDateString(str) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(str))) return false;
  const d = new Date(`${str}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(str);
}

module.exports = {
  parsePositiveInt,
  parsePaginationAndSort,
  isValidDateString,
};
