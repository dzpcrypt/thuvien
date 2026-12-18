-- ============================================================================
-- HỆ THỐNG QUẢN LÝ THƯ VIỆN (LIBRARY MANAGEMENT SYSTEM)
-- File: database/03_seed.sql
-- Mô tả: Dữ liệu mẫu gồm 3 thể loại tinh gọn (Truyện tranh & Manga, Tâm lý học,
--        Con người & Phát triển bản thân) với 15 đầu sách bán chạy thực tế.
--        Tài khoản người dùng hoàn toàn là dữ liệu giả lập.
--
-- Tài khoản demo (mật khẩu đã băm bằng bcrypt):
--   Thủ thư: librarian1 / admin123  (Quản trị thư viện)
--   Thủ thư: librarian2 / lib123    (Thủ thư quầy lưu thông)
--   Độc giả: reader1    / reader123 (Thẻ đang hoạt động)
--   Độc giả: reader2    / reader123 (Đang có sách quá hạn)
--   Độc giả: reader6    / reader123 (Thẻ tạm khóa - dùng kiểm thử chặn mượn)
-- ============================================================================

-- 1. NGƯỜI DÙNG (users) + CHUYÊN BIỆT (librarians, readers) — Dữ liệu giả lập
INSERT INTO users (user_id, username, password_hash, full_name, email, phone, role, is_active) VALUES
  (1, 'librarian1', '$2a$10$DbTLshTbuLOwl1rTEsLu1.sjtmo2ZJiX3G/lVtR78F8x1rebRJJde', 'Trần Minh Quân',   'librarian1@example.edu.vn', '0900000001', 'librarian', TRUE),
  (2, 'librarian2', '$2a$10$OJ26t6HAIVpQ/4qGTXDJgOy56W9qcLMWxL56h1PYIY4WIgrHA0A4u', 'Lê Thu Hà',        'librarian2@example.edu.vn', '0900000002', 'librarian', TRUE),
  (3, 'reader1',    '$2a$10$Eqr7YJONOrfBBNyuvZGwPOputhCEZstiAZ7jWNWxXxBz75IWNUwKK', 'Nguyễn Văn An',    'reader1@example.edu.vn',    '0900000003', 'reader',    TRUE),
  (4, 'reader2',    '$2a$10$Eqr7YJONOrfBBNyuvZGwPOputhCEZstiAZ7jWNWxXxBz75IWNUwKK', 'Trần Thị Bình',    'reader2@example.edu.vn',    '0900000004', 'reader',    TRUE),
  (5, 'reader3',    '$2a$10$Eqr7YJONOrfBBNyuvZGwPOputhCEZstiAZ7jWNWxXxBz75IWNUwKK', 'Lê Minh Châu',     'reader3@example.edu.vn',    '0900000005', 'reader',    TRUE),
  (6, 'reader4',    '$2a$10$Eqr7YJONOrfBBNyuvZGwPOputhCEZstiAZ7jWNWxXxBz75IWNUwKK', 'Phạm Quốc Dũng',   'reader4@example.edu.vn',    '0900000006', 'reader',    TRUE),
  (7, 'reader5',    '$2a$10$Eqr7YJONOrfBBNyuvZGwPOputhCEZstiAZ7jWNWxXxBz75IWNUwKK', 'Hoàng Thảo Vy',    'reader5@example.edu.vn',    '0900000007', 'reader',    TRUE),
  (8, 'reader6',    '$2a$10$Eqr7YJONOrfBBNyuvZGwPOputhCEZstiAZ7jWNWxXxBz75IWNUwKK', 'Đỗ Gia Huy',       'reader6@example.edu.vn',    '0900000008', 'reader',    TRUE);

INSERT INTO librarians (user_id, employee_code, department, hire_date) VALUES
  (1, 'TT-001', 'Quản trị thư viện', '2022-09-01'),
  (2, 'TT-002', 'Quầy lưu thông',    '2024-03-15');

INSERT INTO readers (user_id, card_number, date_of_birth, address, max_borrow_limit, card_status, joined_date) VALUES
  (3, 'DG-2026-001', '2005-04-12', '12 Đường Số 1, Quận 1, TP.HCM',  5, 'active',    '2025-09-05'),
  (4, 'DG-2026-002', '2005-08-20', '45 Đường Số 2, Quận 3, TP.HCM',  5, 'active',    '2025-09-06'),
  (5, 'DG-2026-003', '2004-11-03', '78 Đường Số 3, Quận 5, TP.HCM',  5, 'active',    '2025-09-10'),
  (6, 'DG-2026-004', '2006-01-18', '21 Đường Số 4, Quận 7, TP.HCM',  5, 'active',    '2025-10-01'),
  (7, 'DG-2026-005', '2005-06-25', '99 Đường Số 5, Quận 10, TP.HCM', 5, 'active',    '2026-01-15'),
  (8, 'DG-2026-006', '2004-02-14', '33 Đường Số 6, TP. Thủ Đức',     5, 'suspended', '2025-09-20');

-- 2. THỂ LOẠI SÁCH (3 thể loại tinh gọn)
INSERT INTO categories (category_id, name, description) VALUES
  (1, 'Truyện tranh & Manga',           'Các bộ manga và truyện tranh ăn khách hàng đầu'),
  (2, 'Tâm lý học',                     'Tâm lý học hành vi, cảm xúc, đám đông và phân tích tâm lý'),
  (3, 'Con người & Phát triển bản thân','Khám phá bản chất con người, tư duy, thói quen và nghệ thuật sống');

-- 3. TÁC GIẢ THỰC TẾ (17 tác giả)
INSERT INTO authors (author_id, full_name, nationality, birth_year) VALUES
  (1,  'Tsugumi Ohba',      'Nhật Bản', 1969),
  (2,  'Takeshi Obata',     'Nhật Bản', 1969),
  (3,  'Eiichiro Oda',      'Nhật Bản', 1975),
  (4,  'Gosho Aoyama',      'Nhật Bản', 1963),
  (5,  'Fujiko F. Fujio',   'Nhật Bản', 1933),
  (6,  'Hajime Isayama',    'Nhật Bản', 1986),
  (7,  'Diệp Hồng Vũ',      'Trung Quốc', 1982),
  (8,  'Shannon Thomas',    'Mỹ',       1974),
  (9,  'Daniel Kahneman',   'Israel',   1934),
  (10, 'Gustave Le Bon',    'Pháp',     1841),
  (11, 'Ichiro Kishimi',    'Nhật Bản', 1956),
  (12, 'Fumitake Koga',     'Nhật Bản', 1973),
  (13, 'Dale Carnegie',     'Mỹ',       1888),
  (14, 'Yuval Noah Harari', 'Israel',   1976),
  (15, 'James Clear',       'Mỹ',       1986),
  (16, 'Nguyên Phong',      'Việt Nam', 1950),
  (17, 'Paulo Coelho',      'Brazil',   1947);

-- 4. 15 CUỐN SÁCH HOT THỰC TẾ (available_copies khớp với các phiếu đang mượn)
INSERT INTO books (book_id, isbn, title, category_id, publish_year, publisher, total_copies, available_copies, shelf_location, description) VALUES
  -- Truyện tranh & Manga (5 cuốn)
  (1,  '978-604-226-101', 'Death Note — Tập 1: Chán nản',                        1, 2022, 'NXB Kim Đồng',       6, 4, 'Kệ A1', 'Cuộc đấu trí tâm lý nghẹt thở giữa Light Yagami và thám tử thiên tài L'),
  (2,  '978-604-226-102', 'One Piece — Tập 1: Romance Dawn',                     1, 2023, 'NXB Kim Đồng',       5, 4, 'Kệ A1', 'Hành trình ra khơi tìm kho báu huyền thoại của Monkey D. Luffy'),
  (3,  '978-604-226-103', 'Thám tử lừng danh Conan — Tập 1',                     1, 2023, 'NXB Kim Đồng',       4, 3, 'Kệ A2', 'Khởi đầu những vụ án hóc búa của thám tử trung học Shinichi Kudo'),
  (4,  '978-604-226-104', 'Doraemon — Tập 1: Chú mèo máy đến từ tương lai',      1, 2022, 'NXB Kim Đồng',       5, 4, 'Kệ A2', 'Bộ truyện tranh kinh điển gắn liền với tuổi thơ qua những bảo bối diệu kỳ'),
  (15, '978-604-119-115', 'Attack on Titan (Đại chiến Titan) — Tập 1',           1, 2021, 'NXB Trẻ',            1, 0, 'Kệ A3', 'Cuộc chiến sinh tồn đầy kịch tính của nhân loại sau những bức tường thành'),

  -- Tâm lý học (5 cuốn)
  (5,  '978-604-354-205', 'Tâm Lý Học Tội Phạm — Phác Họa Chân Dung Kẻ Phạm Tội', 2, 2021, 'NXB Thanh Niên',     4, 4, 'Kệ B1', 'Phân tích diễn biến tâm lý và động cơ hành vi phía sau các vụ án thực tế'),
  (6,  '978-604-356-206', 'Thao Túng Tâm Lý',                                    2, 2022, 'NXB Dân Trí',        4, 3, 'Kệ B1', 'Nhận diện, phòng vệ và chữa lành khỏi các mối quan hệ thao túng độc hại'),
  (7,  '978-604-345-207', 'Tư Duy Nhanh và Chậm (Thinking, Fast and Slow)',      2, 2021, 'NXB Thế Giới',       3, 3, 'Kệ B2', 'Khám phá hai hệ thống tư duy chi phối mọi quyết định và thiên kiến của con người'),
  (8,  '978-604-345-208', 'Tâm Lý Học Đám Đông',                                 2, 2020, 'NXB Thế Giới',       5, 5, 'Kệ B2', 'Tác phẩm kinh điển giải mã sức mạnh và hành vi phi lý trí của đám đông'),
  (9,  '978-604-356-209', 'Dám Bị Ghét',                                         2, 2021, 'NXB Dân Trí',        3, 2, 'Kệ B2', 'Triết lý tâm lý học Adler giúp giải phóng bản thân khỏi ánh nhìn của người khác'),

  -- Con người & Phát triển bản thân (5 cuốn)
  (10, '978-604-335-310', 'Đắc Nhân Tâm',                                        3, 2021, 'NXB Tổng Hợp TP.HCM',4, 4, 'Kệ C1', 'Nghệ thuật thu phục lòng người, giao tiếp tinh tế và xây dựng mối quan hệ bền vững'),
  (11, '978-604-943-311', 'Sapiens: Lược Sử Loài Người',                         3, 2021, 'NXB Tri Thức',       3, 3, 'Kệ C1', 'Bức tranh toàn cảnh về tiến hóa, xã hội, niềm tin và tương lai của loài người'),
  (12, '978-604-345-312', 'Thói Quen Nguyên Tử (Atomic Habits)',                 3, 2022, 'NXB Thế Giới',       6, 6, 'Kệ C1', 'Chiến lược xây dựng thói quen tốt và thay đổi cuộc sống từ cải thiện 1% mỗi ngày'),
  (13, '978-604-335-313', 'Muôn Kiếp Nhân Sinh',                                 3, 2020, 'NXB Tổng Hợp TP.HCM',4, 4, 'Kệ C2', 'Suy ngẫm về luật nhân quả, số phận và ý nghĩa tồn tại của con người'),
  (14, '978-604-306-314', 'Nhà Giả Kim (The Alchemist)',                         3, 2020, 'NXB Hội Nhà Văn',    5, 5, 'Kệ C2', 'Hành trình khám phá bản thân và theo đuổi ước mơ của cậu bé chăn cừu Santiago');

-- 5. LIÊN KẾT SÁCH - TÁC GIẢ (book_authors: quan hệ N-N #1)
INSERT INTO book_authors (book_id, author_id) VALUES
  (1,  1), (1,  2),
  (2,  3),
  (3,  4),
  (4,  5),
  (5,  7),
  (6,  8),
  (7,  9),
  (8,  10),
  (9,  11), (9, 12),
  (10, 13),
  (11, 14),
  (12, 15),
  (13, 16),
  (14, 17),
  (15, 6);

-- 6. PHIẾU MƯỢN (borrow_slips) & CHI TIẾT MƯỢN (borrow_details: quan hệ N-N #2)
INSERT INTO borrow_slips (slip_id, reader_id, librarian_id, borrow_date, due_date, status, note) VALUES
  (1, 3, 1, CURRENT_DATE - 75, CURRENT_DATE - 61, 'returned',  'Mượn đọc cuối tuần'),
  (2, 4, 2, CURRENT_DATE - 68, CURRENT_DATE - 54, 'returned',  'Mượn manga & tâm lý'),
  (3, 5, 1, CURRENT_DATE - 42, CURRENT_DATE - 28, 'returned',  'Tham khảo tâm lý học'),
  (4, 3, 2, CURRENT_DATE - 35, CURRENT_DATE - 21, 'returned',  'Đọc tại nhà'),
  (5, 4, 1, CURRENT_DATE - 25, CURRENT_DATE - 11, 'overdue',   'Quá hạn chưa trả'),
  (6, 5, 2, CURRENT_DATE - 20, CURRENT_DATE - 6,  'overdue',   'Nhắc hạn qua email'),
  (7, 3, 1, CURRENT_DATE - 5,  CURRENT_DATE + 9,  'borrowing', 'Mượn truyện tranh mới'),
  (8, 6, 2, CURRENT_DATE - 2,  CURRENT_DATE + 12, 'borrowing', 'Mượn đọc tham khảo'),
  (9, 7, 1, CURRENT_DATE - 1,  CURRENT_DATE + 13, 'borrowing', 'Mượn bản cuối Attack on Titan');

INSERT INTO borrow_details (slip_id, book_id, quantity, returned_at, item_status) VALUES
  -- Các phiếu đã trả
  (1, 1,  1, CURRENT_DATE - 64, 'returned'),
  (1, 2,  1, CURRENT_DATE - 64, 'returned'),
  (2, 3,  1, CURRENT_DATE - 56, 'returned'),
  (2, 5,  1, CURRENT_DATE - 56, 'returned'),
  (3, 1,  1, CURRENT_DATE - 30, 'returned'),
  (3, 7,  1, CURRENT_DATE - 30, 'returned'),
  (4, 4,  1, CURRENT_DATE - 24, 'returned'),
  (4, 8,  1, CURRENT_DATE - 24, 'returned'),
  -- Các phiếu đang quá hạn (item_status = 'borrowing')
  (5, 1,  1, NULL, 'borrowing'),
  (5, 4,  1, NULL, 'borrowing'),
  (6, 6,  1, NULL, 'borrowing'),
  -- Các phiếu đang mượn trong hạn (item_status = 'borrowing')
  (7, 1,  1, NULL, 'borrowing'),
  (7, 2,  1, NULL, 'borrowing'),
  (8, 3,  1, NULL, 'borrowing'),
  (8, 9,  1, NULL, 'borrowing'),
  (9, 15, 1, NULL, 'borrowing');

-- Đồng bộ lại bộ đếm SERIAL sau khi chèn ID tường minh
SELECT setval(pg_get_serial_sequence('users', 'user_id'),             (SELECT MAX(user_id) FROM users));
SELECT setval(pg_get_serial_sequence('categories', 'category_id'),    (SELECT MAX(category_id) FROM categories));
SELECT setval(pg_get_serial_sequence('authors', 'author_id'),         (SELECT MAX(author_id) FROM authors));
SELECT setval(pg_get_serial_sequence('books', 'book_id'),             (SELECT MAX(book_id) FROM books));
SELECT setval(pg_get_serial_sequence('borrow_slips', 'slip_id'),      (SELECT MAX(slip_id) FROM borrow_slips));
