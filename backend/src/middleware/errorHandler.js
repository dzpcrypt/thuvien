const STATUS_TO_CODE = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  422: 'BUSINESS_RULE',
  500: 'INTERNAL_ERROR',
};

class AppError extends Error {
  constructor(status, message, details = undefined, code = undefined) {
    super(message);
    this.status = status;
    this.code = code || STATUS_TO_CODE[status] || 'ERROR';
    this.details = details;
  }
}

/**
 * Chuyển đổi mã lỗi PostgreSQL sang mã trạng thái HTTP chuẩn REST (12 nguyên tắc API).
 */
function mapPostgresError(err) {
  if (!err || !err.code) return null;

  switch (err.code) {
    // Mã lỗi nghiệp vụ tự định nghĩa trong stored procedure & trigger (02_routines.sql)
    case 'P0001':
      return { status: 422, code: 'BUSINESS_RULE', message: err.message };
    case 'P0002':
      return { status: 400, code: 'BAD_REQUEST', message: err.message };
    case 'P0003':
      return { status: 404, code: 'NOT_FOUND', message: err.message };

    // Mã lỗi ràng buộc chuẩn của PostgreSQL
    case '23505': // unique_violation
      return {
        status: 409,
        code: 'CONFLICT',
        message: 'Dữ liệu bị trùng lặp với bản ghi đã tồn tại',
        details: err.detail || err.constraint,
      };
    case '23001': // restrict_violation (ON DELETE RESTRICT)
    case '23503': // foreign_key_violation
      return {
        status: 409,
        code: 'CONFLICT',
        message: 'Vi phạm ràng buộc khóa ngoại (dữ liệu đang được tham chiếu hoặc mã liên kết không tồn tại)',
        details: err.detail || err.constraint,
      };
    case '23502': // not_null_violation
      return {
        status: 400,
        code: 'BAD_REQUEST',
        message: `Thiếu dữ liệu bắt buộc ở trường: ${err.column || 'unknown'}`,
      };
    case '23514': // check_violation
      return {
        status: 400,
        code: 'BAD_REQUEST',
        message: 'Dữ liệu vi phạm ràng buộc kiểm tra (CHECK constraint)',
        details: err.constraint,
      };
    case '22P02': // invalid_text_representation
    case '22007': // invalid_datetime_format
    case '22008': // datetime_field_overflow
      return {
        status: 400,
        code: 'BAD_REQUEST',
        message: 'Định dạng dữ liệu đầu vào không hợp lệ',
      };
    default:
      return null;
  }
}

function buildErrorBody(code, message, details) {
  return {
    error: {
      code,
      message,
      ...(details ? { details } : {}),
    },
  };
}

function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.status).json(buildErrorBody(err.code, err.message, err.details));
  }

  // Lỗi cú pháp JSON từ express.json()
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json(buildErrorBody('BAD_REQUEST', 'Nội dung JSON gửi lên không hợp lệ'));
  }

  const pgMapped = mapPostgresError(err);
  if (pgMapped) {
    return res.status(pgMapped.status).json(buildErrorBody(pgMapped.code, pgMapped.message, pgMapped.details));
  }

  console.error('[Unhandled Error]', err);
  return res.status(500).json(buildErrorBody('INTERNAL_ERROR', 'Lỗi hệ thống nội bộ'));
}

module.exports = {
  AppError,
  errorHandler,
};
