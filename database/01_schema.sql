-- ============================================================================
-- HỆ THỐNG QUẢN LÝ THƯ VIỆN (LIBRARY MANAGEMENT SYSTEM)
-- File: database/01_schema.sql
-- DBMS: PostgreSQL 15+
-- Mô tả: Tạo toàn bộ bảng (9 bảng, đạt chuẩn 3NF), khóa chính, khóa ngoại,
--        ràng buộc toàn vẹn và chỉ mục tối ưu truy vấn.
-- ============================================================================

-- Xóa các bảng theo thứ tự phụ thuộc khóa ngoại để script có thể chạy lại sạch
DROP TABLE IF EXISTS borrow_details CASCADE;
DROP TABLE IF EXISTS borrow_slips CASCADE;
DROP TABLE IF EXISTS book_authors CASCADE;
DROP TABLE IF EXISTS books CASCADE;
DROP TABLE IF EXISTS authors CASCADE;
DROP TABLE IF EXISTS categories CASCADE;
DROP TABLE IF EXISTS readers CASCADE;
DROP TABLE IF EXISTS librarians CASCADE;
DROP TABLE IF EXISTS users CASCADE;

-- ============================================================================
-- 1. NHÓM TỔNG QUÁT / CHUYÊN BIỆT (EER IS-A: Total, Disjoint)
--    users -> librarians | readers
-- ============================================================================

CREATE TABLE users (
    user_id       SERIAL PRIMARY KEY,
    username      VARCHAR(50)  NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    full_name     VARCHAR(120) NOT NULL,
    email         VARCHAR(150) NOT NULL UNIQUE,
    phone         VARCHAR(20),
    role          VARCHAR(20)  NOT NULL CHECK (role IN ('librarian', 'reader')),
    is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE librarians (
    user_id       INT         PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
    employee_code VARCHAR(30) NOT NULL UNIQUE,
    department    VARCHAR(80) NOT NULL DEFAULT 'Quầy lưu thông',
    hire_date     DATE        NOT NULL DEFAULT CURRENT_DATE
);

CREATE TABLE readers (
    user_id          INT         PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
    card_number      VARCHAR(30) NOT NULL UNIQUE,
    date_of_birth    DATE,
    address          VARCHAR(255),
    max_borrow_limit INT         NOT NULL DEFAULT 5 CHECK (max_borrow_limit BETWEEN 1 AND 20),
    card_status      VARCHAR(20) NOT NULL DEFAULT 'active'
                     CHECK (card_status IN ('active', 'suspended', 'expired')),
    joined_date      DATE        NOT NULL DEFAULT CURRENT_DATE
);

-- ============================================================================
-- 2. NHÓM DANH MỤC & SÁCH (Quan hệ 1-N và N-N)
-- ============================================================================

CREATE TABLE categories (
    category_id SERIAL PRIMARY KEY,
    name        VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE authors (
    author_id   SERIAL PRIMARY KEY,
    full_name   VARCHAR(150) NOT NULL,
    nationality VARCHAR(80),
    birth_year  INT CHECK (birth_year IS NULL OR birth_year BETWEEN 1000 AND 2025)
);

CREATE TABLE books (
    book_id          SERIAL PRIMARY KEY,
    isbn             VARCHAR(20)  NOT NULL UNIQUE,
    title            VARCHAR(255) NOT NULL,
    category_id      INT          NOT NULL REFERENCES categories(category_id) ON DELETE RESTRICT,
    publish_year     INT          CHECK (publish_year IS NULL OR publish_year BETWEEN 1800 AND 2100),
    publisher        VARCHAR(150),
    total_copies     INT          NOT NULL DEFAULT 1 CHECK (total_copies >= 0),
    available_copies INT          NOT NULL DEFAULT 1 CHECK (available_copies >= 0 AND available_copies <= total_copies),
    shelf_location   VARCHAR(50),
    description      TEXT,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Quan hệ N-N #1: Sách <-> Tác giả
CREATE TABLE book_authors (
    book_id   INT NOT NULL REFERENCES books(book_id)     ON DELETE CASCADE,
    author_id INT NOT NULL REFERENCES authors(author_id) ON DELETE RESTRICT,
    PRIMARY KEY (book_id, author_id)
);

-- ============================================================================
-- 3. NHÓM NGHIỆP VỤ MƯỢN / TRẢ SÁCH (Quan hệ N-N có thuộc tính + Giao dịch)
-- ============================================================================

CREATE TABLE borrow_slips (
    slip_id      SERIAL PRIMARY KEY,
    reader_id    INT         NOT NULL REFERENCES readers(user_id)    ON DELETE RESTRICT,
    librarian_id INT         NOT NULL REFERENCES librarians(user_id) ON DELETE RESTRICT,
    borrow_date  DATE        NOT NULL DEFAULT CURRENT_DATE,
    due_date     DATE        NOT NULL,
    status       VARCHAR(20) NOT NULL DEFAULT 'borrowing'
                 CHECK (status IN ('borrowing', 'returned', 'overdue', 'cancelled')),
    note         TEXT,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (due_date >= borrow_date)
);

-- Quan hệ N-N #2: Phiếu mượn <-> Sách
CREATE TABLE borrow_details (
    slip_id     INT         NOT NULL REFERENCES borrow_slips(slip_id) ON DELETE CASCADE,
    book_id     INT         NOT NULL REFERENCES books(book_id)        ON DELETE RESTRICT,
    quantity    INT         NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 1 AND 5),
    returned_at DATE,
    item_status VARCHAR(20) NOT NULL DEFAULT 'borrowing'
                CHECK (item_status IN ('borrowing', 'returned', 'lost')),
    PRIMARY KEY (slip_id, book_id)
);

-- ============================================================================
-- 4. CHỈ MỤC (INDEXES) TỐI ƯU CÁC TRUY VẤN TÌM KIẾM, LỌC VÀ BÁO CÁO
-- ============================================================================

-- Tối ưu lọc sách theo thể loại và JOIN báo cáo Top sách theo thể loại
CREATE INDEX idx_books_category_id ON books(category_id);

-- Tối ưu tìm kiếm tên sách không phân biệt chữ hoa/thường
CREATE INDEX idx_books_title_lower ON books(LOWER(title));

-- Tối ưu tra cứu phiếu mượn theo độc giả và trạng thái (hàm fn_count_active_borrows)
CREATE INDEX idx_borrow_slips_reader_status ON borrow_slips(reader_id, status);

-- Tối ưu báo cáo lượt mượn theo khoảng thời gian và theo tháng
CREATE INDEX idx_borrow_slips_borrow_date ON borrow_slips(borrow_date);

-- Partial Index: tối ưu truy vấn báo cáo các phiếu đang mượn / quá hạn
CREATE INDEX idx_borrow_slips_active_due_date
    ON borrow_slips(due_date)
    WHERE status IN ('borrowing', 'overdue');

-- Tối ưu thống kê sách được mượn nhiều nhất (GROUP BY book_id)
CREATE INDEX idx_borrow_details_book_id ON borrow_details(book_id);
