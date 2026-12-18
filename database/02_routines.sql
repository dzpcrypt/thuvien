-- ============================================================================
-- HỆ THỐNG QUẢN LÝ THƯ VIỆN (LIBRARY MANAGEMENT SYSTEM)
-- File: database/02_routines.sql
-- Mô tả: 1 Function, 1 Trigger, 2 Stored Procedures phục vụ nghiệp vụ mượn/trả
--        và đảm bảo giao dịch (transaction) toàn vẹn ở tầng CSDL.
--
-- Quy ước mã lỗi nghiệp vụ (SQLSTATE) để Backend ánh xạ chính xác HTTP Status:
--   P0001 -> 422 Unprocessable Entity (quy tắc nghiệp vụ: hết sách, vượt giới hạn, thẻ khóa, đã trả)
--   P0002 -> 400 Bad Request          (dữ liệu đầu vào sai quy tắc)
--   P0003 -> 404 Not Found            (không tìm thấy độc giả/thủ thư/sách/phiếu)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. FUNCTION: fn_count_active_borrows
--    Mục đích: Đếm tổng số cuốn sách một độc giả đang mượn chưa trả.
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- 2. TRIGGER: trg_check_borrow_limit (BEFORE INSERT ON borrow_details)
--    Mục đích: Kiểm tra trạng thái thẻ và chặn mượn vượt quá max_borrow_limit
--              của độc giả ở mọi điểm ghi dữ liệu (API hoặc SQL trực tiếp).
-- ----------------------------------------------------------------------------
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
    -- Chỉ kiểm tra khi dòng chi tiết là sách đang mượn
    IF NEW.item_status <> 'borrowing' THEN
        RETURN NEW;
    END IF;

    SELECT reader_id, status
    INTO v_reader_id, v_slip_status
    FROM borrow_slips
    WHERE slip_id = NEW.slip_id;

    IF v_slip_status NOT IN ('borrowing', 'overdue') THEN
        RETURN NEW;
    END IF;

    SELECT card_status, max_borrow_limit
    INTO v_card_status, v_max_limit
    FROM readers
    WHERE user_id = v_reader_id;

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

DROP TRIGGER IF EXISTS trg_check_borrow_limit ON borrow_details;

CREATE TRIGGER trg_check_borrow_limit
BEFORE INSERT ON borrow_details
FOR EACH ROW
EXECUTE FUNCTION fn_trg_check_borrow_limit();

-- ----------------------------------------------------------------------------
-- 3. STORED PROCEDURE: sp_create_borrow_slip
--    Mục đích: Quy trình giao dịch mượn sách nguyên tử (atomic).
--              Khóa dòng sách (FOR UPDATE), kiểm tra tồn kho, tạo phiếu mượn,
--              ghi chi tiết (kích hoạt trigger kiểm tra giới hạn) và trừ tồn kho.
--              Nếu bất kỳ sách nào hết hoặc lỗi -> tự động rollback toàn bộ.
-- ----------------------------------------------------------------------------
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
    -- Kiểm tra danh sách sách đầu vào
    v_total_input := COALESCE(array_length(p_book_ids, 1), 0);
    IF v_total_input = 0 THEN
        RAISE EXCEPTION 'Danh sách sách mượn không được để trống'
            USING ERRCODE = 'P0002';
    END IF;

    SELECT COUNT(DISTINCT x) INTO v_unique_cnt FROM unnest(p_book_ids) AS x;
    IF v_unique_cnt <> v_total_input THEN
        RAISE EXCEPTION 'Danh sách sách mượn có mã sách bị trùng lặp'
            USING ERRCODE = 'P0002';
    END IF;

    IF p_due_days IS NULL OR p_due_days < 1 OR p_due_days > 60 THEN
        RAISE EXCEPTION 'Số ngày mượn phải nằm trong khoảng từ 1 đến 60 ngày'
            USING ERRCODE = 'P0002';
    END IF;

    -- Kiểm tra độc giả tồn tại và thẻ còn hoạt động
    SELECT r.card_status
    INTO v_card_status
    FROM readers r
    JOIN users u ON u.user_id = r.user_id
    WHERE r.user_id = p_reader_id AND u.is_active = TRUE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Không tìm thấy độc giả có mã %', p_reader_id
            USING ERRCODE = 'P0003';
    END IF;

    IF v_card_status <> 'active' THEN
        RAISE EXCEPTION 'Thẻ độc giả đang ở trạng thái %, không thể lập phiếu mượn', v_card_status
            USING ERRCODE = 'P0001';
    END IF;

    -- Kiểm tra thủ thư tồn tại
    IF NOT EXISTS (
        SELECT 1 FROM librarians l
        JOIN users u ON u.user_id = l.user_id
        WHERE l.user_id = p_librarian_id AND u.is_active = TRUE
    ) THEN
        RAISE EXCEPTION 'Không tìm thấy thủ thư có mã %', p_librarian_id
            USING ERRCODE = 'P0003';
    END IF;

    -- Tạo phiếu mượn
    INSERT INTO borrow_slips (reader_id, librarian_id, borrow_date, due_date, status, note)
    VALUES (p_reader_id, p_librarian_id, CURRENT_DATE, CURRENT_DATE + p_due_days, 'borrowing', p_note)
    RETURNING slip_id INTO p_slip_id;

    -- Duyệt theo thứ tự book_id tăng dần để tránh deadlock khi nhiều giao dịch chạy song song
    FOR v_book_id IN
        SELECT DISTINCT x FROM unnest(p_book_ids) AS x ORDER BY x ASC
    LOOP
        SELECT title, available_copies
        INTO v_title, v_available
        FROM books
        WHERE book_id = v_book_id
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Không tìm thấy sách có mã %', v_book_id
                USING ERRCODE = 'P0003';
        END IF;

        IF v_available < 1 THEN
            RAISE EXCEPTION 'Sách "%" (mã %) hiện đã hết bản có sẵn', v_title, v_book_id
                USING ERRCODE = 'P0001';
        END IF;

        -- Thêm chi tiết mượn (Trigger trg_check_borrow_limit sẽ tự chạy tại đây)
        INSERT INTO borrow_details (slip_id, book_id, quantity, item_status)
        VALUES (p_slip_id, v_book_id, 1, 'borrowing');

        -- Trừ tồn kho bản sách có sẵn
        UPDATE books
        SET available_copies = available_copies - 1
        WHERE book_id = v_book_id;
    END LOOP;
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. STORED PROCEDURE: sp_return_borrow_slip
--    Mục đích: Trả toàn bộ sách (p_book_id IS NULL) hoặc trả lẻ 1 cuốn sách
--              trong phiếu mượn, tự động cộng lại available_copies và chuyển
--              trạng thái phiếu sang 'returned' khi đã trả hết.
-- ----------------------------------------------------------------------------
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
    SELECT status
    INTO v_slip_status
    FROM borrow_slips
    WHERE slip_id = p_slip_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Không tìm thấy phiếu mượn có mã %', p_slip_id
            USING ERRCODE = 'P0003';
    END IF;

    IF v_slip_status IN ('returned', 'cancelled') THEN
        RAISE EXCEPTION 'Phiếu mượn % đã ở trạng thái %, không thể trả thêm', p_slip_id, v_slip_status
            USING ERRCODE = 'P0001';
    END IF;

    IF p_book_id IS NOT NULL THEN
        SELECT book_id, quantity, item_status
        INTO v_detail
        FROM borrow_details
        WHERE slip_id = p_slip_id AND book_id = p_book_id
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Sách mã % không thuộc phiếu mượn %', p_book_id, p_slip_id
                USING ERRCODE = 'P0003';
        END IF;

        IF v_detail.item_status <> 'borrowing' THEN
            RAISE EXCEPTION 'Sách mã % trong phiếu % đã được xử lý (trạng thái: %)',
                p_book_id, p_slip_id, v_detail.item_status
                USING ERRCODE = 'P0001';
        END IF;

        UPDATE borrow_details
        SET item_status = 'returned', returned_at = CURRENT_DATE
        WHERE slip_id = p_slip_id AND book_id = p_book_id;

        UPDATE books
        SET available_copies = LEAST(total_copies, available_copies + v_detail.quantity)
        WHERE book_id = p_book_id;

        v_updated := 1;
    ELSE
        FOR v_detail IN
            SELECT book_id, quantity
            FROM borrow_details
            WHERE slip_id = p_slip_id AND item_status = 'borrowing'
            ORDER BY book_id ASC
            FOR UPDATE
        LOOP
            UPDATE borrow_details
            SET item_status = 'returned', returned_at = CURRENT_DATE
            WHERE slip_id = p_slip_id AND book_id = v_detail.book_id;

            UPDATE books
            SET available_copies = LEAST(total_copies, available_copies + v_detail.quantity)
            WHERE book_id = v_detail.book_id;

            v_updated := v_updated + 1;
        END LOOP;

        IF v_updated = 0 THEN
            RAISE EXCEPTION 'Phiếu mượn % không còn cuốn sách nào đang mượn', p_slip_id
                USING ERRCODE = 'P0001';
        END IF;
    END IF;

    -- Nếu không còn cuốn nào đang mượn -> đánh dấu phiếu đã trả hoàn tất
    SELECT COUNT(*)
    INTO v_remaining
    FROM borrow_details
    WHERE slip_id = p_slip_id AND item_status = 'borrowing';

    IF v_remaining = 0 THEN
        UPDATE borrow_slips
        SET status = 'returned'
        WHERE slip_id = p_slip_id;
    END IF;
END;
$$;
