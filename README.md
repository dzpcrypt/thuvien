# Hệ thống Quản lý Thư viện (Library Management System)

Đồ án môn **Lập trình Cơ sở dữ liệu** — sử dụng **PostgreSQL**, **Node.js (Express + `pg` SQL thuần)** và **HTML/CSS/JS thuần**.

## Thành viên nhóm (5 sinh viên)

| STT | MSSV | Họ và tên | Tỷ lệ đóng góp |
| :-: | :--- | :--- | :-: |
| 1 | `2403700322` | Nguyễn Tiến Bình | 20% |
| 2 | `2403700206` | Lương Tiểu Long | 20% |
| 3 | `2403700336` | Nguyễn Đức Thành Tài | 20% |
| 4 | `2403700213` | Trần Quang Khải | 20% |
| 5 | `2403700169` | Phạm Tuấn Khanh | 20% |

## Cấu trúc thư mục

```text
Project/
├── README.md                  # Hướng dẫn cài đặt, chạy và tài khoản demo
├── database/
│   ├── 01_schema.sql          # 9 bảng chuẩn 3NF, ràng buộc, 6 chỉ mục
│   ├── 02_routines.sql        # 1 Function, 1 Trigger, 2 Stored Procedures (Transaction)
│   ├── 03_seed.sql            # Dữ liệu mẫu giả lập (không dùng thông tin thật)
│   └── run_all.sql            # Script gộp cho psql
├── backend/
│   ├── .env.example           # Mẫu biến môi trường
│   ├── package.json
│   ├── src/                   # REST API (27 endpoint chính + Swagger UI)
│   └── tests/api.test.js      # Bộ kiểm thử tự động 56 test cases
├── frontend/
│   ├── index.html             # Giao diện web (Đăng nhập, CRUD, Mượn/Trả, Báo cáo)
│   ├── styles.css
│   └── app.js
└── docs/
    └── BAO_CAO_DO_AN.md       # Báo cáo đầy đủ 12 mục, sơ đồ ER/EER, chứng minh 3NF
```

## Yêu cầu môi trường

- **PostgreSQL** 15 trở lên (đang chạy dịch vụ ở cổng `5432`)
- **Node.js** 18 trở lên (kiểm tra bằng `node -v`)

## Hướng dẫn cài đặt và chạy nhanh

### Bước 1: Cấu hình biến môi trường

Sao chép file mẫu `backend/.env.example` thành `backend/.env` và điền mật khẩu user `postgres` của máy bạn:

```powershell
Copy-Item backend\.env.example backend\.env
```

Nội dung `backend/.env`:
```env
PORT=3000
DB_HOST=localhost
DB_PORT=5432
DB_NAME=library_db
DB_USER=postgres
DB_PASSWORD=<mat_khau_postgres_cua_ban>
JWT_SECRET=library_project_secret_key_change_in_prod
JWT_EXPIRES_IN=8h
```

### Bước 2: Cài thư viện Backend

```powershell
cd backend
npm.cmd install
```

### Bước 3: Khởi tạo CSDL PostgreSQL

**Cách 1 (Khuyên dùng — tự tạo database `library_db` và chạy đủ 3 file SQL theo đúng thứ tự):**
```powershell
cd backend
npm.cmd run db:init
```

**Cách 2 (Chạy thủ công bằng `psql`):**
```powershell
psql -U postgres -c "CREATE DATABASE library_db;"
psql -U postgres -d library_db -f database/01_schema.sql
psql -U postgres -d library_db -f database/02_routines.sql
psql -U postgres -d library_db -f database/03_seed.sql
```

### Bước 4: Khởi chạy ứng dụng (Backend + Frontend + Swagger)

```powershell
cd backend
npm.cmd start
```

Sau khi chạy thành công, mở trình duyệt truy cập:
- **Giao diện Web (Frontend):** http://localhost:3000
- **Tài liệu API (Swagger UI):** http://localhost:3000/api-docs
- **Health Check:** http://localhost:3000/api/health

### Bước 5: Chạy bộ kiểm thử tự động (56 test cases)

```powershell
cd backend
npm.cmd test
```

> Lưu ý: Bộ kiểm thử sẽ tự động nạp lại dữ liệu mẫu chuẩn (`01_schema.sql`, `02_routines.sql`, `03_seed.sql`) trước và sau khi chạy để đảm bảo kết quả nhất quán.

## Tài khoản demo

| Vai trò | Username | Mật khẩu | Ghi chú |
| :--- | :--- | :--- | :--- |
| **Thủ thư (`librarian`)** | `librarian1` | `admin123` | Toàn quyền quản lý Sách, Thể loại, Độc giả, Mượn/Trả, Báo cáo |
| **Thủ thư (`librarian`)** | `librarian2` | `lib123` | Thủ thư quầy lưu thông |
| **Độc giả (`reader`)** | `reader1` | `reader123` | Xem sách/thể loại, xem hồ sơ & phiếu mượn của bản thân |
| **Độc giả (`reader`)** | `reader2` | `reader123` | Độc giả đang có phiếu quá hạn (hiện trên báo cáo quá hạn) |
| **Độc giả (`reader`)** | `reader6` | `reader123` | Thẻ đang bị tạm khóa (`suspended`) — dùng demo chặn mượn |

## Xem báo cáo đầy đủ

Mở file [docs/BAO_CAO_DO_AN.md](docs/BAO_CAO_DO_AN.md) để xem toàn bộ 12 mục báo cáo, lược đồ EER/quan hệ, chứng minh 3NF, từ điển dữ liệu, bảng API và bảng phân công thành viên.
