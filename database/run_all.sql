-- ============================================================================
-- Chạy toàn bộ script khởi tạo CSDL theo đúng thứ tự bằng psql:
--   psql -U postgres -d library_db -f database/run_all.sql
-- ============================================================================
\i 01_schema.sql
\i 02_routines.sql
\i 03_seed.sql
