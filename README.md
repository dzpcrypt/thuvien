# Hệ thống Quản lý Thư viện (`thuvien`)

Đồ án môn **BIT117E1C01 – Lập trình Cơ sở dữ liệu** (GVHD: **TS. Vũ Thị Mỹ Hằng**) — xây dựng hệ thống quản lý thư viện hoàn chỉnh sử dụng **PostgreSQL**, **Node.js (Express + `pg`)** và giao diện web **HTML/CSS/JavaScript thuần**.

## Tính năng chính

- **Thiết kế CSDL PostgreSQL chuẩn 3NF (9 bảng):**
  - Quan hệ tổng quát/chuyên biệt (**IS-A — Quy tắc R9 Option A**): `users` → `librarians` & `readers`.
  - Hai quan hệ nhiều–nhiều (**N–N**): `books ↔ authors` (`book_authors`) và `borrow_slips ↔ books` (`borrow_details`).
  - **6 chỉ mục** tối ưu tìm kiếm, lọc và báo cáo (gồm Expression Index và Partial Index).
- **Lập trình phía CSDL & Giao dịch (Transaction):**
  - `sp_create_borrow_slip`: lập phiếu mượn nguyên tử, khóa dòng `FOR UPDATE`, kiểm tra và trừ tồn kho, tự động `ROLLBACK` khi hết sách hoặc vượt hạn mức.
  - `sp_return_borrow_slip`: xử lý trả toàn bộ hoặc trả lẻ từng cuốn và hoàn kho tự động.
  - `fn_count_active_borrows` (`STABLE`) & Trigger `trg_check_borrow_limit`: kiểm soát trạng thái thẻ và giới hạn số sách đang giữ ở tầng CSDL.
- **Backend REST API v1 (`/api/v1/...`, 27 endpoint chính — áp dụng 12 nguyên tắc RESTful API):**
  - Xác thực JWT, thu hồi token khi đăng xuất, phân quyền 2 vai trò (`librarian`, `reader`).
  - CRUD đầy đủ cho Thể loại, Sách, Độc giả và Phiếu mượn/trả (hỗ trợ tìm kiếm, lọc, sắp xếp, phân trang, header `Location` cho `201 Created`).
  - Chuẩn hóa 1 định dạng lỗi `{"error": {"code", "message"}}`, ánh xạ mã lỗi nghiệp vụ `P0001 → 422 Unprocessable Entity`, xung đột dữ liệu `→ 409 Conflict`.
  - 3 API báo cáo thống kê sử dụng `JOIN` + `GROUP BY` có tham số lọc theo thời gian và thể loại.
  - Chống SQL Injection bằng câu truy vấn tham số hóa (`$1, $2`) và danh sách trắng cột sắp xếp.
  - Tích hợp tài liệu **Swagger UI** (`/api-docs`) và bộ **56 ca kiểm thử tự động**.
- **Giao diện Web:** Hỗ trợ đăng nhập, chế độ xem bảng / lưới thẻ sách, lọc tức thì, lập phiếu mượn/trả, xem 3 báo cáo thống kê kèm biểu đồ và chế độ Sáng/Tối.

## Thành viên thực hiện

| STT | MSSV | Họ và tên | Phần việc chính | Đóng góp |
| :-: | :--- | :--- | :--- | :-: |
| 1 | `2403700322` | Nguyễn Tiến Bình | Thiết kế CSDL (ER/EER, 3NF), Index, Procedure, Function & Trigger | 20% |
| 2 | `2403700206` | Lương Tiểu Long | Backend Express, Xác thực JWT, Phân quyền RBAC, CRUD Thể loại & Sách | 20% |
| 3 | `2403700336` | Nguyễn Đức Thành Tài | Backend CRUD Độc giả (IS-A), Phiếu mượn/trả (Transaction) & Error Handler | 20% |
| 4 | `2403700213` | Trần Quang Khải | 3 API Báo cáo thống kê, Swagger OpenAPI & Bộ 56 ca kiểm thử tự động | 20% |
| 5 | `2403700169` | Phạm Tuấn Khanh | Giao diện Frontend (HTML/CSS/JS), tích hợp API & Báo cáo tổng hợp | 20% |

## Cấu trúc dự án

```text
thuvien/
├── README.md                  # Giới thiệu, cài đặt và tài khoản demo
├── database/
│   ├── 01_schema.sql          # Tạo 9 bảng (3NF), ràng buộc và 6 chỉ mục
│   ├── 02_routines.sql        # 1 Function, 1 Trigger, 2 Stored Procedures
│   ├── 03_seed.sql            # Dữ liệu mẫu (15 đầu sách, 3 thể loại, tài khoản giả lập)
│   └── run_all.sql            # Script chạy gộp bằng psql
├── backend/
│   ├── .env.example           # Mẫu cấu hình biến môi trường
│   ├── package.json
│   ├── src/                   # Mã nguồn REST API & Swagger UI
│   └── tests/api.test.js      # 56 ca kiểm thử API tự động
├── frontend/
│   ├── index.html             # Giao diện web quản lý thư viện
│   ├── styles.css
│   └── app.js
└── docs/
    └── BAO_CAO_DO_AN.md       # Báo cáo chi tiết 12 mục
```

## Công nghệ sử dụng

- **CSDL:** PostgreSQL 15+
- **Backend:** Node.js 18+, Express, `pg`, `bcryptjs`, `jsonwebtoken`, `swagger-ui-express`
- **Kiểm thử:** `node:test`, `supertest`
- **Frontend:** HTML5, CSS3, JavaScript (Fetch API)

## Cài đặt và chạy dự án

### 1. Clone kho mã nguồn

```bash
git clone https://github.com/dzpcrypt/thuvien.git
cd thuvien
```

### 2. Cấu hình biến môi trường

Tạo file `backend/.env` từ file mẫu `backend/.env.example`:

```bash
cp backend/.env.example backend/.env
```

Cập nhật thông tin kết nối PostgreSQL trong `backend/.env`:

```env
PORT=3000
DB_HOST=localhost
DB_PORT=5432
DB_NAME=library_db
DB_USER=postgres
DB_PASSWORD=your_postgres_password
JWT_SECRET=library_project_secret_key_change_in_prod
JWT_EXPIRES_IN=8h
```

### 3. Cài đặt thư viện và khởi tạo CSDL

```bash
cd backend
npm install
npm run db:init
```

*(Hoặc nạp thủ công bằng `psql` theo thứ tự: `01_schema.sql` → `02_routines.sql` → `03_seed.sql`).*

### 4. Chạy ứng dụng

```bash
npm start
```

- **Ứng dụng Web:** http://localhost:3000
- **Tài liệu API (Swagger UI):** http://localhost:3000/api-docs
- **Health Check:** http://localhost:3000/api/v1/health

### 5. Chạy kiểm thử tự động

```bash
npm test
```

## Tài khoản demo

| Vai trò | Username | Mật khẩu | Mô tả |
| :--- | :--- | :--- | :--- |
| **Thủ thư (`librarian`)** | `librarian1` | `admin123` | Quản trị thư viện — toàn quyền CRUD, mượn/trả và xem báo cáo |
| **Thủ thư (`librarian`)** | `librarian2` | `lib123` | Thủ thư quầy lưu thông |
| **Độc giả (`reader`)** | `reader1` | `reader123` | Độc giả thẻ hoạt động — tra cứu sách và xem phiếu mượn cá nhân |
| **Độc giả (`reader`)** | `reader2` | `reader123` | Độc giả đang có phiếu quá hạn |
| **Độc giả (`reader`)** | `reader6` | `reader123` | Độc giả có thẻ tạm khóa (`suspended`) |

## Tài liệu báo cáo

Chi tiết thiết kế ER/EER, chứng minh 3NF, từ điển dữ liệu, giải thích Procedure/Trigger/Index và kết quả kiểm thử được trình bày tại [docs/BAO_CAO_DO_AN.md](docs/BAO_CAO_DO_AN.md).
