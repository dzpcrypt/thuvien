const swaggerSpec = {
  openapi: '3.0.3',
  info: {
    title: 'Hệ thống Quản lý Thư viện — REST API',
    version: '1.0.0',
    description:
      'Tài liệu API đồ án môn Lập trình CSDL (PostgreSQL + Express). Gồm 27 endpoint chính (4 xác thực/tài khoản, 20 CRUD thực thể chính, 3 báo cáo thống kê) và 2 endpoint hỗ trợ tác giả.',
  },
  servers: [{ url: 'http://localhost:3000', description: 'Local development server' }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
    schemas: {
      ErrorResponse: {
        type: 'object',
        properties: {
          error: {
            type: 'object',
            properties: {
              code: { type: 'string', example: 'BAD_REQUEST' },
              message: { type: 'string', example: 'Dữ liệu đầu vào không hợp lệ' },
              details: { type: 'string' },
            },
          },
        },
      },
      Pagination: {
        type: 'object',
        properties: {
          page: { type: 'integer', example: 1 },
          limit: { type: 'integer', example: 10 },
          total: { type: 'integer', example: 15 },
          total_pages: { type: 'integer', example: 2 },
        },
      },
      Category: {
        type: 'object',
        properties: {
          category_id: { type: 'integer', example: 1 },
          name: { type: 'string', example: 'Truyện tranh & Manga' },
          description: { type: 'string', example: 'Các bộ manga và truyện tranh ăn khách hàng đầu' },
          book_count: { type: 'integer', example: 5 },
        },
      },
      Book: {
        type: 'object',
        properties: {
          book_id: { type: 'integer', example: 1 },
          isbn: { type: 'string', example: '978-604-226-101' },
          title: { type: 'string', example: 'Death Note — Tập 1: Chán nản' },
          category_id: { type: 'integer', example: 1 },
          category_name: { type: 'string', example: 'Truyện tranh & Manga' },
          publish_year: { type: 'integer', example: 2022 },
          publisher: { type: 'string', example: 'NXB Kim Đồng' },
          total_copies: { type: 'integer', example: 6 },
          available_copies: { type: 'integer', example: 4 },
          shelf_location: { type: 'string', example: 'Kệ A1' },
          authors: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                author_id: { type: 'integer', example: 1 },
                full_name: { type: 'string', example: 'Tsugumi Ohba' },
              },
            },
          },
        },
      },
      Reader: {
        type: 'object',
        properties: {
          user_id: { type: 'integer', example: 3 },
          username: { type: 'string', example: 'reader1' },
          full_name: { type: 'string', example: 'Nguyễn Văn An' },
          email: { type: 'string', example: 'reader1@example.edu.vn' },
          phone: { type: 'string', example: '0900000003' },
          card_number: { type: 'string', example: 'DG-2026-001' },
          max_borrow_limit: { type: 'integer', example: 5 },
          card_status: { type: 'string', enum: ['active', 'suspended', 'expired'], example: 'active' },
          active_borrows: { type: 'integer', example: 2 },
        },
      },
      BorrowSlip: {
        type: 'object',
        properties: {
          slip_id: { type: 'integer', example: 1 },
          reader_id: { type: 'integer', example: 3 },
          reader_name: { type: 'string', example: 'Nguyễn Văn An' },
          card_number: { type: 'string', example: 'DG-2026-001' },
          librarian_id: { type: 'integer', example: 1 },
          librarian_name: { type: 'string', example: 'Trần Minh Quân' },
          borrow_date: { type: 'string', format: 'date', example: '2026-12-10' },
          due_date: { type: 'string', format: 'date', example: '2026-12-24' },
          status: { type: 'string', enum: ['borrowing', 'returned', 'overdue', 'cancelled'], example: 'borrowing' },
          note: { type: 'string', example: 'Mượn ôn thi cuối kỳ' },
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                book_id: { type: 'integer', example: 1 },
                isbn: { type: 'string', example: '978-604-001-001' },
                title: { type: 'string', example: 'Hệ quản trị cơ sở dữ liệu PostgreSQL' },
                quantity: { type: 'integer', example: 1 },
                item_status: { type: 'string', example: 'borrowing' },
                returned_at: { type: 'string', nullable: true, example: null },
              },
            },
          },
        },
      },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    // -------------------- AUTH (4) --------------------
    '/api/v1/auth/login': {
      post: {
        tags: ['1. Xác thực & Tài khoản'],
        summary: 'Đăng nhập hệ thống (nhận JWT token)',
        security: [],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['username', 'password'],
                properties: {
                  username: { type: 'string', example: 'librarian1' },
                  password: { type: 'string', example: 'admin123' },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Đăng nhập thành công',
            content: {
              'application/json': {
                example: {
                  token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
                  user: { user_id: 1, username: 'librarian1', full_name: 'Trần Minh Quân', role: 'librarian' },
                },
              },
            },
          },
          400: { description: 'Thiếu username hoặc password' },
          401: { description: 'Sai tên đăng nhập hoặc mật khẩu' },
        },
      },
    },
    '/api/v1/auth/logout': {
      post: {
        tags: ['1. Xác thực & Tài khoản'],
        summary: 'Đăng xuất (thu hồi JWT hiện tại)',
        responses: {
          200: {
            description: 'Đăng xuất thành công',
            content: { 'application/json': { example: { message: 'Đăng xuất thành công' } } },
          },
          401: { description: 'Chưa đăng nhập hoặc token không hợp lệ' },
        },
      },
    },
    '/api/v1/auth/me': {
      get: {
        tags: ['1. Xác thực & Tài khoản'],
        summary: 'Xem thông tin tài khoản hiện tại (kèm hồ sơ Thủ thư hoặc Độc giả)',
        responses: {
          200: {
            description: 'Thành công',
            content: {
              'application/json': {
                example: {
                  data: {
                    user_id: 1,
                    username: 'librarian1',
                    full_name: 'Trần Minh Quân',
                    role: 'librarian',
                    librarian: { employee_code: 'TT-001', department: 'Quản trị thư viện' },
                  },
                },
              },
            },
          },
          401: { description: 'Chưa đăng nhập' },
        },
      },
    },
    '/api/v1/auth/password': {
      put: {
        tags: ['1. Xác thực & Tài khoản'],
        summary: 'Đổi mật khẩu tài khoản hiện tại',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['current_password', 'new_password'],
                properties: {
                  current_password: { type: 'string', example: 'reader123' },
                  new_password: { type: 'string', example: 'newpass456' },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Đổi mật khẩu thành công',
            content: { 'application/json': { example: { message: 'Đổi mật khẩu thành công' } } },
          },
          400: { description: 'Mật khẩu mới quá ngắn (< 6 ký tự) hoặc thiếu dữ liệu' },
          401: { description: 'Mật khẩu hiện tại không đúng hoặc chưa đăng nhập' },
        },
      },
    },

    // -------------------- CATEGORIES (5) --------------------
    '/api/v1/categories': {
      get: {
        tags: ['2. Thể loại sách (CRUD)'],
        summary: 'Danh sách thể loại (tìm kiếm, sắp xếp, phân trang)',
        parameters: [
          { name: 'q', in: 'query', schema: { type: 'string' }, description: 'Tìm theo tên hoặc mô tả' },
          { name: 'sortBy', in: 'query', schema: { type: 'string', enum: ['category_id', 'name', 'created_at', 'book_count'] } },
          { name: 'order', in: 'query', schema: { type: 'string', enum: ['asc', 'desc'] } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
        ],
        responses: {
          200: {
            description: 'Danh sách thể loại',
            content: {
              'application/json': {
                example: {
                  data: [{ category_id: 1, name: 'Truyện tranh & Manga', description: 'Các bộ manga và truyện tranh ăn khách hàng đầu', book_count: 5 }],
                  pagination: { page: 1, limit: 10, total: 3, total_pages: 1 },
                },
              },
            },
          },
          400: { description: 'Tham số phân trang/sắp xếp không hợp lệ' },
          401: { description: 'Chưa đăng nhập' },
        },
      },
      post: {
        tags: ['2. Thể loại sách (CRUD)'],
        summary: 'Thêm thể loại mới (Chỉ Thủ thư)',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name'],
                properties: {
                  name: { type: 'string', example: 'Lịch sử' },
                  description: { type: 'string', example: 'Sách lịch sử Việt Nam và thế giới' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Tạo thể loại thành công' },
          400: { description: 'Tên thể loại không hợp lệ' },
          403: { description: 'Không có quyền (chỉ librarian)' },
          409: { description: 'Tên thể loại đã tồn tại' },
        },
      },
    },
    '/api/v1/categories/{id}': {
      get: {
        tags: ['2. Thể loại sách (CRUD)'],
        summary: 'Xem chi tiết thể loại',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'Chi tiết thể loại' },
          400: { description: 'ID không hợp lệ' },
          404: { description: 'Không tìm thấy thể loại' },
        },
      },
      put: {
        tags: ['2. Thể loại sách (CRUD)'],
        summary: 'Cập nhật thể loại (Chỉ Thủ thư)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name'],
                properties: {
                  name: { type: 'string', example: 'Công nghệ thông tin & AI' },
                  description: { type: 'string', example: 'Mô tả cập nhật' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Cập nhật thành công' },
          400: { description: 'Dữ liệu không hợp lệ' },
          403: { description: 'Không có quyền' },
          404: { description: 'Không tìm thấy' },
          409: { description: 'Trùng tên thể loại' },
        },
      },
      delete: {
        tags: ['2. Thể loại sách (CRUD)'],
        summary: 'Xóa thể loại (Chỉ Thủ thư)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          204: { description: 'Xóa thành công' },
          403: { description: 'Không có quyền' },
          404: { description: 'Không tìm thấy' },
          409: { description: 'Thể loại đang có sách tham chiếu' },
        },
      },
    },

    // -------------------- BOOKS (5) --------------------
    '/api/v1/books': {
      get: {
        tags: ['3. Sách (CRUD)'],
        summary: 'Danh sách sách (tìm kiếm, lọc thể loại/năm/còn sách, sắp xếp, phân trang)',
        parameters: [
          { name: 'q', in: 'query', schema: { type: 'string' }, description: 'Tìm theo tiêu đề, ISBN, NXB, tác giả' },
          { name: 'category_id', in: 'query', schema: { type: 'integer' } },
          { name: 'publish_year', in: 'query', schema: { type: 'integer' } },
          { name: 'available_only', in: 'query', schema: { type: 'boolean' } },
          { name: 'sortBy', in: 'query', schema: { type: 'string', enum: ['book_id', 'title', 'publish_year', 'available_copies', 'total_copies', 'created_at'] } },
          { name: 'order', in: 'query', schema: { type: 'string', enum: ['asc', 'desc'] } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
        ],
        responses: {
          200: {
            description: 'Danh sách sách kèm tác giả và thể loại',
            content: {
              'application/json': {
                example: {
                  data: [
                    {
                      book_id: 1,
                      isbn: '978-604-226-101',
                      title: 'Death Note — Tập 1: Chán nản',
                      category_name: 'Truyện tranh & Manga',
                      total_copies: 6,
                      available_copies: 4,
                      authors: [{ author_id: 1, full_name: 'Tsugumi Ohba' }],
                    },
                  ],
                  pagination: { page: 1, limit: 10, total: 15, total_pages: 2 },
                },
              },
            },
          },
          400: { description: 'Tham số lọc không hợp lệ' },
        },
      },
      post: {
        tags: ['3. Sách (CRUD)'],
        summary: 'Thêm sách mới kèm danh sách tác giả N-N (Chỉ Thủ thư)',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['isbn', 'title', 'category_id', 'total_copies'],
                properties: {
                  isbn: { type: 'string', example: '978-604-999-001' },
                  title: { type: 'string', example: 'Thiết kế Hệ thống Dữ liệu Lớn' },
                  category_id: { type: 'integer', example: 1 },
                  publish_year: { type: 'integer', example: 2025 },
                  publisher: { type: 'string', example: 'NXB Thông tin và Truyền thông' },
                  total_copies: { type: 'integer', example: 5 },
                  available_copies: { type: 'integer', example: 5 },
                  shelf_location: { type: 'string', example: 'Kệ A3' },
                  author_ids: { type: 'array', items: { type: 'integer' }, example: [1, 2] },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Tạo sách thành công' },
          400: { description: 'Dữ liệu không hợp lệ' },
          403: { description: 'Không có quyền' },
          404: { description: 'Không tìm thấy thể loại hoặc tác giả' },
          409: { description: 'ISBN đã tồn tại' },
        },
      },
    },
    '/api/v1/books/{id}': {
      get: {
        tags: ['3. Sách (CRUD)'],
        summary: 'Xem chi tiết một cuốn sách',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'Chi tiết sách' },
          400: { description: 'ID không hợp lệ' },
          404: { description: 'Không tìm thấy sách' },
        },
      },
      put: {
        tags: ['3. Sách (CRUD)'],
        summary: 'Cập nhật thông tin sách (Chỉ Thủ thư)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/Book' } } },
        },
        responses: {
          200: { description: 'Cập nhật thành công' },
          400: { description: 'Dữ liệu không hợp lệ' },
          403: { description: 'Không có quyền' },
          404: { description: 'Không tìm thấy sách' },
          409: { description: 'Trùng ISBN' },
        },
      },
      delete: {
        tags: ['3. Sách (CRUD)'],
        summary: 'Xóa sách (Chỉ Thủ thư)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          204: { description: 'Xóa thành công' },
          403: { description: 'Không có quyền' },
          404: { description: 'Không tìm thấy sách' },
          409: { description: 'Sách đang nằm trong lịch sử mượn' },
        },
      },
    },

    // -------------------- READERS (5) --------------------
    '/api/v1/readers': {
      get: {
        tags: ['4. Độc giả (CRUD — Kế thừa IS-A từ Users)'],
        summary: 'Danh sách độc giả (Chỉ Thủ thư)',
        parameters: [
          { name: 'q', in: 'query', schema: { type: 'string' }, description: 'Tìm theo tên, mã thẻ, email, username' },
          { name: 'card_status', in: 'query', schema: { type: 'string', enum: ['active', 'suspended', 'expired'] } },
          { name: 'sortBy', in: 'query', schema: { type: 'string', enum: ['user_id', 'full_name', 'card_number', 'joined_date', 'active_borrows'] } },
          { name: 'order', in: 'query', schema: { type: 'string', enum: ['asc', 'desc'] } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
        ],
        responses: {
          200: { description: 'Danh sách độc giả kèm số sách đang mượn từ fn_count_active_borrows' },
          403: { description: 'Không có quyền (chỉ librarian)' },
        },
      },
      post: {
        tags: ['4. Độc giả (CRUD — Kế thừa IS-A từ Users)'],
        summary: 'Tạo tài khoản & thẻ độc giả mới (Chỉ Thủ thư)',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['username', 'password', 'full_name', 'email', 'card_number'],
                properties: {
                  username: { type: 'string', example: 'reader_new' },
                  password: { type: 'string', example: 'reader123' },
                  full_name: { type: 'string', example: 'Vũ Minh Khoa' },
                  email: { type: 'string', example: 'reader_new@example.edu.vn' },
                  phone: { type: 'string', example: '0900000099' },
                  card_number: { type: 'string', example: 'DG-2026-099' },
                  max_borrow_limit: { type: 'integer', example: 5 },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Tạo độc giả thành công' },
          400: { description: 'Thiếu hoặc sai định dạng dữ liệu' },
          403: { description: 'Không có quyền' },
          409: { description: 'Trùng username, email hoặc card_number' },
        },
      },
    },
    '/api/v1/readers/{id}': {
      get: {
        tags: ['4. Độc giả (CRUD — Kế thừa IS-A từ Users)'],
        summary: 'Xem chi tiết độc giả (Thủ thư xem mọi hồ sơ; Độc giả chỉ xem hồ sơ của mình)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'Chi tiết độc giả' },
          403: { description: 'Độc giả truy cập hồ sơ người khác' },
          404: { description: 'Không tìm thấy độc giả' },
        },
      },
      put: {
        tags: ['4. Độc giả (CRUD — Kế thừa IS-A từ Users)'],
        summary: 'Cập nhật hồ sơ & trạng thái thẻ độc giả (Chỉ Thủ thư)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/Reader' } } },
        },
        responses: {
          200: { description: 'Cập nhật thành công' },
          400: { description: 'Dữ liệu không hợp lệ' },
          403: { description: 'Không có quyền' },
          404: { description: 'Không tìm thấy độc giả' },
          409: { description: 'Trùng email hoặc mã thẻ' },
        },
      },
      delete: {
        tags: ['4. Độc giả (CRUD — Kế thừa IS-A từ Users)'],
        summary: 'Xóa độc giả (Chỉ Thủ thư)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          204: { description: 'Xóa thành công' },
          403: { description: 'Không có quyền' },
          404: { description: 'Không tìm thấy' },
          409: { description: 'Độc giả đã có lịch sử phiếu mượn' },
        },
      },
    },

    // -------------------- BORROWS (5) --------------------
    '/api/v1/borrows': {
      get: {
        tags: ['5. Phiếu mượn / trả sách (CRUD + Transaction)'],
        summary: 'Danh sách phiếu mượn (Thủ thư xem tất cả; Độc giả chỉ xem phiếu của mình)',
        parameters: [
          { name: 'q', in: 'query', schema: { type: 'string' }, description: 'Tìm theo tên độc giả, mã thẻ, tên sách' },
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['borrowing', 'returned', 'overdue', 'cancelled'] } },
          { name: 'reader_id', in: 'query', schema: { type: 'integer' } },
          { name: 'from', in: 'query', schema: { type: 'string', format: 'date' } },
          { name: 'to', in: 'query', schema: { type: 'string', format: 'date' } },
          { name: 'sortBy', in: 'query', schema: { type: 'string', enum: ['slip_id', 'borrow_date', 'due_date', 'status'] } },
          { name: 'order', in: 'query', schema: { type: 'string', enum: ['asc', 'desc'] } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
        ],
        responses: {
          200: { description: 'Danh sách phiếu mượn kèm chi tiết sách' },
          400: { description: 'Tham số lọc sai định dạng' },
        },
      },
      post: {
        tags: ['5. Phiếu mượn / trả sách (CRUD + Transaction)'],
        summary: 'Lập phiếu mượn mới — gọi sp_create_borrow_slip trong Transaction (Chỉ Thủ thư)',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['reader_id', 'book_ids'],
                properties: {
                  reader_id: { type: 'integer', example: 3 },
                  book_ids: { type: 'array', items: { type: 'integer' }, example: [1, 2] },
                  due_days: { type: 'integer', example: 14 },
                  note: { type: 'string', example: 'Mượn tài liệu tham khảo' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Tạo phiếu mượn thành công và đã trừ tồn kho sách' },
          400: { description: 'Danh sách sách rỗng/trùng lặp hoặc due_days không hợp lệ' },
          403: { description: 'Không có quyền' },
          404: { description: 'Không tìm thấy độc giả hoặc sách' },
          422: { description: 'Sách hết bản có sẵn, thẻ bị khóa hoặc vượt giới hạn mượn (Trigger)' },
        },
      },
    },
    '/api/v1/borrows/{id}': {
      get: {
        tags: ['5. Phiếu mượn / trả sách (CRUD + Transaction)'],
        summary: 'Xem chi tiết phiếu mượn',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'Chi tiết phiếu mượn' },
          403: { description: 'Độc giả truy cập phiếu của người khác' },
          404: { description: 'Không tìm thấy phiếu mượn' },
        },
      },
      put: {
        tags: ['5. Phiếu mượn / trả sách (CRUD + Transaction)'],
        summary: 'Trả sách (gọi sp_return_borrow_slip) hoặc gia hạn / cập nhật phiếu (Chỉ Thủ thư)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  action: { type: 'string', enum: ['return'], example: 'return' },
                  book_id: { type: 'integer', nullable: true, description: 'Bỏ trống để trả toàn bộ phiếu' },
                  due_date: { type: 'string', format: 'date', example: '2026-12-30' },
                  note: { type: 'string', example: 'Gia hạn thêm 7 ngày' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Trả sách / cập nhật phiếu thành công' },
          400: { description: 'Dữ liệu không hợp lệ' },
          403: { description: 'Không có quyền' },
          404: { description: 'Không tìm thấy phiếu hoặc sách trong phiếu' },
          422: { description: 'Phiếu/sách đã được trả trước đó (quy tắc nghiệp vụ)' },
        },
      },
      delete: {
        tags: ['5. Phiếu mượn / trả sách (CRUD + Transaction)'],
        summary: 'Xóa phiếu mượn và tự động hoàn kho sách chưa trả (Chỉ Thủ thư)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          204: { description: 'Xóa phiếu và hoàn kho thành công' },
          403: { description: 'Không có quyền' },
          404: { description: 'Không tìm thấy phiếu' },
        },
      },
    },

    // -------------------- REPORTS (3) --------------------
    '/api/v1/reports/top-books': {
      get: {
        tags: ['6. Báo cáo thống kê (JOIN + GROUP BY)'],
        summary: 'Báo cáo 1: Top sách được mượn nhiều nhất (Chỉ Thủ thư)',
        parameters: [
          { name: 'from', in: 'query', schema: { type: 'string', format: 'date' } },
          { name: 'to', in: 'query', schema: { type: 'string', format: 'date' } },
          { name: 'category_id', in: 'query', schema: { type: 'integer' } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
        ],
        responses: {
          200: {
            description: 'Thống kê sách mượn nhiều nhất',
            content: {
              'application/json': {
                example: {
                  filters: { from: '2026-01-01', to: '2026-12-31', category_id: null, limit: 10 },
                  data: [
                    {
                      book_id: 1,
                      title: 'Death Note — Tập 1: Chán nản',
                      category_name: 'Truyện tranh & Manga',
                      borrow_slips_count: 4,
                      total_borrowed: 4,
                    },
                  ],
                },
              },
            },
          },
          400: { description: 'Tham số lọc sai định dạng' },
          403: { description: 'Không có quyền' },
        },
      },
    },
    '/api/v1/reports/monthly-borrows': {
      get: {
        tags: ['6. Báo cáo thống kê (JOIN + GROUP BY)'],
        summary: 'Báo cáo 2: Thống kê lượt mượn sách theo tháng (Chỉ Thủ thư)',
        parameters: [
          { name: 'from', in: 'query', schema: { type: 'string', format: 'date' } },
          { name: 'to', in: 'query', schema: { type: 'string', format: 'date' } },
          { name: 'category_id', in: 'query', schema: { type: 'integer' } },
        ],
        responses: {
          200: {
            description: 'Thống kê theo từng tháng YYYY-MM',
            content: {
              'application/json': {
                example: {
                  filters: { from: null, to: null, category_id: null },
                  data: [
                    {
                      month: '2026-12',
                      total_slips: 4,
                      total_books_borrowed: 7,
                      returned_books: 2,
                      active_books: 5,
                      overdue_slips: 1,
                    },
                  ],
                },
              },
            },
          },
          400: { description: 'Tham số lọc sai định dạng' },
          403: { description: 'Không có quyền' },
        },
      },
    },
    '/api/v1/reports/overdue-readers': {
      get: {
        tags: ['6. Báo cáo thống kê (JOIN + GROUP BY)'],
        summary: 'Báo cáo 3: Thống kê độc giả đang có sách quá hạn (Chỉ Thủ thư)',
        parameters: [
          { name: 'from', in: 'query', schema: { type: 'string', format: 'date' } },
          { name: 'to', in: 'query', schema: { type: 'string', format: 'date' } },
          { name: 'min_overdue_days', in: 'query', schema: { type: 'integer', default: 0 } },
        ],
        responses: {
          200: {
            description: 'Danh sách độc giả quá hạn kèm số ngày trễ tối đa',
            content: {
              'application/json': {
                example: {
                  filters: { from: null, to: null, min_overdue_days: 0 },
                  data: [
                    {
                      reader_id: 4,
                      full_name: 'Trần Thị Bình',
                      card_number: 'DG-2026-002',
                      overdue_slips: 1,
                      overdue_books: 2,
                      earliest_due_date: '2026-12-01',
                      max_overdue_days: 17,
                    },
                  ],
                },
              },
            },
          },
          400: { description: 'Tham số min_overdue_days hoặc ngày không hợp lệ' },
          403: { description: 'Không có quyền' },
        },
      },
    },
  },
};

module.exports = swaggerSpec;
