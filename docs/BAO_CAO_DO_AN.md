# BÁO CÁO ĐỒ ÁN MÔN LẬP TRÌNH CƠ SỞ DỮ LIỆU

## 1. Thông tin chung

- **Môn học:** BIT117E1C01 – Lập trình Cơ sở dữ liệu
- **Giảng viên hướng dẫn:** TS. Vũ Thị Mỹ Hằng
- **Tên đề tài:** Hệ thống Quản lý Thư viện (Library Management System)
- **Hệ quản trị CSDL:** PostgreSQL
- **Liên kết kho Git:** https://github.com/dzpcrypt/thuvien
- **Link video demo (nếu có):** *(cập nhật nếu nhóm quay video demo)*

### Danh sách thành viên nhóm (5 sinh viên)

| STT | MSSV | Họ và tên | Vai trò trong nhóm |
| :-: | :--- | :--- | :--- |
| 1 | `2403700322` | Nguyễn Tiến Bình | Nhóm trưởng, thiết kế CSDL & lập trình phía CSDL (Procedure/Trigger) |
| 2 | `2403700206` | Lương Tiểu Long | Backend xác thực, phân quyền & API Thể loại, Sách |
| 3 | `2403700336` | Nguyễn Đức Thành Tài | Backend API Độc giả, Phiếu mượn/trả (Transaction) |
| 4 | `2403700213` | Trần Quang Khải | Backend API Báo cáo thống kê, Swagger & Bộ kiểm thử tự động |
| 5 | `2403700169` | Phạm Tuấn Khanh | Frontend (HTML/CSS/JS), ghép API & hoàn thiện báo cáo |

---

## 2. Giới thiệu và yêu cầu

### 2.1. Mô tả bài toán
Hệ thống Quản lý Thư viện hỗ trợ các nghiệp vụ cốt lõi của thư viện trường học: quản lý danh mục thể loại, tác giả, đầu sách (số bản tổng và số bản có sẵn), quản lý tài khoản và thẻ độc giả, lập phiếu mượn/trả sách đảm bảo tính toàn vẹn tồn kho bằng giao dịch (Transaction), và cung cấp các báo cáo thống kê phục vụ quản trị.

### 2.2. Danh sách vai trò người dùng
Hệ thống phân quyền theo **2 vai trò** rõ ràng (gắn với quan hệ tổng quát/chuyên biệt từ bảng `users`):
1. **Thủ thư (`librarian`):** Nhân viên quản lý thư viện, có toàn quyền quản lý sách, thể loại, độc giả, lập/cập nhật/xóa phiếu mượn, xử lý trả sách và xem các báo cáo thống kê.
2. **Độc giả (`reader`):** Người đọc có thẻ thư viện, được tra cứu sách/thể loại, xem hồ sơ cá nhân, đổi mật khẩu và xem danh sách/chi tiết phiếu mượn của chính mình.

### 2.3. Chức năng theo vai trò

| Nhóm chức năng | Thủ thư (`librarian`) | Độc giả (`reader`) |
| :--- | :---: | :---: |
| Đăng nhập, đăng xuất, xem hồ sơ, đổi mật khẩu | Có | Có |
| Tra cứu, tìm kiếm, lọc, xem chi tiết Sách & Thể loại | Có | Có |
| Thêm / Sửa / Xóa Sách, Thể loại, Tác giả | Có | Không (`403`) |
| Quản lý Độc giả (Xem danh sách, Thêm, Sửa, Xóa) | Có | Chỉ xem hồ sơ của mình |
| Lập phiếu mượn, Trả sách, Xóa phiếu mượn | Có | Không (`403`) |
| Xem danh sách & chi tiết Phiếu mượn | Xem tất cả | Chỉ xem phiếu của mình |
| Xem 3 Báo cáo thống kê (`JOIN`, `GROUP BY`) | Có | Không (`403`) |

### 2.4. Các quy tắc nghiệp vụ chính
1. **Ràng buộc số bản sách:** Luôn đảm bảo `0 <= available_copies <= total_copies`.
2. **Điều kiện mượn sách:** Chỉ độc giả có `card_status = 'active'` mới được lập phiếu mượn.
3. **Giới hạn mượn (Trigger kiểm soát):** Mỗi độc giả chỉ được giữ tối đa `max_borrow_limit` cuốn sách đang mượn chưa trả (mặc định **5 cuốn**).
4. **Tính nguyên tử của giao dịch mượn sách (Transaction):** Khi mượn nhiều cuốn trong một phiếu, nếu bất kỳ cuốn nào hết bản có sẵn (`available_copies < 1`) hoặc độc giả vượt hạn mức, toàn bộ phiếu mượn phải **ROLLBACK**, không trừ tồn kho bất kỳ cuốn nào.
5. **Hoàn kho khi trả hoặc xóa phiếu:** Trả sách hoặc xóa phiếu đang mượn phải cộng lại đúng số bản vào `books.available_copies`.
6. **Toàn vẹn tham chiếu:** Không cho xóa thể loại đang có sách, không cho xóa sách hoặc độc giả đã phát sinh lịch sử mượn (`ON DELETE RESTRICT`).

---

## 3. Thiết kế CSDL mức quan niệm (ER / EER)

### 3.1. Lược đồ chuyên biệt / tổng quát (EER IS-A)

```mermaid
flowchart TD
    U["USER (user_id, username, password_hash, full_name, email, phone, role, is_active)"]
    D(("d\nTotal, Disjoint"))
    L["LIBRARIAN (employee_code, department, hire_date)"]
    R["READER (card_number, date_of_birth, address, max_borrow_limit, card_status, joined_date)"]

    U === D
    D --> L
    D --> R
```

- **Giải thích IS-A (Quy tắc ánh xạ R9 – Option A):** Mỗi tài khoản trong `USER` bắt buộc thuộc đúng một trong hai nhóm chuyên biệt là `LIBRARIAN` (Thủ thư) hoặc `READER` (Độc giả) — ràng buộc **Total & Disjoint**, phân biệt bởi thuộc tính `role` (subtype discriminator).

### 3.2. Lược đồ ER tổng thể (7 tập thực thể chính, 2 quan hệ N–N)

```mermaid
erDiagram
    USERS ||--o| LIBRARIANS : "IS-A (librarian)"
    USERS ||--o| READERS : "IS-A (reader)"
    CATEGORIES ||--o{ BOOKS : "phan_loai (1-N)"
    BOOKS }o--o{ AUTHORS : "sang_tac (N-N via book_authors)"
    READERS ||--o{ BORROW_SLIPS : "muon (1-N)"
    LIBRARIANS ||--o{ BORROW_SLIPS : "lap_phieu (1-N)"
    BORROW_SLIPS }o--o{ BOOKS : "chua_sach (N-N via borrow_details)"

    USERS {
        int user_id PK
        varchar username UK
        varchar password_hash
        varchar full_name
        varchar email UK
        varchar phone
        varchar role
        boolean is_active
    }
    LIBRARIANS {
        int user_id PK,FK
        varchar employee_code UK
        varchar department
        date hire_date
    }
    READERS {
        int user_id PK,FK
        varchar card_number UK
        date date_of_birth
        varchar address
        int max_borrow_limit
        varchar card_status
        date joined_date
    }
    CATEGORIES {
        int category_id PK
        varchar name UK
        text description
    }
    AUTHORS {
        int author_id PK
        varchar full_name
        varchar nationality
        int birth_year
    }
    BOOKS {
        int book_id PK
        varchar isbn UK
        varchar title
        int category_id FK
        int publish_year
        varchar publisher
        int total_copies
        int available_copies
        varchar shelf_location
    }
    BORROW_SLIPS {
        int slip_id PK
        int reader_id FK
        int librarian_id FK
        date borrow_date
        date due_date
        varchar status
        text note
    }
```

### 3.3. Giải thích thực thể, mối kết hợp và bảng số

| Mối kết hợp | Thực thể tham gia | Bảng số | Ý nghĩa & lựa chọn thiết kế |
| :--- | :--- | :---: | :--- |
| **IS-A (Tổng quát/Chuyên biệt)** | `USERS` → `LIBRARIANS`, `READERS` | `1 : 0..1` (Total, Disjoint) | Gom thông tin đăng nhập chung vào `USERS`, tránh dư thừa cột `NULL` khi tách thuộc tính riêng của thủ thư và độc giả. |
| **Phân loại** | `CATEGORIES` — `BOOKS` | `1 : N` | Một thể loại có nhiều sách; mỗi sách thuộc đúng một thể loại chính. |
| **Sáng tác (N–N #1)** | `BOOKS` — `AUTHORS` | `N : M` | Một cuốn sách có thể có nhiều đồng tác giả và một tác giả viết nhiều sách → tách bảng `book_authors`. |
| **Mượn sách** | `READERS` — `BORROW_SLIPS` | `1 : N` | Một độc giả có thể lập nhiều phiếu mượn theo thời gian. |
| **Lập phiếu** | `LIBRARIANS` — `BORROW_SLIPS` | `1 : N` | Ghi nhận thủ thư phụ trách lập phiếu để truy vết trách nhiệm. |
| **Chi tiết mượn (N–N #2)** | `BORROW_SLIPS` — `BOOKS` | `N : M` | Một phiếu mượn gồm nhiều cuốn sách và một đầu sách nằm trên nhiều phiếu → tách bảng `borrow_details` kèm thuộc tính `quantity`, `returned_at`, `item_status`. |

---

## 4. Thiết kế CSDL mức luận lý

### 4.1. Bảng ánh xạ từ ER/EER sang lược đồ quan hệ (9 bảng)

| Thành phần ER/EER | Bảng quan hệ | Khóa chính (PK) | Khóa ngoại (FK) |
| :--- | :--- | :--- | :--- |
| Supertype `USERS` | `users` | `user_id` | — |
| Subtype `LIBRARIANS` (Shared PK) | `librarians` | `user_id` | `user_id → users(user_id) ON DELETE CASCADE` |
| Subtype `READERS` (Shared PK) | `readers` | `user_id` | `user_id → users(user_id) ON DELETE CASCADE` |
| Thực thể `CATEGORIES` | `categories` | `category_id` | — |
| Thực thể `AUTHORS` | `authors` | `author_id` | — |
| Thực thể `BOOKS` + quan hệ 1–N | `books` | `book_id` | `category_id → categories(category_id) ON DELETE RESTRICT` |
| Quan hệ N–N `BOOKS ↔ AUTHORS` | `book_authors` | `(book_id, author_id)` | `book_id → books(book_id) CASCADE`, `author_id → authors(author_id) RESTRICT` |
| Thực thể `BORROW_SLIPS` + hai 1–N | `borrow_slips` | `slip_id` | `reader_id → readers(user_id) RESTRICT`, `librarian_id → librarians(user_id) RESTRICT` |
| Quan hệ N–N `BORROW_SLIPS ↔ BOOKS` | `borrow_details` | `(slip_id, book_id)` | `slip_id → borrow_slips(slip_id) CASCADE`, `book_id → books(book_id) RESTRICT` |

### 4.2. Phụ thuộc hàm (FD) và chứng minh đạt chuẩn 3NF

1. **`users`**
   - Khóa dự tuyển: `user_id` (PK), `username` (UK), `email` (UK).
   - FD: `user_id → {username, password_hash, full_name, email, phone, role, is_active, created_at}` (tương tự từ `username`, `email`).
   - **3NF:** Mọi thuộc tính đều nguyên tử (1NF), khóa chính đơn (2NF), mọi vế trái của FD không tầm thường đều là siêu khóa → đạt **BCNF & 3NF**.
2. **`librarians`**
   - Khóa dự tuyển: `user_id` (PK), `employee_code` (UK).
   - FD: `user_id → {employee_code, department, hire_date}`, `employee_code → {user_id, department, hire_date}`.
   - **3NF:** Không có phụ thuộc bắc cầu giữa các thuộc tính không khóa → đạt **BCNF & 3NF**.
3. **`readers`**
   - Khóa dự tuyển: `user_id` (PK), `card_number` (UK).
   - FD: `user_id → {card_number, date_of_birth, address, max_borrow_limit, card_status, joined_date}`.
   - **3NF:** Không có phụ thuộc bắc cầu → đạt **BCNF & 3NF**.
4. **`categories`**
   - Khóa dự tuyển: `category_id` (PK), `name` (UK).
   - FD: `category_id → {name, description, created_at}`.
   - **3NF:** Mọi vế trái đều là siêu khóa → đạt **BCNF & 3NF**.
5. **`authors`**
   - PK: `author_id`. FD: `author_id → {full_name, nationality, birth_year}`.
   - **3NF:** Đạt **BCNF & 3NF**.
6. **`books`**
   - Khóa dự tuyển: `book_id` (PK), `isbn` (UK).
   - FD: `book_id → {isbn, title, category_id, publish_year, publisher, total_copies, available_copies, shelf_location, description, created_at}`.
   - **3NF:** Không lưu `category_name` hay `author_name` trực tiếp trong `books`, loại bỏ hoàn toàn phụ thuộc bắc cầu `book_id → category_id → category_name` và thuộc tính đa trị → đạt **3NF**.
7. **`book_authors`**
   - PK: `(book_id, author_id)`. Không có thuộc tính không khóa (all-key relation) → mặc nhiên đạt **BCNF & 3NF**.
8. **`borrow_slips`**
   - PK: `slip_id`. FD: `slip_id → {reader_id, librarian_id, borrow_date, due_date, status, note, created_at}`.
   - **3NF:** Không lưu `reader_name` hay `card_number` dư thừa trong `borrow_slips` → không có phụ thuộc bắc cầu → đạt **3NF**.
9. **`borrow_details`**
   - PK tổ hợp: `(slip_id, book_id)`.
   - FD: `(slip_id, book_id) → {quantity, returned_at, item_status}`.
   - **3NF:** Mỗi thuộc tính không khóa đều phụ thuộc đầy đủ vào cả cặp `(slip_id, book_id)` (cùng 1 phiếu có thể trả từng cuốn vào các ngày `returned_at` khác nhau), không có phụ thuộc bộ phận hay bắc cầu → đạt **3NF**.

> **Ghi chú về phi chuẩn hóa:** CSDL giữ nguyên chuẩn **3NF** cho toàn bộ 9 bảng, không phi chuẩn hóa bất kỳ bảng nào. Cột `available_copies` trong `books` là trạng thái tồn kho vật lý được khóa dòng (`FOR UPDATE`) và đồng bộ nguyên tử trong transaction để tránh `COUNT(*)` toàn bảng lịch sử mượn mỗi khi kiểm tra tồn kho.

---

## 5. Thiết kế CSDL mức vật lý (PostgreSQL)

### 5.1. HQT CSDL và lựa chọn kiểu dữ liệu
- **HQT CSDL:** PostgreSQL 15+ (hỗ trợ mạnh PL/pgSQL, `PROCEDURE`, `FOR UPDATE`, Partial Index, `json_agg`, kiểm soát giao dịch MVCC).
- Sử dụng `SERIAL` cho khóa chính tự tăng, `VARCHAR(n)` cho chuỗi có giới hạn độ dài, `TIMESTAMPTZ` cho mốc thời gian có múi giờ, `DATE` cho ngày mượn/hạn trả, `CHECK` cho miền giá trị trạng thái và số lượng.

### 5.2. Bảng chỉ mục (Indexes)

| Tên chỉ mục | Bảng & Cột | Loại | Truy vấn được lợi & lý do tạo |
| :--- | :--- | :--- | :--- |
| `idx_books_category_id` | `books(category_id)` | B-Tree | Tăng tốc lọc sách theo thể loại (`GET /api/v1/books?category_id=...`) và phép `JOIN` ở báo cáo Top sách. |
| `idx_books_title_lower` | `books(LOWER(title))` | Expression B-Tree | Tăng tốc tìm kiếm tên sách không phân biệt hoa/thường (`LOWER(b.title) LIKE LOWER(...)`). |
| `idx_borrow_slips_reader_status` | `borrow_slips(reader_id, status)` | Composite B-Tree | Tối ưu hàm `fn_count_active_borrows(reader_id)` và lọc phiếu mượn theo độc giả/trạng thái. |
| `idx_borrow_slips_borrow_date` | `borrow_slips(borrow_date)` | B-Tree | Tăng tốc lọc khoảng thời gian `from..to` và gom nhóm theo tháng ở báo cáo `monthly-borrows`. |
| `idx_borrow_slips_active_due_date` | `borrow_slips(due_date) WHERE status IN ('borrowing', 'overdue')` | **Partial B-Tree** | Chỉ lập chỉ mục các phiếu chưa trả (dung lượng rất nhỏ), tăng tốc báo cáo độc giả quá hạn (`due_date < CURRENT_DATE`). |
| `idx_borrow_details_book_id` | `borrow_details(book_id)` | B-Tree | Tăng tốc `GROUP BY book_id` ở báo cáo Top sách và kiểm tra khóa ngoại khi xóa sách. |

### 5.3. Từ điển dữ liệu (Data Dictionary)

#### Bảng `users`
| Cột | Kiểu dữ liệu | Ràng buộc | Ý nghĩa |
| :--- | :--- | :--- | :--- |
| `user_id` | `SERIAL` | `PRIMARY KEY` | Mã định danh người dùng |
| `username` | `VARCHAR(50)` | `NOT NULL, UNIQUE` | Tên đăng nhập |
| `password_hash` | `VARCHAR(255)` | `NOT NULL` | Mật khẩu đã băm bằng bcrypt |
| `full_name` | `VARCHAR(120)` | `NOT NULL` | Họ và tên |
| `email` | `VARCHAR(150)` | `NOT NULL, UNIQUE` | Email liên hệ |
| `phone` | `VARCHAR(20)` | `NULL` | Số điện thoại |
| `role` | `VARCHAR(20)` | `NOT NULL, CHECK (role IN ('librarian','reader'))` | Vai trò phân quyền |
| `is_active` | `BOOLEAN` | `NOT NULL, DEFAULT TRUE` | Trạng thái hoạt động tài khoản |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Thời điểm tạo |

#### Bảng `librarians`
| Cột | Kiểu dữ liệu | Ràng buộc | Ý nghĩa |
| :--- | :--- | :--- | :--- |
| `user_id` | `INT` | `PK, FK → users(user_id) ON DELETE CASCADE` | Khóa chính chung với `users` (IS-A) |
| `employee_code` | `VARCHAR(30)` | `NOT NULL, UNIQUE` | Mã nhân viên thủ thư |
| `department` | `VARCHAR(80)` | `NOT NULL, DEFAULT 'Quầy lưu thông'` | Bộ phận công tác |
| `hire_date` | `DATE` | `NOT NULL, DEFAULT CURRENT_DATE` | Ngày vào làm |

#### Bảng `readers`
| Cột | Kiểu dữ liệu | Ràng buộc | Ý nghĩa |
| :--- | :--- | :--- | :--- |
| `user_id` | `INT` | `PK, FK → users(user_id) ON DELETE CASCADE` | Khóa chính chung với `users` (IS-A) |
| `card_number` | `VARCHAR(30)` | `NOT NULL, UNIQUE` | Số thẻ độc giả |
| `date_of_birth` | `DATE` | `NULL` | Ngày sinh |
| `address` | `VARCHAR(255)` | `NULL` | Địa chỉ |
| `max_borrow_limit` | `INT` | `NOT NULL, DEFAULT 5, CHECK (1..20)` | Số cuốn tối đa được giữ cùng lúc |
| `card_status` | `VARCHAR(20)` | `NOT NULL, CHECK ('active','suspended','expired')` | Trạng thái thẻ thư viện |
| `joined_date` | `DATE` | `NOT NULL, DEFAULT CURRENT_DATE` | Ngày cấp thẻ |

#### Bảng `categories` & `authors`
| Bảng | Cột | Kiểu dữ liệu | Ràng buộc | Ý nghĩa |
| :--- | :--- | :--- | :--- | :--- |
| `categories` | `category_id` | `SERIAL` | `PRIMARY KEY` | Mã thể loại |
| `categories` | `name` | `VARCHAR(100)` | `NOT NULL, UNIQUE` | Tên thể loại |
| `categories` | `description` | `TEXT` | `NULL` | Mô tả thể loại |
| `categories` | `created_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Thời điểm tạo |
| `authors` | `author_id` | `SERIAL` | `PRIMARY KEY` | Mã tác giả |
| `authors` | `full_name` | `VARCHAR(150)` | `NOT NULL` | Họ tên tác giả |
| `authors` | `nationality` | `VARCHAR(80)` | `NULL` | Quốc tịch |
| `authors` | `birth_year` | `INT` | `CHECK (1000..2025)` | Năm sinh |

#### Bảng `books` & `book_authors`
| Bảng | Cột | Kiểu dữ liệu | Ràng buộc | Ý nghĩa |
| :--- | :--- | :--- | :--- | :--- |
| `books` | `book_id` | `SERIAL` | `PRIMARY KEY` | Mã đầu sách |
| `books` | `isbn` | `VARCHAR(20)` | `NOT NULL, UNIQUE` | Mã số sách chuẩn quốc tế |
| `books` | `title` | `VARCHAR(255)` | `NOT NULL` | Nhan đề sách |
| `books` | `category_id` | `INT` | `NOT NULL, FK → categories ON DELETE RESTRICT` | Mã thể loại |
| `books` | `publish_year` | `INT` | `CHECK (1800..2100)` | Năm xuất bản |
| `books` | `publisher` | `VARCHAR(150)` | `NULL` | Nhà xuất bản |
| `books` | `total_copies` | `INT` | `NOT NULL, CHECK (>= 0)` | Tổng số bản nhập kho |
| `books` | `available_copies` | `INT` | `NOT NULL, CHECK (0 <= available_copies <= total_copies)` | Số bản hiện còn trên kệ |
| `books` | `shelf_location` | `VARCHAR(50)` | `NULL` | Vị trí kệ sách |
| `books` | `description` | `TEXT` | `NULL` | Tóm tắt nội dung |
| `books` | `created_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Thời điểm nhập |
| `book_authors` | `book_id` | `INT` | `PK, FK → books ON DELETE CASCADE` | Mã sách |
| `book_authors` | `author_id` | `INT` | `PK, FK → authors ON DELETE RESTRICT` | Mã tác giả |

#### Bảng `borrow_slips` & `borrow_details`
| Bảng | Cột | Kiểu dữ liệu | Ràng buộc | Ý nghĩa |
| :--- | :--- | :--- | :--- | :--- |
| `borrow_slips` | `slip_id` | `SERIAL` | `PRIMARY KEY` | Mã phiếu mượn |
| `borrow_slips` | `reader_id` | `INT` | `NOT NULL, FK → readers(user_id) RESTRICT` | Độc giả mượn sách |
| `borrow_slips` | `librarian_id` | `INT` | `NOT NULL, FK → librarians(user_id) RESTRICT` | Thủ thư lập phiếu |
| `borrow_slips` | `borrow_date` | `DATE` | `NOT NULL, DEFAULT CURRENT_DATE` | Ngày mượn |
| `borrow_slips` | `due_date` | `DATE` | `NOT NULL, CHECK (due_date >= borrow_date)` | Hạn trả |
| `borrow_slips` | `status` | `VARCHAR(20)` | `NOT NULL, CHECK ('borrowing','returned','overdue','cancelled')` | Trạng thái phiếu |
| `borrow_slips` | `note` | `TEXT` | `NULL` | Ghi chú |
| `borrow_slips` | `created_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Thời điểm lập |
| `borrow_details` | `slip_id` | `INT` | `PK, FK → borrow_slips ON DELETE CASCADE` | Mã phiếu mượn |
| `borrow_details` | `book_id` | `INT` | `PK, FK → books ON DELETE RESTRICT` | Mã sách mượn |
| `borrow_details` | `quantity` | `INT` | `NOT NULL, DEFAULT 1, CHECK (1..5)` | Số bản mượn của đầu sách |
| `borrow_details` | `returned_at` | `DATE` | `NULL` | Ngày thực tế trả cuốn sách |
| `borrow_details` | `item_status` | `VARCHAR(20)` | `NOT NULL, CHECK ('borrowing','returned','lost')` | Trạng thái từng cuốn |

---

## 6. Lập trình phía CSDL (`database/02_routines.sql`)

### 6.1. Function `fn_count_active_borrows(p_reader_id INT)`
- **Mục đích:** Tính tổng số cuốn sách độc giả đang mượn chưa trả.
- **Tham số:** `p_reader_id INT` (mã độc giả). Trả về `INT`.
- **Lý do đặt ở CSDL:** Được tái sử dụng đồng nhất ở cả Trigger (`trg_check_borrow_limit`), API `GET /api/v1/readers`, và API `GET /api/v1/auth/me`, tránh trùng lặp công thức ở nhiều tầng.
- **Mã nguồn:**
  ```sql
  CREATE OR REPLACE FUNCTION fn_count_active_borrows(p_reader_id INT)
  RETURNS INT
  LANGUAGE plpgsql
  STABLE
  AS $$
  DECLARE
      v_count INT;
  BEGIN
      SELECT COALESCE(SUM(bd.quantity), 0)::INT
      INTO v_count
      FROM borrow_details bd
      JOIN borrow_slips bs ON bs.slip_id = bd.slip_id
      WHERE bs.reader_id = p_reader_id
        AND bs.status IN ('borrowing', 'overdue')
        AND bd.item_status = 'borrowing';

      RETURN v_count;
  END;
  $$;
  ```
- **Ví dụ chạy:**
  ```sql
  SELECT fn_count_active_borrows(3);
  -- Kết quả: 2
  ```

### 6.2. Trigger `trg_check_borrow_limit` (`BEFORE INSERT ON borrow_details`)
- **Mục đích:** Tự động kiểm tra thẻ độc giả đang `active` và tổng số sách đang giữ + số sách sắp mượn không vượt quá `readers.max_borrow_limit`. Nếu vi phạm, ném ngoại lệ `ERRCODE = 'P0001'` làm hủy toàn bộ giao dịch.
- **Tham số:** Không nhận tham số trực tiếp; đọc bản ghi sắp chèn qua biến `NEW` (`NEW.slip_id`, `NEW.quantity`, `NEW.item_status`).
- **Lý do đặt ở CSDL:** Ràng buộc nghiệp vụ cốt lõi phải luôn đúng dù dữ liệu được thêm từ Backend API, công cụ quản trị hay script SQL trực tiếp.
- **Mã nguồn:**
  ```sql
  CREATE OR REPLACE FUNCTION fn_trg_check_borrow_limit()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  AS $$
  DECLARE
      v_reader_id   INT;
      v_slip_status VARCHAR(20);
      v_card_status VARCHAR(20);
      v_max_limit   INT;
      v_current     INT;
  BEGIN
      IF NEW.item_status <> 'borrowing' THEN
          RETURN NEW;
      END IF;

      SELECT reader_id, status INTO v_reader_id, v_slip_status
      FROM borrow_slips WHERE slip_id = NEW.slip_id;

      IF v_slip_status NOT IN ('borrowing', 'overdue') THEN
          RETURN NEW;
      END IF;

      SELECT card_status, max_borrow_limit INTO v_card_status, v_max_limit
      FROM readers WHERE user_id = v_reader_id;

      IF v_card_status <> 'active' THEN
          RAISE EXCEPTION 'Thẻ độc giả hiện không hoạt động (trạng thái: %)', v_card_status
              USING ERRCODE = 'P0001';
      END IF;

      v_current := fn_count_active_borrows(v_reader_id);
      IF (v_current + NEW.quantity) > v_max_limit THEN
          RAISE EXCEPTION 'Độc giả vượt giới hạn mượn sách (đang giữ: %, mượn thêm: %, tối đa: %)',
              v_current, NEW.quantity, v_max_limit
              USING ERRCODE = 'P0001';
      END IF;

      RETURN NEW;
  END;
  $$;

  CREATE TRIGGER trg_check_borrow_limit
  BEFORE INSERT ON borrow_details
  FOR EACH ROW
  EXECUTE FUNCTION fn_trg_check_borrow_limit();
  ```
- **Ví dụ chạy (khi độc giả đã mượn 2 cuốn, cố mượn thêm 4 cuốn vượt hạn mức 5):**
  ```sql
  CALL sp_create_borrow_slip(3, 1, ARRAY[8, 10, 11, 12], 14, 'Test vượt hạn mức', NULL);
  -- ERROR: Độc giả vượt giới hạn mượn sách (đang giữ: 5, mượn thêm: 1, tối đa: 5)
  ```

### 6.3. Stored Procedure `sp_create_borrow_slip`
- **Mục đích:** Thực thi quy trình giao dịch mượn sách nguyên tử: kiểm tra đầu vào, khóa dòng sách theo thứ tự `book_id ASC` bằng `SELECT ... FOR UPDATE` (chống race condition và deadlock), kiểm tra `available_copies >= 1`, chèn `borrow_slips` + `borrow_details` (kích hoạt Trigger) và giảm `available_copies`.
- **Tham số:** `(p_reader_id INT, p_librarian_id INT, p_book_ids INT[], p_due_days INT DEFAULT 14, p_note TEXT DEFAULT NULL, INOUT p_slip_id INT DEFAULT NULL)`.
- **Lý do đặt ở CSDL:** Gom toàn bộ chuỗi kiểm tra + khóa dòng + trừ kho vào một lần gọi duy nhất tới PostgreSQL, giảm round-trip mạng và đảm bảo tính ACID (nếu cuốn thứ 2 hết hàng, cuốn thứ 1 tự rollback).
- **Mã nguồn:**
  ```sql
  CREATE OR REPLACE PROCEDURE sp_create_borrow_slip(
      p_reader_id    INT,
      p_librarian_id INT,
      p_book_ids     INT[],
      p_due_days     INT  DEFAULT 14,
      p_note         TEXT DEFAULT NULL,
      INOUT p_slip_id INT DEFAULT NULL
  )
  LANGUAGE plpgsql
  AS $$
  DECLARE
      v_card_status VARCHAR(20);
      v_book_id     INT;
      v_title       VARCHAR(255);
      v_available   INT;
      v_total_input INT;
      v_unique_cnt  INT;
  BEGIN
      v_total_input := COALESCE(array_length(p_book_ids, 1), 0);
      IF v_total_input = 0 THEN
          RAISE EXCEPTION 'Danh sách sách mượn không được để trống' USING ERRCODE = 'P0002';
      END IF;

      SELECT COUNT(DISTINCT x) INTO v_unique_cnt FROM unnest(p_book_ids) AS x;
      IF v_unique_cnt <> v_total_input THEN
          RAISE EXCEPTION 'Danh sách sách mượn có mã sách bị trùng lặp' USING ERRCODE = 'P0002';
      END IF;

      IF p_due_days IS NULL OR p_due_days < 1 OR p_due_days > 60 THEN
          RAISE EXCEPTION 'Số ngày mượn phải nằm trong khoảng từ 1 đến 60 ngày' USING ERRCODE = 'P0002';
      END IF;

      SELECT r.card_status INTO v_card_status
      FROM readers r JOIN users u ON u.user_id = r.user_id
      WHERE r.user_id = p_reader_id AND u.is_active = TRUE;
      IF NOT FOUND THEN
          RAISE EXCEPTION 'Không tìm thấy độc giả có mã %', p_reader_id USING ERRCODE = 'P0003';
      END IF;
      IF v_card_status <> 'active' THEN
          RAISE EXCEPTION 'Thẻ độc giả đang ở trạng thái %, không thể lập phiếu mượn', v_card_status USING ERRCODE = 'P0001';
      END IF;

      IF NOT EXISTS (
          SELECT 1 FROM librarians l JOIN users u ON u.user_id = l.user_id
          WHERE l.user_id = p_librarian_id AND u.is_active = TRUE
      ) THEN
          RAISE EXCEPTION 'Không tìm thấy thủ thư có mã %', p_librarian_id USING ERRCODE = 'P0003';
      END IF;

      INSERT INTO borrow_slips (reader_id, librarian_id, borrow_date, due_date, status, note)
      VALUES (p_reader_id, p_librarian_id, CURRENT_DATE, CURRENT_DATE + p_due_days, 'borrowing', p_note)
      RETURNING slip_id INTO p_slip_id;

      FOR v_book_id IN SELECT DISTINCT x FROM unnest(p_book_ids) AS x ORDER BY x ASC LOOP
          SELECT title, available_copies INTO v_title, v_available
          FROM books WHERE book_id = v_book_id FOR UPDATE;
          IF NOT FOUND THEN
              RAISE EXCEPTION 'Không tìm thấy sách có mã %', v_book_id USING ERRCODE = 'P0003';
          END IF;
          IF v_available < 1 THEN
              RAISE EXCEPTION 'Sách "%" (mã %) hiện đã hết bản có sẵn', v_title, v_book_id USING ERRCODE = 'P0001';
          END IF;

          INSERT INTO borrow_details (slip_id, book_id, quantity, item_status)
          VALUES (p_slip_id, v_book_id, 1, 'borrowing');

          UPDATE books SET available_copies = available_copies - 1 WHERE book_id = v_book_id;
      END LOOP;
  END;
  $$;
  ```
- **Ví dụ chạy:**
  ```sql
  CALL sp_create_borrow_slip(3, 1, ARRAY[5, 7], 14, 'Mượn đọc cuối tuần', NULL);
  -- Trả về p_slip_id = 10; available_copies của sách 5 và 7 giảm 1.
  ```

### 6.4. Stored Procedure `sp_return_borrow_slip`
- **Mục đích:** Xử lý trả toàn bộ sách (`p_book_id IS NULL`) hoặc trả lẻ từng cuốn trong một phiếu mượn, tự động cộng lại `available_copies` và cập nhật `borrow_slips.status = 'returned'` ngay khi không còn cuốn nào đang mượn.
- **Tham số:** `(p_slip_id INT, p_book_id INT DEFAULT NULL)`.
- **Lý do đặt ở CSDL:** Đảm bảo cập nhật đồng thời 3 bảng (`borrow_details`, `books`, `borrow_slips`) nhất quán và không bị hoàn kho hai lần nhờ khóa dòng `FOR UPDATE`.
- **Mã nguồn:**
  ```sql
  CREATE OR REPLACE PROCEDURE sp_return_borrow_slip(
      p_slip_id INT,
      p_book_id INT DEFAULT NULL
  )
  LANGUAGE plpgsql
  AS $$
  DECLARE
      v_slip_status VARCHAR(20);
      v_detail      RECORD;
      v_updated     INT := 0;
      v_remaining   INT;
  BEGIN
      SELECT status INTO v_slip_status FROM borrow_slips WHERE slip_id = p_slip_id FOR UPDATE;
      IF NOT FOUND THEN
          RAISE EXCEPTION 'Không tìm thấy phiếu mượn có mã %', p_slip_id USING ERRCODE = 'P0003';
      END IF;
      IF v_slip_status IN ('returned', 'cancelled') THEN
          RAISE EXCEPTION 'Phiếu mượn % đã ở trạng thái %, không thể trả thêm', p_slip_id, v_slip_status USING ERRCODE = 'P0001';
      END IF;

      IF p_book_id IS NOT NULL THEN
          SELECT book_id, quantity, item_status INTO v_detail
          FROM borrow_details WHERE slip_id = p_slip_id AND book_id = p_book_id FOR UPDATE;
          IF NOT FOUND THEN
              RAISE EXCEPTION 'Sách mã % không thuộc phiếu mượn %', p_book_id, p_slip_id USING ERRCODE = 'P0003';
          END IF;
          IF v_detail.item_status <> 'borrowing' THEN
              RAISE EXCEPTION 'Sách mã % trong phiếu % đã được xử lý', p_book_id, p_slip_id USING ERRCODE = 'P0001';
          END IF;

          UPDATE borrow_details SET item_status = 'returned', returned_at = CURRENT_DATE
          WHERE slip_id = p_slip_id AND book_id = p_book_id;
          UPDATE books SET available_copies = LEAST(total_copies, available_copies + v_detail.quantity)
          WHERE book_id = p_book_id;
          v_updated := 1;
      ELSE
          FOR v_detail IN
              SELECT book_id, quantity FROM borrow_details
              WHERE slip_id = p_slip_id AND item_status = 'borrowing'
              ORDER BY book_id ASC FOR UPDATE
          LOOP
              UPDATE borrow_details SET item_status = 'returned', returned_at = CURRENT_DATE
              WHERE slip_id = p_slip_id AND book_id = v_detail.book_id;
              UPDATE books SET available_copies = LEAST(total_copies, available_copies + v_detail.quantity)
              WHERE book_id = v_detail.book_id;
              v_updated := v_updated + 1;
          END LOOP;
          IF v_updated = 0 THEN
              RAISE EXCEPTION 'Phiếu mượn % không còn cuốn sách nào đang mượn', p_slip_id USING ERRCODE = 'P0001';
          END IF;
      END IF;

      SELECT COUNT(*) INTO v_remaining FROM borrow_details
      WHERE slip_id = p_slip_id AND item_status = 'borrowing';
      IF v_remaining = 0 THEN
          UPDATE borrow_slips SET status = 'returned' WHERE slip_id = p_slip_id;
      END IF;
  END;
  $$;
  ```
- **Ví dụ chạy:**
  ```sql
  CALL sp_return_borrow_slip(10, NULL);
  -- Trạng thái phiếu 10 chuyển sang 'returned', tồn kho sách 5 và 7 tăng lại 1.
  ```

---

## 7. Thiết kế Backend và API

### 7.1. Kiến trúc hệ thống & công nghệ

```mermaid
flowchart LR
    FE["Frontend (HTML/CSS/JS)\nfetch() + Bearer JWT"]
    SW["Swagger UI (/api-docs)"]
    API["Express REST API\n(Auth / RBAC / Validation / Error Mapper)"]
    PG[("PostgreSQL\n9 Bảng 3NF + 6 Index\n2 Procedures + 1 Function + 1 Trigger")]

    FE -->|HTTP/JSON| API
    SW -->|HTTP/JSON| API
    API -->|pg Pool + Parameterized SQL| PG
```

- **Công nghệ Backend:** Node.js + Express 4, thư viện `pg` (viết SQL thuần có tham số hóa, không dùng ORM để kiểm soát chặt truy vấn), `bcryptjs` (băm mật khẩu), `jsonwebtoken` (JWT), `swagger-ui-express` (tài liệu OpenAPI 3.0).

### 7.2. Bảng danh sách toàn bộ 27 API chính

| STT | Nhóm | Phương thức | Đường dẫn | Mô tả | Vai trò được phép | Mã trạng thái |
| :-: | :--- | :---: | :--- | :--- | :--- | :--- |
| 1 | Auth | `POST` | `/api/v1/auth/login` | Đăng nhập, cấp JWT | Công khai | `200, 400, 401, 403` |
| 2 | Auth | `POST` | `/api/v1/auth/logout` | Đăng xuất, thu hồi token | `librarian`, `reader` | `200, 401` |
| 3 | Auth | `GET` | `/api/v1/auth/me` | Xem hồ sơ người dùng hiện tại | `librarian`, `reader` | `200, 401, 404` |
| 4 | Auth | `PUT` | `/api/v1/auth/password` | Đổi mật khẩu cá nhân | `librarian`, `reader` | `200, 400, 401` |
| 5 | Categories | `GET` | `/api/v1/categories` | Danh sách thể loại (tìm, sắp xếp, phân trang) | `librarian`, `reader` | `200, 400, 401` |
| 6 | Categories | `GET` | `/api/v1/categories/:id` | Chi tiết thể loại kèm số sách | `librarian`, `reader` | `200, 400, 401, 404` |
| 7 | Categories | `POST` | `/api/v1/categories` | Thêm thể loại mới | `librarian` | `201, 400, 401, 403, 409` |
| 8 | Categories | `PUT` | `/api/v1/categories/:id` | Cập nhật thể loại | `librarian` | `200, 400, 401, 403, 404, 409` |
| 9 | Categories | `DELETE` | `/api/v1/categories/:id` | Xóa thể loại (chặn nếu còn sách) | `librarian` | `204, 400, 401, 403, 404, 409` |
| 10 | Books | `GET` | `/api/v1/books` | Danh sách sách (tìm, lọc thể loại/năm/còn sách, sắp xếp, phân trang) | `librarian`, `reader` | `200, 400, 401` |
| 11 | Books | `GET` | `/api/v1/books/:id` | Chi tiết sách kèm danh sách tác giả | `librarian`, `reader` | `200, 400, 401, 404` |
| 12 | Books | `POST` | `/api/v1/books` | Thêm sách mới + liên kết N–N tác giả | `librarian` | `201, 400, 401, 403, 404, 409` |
| 13 | Books | `PUT` | `/api/v1/books/:id` | Cập nhật sách và tác giả | `librarian` | `200, 400, 401, 403, 404, 409` |
| 14 | Books | `DELETE` | `/api/v1/books/:id` | Xóa sách (chặn nếu có lịch sử mượn) | `librarian` | `204, 400, 401, 403, 404, 409` |
| 15 | Readers | `GET` | `/api/v1/readers` | Danh sách độc giả (tìm, lọc trạng thái thẻ, phân trang) | `librarian` | `200, 400, 401, 403` |
| 16 | Readers | `GET` | `/api/v1/readers/:id` | Chi tiết độc giả (reader chỉ xem của mình) | `librarian`, `reader` (chính chủ) | `200, 400, 401, 403, 404` |
| 17 | Readers | `POST` | `/api/v1/readers` | Tạo độc giả (`users` + `readers` trong transaction) | `librarian` | `201, 400, 401, 403, 409` |
| 18 | Readers | `PUT` | `/api/v1/readers/:id` | Cập nhật hồ sơ & trạng thái thẻ | `librarian` | `200, 400, 401, 403, 404, 409` |
| 19 | Readers | `DELETE` | `/api/v1/readers/:id` | Xóa độc giả (chặn nếu có phiếu mượn) | `librarian` | `204, 400, 401, 403, 404, 409` |
| 20 | Borrows | `GET` | `/api/v1/borrows` | Danh sách phiếu mượn (lọc trạng thái/ngày/độc giả; reader chỉ thấy phiếu mình) | `librarian`, `reader` | `200, 400, 401` |
| 21 | Borrows | `GET` | `/api/v1/borrows/:id` | Chi tiết phiếu mượn & sách trong phiếu | `librarian`, `reader` (chính chủ) | `200, 400, 401, 403, 404` |
| 22 | Borrows | `POST` | `/api/v1/borrows` | Lập phiếu mượn (`CALL sp_create_borrow_slip`) | `librarian` | `201, 400, 401, 403, 404, 422` |
| 23 | Borrows | `PUT` | `/api/v1/borrows/:id` | Trả sách (`CALL sp_return_borrow_slip`) hoặc gia hạn | `librarian` | `200, 400, 401, 403, 404, 422` |
| 24 | Borrows | `DELETE` | `/api/v1/borrows/:id` | Xóa phiếu và tự hoàn kho sách chưa trả | `librarian` | `204, 400, 401, 403, 404` |
| 25 | Reports | `GET` | `/api/v1/reports/top-books` | Top sách mượn nhiều nhất (`JOIN` + `GROUP BY`, lọc ngày/thể loại) | `librarian` | `200, 400, 401, 403` |
| 26 | Reports | `GET` | `/api/v1/reports/monthly-borrows` | Lượt mượn theo tháng (`JOIN` + `GROUP BY`, lọc ngày/thể loại) | `librarian` | `200, 400, 401, 403` |
| 27 | Reports | `GET` | `/api/v1/reports/overdue-readers` | Độc giả quá hạn (`JOIN` + `GROUP BY`, lọc ngày & số ngày trễ) | `librarian` | `200, 400, 401, 403` |

*(Ngoài ra hệ thống có 2 endpoint phụ trợ `GET/POST /api/v1/authors` phục vụ danh sách chọn tác giả trên form thêm sách).*

### 7.3. Cơ chế xác thực, phân quyền và chống SQL Injection
- **Xác thực:** Người dùng đăng nhập nhận JWT ký bằng `JWT_SECRET` (hạn 8 giờ), gửi kèm trong header `Authorization: Bearer <token>`. Khi gọi `/api/v1/auth/logout`, token được đưa vào danh sách thu hồi (`revokedTokens`) và bị từ chối ngay ở các lần gọi sau (`401`).
- **Phân quyền (RBAC):** Middleware `requireRole('librarian')` bảo vệ toàn bộ endpoint quản trị và báo cáo (`403` nếu độc giả truy cập). Với `GET /api/v1/readers/:id` và `GET /api/v1/borrows`, hệ thống đối chiếu `req.user.user_id` để độc giả chỉ truy cập dữ liệu của chính mình.
- **Chống SQL Injection:**
  1. **100% câu truy vấn SQL dùng tham số hóa (`$1, $2, ...`)** của thư viện `pg`, tuyệt đối không nối chuỗi input người dùng vào SQL.
  2. Các mệnh đề không thể tham số hóa như `ORDER BY <cột> <hướng>` đều được đối chiếu qua **danh sách trắng (whitelist)** cố định trong `src/utils/pagination.js`.
  3. Mọi tham số ID đều qua hàm `parsePositiveInt` kiểm tra regex `/^\d+$/` trước khi chạm tới CSDL.

---

## 8. Frontend (`frontend/`)

### 8.1. Danh sách màn hình & bảng ánh xạ Endpoint

| STT | Màn hình | Chức năng chính | Endpoint đã gọi |
| :-: | :--- | :--- | :--- |
| 1 | **Đăng nhập** | Nhập username/password, điền nhanh tài khoản demo, báo lỗi `401/400` rõ ràng | `POST /api/v1/auth/login`, `GET /api/v1/auth/me` |
| 2 | **Quản lý Sách** | Bảng danh sách, tìm kiếm, lọc thể loại/còn sách, sắp xếp, phân trang, modal thêm/sửa kèm chọn nhiều tác giả, xóa | `GET/POST/PUT/DELETE /api/v1/books`, `GET /api/v1/categories`, `GET /api/v1/authors` |
| 3 | **Quản lý Thể loại** | Danh sách thể loại kèm số đầu sách, tìm kiếm, phân trang, thêm/sửa/xóa | `GET/POST/PUT/DELETE /api/v1/categories` |
| 4 | **Mượn / Trả sách** | Danh sách phiếu mượn (lọc trạng thái/tìm kiếm), modal lập phiếu mượn nhiều sách, nút Trả toàn bộ, xóa phiếu | `GET/POST/PUT/DELETE /api/v1/borrows`, `GET /api/v1/readers`, `GET /api/v1/books` |
| 5 | **Quản lý Độc giả** | Danh sách độc giả + số sách đang giữ, lọc trạng thái thẻ, thêm/sửa/xóa | `GET/POST/PUT/DELETE /api/v1/readers` |
| 6 | **Báo cáo thống kê** | Bộ lọc khoảng ngày & thể loại, hiển thị 3 bảng thống kê Top sách, Lượt mượn theo tháng, Độc giả quá hạn | `GET /api/v1/reports/top-books`, `GET /api/v1/reports/monthly-borrows`, `GET /api/v1/reports/overdue-readers` |
| 7 | **Tài khoản** | Xem thông tin hồ sơ Thủ thư/Độc giả, đổi mật khẩu, đăng xuất | `GET /api/v1/auth/me`, `PUT /api/v1/auth/password`, `POST /api/v1/auth/logout` |

### 8.2. Ảnh chụp màn hình thực tế

#### 1. Màn hình Đăng nhập (hỗ trợ điền nhanh tài khoản demo)
![Màn hình Đăng nhập](screenshots/01_login.png)

#### 2. Màn hình Danh mục Sách — Chế độ Bảng (Tìm kiếm, lọc tức thì, phân trang)
![Danh mục Sách dạng bảng](screenshots/02_books_table.png)

#### 3. Màn hình Danh mục Sách — Chế độ Lưới thẻ sách (Editorial Grid)
![Danh mục Sách dạng lưới](screenshots/03_books_grid.png)

#### 4. Màn hình Quản lý Mượn / Trả sách (Thủ thư)
![Quản lý Mượn / Trả sách](screenshots/04_borrows.png)

#### 5. Màn hình Báo cáo thống kê (JOIN + GROUP BY kèm biểu đồ)
![Báo cáo thống kê](screenshots/05_reports.png)

#### 6. Giao diện phân quyền Độc giả (ẩn chức năng quản trị, chỉ hiển thị phiếu mượn cá nhân)
![Giao diện phân quyền Độc giả](screenshots/06_reader_role.png)

#### 7. Tài liệu Swagger UI (`/api-docs`)
![Swagger UI](screenshots/07_swagger.png)

---

## 9. Kiểm thử API (`backend/tests/api.test.js`)

Bộ kiểm thử tự động viết bằng `node:test` + `supertest`, gồm **56 ca kiểm thử** phủ đủ tối thiểu **2 ca (1 thành công + 1 lỗi)** cho toàn bộ **27 endpoint chính**:

| Mã TC | Endpoint | Dữ liệu vào / Kịch bản | Kết quả mong đợi | Kết quả thực tế | Đạt |
| :--- | :--- | :--- | :--- | :--- | :-: |
| TC01 | `POST /api/v1/auth/login` | `librarian2` / `lib123` | `200`, trả JWT & hồ sơ `librarian` | Đúng kỳ vọng | Đạt |
| TC02 | `POST /api/v1/auth/login` | `librarian1` / `wrongpassword` | `401`, báo sai mật khẩu | Đúng kỳ vọng | Đạt |
| TC03 | `POST /api/v1/auth/login` | Thiếu mật khẩu & payload `' OR '1'='1` | `400` / `401` (chặn SQLi) | Đúng kỳ vọng | Đạt |
| TC04 | `GET /api/v1/auth/me` | Token hợp lệ của `reader1` | `200`, `active_borrows = 2` | Đúng kỳ vọng | Đạt |
| TC05 | `GET /api/v1/auth/me` | Không gửi header `Authorization` | `401` | Đúng kỳ vọng | Đạt |
| TC06 | `PUT /api/v1/auth/password` | Đổi mật khẩu `reader2` rồi đổi lại | `200`, đăng nhập được bằng mật khẩu mới | Đúng kỳ vọng | Đạt |
| TC07 | `PUT /api/v1/auth/password` | Sai mật khẩu cũ / mật khẩu mới `< 6` ký tự | `401` / `400` | Đúng kỳ vọng | Đạt |
| TC08 | `POST /api/v1/auth/logout` | Token hợp lệ → đăng xuất → gọi `/me` lại | `200`, lần gọi sau `401` | Đúng kỳ vọng | Đạt |
| TC09 | `POST /api/v1/auth/logout` | Không kèm token | `401` | Đúng kỳ vọng | Đạt |
| TC10 | `GET /api/v1/categories` | `?q=Tâm&sortBy=name&page=1&limit=5` | `200`, trả dữ liệu + `pagination` | Đúng kỳ vọng | Đạt |
| TC11 | `GET /api/v1/categories` | `?sortBy=drop_table` | `400`, chặn cột ngoài whitelist | Đúng kỳ vọng | Đạt |
| TC12 | `GET /api/v1/categories/:id` | `id = 1` | `200`, chi tiết thể loại 1 | Đúng kỳ vọng | Đạt |
| TC13 | `GET /api/v1/categories/:id` | `id = 99999` và `id = abc` | `404` và `400` | Đúng kỳ vọng | Đạt |
| TC14 | `POST /api/v1/categories` | Thủ thư tạo "Lịch sử & Địa lý" | `201`, trả bản ghi mới | Đúng kỳ vọng | Đạt |
| TC15 | `POST /api/v1/categories` | Tạo trùng tên / Độc giả gọi API | `409` / `403` | Đúng kỳ vọng | Đạt |
| TC16 | `PUT /api/v1/categories/:id` | Thủ thư đổi tên thành "Lịch sử Việt Nam" | `200` | Đúng kỳ vọng | Đạt |
| TC17 | `PUT /api/v1/categories/:id` | `id = 99999` / `name = ""` | `404` / `400` | Đúng kỳ vọng | Đạt |
| TC18 | `DELETE /api/v1/categories/:id` | Xóa thể loại chưa có sách | `204` | Đúng kỳ vọng | Đạt |
| TC19 | `DELETE /api/v1/categories/:id` | Xóa thể loại `id = 1` đang chứa sách | `409` (vi phạm FK) | Đúng kỳ vọng | Đạt |
| TC20 | `GET /api/v1/books` | `?q=Death&category_id=1&available_only=true` | `200`, khớp lọc & kèm `authors` | Đúng kỳ vọng | Đạt |
| TC21 | `GET /api/v1/books` | `?publish_year=1500` | `400` | Đúng kỳ vọng | Đạt |
| TC22 | `GET /api/v1/books/:id` | `id = 1` | `200`, trả 2 tác giả | Đúng kỳ vọng | Đạt |
| TC23 | `GET /api/v1/books/:id` | `id = 99999` | `404` | Đúng kỳ vọng | Đạt |
| TC24 | `POST /api/v1/books` | Thủ thư thêm sách mới + `author_ids: [1, 3]` | `201`, liên kết 2 tác giả | Đúng kỳ vọng | Đạt |
| TC25 | `POST /api/v1/books` | Trùng ISBN / Độc giả gọi API | `409` / `403` | Đúng kỳ vọng | Đạt |
| TC26 | `PUT /api/v1/books/:id` | Cập nhật tiêu đề, số bản, danh sách tác giả | `200` | Đúng kỳ vọng | Đạt |
| TC27 | `PUT /api/v1/books/:id` | `available_copies (5) > total_copies (2)` | `400` | Đúng kỳ vọng | Đạt |
| TC28 | `DELETE /api/v1/books/:id` | Xóa sách mới tạo chưa có phiếu mượn | `204` | Đúng kỳ vọng | Đạt |
| TC29 | `DELETE /api/v1/books/:id` | Xóa sách `id = 1` đang có lịch sử mượn | `409` | Đúng kỳ vọng | Đạt |
| TC30 | `GET /api/v1/readers` | Thủ thư lọc `card_status=active`, sort `active_borrows` | `200`, có `active_borrows` | Đúng kỳ vọng | Đạt |
| TC31 | `GET /api/v1/readers` | Độc giả gọi danh sách độc giả | `403` | Đúng kỳ vọng | Đạt |
| TC32 | `GET /api/v1/readers/:id` | Thủ thư xem `id=4`; `reader1` xem chính mình (`id=3`) | `200` | Đúng kỳ vọng | Đạt |
| TC33 | `GET /api/v1/readers/:id` | `reader1` xem `id=4` / Thủ thư xem `id=99999` | `403` / `404` | Đúng kỳ vọng | Đạt |
| TC34 | `POST /api/v1/readers` | Thủ thư tạo độc giả mới (`users` + `readers`) | `201` | Đúng kỳ vọng | Đạt |
| TC35 | `POST /api/v1/readers` | Trùng `card_number` / Email sai định dạng | `409` / `400` | Đúng kỳ vọng | Đạt |
| TC36 | `PUT /api/v1/readers/:id` | Cập nhật `max_borrow_limit = 6` | `200` | Đúng kỳ vọng | Đạt |
| TC37 | `PUT /api/v1/readers/:id` | `id = 99999` | `404` | Đúng kỳ vọng | Đạt |
| TC38 | `DELETE /api/v1/readers/:id` | Xóa độc giả mới tạo chưa mượn sách | `204` | Đúng kỳ vọng | Đạt |
| TC39 | `DELETE /api/v1/readers/:id` | Xóa độc giả `id = 3` đã có phiếu mượn | `409` | Đúng kỳ vọng | Đạt |
| TC40 | `GET /api/v1/borrows` | Thủ thư xem toàn bộ; `reader1` chỉ thấy phiếu `reader_id=3` | `200` | Đúng kỳ vọng | Đạt |
| TC41 | `GET /api/v1/borrows` | `?status=invalid_status` | `400` | Đúng kỳ vọng | Đạt |
| TC42 | `GET /api/v1/borrows/:id` | `reader1` xem phiếu `id = 7` của chính mình | `200`, kèm `items` | Đúng kỳ vọng | Đạt |
| TC43 | `GET /api/v1/borrows/:id` | `reader1` xem phiếu `id = 5` của người khác / `id = 99999` | `403` / `404` | Đúng kỳ vọng | Đạt |
| TC44 | `POST /api/v1/borrows` | Lập phiếu mượn sách `[5, 7]` cho độc giả 7 | `201`, tồn kho sách 5 & 7 giảm 1 | Đúng kỳ vọng | Đạt |
| TC45 | `POST /api/v1/borrows` | Mượn `[10, 15]` (sách 15 hết hàng) | `422` (`BUSINESS_RULE`), sách 10 **không** bị trừ kho (Rollback) | Đúng kỳ vọng | Đạt |
| TC46 | `POST /api/v1/borrows` | Mượn vượt 5 cuốn (Trigger) / Thẻ `suspended` (id 8) | `422` / `422` (`BUSINESS_RULE`) | Đúng kỳ vọng | Đạt |
| TC47 | `PUT /api/v1/borrows/:id` | `{ action: "return" }` cho phiếu vừa tạo | `200`, `status = returned`, tồn kho tăng 1 | Đúng kỳ vọng | Đạt |
| TC48 | `PUT /api/v1/borrows/:id` | Trả lại phiếu đã trả / Body rỗng `{}` | `422` / `400` | Đúng kỳ vọng | Đạt |
| TC49 | `DELETE /api/v1/borrows/:id` | Xóa phiếu đang mượn sách 12 | `204`, tồn kho sách 12 được hoàn lại | Đúng kỳ vọng | Đạt |
| TC50 | `DELETE /api/v1/borrows/:id` | `id = 99999` / Độc giả gọi xóa | `404` / `403` | Đúng kỳ vọng | Đạt |
| TC51 | `GET /api/v1/reports/top-books` | `?category_id=1&limit=5` (Thủ thư) | `200`, sắp xếp giảm dần theo `total_borrowed` | Đúng kỳ vọng | Đạt |
| TC52 | `GET /api/v1/reports/top-books` | `?from=2026-99-99` / Độc giả truy cập | `400` / `403` | Đúng kỳ vọng | Đạt |
| TC53 | `GET /api/v1/reports/monthly-borrows` | Thủ thư thống kê theo tháng | `200`, gom nhóm `YYYY-MM` | Đúng kỳ vọng | Đạt |
| TC54 | `GET /api/v1/reports/monthly-borrows` | `from > to` / Độc giả truy cập | `400` / `403` | Đúng kỳ vọng | Đạt |
| TC55 | `GET /api/v1/reports/overdue-readers` | `?min_overdue_days=1` (Thủ thư) | `200`, trả danh sách độc giả trễ hạn | Đúng kỳ vọng | Đạt |
| TC56 | `GET /api/v1/reports/overdue-readers` | `?min_overdue_days=-5` / Độc giả truy cập | `400` / `403` | Đúng kỳ vọng | Đạt |

---

## 10. Cài đặt và chạy

Xem chi tiết tại [README.md](../README.md). Tóm tắt thứ tự chạy:
1. Tạo `backend/.env` từ `backend/.env.example`, điền thông tin PostgreSQL (`DB_USER`, `DB_PASSWORD`, `DB_NAME=library_db`).
2. Chạy `cd backend && npm.cmd install`.
3. Chạy khởi tạo CSDL theo đúng thứ tự: `01_schema.sql` → `02_routines.sql` → `03_seed.sql` (hoặc chạy 1 lệnh `npm.cmd run db:init`).
4. Khởi động server: `npm.cmd start` → mở `http://localhost:3000` (Frontend) và `http://localhost:3000/api-docs` (Swagger).
5. Chạy kiểm thử: `npm.cmd test`.

### Tài khoản demo
- **Thủ thư:** `librarian1` / `admin123` và `librarian2` / `lib123`
- **Độc giả:** `reader1` / `reader123` (hoạt động), `reader2` / `reader123` (đang quá hạn), `reader6` / `reader123` (thẻ tạm khóa)

---

## 11. Phân công và đóng góp thành viên

| STT | MSSV | Họ và tên | Phần việc đảm nhận | Bảng / Thủ tục / Endpoint phụ trách | Tỷ lệ đóng góp |
| :-: | :--- | :--- | :--- | :--- | :-: |
| 1 | `2403700322` | **Nguyễn Tiến Bình** | Thiết kế ER/EER, chuẩn hóa 3NF, chỉ mục, viết toàn bộ script CSDL (`01_schema`, `02_routines`, `03_seed`) | 9 bảng, 6 index, 2 Procedure (`sp_create_borrow_slip`, `sp_return_borrow_slip`), 1 Function, 1 Trigger | **20%** |
| 2 | `2403700206` | **Lương Tiểu Long** | Xây dựng cấu trúc Express, xác thực JWT, phân quyền RBAC, CRUD Thể loại & Sách | 14 endpoints: 4 Auth + 5 Categories + 5 Books (+ Authors) | **20%** |
| 3 | `2403700336` | **Nguyễn Đức Thành Tài** | Xây dựng CRUD Độc giả (IS-A `users`/`readers`), CRUD Phiếu mượn/trả tích hợp Transaction & xử lý mã lỗi PG | 10 endpoints: 5 Readers + 5 Borrows + `errorHandler` | **20%** |
| 4 | `2403700213` | **Trần Quang Khải** | Xây dựng 3 API Báo cáo thống kê (`JOIN`, `GROUP BY`), tài liệu Swagger OpenAPI & bộ 56 ca kiểm thử tự động | 3 endpoints Reports + `swagger.js` + `api.test.js` (56 TCs) | **20%** |
| 5 | `2403700169` | **Phạm Tuấn Khanh** | Xây dựng toàn bộ giao diện Frontend (`index.html`, `styles.css`, `app.js`), kiểm thử tích hợp UI–API & tổng hợp báo cáo | 7 màn hình Frontend + `README.md` + `docs/BAO_CAO_DO_AN.md` | **20%** |
| | | **Tổng cộng** | | **9 bảng, 4 routines, 27 API chính, 56 TCs, 7 màn hình** | **100%** |

---

## 12. Kết luận

### 12.1. Kết quả đạt được
- Hoàn thiện hệ thống Quản lý Thư viện chạy trọn vẹn trên **PostgreSQL**, đạt đầy đủ tiêu chí của nhóm 5 sinh viên: 9 bảng chuẩn 3NF (có IS-A và 2 quan hệ N–N), 6 chỉ mục tối ưu, 2 stored procedure + 1 function + 1 trigger đảm bảo giao dịch mượn/trả nguyên tử, 27 REST API chuẩn mã trạng thái & phân quyền 2 vai trò, Swagger UI, 56 ca kiểm thử tự động và giao diện web trực quan.

### 12.2. Hạn chế và hướng phát triển
- **Hạn chế:** Danh sách token thu hồi khi đăng xuất hiện lưu trong bộ nhớ RAM (sẽ reset khi khởi động lại server); chưa có chức năng tính tiền phạt trễ hạn hoặc gửi email nhắc hạn tự động.
- **Hướng phát triển:** Chuyển token blacklist sang bảng PostgreSQL hoặc Redis; bổ sung đặt giữ chỗ sách trước (reservation) và xuất báo cáo CSV/PDF.

### 12.3. Tài liệu tham khảo
1. PostgreSQL Documentation — PL/pgSQL, Transactions & Explicit Locking: https://www.postgresql.org/docs/current/
2. Express.js Guide & `node-postgres` (`pg`) Parameterized Queries: https://node-postgres.com/
3. Elmasri & Navathe, *Fundamentals of Database Systems* (EER Modeling & 3NF Normalization).

### 12.4. Khai báo công cụ hỗ trợ (bao gồm AI)
- Nhóm sử dụng trợ lý AI (**Google Antigravity**) trong quá trình lên khung thiết kế CSDL, sinh mã nguồn mẫu Backend/Frontend, viết kịch bản kiểm thử và rà soát trình bày báo cáo. Toàn bộ thành viên đã đọc hiểu, tự kiểm tra truy vấn SQL, chạy thử API/CSDL trên máy cá nhân và chịu trách nhiệm cho phần việc được phân công khi vấn đáp.
