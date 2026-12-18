const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const request = require('supertest');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const app = require('../src/app');
const db = require('../src/config/db');

let librarianToken = '';
let reader1Token = '';
let reader2Token = '';

async function resetDatabase() {
  const dbDir = path.resolve(__dirname, '../../database');
  for (const file of ['01_schema.sql', '02_routines.sql', '03_seed.sql']) {
    const sql = fs.readFileSync(path.join(dbDir, file), 'utf8');
    await db.query(sql);
  }
}

describe('Library Management REST API — Full Test Suite (27 Core Endpoints, 58+ Cases)', () => {
  before(async () => {
    await resetDatabase();

    const libRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'librarian1', password: 'admin123' });
    assert.equal(libRes.status, 200);
    librarianToken = libRes.body.token;

    const r1Res = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'reader1', password: 'reader123' });
    assert.equal(r1Res.status, 200);
    reader1Token = r1Res.body.token;

    const r2Res = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'reader2', password: 'reader123' });
    assert.equal(r2Res.status, 200);
    reader2Token = r2Res.body.token;
  });

  after(async () => {
    await resetDatabase();
    await db.pool.end();
  });

  // ==========================================================================
  // NHÓM 1: XÁC THỰC & TÀI KHOẢN (4 endpoints)
  // ==========================================================================
  describe('1. Auth & Account APIs', () => {
    it('TC01 [POST /api/v1/auth/login] Đăng nhập thành công với tài khoản thủ thư', async () => {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({ username: 'librarian2', password: 'lib123' });
      assert.equal(res.status, 200);
      assert.ok(res.body.token);
      assert.equal(res.body.user.role, 'librarian');
      assert.equal(res.body.user.librarian.employee_code, 'TT-002');
    });

    it('TC02 [POST /api/v1/auth/login] Lỗi 401 khi sai mật khẩu', async () => {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({ username: 'librarian1', password: 'wrongpassword' });
      assert.equal(res.status, 401);
      assert.equal(res.body.error.code, 'UNAUTHORIZED');
      assert.ok(res.body.error.message);
    });

    it('TC03 [POST /api/v1/auth/login] Lỗi 400 khi thiếu mật khẩu & chống SQL Injection', async () => {
      const resEmpty = await request(app)
        .post('/api/v1/auth/login')
        .send({ username: 'librarian1' });
      assert.equal(resEmpty.status, 400);

      const resSqli = await request(app)
        .post('/api/v1/auth/login')
        .send({ username: "' OR '1'='1", password: "' OR '1'='1" });
      assert.equal(resSqli.status, 401);
    });

    it('TC04 [GET /api/v1/auth/me] Lấy thông tin hồ sơ hiện tại thành công', async () => {
      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${reader1Token}`);
      assert.equal(res.status, 200);
      assert.equal(res.body.data.username, 'reader1');
      assert.equal(res.body.data.reader.card_number, 'DG-2026-001');
      assert.equal(res.body.data.reader.active_borrows, 2);
    });

    it('TC05 [GET /api/v1/auth/me] Lỗi 401 khi không có token', async () => {
      const res = await request(app).get('/api/v1/auth/me');
      assert.equal(res.status, 401);
    });

    it('TC06 [PUT /api/v1/auth/password] Đổi mật khẩu thành công rồi đổi lại mật khẩu cũ', async () => {
      const res1 = await request(app)
        .put('/api/v1/auth/password')
        .set('Authorization', `Bearer ${reader2Token}`)
        .send({ current_password: 'reader123', new_password: 'newpassword123' });
      assert.equal(res1.status, 200);

      // Xác nhận mật khẩu mới đăng nhập được
      const loginNew = await request(app)
        .post('/api/v1/auth/login')
        .send({ username: 'reader2', password: 'newpassword123' });
      assert.equal(loginNew.status, 200);

      // Đổi lại về reader123
      const res2 = await request(app)
        .put('/api/v1/auth/password')
        .set('Authorization', `Bearer ${reader2Token}`)
        .send({ current_password: 'newpassword123', new_password: 'reader123' });
      assert.equal(res2.status, 200);
    });

    it('TC07 [PUT /api/v1/auth/password] Lỗi 401 khi mật khẩu hiện tại sai & 400 khi mật khẩu mới < 6 ký tự', async () => {
      const resWrong = await request(app)
        .put('/api/v1/auth/password')
        .set('Authorization', `Bearer ${reader2Token}`)
        .send({ current_password: 'incorrect', new_password: 'newpassword123' });
      assert.equal(resWrong.status, 401);

      const resShort = await request(app)
        .put('/api/v1/auth/password')
        .set('Authorization', `Bearer ${reader2Token}`)
        .send({ current_password: 'reader123', new_password: '123' });
      assert.equal(resShort.status, 400);
    });

    it('TC08 [POST /api/v1/auth/logout] Đăng xuất thành công và token bị thu hồi không dùng lại được', async () => {
      const loginRes = await request(app)
        .post('/api/v1/auth/login')
        .send({ username: 'librarian2', password: 'lib123' });
      const tempToken = loginRes.body.token;

      const outRes = await request(app)
        .post('/api/v1/auth/logout')
        .set('Authorization', `Bearer ${tempToken}`);
      assert.equal(outRes.status, 200);

      const afterOut = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${tempToken}`);
      assert.equal(afterOut.status, 401);
    });

    it('TC09 [POST /api/v1/auth/logout] Lỗi 401 khi đăng xuất không kèm token', async () => {
      const res = await request(app).post('/api/v1/auth/logout');
      assert.equal(res.status, 401);
    });
  });

  // ==========================================================================
  // NHÓM 2: CRUD THỂ LOẠI SÁCH (5 endpoints)
  // ==========================================================================
  describe('2. Categories CRUD APIs', () => {
    let createdCatId = null;

    it('TC10 [GET /api/v1/categories] Lấy danh sách có tìm kiếm, sắp xếp và phân trang', async () => {
      const res = await request(app)
        .get('/api/v1/categories?q=Tâm&sortBy=name&order=asc&page=1&limit=5')
        .set('Authorization', `Bearer ${reader1Token}`);
      assert.equal(res.status, 200);
      assert.ok(res.body.data.length >= 1);
      assert.equal(res.body.pagination.page, 1);
    });

    it('TC11 [GET /api/v1/categories] Lỗi 400 khi tham số sortBy không hợp lệ', async () => {
      const res = await request(app)
        .get('/api/v1/categories?sortBy=drop_table')
        .set('Authorization', `Bearer ${librarianToken}`);
      assert.equal(res.status, 400);
    });

    it('TC12 [GET /api/v1/categories/:id] Xem chi tiết thể loại thành công', async () => {
      const res = await request(app)
        .get('/api/v1/categories/1')
        .set('Authorization', `Bearer ${reader1Token}`);
      assert.equal(res.status, 200);
      assert.equal(res.body.data.category_id, 1);
    });

    it('TC13 [GET /api/v1/categories/:id] Lỗi 404 khi ID không tồn tại & 400 khi ID sai định dạng', async () => {
      const res404 = await request(app)
        .get('/api/v1/categories/99999')
        .set('Authorization', `Bearer ${librarianToken}`);
      assert.equal(res404.status, 404);

      const res400 = await request(app)
        .get('/api/v1/categories/abc')
        .set('Authorization', `Bearer ${librarianToken}`);
      assert.equal(res400.status, 400);
    });

    it('TC14 [POST /api/v1/categories] Tạo thể loại mới thành công (201)', async () => {
      const res = await request(app)
        .post('/api/v1/categories')
        .set('Authorization', `Bearer ${librarianToken}`)
        .send({ name: 'Lịch sử & Địa lý', description: 'Tài liệu lịch sử thế giới' });
      assert.equal(res.status, 201);
      createdCatId = res.body.data.category_id;
      assert.equal(res.headers.location, `/api/v1/categories/${createdCatId}`);
      assert.ok(createdCatId > 0);
    });

    it('TC15 [POST /api/v1/categories] Lỗi 409 khi trùng tên & 403 khi độc giả gọi', async () => {
      const resDup = await request(app)
        .post('/api/v1/categories')
        .set('Authorization', `Bearer ${librarianToken}`)
        .send({ name: 'Lịch sử & Địa lý' });
      assert.equal(resDup.status, 409);

      const resForbid = await request(app)
        .post('/api/v1/categories')
        .set('Authorization', `Bearer ${reader1Token}`)
        .send({ name: 'Thể loại mới' });
      assert.equal(resForbid.status, 403);
    });

    it('TC16 [PUT /api/v1/categories/:id] Cập nhật thể loại thành công (200)', async () => {
      const res = await request(app)
        .put(`/api/v1/categories/${createdCatId}`)
        .set('Authorization', `Bearer ${librarianToken}`)
        .send({ name: 'Lịch sử Việt Nam', description: 'Cập nhật mô tả' });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.name, 'Lịch sử Việt Nam');
    });

    it('TC17 [PUT /api/v1/categories/:id] Lỗi 404 khi không tìm thấy & 400 khi tên rỗng', async () => {
      const res404 = await request(app)
        .put('/api/v1/categories/99999')
        .set('Authorization', `Bearer ${librarianToken}`)
        .send({ name: 'Không tồn tại' });
      assert.equal(res404.status, 404);

      const res400 = await request(app)
        .put(`/api/v1/categories/${createdCatId}`)
        .set('Authorization', `Bearer ${librarianToken}`)
        .send({ name: '' });
      assert.equal(res400.status, 400);
    });

    it('TC18 [DELETE /api/v1/categories/:id] Xóa thể loại rỗng thành công (204)', async () => {
      const res = await request(app)
        .delete(`/api/v1/categories/${createdCatId}`)
        .set('Authorization', `Bearer ${librarianToken}`);
      assert.equal(res.status, 204);
    });

    it('TC19 [DELETE /api/v1/categories/:id] Lỗi 409 khi xóa thể loại đang chứa sách', async () => {
      const res = await request(app)
        .delete('/api/v1/categories/1')
        .set('Authorization', `Bearer ${librarianToken}`);
      assert.equal(res.status, 409);
    });
  });

  // ==========================================================================
  // NHÓM 3: CRUD SÁCH (5 endpoints)
  // ==========================================================================
  describe('3. Books CRUD APIs', () => {
    let createdBookId = null;

    it('TC20 [GET /api/v1/books] Tìm kiếm, lọc thể loại, lọc còn sách và phân trang', async () => {
      const res = await request(app)
        .get('/api/v1/books?q=Death&category_id=1&available_only=true&sortBy=title&order=asc&page=1&limit=5')
        .set('Authorization', `Bearer ${reader1Token}`);
      assert.equal(res.status, 200);
      assert.equal(res.body.data.length, 1);
      assert.ok(res.body.data[0].available_copies > 0);
      assert.ok(Array.isArray(res.body.data[0].authors));
    });

    it('TC21 [GET /api/v1/books] Lỗi 400 khi tham số publish_year không hợp lệ', async () => {
      const res = await request(app)
        .get('/api/v1/books?publish_year=1500')
        .set('Authorization', `Bearer ${reader1Token}`);
      assert.equal(res.status, 400);
    });

    it('TC22 [GET /api/v1/books/:id] Xem chi tiết sách kèm tác giả thành công', async () => {
      const res = await request(app)
        .get('/api/v1/books/1')
        .set('Authorization', `Bearer ${reader1Token}`);
      assert.equal(res.status, 200);
      assert.equal(res.body.data.book_id, 1);
      assert.equal(res.body.data.authors.length, 2);
    });

    it('TC23 [GET /api/v1/books/:id] Lỗi 404 khi mã sách không tồn tại', async () => {
      const res = await request(app)
        .get('/api/v1/books/99999')
        .set('Authorization', `Bearer ${reader1Token}`);
      assert.equal(res.status, 404);
    });

    it('TC24 [POST /api/v1/books] Tạo sách mới có liên kết N-N tác giả thành công (201)', async () => {
      const res = await request(app)
        .post('/api/v1/books')
        .set('Authorization', `Bearer ${librarianToken}`)
        .send({
          isbn: '978-604-888-001',
          title: 'Kiến trúc Microservices thực chiến',
          category_id: 1,
          publish_year: 2025,
          publisher: 'NXB Khoa học',
          total_copies: 4,
          available_copies: 4,
          shelf_location: 'Kệ A9',
          author_ids: [1, 3],
        });
      assert.equal(res.status, 201);
      createdBookId = res.body.data.book_id;
      assert.equal(res.headers.location, `/api/v1/books/${createdBookId}`);
      assert.equal(res.body.data.authors.length, 2);
    });

    it('TC25 [POST /api/v1/books] Lỗi 409 khi trùng ISBN & 403 khi độc giả tạo sách', async () => {
      const resDup = await request(app)
        .post('/api/v1/books')
        .set('Authorization', `Bearer ${librarianToken}`)
        .send({
          isbn: '978-604-888-001',
          title: 'Sách trùng ISBN',
          category_id: 1,
          total_copies: 2,
        });
      assert.equal(resDup.status, 409);

      const resForbid = await request(app)
        .post('/api/v1/books')
        .set('Authorization', `Bearer ${reader1Token}`)
        .send({
          isbn: '978-604-888-002',
          title: 'Độc giả tự thêm',
          category_id: 1,
          total_copies: 1,
        });
      assert.equal(resForbid.status, 403);
    });

    it('TC26 [PUT /api/v1/books/:id] Cập nhật sách thành công (200)', async () => {
      const res = await request(app)
        .put(`/api/v1/books/${createdBookId}`)
        .set('Authorization', `Bearer ${librarianToken}`)
        .send({
          isbn: '978-604-888-001',
          title: 'Kiến trúc Microservices (Tái bản)',
          category_id: 1,
          publish_year: 2026,
          publisher: 'NXB Khoa học',
          total_copies: 5,
          available_copies: 5,
          shelf_location: 'Kệ A9',
          author_ids: [1],
        });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.total_copies, 5);
      assert.equal(res.body.data.authors.length, 1);
    });

    it('TC27 [PUT /api/v1/books/:id] Lỗi 400 khi available_copies > total_copies', async () => {
      const res = await request(app)
        .put(`/api/v1/books/${createdBookId}`)
        .set('Authorization', `Bearer ${librarianToken}`)
        .send({
          isbn: '978-604-888-001',
          title: 'Lỗi số lượng',
          category_id: 1,
          total_copies: 2,
          available_copies: 5,
        });
      assert.equal(res.status, 400);
    });

    it('TC28 [DELETE /api/v1/books/:id] Xóa sách chưa từng mượn thành công (204)', async () => {
      const res = await request(app)
        .delete(`/api/v1/books/${createdBookId}`)
        .set('Authorization', `Bearer ${librarianToken}`);
      assert.equal(res.status, 204);
    });

    it('TC29 [DELETE /api/v1/books/:id] Lỗi 409 khi xóa sách đã có trong lịch sử mượn', async () => {
      const res = await request(app)
        .delete('/api/v1/books/1')
        .set('Authorization', `Bearer ${librarianToken}`);
      assert.equal(res.status, 409);
    });
  });

  // ==========================================================================
  // NHÓM 4: CRUD ĐỘC GIẢ (5 endpoints — IS-A users -> readers)
  // ==========================================================================
  describe('4. Readers CRUD APIs', () => {
    let createdReaderId = null;

    it('TC30 [GET /api/v1/readers] Thủ thư lấy danh sách độc giả có lọc trạng thái và phân trang', async () => {
      const res = await request(app)
        .get('/api/v1/readers?card_status=active&sortBy=active_borrows&order=desc&page=1&limit=5')
        .set('Authorization', `Bearer ${librarianToken}`);
      assert.equal(res.status, 200);
      assert.ok(res.body.data.length >= 1);
      assert.equal(typeof res.body.data[0].active_borrows, 'number');
    });

    it('TC31 [GET /api/v1/readers] Lỗi 403 khi độc giả xem danh sách tất cả độc giả', async () => {
      const res = await request(app)
        .get('/api/v1/readers')
        .set('Authorization', `Bearer ${reader1Token}`);
      assert.equal(res.status, 403);
    });

    it('TC32 [GET /api/v1/readers/:id] Thủ thư xem bất kỳ ai & độc giả tự xem hồ sơ mình', async () => {
      const resLib = await request(app)
        .get('/api/v1/readers/4')
        .set('Authorization', `Bearer ${librarianToken}`);
      assert.equal(resLib.status, 200);
      assert.equal(resLib.body.data.card_number, 'DG-2026-002');

      const resSelf = await request(app)
        .get('/api/v1/readers/3')
        .set('Authorization', `Bearer ${reader1Token}`);
      assert.equal(resSelf.status, 200);
    });

    it('TC33 [GET /api/v1/readers/:id] Lỗi 403 khi độc giả xem hồ sơ độc giả khác & 404 khi không tồn tại', async () => {
      const resForbid = await request(app)
        .get('/api/v1/readers/4')
        .set('Authorization', `Bearer ${reader1Token}`);
      assert.equal(resForbid.status, 403);

      const res404 = await request(app)
        .get('/api/v1/readers/99999')
        .set('Authorization', `Bearer ${librarianToken}`);
      assert.equal(res404.status, 404);
    });

    it('TC34 [POST /api/v1/readers] Tạo mới độc giả (users + readers) thành công (201)', async () => {
      const res = await request(app)
        .post('/api/v1/readers')
        .set('Authorization', `Bearer ${librarianToken}`)
        .send({
          username: 'reader_test99',
          password: 'password123',
          full_name: 'Vũ Minh Khoa',
          email: 'reader_test99@example.edu.vn',
          phone: '0900000099',
          card_number: 'DG-2026-099',
          date_of_birth: '2005-05-15',
          address: 'Quận 1, TP.HCM',
          max_borrow_limit: 4,
        });
      assert.equal(res.status, 201);
      createdReaderId = res.body.data.user_id;
      assert.equal(res.headers.location, `/api/v1/readers/${createdReaderId}`);
      assert.equal(res.body.data.card_number, 'DG-2026-099');
    });

    it('TC35 [POST /api/v1/readers] Lỗi 409 khi trùng mã thẻ & 400 khi sai định dạng email', async () => {
      const resDup = await request(app)
        .post('/api/v1/readers')
        .set('Authorization', `Bearer ${librarianToken}`)
        .send({
          username: 'reader_test100',
          password: 'password123',
          full_name: 'Trùng Mã Thẻ',
          email: 'reader_test100@example.edu.vn',
          card_number: 'DG-2026-099',
        });
      assert.equal(resDup.status, 409);

      const resBadEmail = await request(app)
        .post('/api/v1/readers')
        .set('Authorization', `Bearer ${librarianToken}`)
        .send({
          username: 'reader_test101',
          password: 'password123',
          full_name: 'Email Sai',
          email: 'khongphaiemail',
          card_number: 'DG-2026-101',
        });
      assert.equal(resBadEmail.status, 400);
    });

    it('TC36 [PUT /api/v1/readers/:id] Cập nhật hồ sơ độc giả thành công (200)', async () => {
      const res = await request(app)
        .put(`/api/v1/readers/${createdReaderId}`)
        .set('Authorization', `Bearer ${librarianToken}`)
        .send({
          full_name: 'Vũ Minh Khoa (Đã cập nhật)',
          email: 'reader_test99@example.edu.vn',
          phone: '0900000199',
          card_number: 'DG-2026-099',
          max_borrow_limit: 6,
          card_status: 'active',
        });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.max_borrow_limit, 6);
    });

    it('TC37 [PUT /api/v1/readers/:id] Lỗi 404 khi độc giả không tồn tại', async () => {
      const res = await request(app)
        .put('/api/v1/readers/99999')
        .set('Authorization', `Bearer ${librarianToken}`)
        .send({
          full_name: 'Không có',
          email: 'none@example.edu.vn',
          card_number: 'DG-9999',
        });
      assert.equal(res.status, 404);
    });

    it('TC38 [DELETE /api/v1/readers/:id] Xóa độc giả chưa có lịch sử mượn thành công (204)', async () => {
      const res = await request(app)
        .delete(`/api/v1/readers/${createdReaderId}`)
        .set('Authorization', `Bearer ${librarianToken}`);
      assert.equal(res.status, 204);
    });

    it('TC39 [DELETE /api/v1/readers/:id] Lỗi 409 khi xóa độc giả đã có phiếu mượn', async () => {
      const res = await request(app)
        .delete('/api/v1/readers/3')
        .set('Authorization', `Bearer ${librarianToken}`);
      assert.equal(res.status, 409);
    });
  });

  // ==========================================================================
  // NHÓM 5: CRUD PHIẾU MƯỢN / TRẢ SÁCH (5 endpoints + Stored Procedures + Trigger)
  // ==========================================================================
  describe('5. Borrow Slips CRUD + Transaction + Trigger APIs', () => {
    let createdSlipId = null;

    it('TC40 [GET /api/v1/borrows] Thủ thư xem tất cả & Độc giả chỉ thấy phiếu của mình', async () => {
      const resLib = await request(app)
        .get('/api/v1/borrows?status=borrowing&page=1&limit=10')
        .set('Authorization', `Bearer ${librarianToken}`);
      assert.equal(resLib.status, 200);
      assert.ok(resLib.body.data.length >= 2);

      const resReader = await request(app)
        .get('/api/v1/borrows')
        .set('Authorization', `Bearer ${reader1Token}`);
      assert.equal(resReader.status, 200);
      assert.ok(resReader.body.data.every((s) => s.reader_id === 3));
    });

    it('TC41 [GET /api/v1/borrows] Lỗi 400 khi status lọc không hợp lệ', async () => {
      const res = await request(app)
        .get('/api/v1/borrows?status=invalid_status')
        .set('Authorization', `Bearer ${librarianToken}`);
      assert.equal(res.status, 400);
    });

    it('TC42 [GET /api/v1/borrows/:id] Xem chi tiết phiếu mượn thành công', async () => {
      const res = await request(app)
        .get('/api/v1/borrows/7')
        .set('Authorization', `Bearer ${reader1Token}`);
      assert.equal(res.status, 200);
      assert.equal(res.body.data.slip_id, 7);
      assert.ok(res.body.data.items.length >= 1);
    });

    it('TC43 [GET /api/v1/borrows/:id] Lỗi 403 khi độc giả xem phiếu của người khác & 404 không tồn tại', async () => {
      const resForbid = await request(app)
        .get('/api/v1/borrows/5')
        .set('Authorization', `Bearer ${reader1Token}`);
      assert.equal(resForbid.status, 403);

      const res404 = await request(app)
        .get('/api/v1/borrows/99999')
        .set('Authorization', `Bearer ${librarianToken}`);
      assert.equal(res404.status, 404);
    });

    it('TC44 [POST /api/v1/borrows] Lập phiếu mượn thành công (sp_create_borrow_slip) và trừ tồn kho chính xác', async () => {
      const beforeBook5 = await request(app)
        .get('/api/v1/books/5')
        .set('Authorization', `Bearer ${librarianToken}`);
      const availBefore = beforeBook5.body.data.available_copies;

      const res = await request(app)
        .post('/api/v1/borrows')
        .set('Authorization', `Bearer ${librarianToken}`)
        .send({ reader_id: 7, book_ids: [5, 7], due_days: 10, note: 'Test transaction mượn sách' });
      assert.equal(res.status, 201);
      createdSlipId = res.body.data.slip_id;
      assert.equal(res.headers.location, `/api/v1/borrows/${createdSlipId}`);
      assert.equal(res.body.data.items.length, 2);

      const afterBook5 = await request(app)
        .get('/api/v1/books/5')
        .set('Authorization', `Bearer ${librarianToken}`);
      assert.equal(afterBook5.body.data.available_copies, availBefore - 1);
    });

    it('TC45 [POST /api/v1/borrows] Lỗi 422 khi sách hết tồn kho (Book 15) -> Transaction tự ROLLBACK toàn bộ', async () => {
      const beforeBook10 = await request(app)
        .get('/api/v1/books/10')
        .set('Authorization', `Bearer ${librarianToken}`);
      const availBefore = beforeBook10.body.data.available_copies;

      // Mượn sách 10 (còn hàng) + sách 15 (hết hàng) -> toàn bộ phải rollback!
      const res = await request(app)
        .post('/api/v1/borrows')
        .set('Authorization', `Bearer ${librarianToken}`)
        .send({ reader_id: 3, book_ids: [10, 15], due_days: 7 });
      assert.equal(res.status, 422);
      assert.equal(res.body.error.code, 'BUSINESS_RULE');

      // Xác nhận sách 10 KHÔNG bị trừ tồn kho do transaction đã rollback
      const afterBook10 = await request(app)
        .get('/api/v1/books/10')
        .set('Authorization', `Bearer ${librarianToken}`);
      assert.equal(afterBook10.body.data.available_copies, availBefore);
    });

    it('TC46 [POST /api/v1/borrows] Trigger trg_check_borrow_limit chặn mượn quá 5 cuốn (422) & thẻ tạm khóa (422)', async () => {
      // reader1 (id=3) đang mượn 2 cuốn, mượn thêm 4 cuốn -> tổng 6 > 5 -> Trigger chặn!
      const resLimit = await request(app)
        .post('/api/v1/borrows')
        .set('Authorization', `Bearer ${librarianToken}`)
        .send({ reader_id: 3, book_ids: [8, 10, 11, 12], due_days: 7 });
      assert.equal(resLimit.status, 422);
      assert.equal(resLimit.body.error.code, 'BUSINESS_RULE');
      assert.match(resLimit.body.error.message, /giới hạn/i);

      // reader6 (id=8) thẻ bị suspended -> 422
      const resSuspended = await request(app)
        .post('/api/v1/borrows')
        .set('Authorization', `Bearer ${librarianToken}`)
        .send({ reader_id: 8, book_ids: [8], due_days: 7 });
      assert.equal(resSuspended.status, 422);
      assert.equal(resSuspended.body.error.code, 'BUSINESS_RULE');
    });

    it('TC47 [PUT /api/v1/borrows/:id] Trả sách qua sp_return_borrow_slip thành công và hoàn lại tồn kho', async () => {
      const beforeBook5 = await request(app)
        .get('/api/v1/books/5')
        .set('Authorization', `Bearer ${librarianToken}`);
      const availBefore = beforeBook5.body.data.available_copies;

      const res = await request(app)
        .put(`/api/v1/borrows/${createdSlipId}`)
        .set('Authorization', `Bearer ${librarianToken}`)
        .send({ action: 'return' });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.status, 'returned');
      assert.ok(res.body.data.items.every((i) => i.item_status === 'returned'));

      const afterBook5 = await request(app)
        .get('/api/v1/books/5')
        .set('Authorization', `Bearer ${librarianToken}`);
      assert.equal(afterBook5.body.data.available_copies, availBefore + 1);
    });

    it('TC48 [PUT /api/v1/borrows/:id] Lỗi 422 khi trả lại phiếu đã trả & 400 khi thiếu trường cập nhật', async () => {
      const resDouble = await request(app)
        .put(`/api/v1/borrows/${createdSlipId}`)
        .set('Authorization', `Bearer ${librarianToken}`)
        .send({ action: 'return' });
      assert.equal(resDouble.status, 422);
      assert.equal(resDouble.body.error.code, 'BUSINESS_RULE');

      const resEmpty = await request(app)
        .put(`/api/v1/borrows/${createdSlipId}`)
        .set('Authorization', `Bearer ${librarianToken}`)
        .send({});
      assert.equal(resEmpty.status, 400);
    });

    it('TC49 [DELETE /api/v1/borrows/:id] Xóa phiếu đang mượn thành công (204) và tự hoàn tồn kho', async () => {
      const beforeBook12 = await request(app)
        .get('/api/v1/books/12')
        .set('Authorization', `Bearer ${librarianToken}`);
      const availBefore = beforeBook12.body.data.available_copies;

      // Tạo phiếu mượn sách 12 rồi xóa ngay để kiểm tra hoàn tồn kho
      const createRes = await request(app)
        .post('/api/v1/borrows')
        .set('Authorization', `Bearer ${librarianToken}`)
        .send({ reader_id: 7, book_ids: [12], due_days: 7 });
      assert.equal(createRes.status, 201);
      const tempSlipId = createRes.body.data.slip_id;

      const delRes = await request(app)
        .delete(`/api/v1/borrows/${tempSlipId}`)
        .set('Authorization', `Bearer ${librarianToken}`);
      assert.equal(delRes.status, 204);

      const afterBook12 = await request(app)
        .get('/api/v1/books/12')
        .set('Authorization', `Bearer ${librarianToken}`);
      assert.equal(afterBook12.body.data.available_copies, availBefore);

      // Xóa luôn phiếu createdSlipId đã trả
      const del2 = await request(app)
        .delete(`/api/v1/borrows/${createdSlipId}`)
        .set('Authorization', `Bearer ${librarianToken}`);
      assert.equal(del2.status, 204);
    });

    it('TC50 [DELETE /api/v1/borrows/:id] Lỗi 404 khi xóa phiếu không tồn tại & 403 khi độc giả gọi', async () => {
      const res404 = await request(app)
        .delete('/api/v1/borrows/99999')
        .set('Authorization', `Bearer ${librarianToken}`);
      assert.equal(res404.status, 404);

      const res403 = await request(app)
        .delete('/api/v1/borrows/7')
        .set('Authorization', `Bearer ${reader1Token}`);
      assert.equal(res403.status, 403);
    });
  });

  // ==========================================================================
  // NHÓM 6: BÁO CÁO THỐNG KÊ (3 endpoints — JOIN + GROUP BY)
  // ==========================================================================
  describe('6. Statistical Report APIs', () => {
    it('TC51 [GET /api/v1/reports/top-books] Thống kê top sách mượn nhiều nhất (lọc theo thể loại)', async () => {
      const res = await request(app)
        .get('/api/v1/reports/top-books?category_id=1&limit=5')
        .set('Authorization', `Bearer ${librarianToken}`);
      assert.equal(res.status, 200);
      assert.ok(res.body.data.length >= 1);
      assert.equal(res.body.data[0].category_id, 1);
      assert.ok(res.body.data[0].total_borrowed >= 1);
    });

    it('TC52 [GET /api/v1/reports/top-books] Lỗi 400 khi ngày sai định dạng & 403 khi độc giả truy cập', async () => {
      const res400 = await request(app)
        .get('/api/v1/reports/top-books?from=2026-99-99')
        .set('Authorization', `Bearer ${librarianToken}`);
      assert.equal(res400.status, 400);

      const res403 = await request(app)
        .get('/api/v1/reports/top-books')
        .set('Authorization', `Bearer ${reader1Token}`);
      assert.equal(res403.status, 403);
    });

    it('TC53 [GET /api/v1/reports/monthly-borrows] Thống kê lượt mượn theo tháng thành công', async () => {
      const res = await request(app)
        .get('/api/v1/reports/monthly-borrows')
        .set('Authorization', `Bearer ${librarianToken}`);
      assert.equal(res.status, 200);
      assert.ok(res.body.data.length >= 2);
      assert.match(res.body.data[0].month, /^\d{4}-\d{2}$/);
    });

    it('TC54 [GET /api/v1/reports/monthly-borrows] Lỗi 400 khi from > to & 403 khi độc giả truy cập', async () => {
      const res400 = await request(app)
        .get('/api/v1/reports/monthly-borrows?from=2026-12-31&to=2026-01-01')
        .set('Authorization', `Bearer ${librarianToken}`);
      assert.equal(res400.status, 400);

      const res403 = await request(app)
        .get('/api/v1/reports/monthly-borrows')
        .set('Authorization', `Bearer ${reader1Token}`);
      assert.equal(res403.status, 403);
    });

    it('TC55 [GET /api/v1/reports/overdue-readers] Thống kê độc giả quá hạn thành công', async () => {
      const res = await request(app)
        .get('/api/v1/reports/overdue-readers?min_overdue_days=1')
        .set('Authorization', `Bearer ${librarianToken}`);
      assert.equal(res.status, 200);
      assert.ok(res.body.data.length >= 2);
      assert.ok(res.body.data[0].max_overdue_days >= 1);
    });

    it('TC56 [GET /api/v1/reports/overdue-readers] Lỗi 400 khi min_overdue_days âm & 403 khi độc giả truy cập', async () => {
      const res400 = await request(app)
        .get('/api/v1/reports/overdue-readers?min_overdue_days=-5')
        .set('Authorization', `Bearer ${librarianToken}`);
      assert.equal(res400.status, 400);

      const res403 = await request(app)
        .get('/api/v1/reports/overdue-readers')
        .set('Authorization', `Bearer ${reader1Token}`);
      assert.equal(res403.status, 403);
    });
  });
});
