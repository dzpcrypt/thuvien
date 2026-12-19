/* ============================================================================
 * Frontend Quản lý Thư viện — Swiss Editorial Library UI
 * Giao tiếp 100% qua REST API bằng fetch()
 * ============================================================================ */

const API_BASE = window.location.protocol === 'file:' ? 'http://localhost:3000/api/v1' : '/api/v1';

const state = {
  token: localStorage.getItem('lib_token') || '',
  theme: localStorage.getItem('lib_theme') || 'light',
  booksView: localStorage.getItem('lib_books_view') || 'table',
  user: null,
  categoriesCache: [],
  authorsCache: [],
  lastBooksResponse: null,
  pages: { books: 1, categories: 1, borrows: 1, readers: 1 },
};

const SPINE_COLORS = ['#0f766e', '#1d4ed8', '#b45309', '#be123c', '#047857', '#6d28d9', '#ea580c'];

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDate(iso) {
  if (!iso) return '—';
  return String(iso).slice(0, 10);
}

function showToast(message, type = 'success') {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

function setBoxError(id, msg) {
  const el = document.getElementById(id);
  if (!el) return;
  if (!msg) {
    el.classList.add('hidden');
    el.textContent = '';
  } else {
    el.textContent = msg;
    el.classList.remove('hidden');
  }
}

function applyTheme(theme) {
  state.theme = theme;
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('lib_theme', theme);
}

async function apiFetch(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  } catch {
    throw new Error('Không thể kết nối tới Backend API (cổng 3000).');
  }

  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && path !== '/auth/login' && path !== '/auth/password') {
      handleForceLogout();
    }
    const errObj = data && typeof data.error === 'object' ? data.error : null;
    const errMsg = errObj ? errObj.message : (data.error || `Lỗi API (${res.status})`);
    const rawDetail = errObj ? errObj.details : data.details;
    const detail = rawDetail ? ` (${rawDetail})` : '';
    throw new Error(`${errMsg}${detail}`);
  }
  return data;
}

function renderPagination(containerId, pagination, onPageChange) {
  const el = document.getElementById(containerId);
  if (!el) return;
  const { page, limit, total, total_pages } = pagination;
  const start = total === 0 ? 0 : (page - 1) * limit + 1;
  const end = Math.min(page * limit, total);
  el.innerHTML = `
    <span>${start}–${end} / ${total} bản ghi (Trang ${page}/${Math.max(1, total_pages)})</span>
    <div class="pagination-controls">
      <button class="btn btn-outline btn-sm" ${page <= 1 ? 'disabled' : ''} data-p="${page - 1}">← Trước</button>
      <button class="btn btn-outline btn-sm" ${page >= total_pages ? 'disabled' : ''} data-p="${page + 1}">Sau →</button>
    </div>
  `;
  el.querySelectorAll('button[data-p]').forEach((btn) => {
    btn.addEventListener('click', () => onPageChange(Number(btn.dataset.p)));
  });
}

// ---------------- KPI Ribbon ----------------
async function loadKpiSummary() {
  try {
    const [allBooks, availBooks, borrowingSlips, overdueSlips] = await Promise.all([
      apiFetch('/books?limit=1'),
      apiFetch('/books?limit=1&available_only=true'),
      apiFetch('/borrows?limit=1&status=borrowing'),
      apiFetch('/borrows?limit=1&status=overdue'),
    ]);
    document.getElementById('kpi-total-books').textContent = allBooks.pagination.total;
    document.getElementById('kpi-available-books').textContent = availBooks.pagination.total;
    document.getElementById('kpi-active-slips').textContent = borrowingSlips.pagination.total;
    document.getElementById('kpi-overdue-slips').textContent = overdueSlips.pagination.total;
    document.getElementById('kpi-borrows-label').textContent =
      state.user.role === 'librarian' ? 'Phiếu đang mượn' : 'Phiếu của tôi';
  } catch { /* ignore */ }
}

// ---------------- Modal ----------------
function openModal(title, bodyHtml) {
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-body').innerHTML = bodyHtml;
  setBoxError('modal-error', '');
  document.getElementById('modal-overlay').classList.remove('hidden');
  const firstInput = document.querySelector('#modal-body input, #modal-body select, #modal-body textarea');
  if (firstInput) firstInput.focus();
}

window.closeModal = function () {
  document.getElementById('modal-overlay').classList.add('hidden');
};

// ---------------- Auth ----------------
function handleForceLogout() {
  state.token = '';
  state.user = null;
  localStorage.removeItem('lib_token');
  document.getElementById('app-view').classList.add('hidden');
  document.getElementById('login-view').classList.remove('hidden');
}

async function initSession() {
  if (!state.token) {
    handleForceLogout();
    return;
  }
  try {
    const res = await apiFetch('/auth/me');
    state.user = res.data;
    enterApp();
  } catch {
    handleForceLogout();
  }
}

function enterApp() {
  document.getElementById('login-view').classList.add('hidden');
  document.getElementById('app-view').classList.remove('hidden');

  const isLibrarian = state.user.role === 'librarian';
  document.getElementById('user-fullname').textContent = state.user.full_name;
  document.getElementById('user-role-label').textContent = isLibrarian ? 'Thủ thư' : 'Độc giả';

  const initials = (state.user.full_name || 'U')
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');
  document.getElementById('user-avatar').textContent = initials || 'U';

  document.querySelectorAll('.librarian-only').forEach((el) => {
    el.classList.toggle('hidden', !isLibrarian);
  });

  renderAccountProfile();
  applyBooksViewMode(state.booksView);
  Promise.all([loadReferenceLists(), loadKpiSummary()]).then(() => {
    switchTab('books');
  });
}

async function loadReferenceLists() {
  try {
    const [catRes, authRes] = await Promise.all([
      apiFetch('/categories?limit=100'),
      apiFetch('/authors'),
    ]);
    state.categoriesCache = catRes.data || [];
    state.authorsCache = authRes.data || [];

    const optionsHtml =
      '<option value="">Tất cả thể loại</option>' +
      state.categoriesCache
        .map((c) => `<option value="${c.category_id}">${escapeHtml(c.name)}</option>`)
        .join('');
    document.getElementById('books-category').innerHTML = optionsHtml;
    document.getElementById('report-category').innerHTML = optionsHtml;
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function switchTab(tabName) {
  document.querySelectorAll('.nav-pill').forEach((btn) => {
    const active = btn.dataset.tab === tabName;
    btn.classList.toggle('active', active);
    if (active) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });
  document.querySelectorAll('.tab-panel').forEach((panel) => {
    panel.classList.toggle('active', panel.id === `tab-${tabName}`);
  });

  if (tabName === 'books') loadBooks();
  else if (tabName === 'categories') loadCategories();
  else if (tabName === 'borrows') loadBorrows();
  else if (tabName === 'readers') loadReaders();
  else if (tabName === 'reports') loadReports();
  else if (tabName === 'account') renderAccountProfile();
}

function applyBooksViewMode(mode) {
  state.booksView = mode;
  localStorage.setItem('lib_books_view', mode);
  document.querySelectorAll('[data-books-view]').forEach((b) => {
    b.classList.toggle('active', b.dataset.booksView === mode);
  });
  document.getElementById('books-table-wrap').classList.toggle('hidden', mode !== 'table');
  document.getElementById('books-grid-wrap').classList.toggle('hidden', mode !== 'grid');
  if (state.lastBooksResponse) renderBooksViews(state.lastBooksResponse);
}

// ============================================================================
// TAB 1: SÁCH (TABLE + EDITORIAL GRID)
// ============================================================================
function renderStockMeter(avail, total) {
  const pct = total > 0 ? Math.round((avail / total) * 100) : 0;
  const cls = avail === 0 ? 'empty' : pct <= 35 ? 'low' : '';
  const text = avail === 0 ? `Hết (0/${total})` : `${avail} / ${total}`;
  return `
    <div class="stock-wrap">
      <span class="stock-label" style="${avail === 0 ? 'color:var(--danger);' : ''}">${text}</span>
      <div class="stock-bar"><div class="stock-fill ${cls}" style="width:${pct}%"></div></div>
    </div>
  `;
}

function renderBooksViews(res) {
  const isLib = state.user.role === 'librarian';
  const tbody = document.getElementById('books-tbody');
  const grid = document.getElementById('books-grid');

  if (res.data.length === 0) {
    tbody.innerHTML = `<tr><td colspan="${isLib ? 5 : 4}" class="empty-row">Không tìm thấy đầu sách phù hợp.</td></tr>`;
    grid.innerHTML = '<div class="surface-card card-body empty-row" style="grid-column:1/-1;">Không tìm thấy đầu sách phù hợp.</div>';
  } else {
    tbody.innerHTML = res.data
      .map((b) => {
        const authors = (b.authors || []).map((a) => a.full_name).join(', ') || 'Chưa rõ';
        const shelf = b.shelf_location ? ` · ${escapeHtml(b.shelf_location)}` : '';
        return `
          <tr>
            <td>
              <div class="cell-title">${escapeHtml(b.title)}</div>
              <div class="cell-meta">#${b.book_id} · <code>${escapeHtml(b.isbn)}</code> · ${escapeHtml(authors)}${shelf}</div>
            </td>
            <td><span class="tag tag-neutral">${escapeHtml(b.category_name)}</span></td>
            <td class="num-cell">${b.publish_year || '—'}</td>
            <td>${renderStockMeter(b.available_copies, b.total_copies)}</td>
            ${
              isLib
                ? `<td class="actions-cell">
                    <div class="action-group">
                      <button class="btn btn-outline btn-sm" onclick="openBookModal(${b.book_id})">Sửa</button>
                      <button class="btn btn-danger-ghost btn-sm" onclick="deleteBook(${b.book_id})">Xóa</button>
                    </div>
                  </td>`
                : ''
            }
          </tr>
        `;
      })
      .join('');

    grid.innerHTML = res.data
      .map((b) => {
        const authors = (b.authors || []).map((a) => a.full_name).join(', ') || 'Chưa rõ';
        const spine = SPINE_COLORS[(b.category_id - 1) % SPINE_COLORS.length];
        return `
          <article class="book-card" style="border-top-color:${spine}">
            <div class="book-card-top">
              <span class="tag tag-neutral">${escapeHtml(b.category_name)}</span>
              <span class="muted num-cell">${b.publish_year || '—'}</span>
            </div>
            <div>
              <h3 class="book-card-title">${escapeHtml(b.title)}</h3>
              <p class="book-card-authors">${escapeHtml(authors)}</p>
            </div>
            <div class="cell-meta"><code>${escapeHtml(b.isbn)}</code>${b.shelf_location ? ` · ${escapeHtml(b.shelf_location)}` : ''}</div>
            <div class="book-card-foot">
              ${renderStockMeter(b.available_copies, b.total_copies)}
              ${
                isLib
                  ? `<div class="action-group">
                      <button class="btn btn-outline btn-sm" onclick="openBookModal(${b.book_id})">Sửa</button>
                      <button class="btn btn-danger-ghost btn-sm" onclick="deleteBook(${b.book_id})">Xóa</button>
                    </div>`
                  : ''
              }
            </div>
          </article>
        `;
      })
      .join('');
  }

  renderPagination('books-pagination', res.pagination, (p) => loadBooks(p));
  renderPagination('books-grid-pagination', res.pagination, (p) => loadBooks(p));
}

async function loadBooks(page = state.pages.books) {
  state.pages.books = page;
  setBoxError('books-error', '');
  const q = document.getElementById('books-q').value.trim();
  const cat = document.getElementById('books-category').value;
  const [sortBy, order] = document.getElementById('books-sort').value.split(':');
  const avail = document.getElementById('books-available').checked;

  const qs = new URLSearchParams({ page, limit: 8, sortBy, order });
  if (q) qs.set('q', q);
  if (cat) qs.set('category_id', cat);
  if (avail) qs.set('available_only', 'true');

  try {
    const res = await apiFetch(`/books?${qs.toString()}`);
    state.lastBooksResponse = res;
    renderBooksViews(res);
  } catch (err) {
    setBoxError('books-error', err.message);
  }
}

window.openBookModal = async function (bookId = null) {
  let book = null;
  if (bookId) {
    try { book = (await apiFetch(`/books/${bookId}`)).data; }
    catch (err) { return showToast(err.message, 'error'); }
  }
  const selectedAuthorIds = new Set((book?.authors || []).map((a) => a.author_id));
  const catOptions = state.categoriesCache
    .map((c) => `<option value="${c.category_id}" ${book?.category_id === c.category_id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`)
    .join('');
  const authorChecks = state.authorsCache
    .map((a) => `
      <label class="checkbox-inline">
        <input type="checkbox" name="author_ids" value="${a.author_id}" ${selectedAuthorIds.has(a.author_id) ? 'checked' : ''} />
        ${escapeHtml(a.full_name)}
      </label>`)
    .join('');

  openModal(
    book ? `Chỉnh sửa sách #${book.book_id}` : 'Thêm đầu sách mới',
    `
    <form id="book-modal-form">
      <div class="form-row">
        <div class="form-group">
          <label for="f-isbn">ISBN *</label>
          <input id="f-isbn" name="isbn" type="text" required value="${escapeHtml(book?.isbn || '')}" placeholder="978-604-..." />
        </div>
        <div class="form-group">
          <label for="f-cat">Thể loại *</label>
          <select id="f-cat" name="category_id" required>${catOptions}</select>
        </div>
      </div>
      <div class="form-group">
        <label for="f-title">Tên sách *</label>
        <input id="f-title" name="title" type="text" required value="${escapeHtml(book?.title || '')}" />
      </div>
      <div class="form-row">
        <div class="form-group">
          <label for="f-pub">Nhà xuất bản</label>
          <input id="f-pub" name="publisher" type="text" value="${escapeHtml(book?.publisher || '')}" />
        </div>
        <div class="form-group">
          <label for="f-year">Năm xuất bản</label>
          <input id="f-year" name="publish_year" type="number" min="1800" max="2100" value="${book?.publish_year || 2025}" />
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label for="f-total">Tổng số bản *</label>
          <input id="f-total" name="total_copies" type="number" min="0" required value="${book?.total_copies ?? 3}" />
        </div>
        <div class="form-group">
          <label for="f-avail">Bản có sẵn *</label>
          <input id="f-avail" name="available_copies" type="number" min="0" required value="${book?.available_copies ?? 3}" />
        </div>
      </div>
      <div class="form-group">
        <label for="f-shelf">Vị trí kệ</label>
        <input id="f-shelf" name="shelf_location" type="text" value="${escapeHtml(book?.shelf_location || '')}" placeholder="Vd: Kệ A1" />
      </div>
      <div class="form-group">
        <label>Tác giả (Quan hệ N–N)</label>
        <div class="multi-check-list">${authorChecks}</div>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Hủy</button>
        <button type="submit" class="btn btn-primary">${book ? 'Lưu thay đổi' : 'Tạo sách'}</button>
      </div>
    </form>
  `
  );

  document.getElementById('book-modal-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    setBoxError('modal-error', '');
    const submitBtn = e.target.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    const fd = new FormData(e.target);
    const payload = {
      isbn: fd.get('isbn'),
      title: fd.get('title'),
      category_id: Number(fd.get('category_id')),
      publisher: fd.get('publisher') || null,
      publish_year: fd.get('publish_year') ? Number(fd.get('publish_year')) : null,
      total_copies: Number(fd.get('total_copies')),
      available_copies: Number(fd.get('available_copies')),
      shelf_location: fd.get('shelf_location') || null,
      author_ids: fd.getAll('author_ids').map(Number),
    };
    try {
      if (book) {
        await apiFetch(`/books/${book.book_id}`, { method: 'PUT', body: JSON.stringify(payload) });
        showToast('Cập nhật sách thành công');
      } else {
        await apiFetch('/books', { method: 'POST', body: JSON.stringify(payload) });
        showToast('Thêm sách mới thành công');
      }
      closeModal();
      loadBooks();
      loadKpiSummary();
    } catch (err) {
      setBoxError('modal-error', err.message);
    } finally {
      submitBtn.disabled = false;
    }
  });
};

window.deleteBook = async function (bookId) {
  if (!confirm(`Bạn chắc chắn muốn xóa sách #${bookId}?`)) return;
  try {
    await apiFetch(`/books/${bookId}`, { method: 'DELETE' });
    showToast('Đã xóa sách');
    loadBooks();
    loadKpiSummary();
  } catch (err) {
    showToast(err.message, 'error');
  }
};

// ============================================================================
// TAB 2: THỂ LOẠI
// ============================================================================
async function loadCategories(page = state.pages.categories) {
  state.pages.categories = page;
  setBoxError('categories-error', '');
  const q = document.getElementById('categories-q').value.trim();
  const qs = new URLSearchParams({ page, limit: 10 });
  if (q) qs.set('q', q);

  try {
    const res = await apiFetch(`/categories?${qs.toString()}`);
    const isLib = state.user.role === 'librarian';
    const tbody = document.getElementById('categories-tbody');
    if (res.data.length === 0) {
      tbody.innerHTML = `<tr><td colspan="${isLib ? 4 : 3}" class="empty-row">Không tìm thấy thể loại nào.</td></tr>`;
    } else {
      tbody.innerHTML = res.data
        .map(
          (c) => `
        <tr>
          <td class="nowrap-cell">
            <div class="cell-title">${escapeHtml(c.name)}</div>
            <div class="muted">#${c.category_id}</div>
          </td>
          <td>${escapeHtml(c.description || '—')}</td>
          <td class="num-cell"><span class="tag tag-teal">${c.book_count} đầu sách</span></td>
          ${
            isLib
              ? `<td class="actions-cell">
                  <div class="action-group">
                    <button class="btn btn-outline btn-sm" onclick="openCategoryModal(${c.category_id})">Sửa</button>
                    <button class="btn btn-danger-ghost btn-sm" onclick="deleteCategory(${c.category_id})">Xóa</button>
                  </div>
                </td>`
              : ''
          }
        </tr>`
        )
        .join('');
    }
    renderPagination('categories-pagination', res.pagination, (p) => loadCategories(p));
  } catch (err) {
    setBoxError('categories-error', err.message);
  }
}

window.openCategoryModal = async function (id = null) {
  let cat = null;
  if (id) {
    try { cat = (await apiFetch(`/categories/${id}`)).data; }
    catch (err) { return showToast(err.message, 'error'); }
  }
  openModal(
    cat ? `Sửa thể loại #${cat.category_id}` : 'Thêm thể loại mới',
    `
    <form id="cat-modal-form">
      <div class="form-group">
        <label for="f-cat-name">Tên thể loại *</label>
        <input id="f-cat-name" name="name" type="text" required value="${escapeHtml(cat?.name || '')}" />
      </div>
      <div class="form-group">
        <label for="f-cat-desc">Mô tả</label>
        <textarea id="f-cat-desc" name="description" rows="3">${escapeHtml(cat?.description || '')}</textarea>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Hủy</button>
        <button type="submit" class="btn btn-primary">Lưu</button>
      </div>
    </form>
  `
  );
  document.getElementById('cat-modal-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    setBoxError('modal-error', '');
    const submitBtn = e.target.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    const fd = new FormData(e.target);
    const payload = { name: fd.get('name'), description: fd.get('description') };
    try {
      if (id) {
        await apiFetch(`/categories/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
        showToast('Cập nhật thể loại thành công');
      } else {
        await apiFetch('/categories', { method: 'POST', body: JSON.stringify(payload) });
        showToast('Thêm thể loại thành công');
      }
      closeModal();
      await loadReferenceLists();
      loadCategories();
    } catch (err) {
      setBoxError('modal-error', err.message);
    } finally {
      submitBtn.disabled = false;
    }
  });
};

window.deleteCategory = async function (id) {
  if (!confirm(`Xóa thể loại #${id}?`)) return;
  try {
    await apiFetch(`/categories/${id}`, { method: 'DELETE' });
    showToast('Đã xóa thể loại');
    await loadReferenceLists();
    loadCategories();
  } catch (err) {
    showToast(err.message, 'error');
  }
};

// ============================================================================
// TAB 3: MƯỢN / TRẢ SÁCH
// ============================================================================
function slipStatusTag(status) {
  const map = {
    borrowing: ['tag-amber', 'Đang mượn'],
    returned: ['tag-teal', 'Đã trả'],
    overdue: ['tag-danger', 'Quá hạn'],
    cancelled: ['tag-neutral', 'Đã hủy'],
  };
  const [cls, label] = map[status] || ['tag-neutral', status];
  return `<span class="tag ${cls}">${label}</span>`;
}

async function loadBorrows(page = state.pages.borrows) {
  state.pages.borrows = page;
  setBoxError('borrows-error', '');
  const q = document.getElementById('borrows-q').value.trim();
  const status = document.getElementById('borrows-status').value;
  const qs = new URLSearchParams({ page, limit: 8, sortBy: 'slip_id', order: 'desc' });
  if (q) qs.set('q', q);
  if (status) qs.set('status', status);

  try {
    const res = await apiFetch(`/borrows?${qs.toString()}`);
    const isLib = state.user.role === 'librarian';
    const tbody = document.getElementById('borrows-tbody');

    if (res.data.length === 0) {
      tbody.innerHTML = `<tr><td colspan="${isLib ? 6 : 5}" class="empty-row">Không có phiếu mượn nào phù hợp.</td></tr>`;
    } else {
      tbody.innerHTML = res.data
        .map((s) => {
          const itemsHtml = (s.items || [])
            .map((i) => `<div>• ${escapeHtml(i.title)} <span class="muted">(${i.item_status === 'returned' ? 'đã trả' : 'đang mượn'})</span></div>`)
            .join('');
          const canReturn = s.status === 'borrowing' || s.status === 'overdue';
          return `
            <tr>
              <td class="num-cell"><strong>#${s.slip_id}</strong></td>
              <td class="nowrap-cell">
                <div class="cell-title">${escapeHtml(s.reader_name)}</div>
                <div class="muted"><code>${escapeHtml(s.card_number)}</code></div>
              </td>
              <td class="num-cell">
                <div>${formatDate(s.borrow_date)}</div>
                <div class="muted">Hạn: ${formatDate(s.due_date)}</div>
              </td>
              <td>${itemsHtml}</td>
              <td>${slipStatusTag(s.status)}</td>
              ${
                isLib
                  ? `<td class="actions-cell">
                      <div class="action-group">
                        ${canReturn ? `<button class="btn btn-success-soft btn-sm" onclick="returnBorrowSlip(${s.slip_id})">Trả sách</button>` : ''}
                        <button class="btn btn-danger-ghost btn-sm" onclick="deleteBorrowSlip(${s.slip_id})">Xóa</button>
                      </div>
                    </td>`
                  : ''
              }
            </tr>`;
        })
        .join('');
    }
    renderPagination('borrows-pagination', res.pagination, (p) => loadBorrows(p));
  } catch (err) {
    setBoxError('borrows-error', err.message);
  }
}

async function openBorrowModal() {
  try {
    const [readersRes, booksRes] = await Promise.all([
      apiFetch('/readers?limit=100'),
      apiFetch('/books?limit=100'),
    ]);
    const readerOpts = readersRes.data
      .map((r) => `<option value="${r.user_id}">${escapeHtml(r.card_number)} — ${escapeHtml(r.full_name)} (${r.active_borrows}/${r.max_borrow_limit}, ${r.card_status})</option>`)
      .join('');
    const bookChecks = booksRes.data
      .map((b) => `
        <label class="checkbox-inline">
          <input type="checkbox" name="book_ids" value="${b.book_id}" />
          #${b.book_id} — ${escapeHtml(b.title)} <span class="muted">(còn ${b.available_copies}/${b.total_copies})</span>
        </label>`)
      .join('');

    openModal(
      'Lập phiếu mượn sách mới',
      `
      <form id="borrow-modal-form">
        <div class="form-group">
          <label for="f-reader">Độc giả *</label>
          <select id="f-reader" name="reader_id" required>${readerOpts}</select>
        </div>
        <div class="form-group">
          <label>Chọn sách mượn * (hết bản hoặc vượt hạn mức sẽ tự Rollback)</label>
          <div class="multi-check-list" style="max-height:200px;">${bookChecks}</div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label for="f-due">Số ngày mượn (1–60) *</label>
            <input id="f-due" name="due_days" type="number" min="1" max="60" value="14" required />
          </div>
          <div class="form-group">
            <label for="f-note">Ghi chú</label>
            <input id="f-note" name="note" type="text" placeholder="Vd: Mượn ôn thi" />
          </div>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" onclick="closeModal()">Hủy</button>
          <button type="submit" class="btn btn-primary">Xác nhận mượn</button>
        </div>
      </form>
    `
    );

    document.getElementById('borrow-modal-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      setBoxError('modal-error', '');
      const fd = new FormData(e.target);
      const bookIds = fd.getAll('book_ids').map(Number);
      if (bookIds.length === 0) return setBoxError('modal-error', 'Vui lòng chọn ít nhất 1 cuốn sách.');
      const submitBtn = e.target.querySelector('button[type="submit"]');
      submitBtn.disabled = true;
      try {
        await apiFetch('/borrows', {
          method: 'POST',
          body: JSON.stringify({
            reader_id: Number(fd.get('reader_id')),
            book_ids: bookIds,
            due_days: Number(fd.get('due_days')),
            note: fd.get('note') || null,
          }),
        });
        showToast('Lập phiếu mượn thành công và đã trừ tồn kho!');
        closeModal();
        loadBorrows();
        loadKpiSummary();
      } catch (err) {
        setBoxError('modal-error', err.message);
      } finally {
        submitBtn.disabled = false;
      }
    });
  } catch (err) {
    showToast(err.message, 'error');
  }
}

window.returnBorrowSlip = async function (slipId) {
  if (!confirm(`Xác nhận trả toàn bộ sách của phiếu #${slipId}?`)) return;
  try {
    await apiFetch(`/borrows/${slipId}`, { method: 'PUT', body: JSON.stringify({ action: 'return' }) });
    showToast(`Đã trả sách và hoàn kho cho phiếu #${slipId}`);
    loadBorrows();
    loadKpiSummary();
  } catch (err) {
    showToast(err.message, 'error');
  }
};

window.deleteBorrowSlip = async function (slipId) {
  if (!confirm(`Xóa phiếu mượn #${slipId}? (Sách chưa trả sẽ tự hoàn kho)`)) return;
  try {
    await apiFetch(`/borrows/${slipId}`, { method: 'DELETE' });
    showToast(`Đã xóa phiếu #${slipId}`);
    loadBorrows();
    loadKpiSummary();
  } catch (err) {
    showToast(err.message, 'error');
  }
};

// ============================================================================
// TAB 4: ĐỘC GIẢ
// ============================================================================
async function loadReaders(page = state.pages.readers) {
  state.pages.readers = page;
  setBoxError('readers-error', '');
  const q = document.getElementById('readers-q').value.trim();
  const status = document.getElementById('readers-status').value;
  const qs = new URLSearchParams({ page, limit: 8 });
  if (q) qs.set('q', q);
  if (status) qs.set('card_status', status);

  try {
    const res = await apiFetch(`/readers?${qs.toString()}`);
    const tbody = document.getElementById('readers-tbody');
    if (res.data.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" class="empty-row">Không tìm thấy độc giả nào.</td></tr>';
    } else {
      tbody.innerHTML = res.data
        .map((r) => {
          const tagCls = r.card_status === 'active' ? 'tag-teal' : r.card_status === 'suspended' ? 'tag-danger' : 'tag-amber';
          const statusLabel = r.card_status === 'active' ? 'Hoạt động' : r.card_status === 'suspended' ? 'Tạm khóa' : 'Hết hạn';
          return `
            <tr>
              <td class="nowrap-cell">
                <div class="cell-title">${escapeHtml(r.full_name)}</div>
                <div class="cell-meta">#${r.user_id} · <code>${escapeHtml(r.card_number)}</code> · @${escapeHtml(r.username)}</div>
              </td>
              <td>
                <div>${escapeHtml(r.email)}</div>
                <div class="muted">${escapeHtml(r.phone || '—')}</div>
              </td>
              <td class="num-cell"><strong>${r.active_borrows}</strong> / ${r.max_borrow_limit}</td>
              <td><span class="tag ${tagCls}">${statusLabel}</span></td>
              <td class="actions-cell">
                <div class="action-group">
                  <button class="btn btn-outline btn-sm" onclick="openReaderModal(${r.user_id})">Sửa</button>
                  <button class="btn btn-danger-ghost btn-sm" onclick="deleteReader(${r.user_id})">Xóa</button>
                </div>
              </td>
            </tr>`;
        })
        .join('');
    }
    renderPagination('readers-pagination', res.pagination, (p) => loadReaders(p));
  } catch (err) {
    setBoxError('readers-error', err.message);
  }
}

window.openReaderModal = async function (readerId = null) {
  let reader = null;
  if (readerId) {
    try { reader = (await apiFetch(`/readers/${readerId}`)).data; }
    catch (err) { return showToast(err.message, 'error'); }
  }
  openModal(
    reader ? `Cập nhật độc giả #${reader.user_id}` : 'Thêm độc giả mới',
    `
    <form id="reader-modal-form">
      ${
        !reader
          ? `<div class="form-row">
              <div class="form-group">
                <label for="f-u">Username *</label>
                <input id="f-u" name="username" type="text" required minlength="3" />
              </div>
              <div class="form-group">
                <label for="f-p">Mật khẩu *</label>
                <input id="f-p" name="password" type="password" required minlength="6" value="reader123" />
              </div>
            </div>`
          : ''
      }
      <div class="form-row">
        <div class="form-group">
          <label for="f-fn">Họ và tên *</label>
          <input id="f-fn" name="full_name" type="text" required value="${escapeHtml(reader?.full_name || '')}" />
        </div>
        <div class="form-group">
          <label for="f-cn">Mã thẻ *</label>
          <input id="f-cn" name="card_number" type="text" required value="${escapeHtml(reader?.card_number || '')}" placeholder="DG-2026-010" />
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label for="f-em">Email *</label>
          <input id="f-em" name="email" type="email" required value="${escapeHtml(reader?.email || '')}" />
        </div>
        <div class="form-group">
          <label for="f-ph">Số điện thoại</label>
          <input id="f-ph" name="phone" type="text" value="${escapeHtml(reader?.phone || '')}" />
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label for="f-lim">Hạn mức (1–20)</label>
          <input id="f-lim" name="max_borrow_limit" type="number" min="1" max="20" value="${reader?.max_borrow_limit ?? 5}" />
        </div>
        <div class="form-group">
          <label for="f-st">Trạng thái thẻ</label>
          <select id="f-st" name="card_status">
            <option value="active" ${reader?.card_status === 'active' ? 'selected' : ''}>Hoạt động (active)</option>
            <option value="suspended" ${reader?.card_status === 'suspended' ? 'selected' : ''}>Tạm khóa (suspended)</option>
            <option value="expired" ${reader?.card_status === 'expired' ? 'selected' : ''}>Hết hạn (expired)</option>
          </select>
        </div>
      </div>
      <div class="form-group">
        <label for="f-addr">Địa chỉ</label>
        <input id="f-addr" name="address" type="text" value="${escapeHtml(reader?.address || '')}" />
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-secondary" onclick="closeModal()">Hủy</button>
        <button type="submit" class="btn btn-primary">${reader ? 'Lưu thay đổi' : 'Tạo độc giả'}</button>
      </div>
    </form>
  `
  );

  document.getElementById('reader-modal-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    setBoxError('modal-error', '');
    const submitBtn = e.target.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    const fd = new FormData(e.target);
    const payload = {
      full_name: fd.get('full_name'),
      card_number: fd.get('card_number'),
      email: fd.get('email'),
      phone: fd.get('phone') || null,
      max_borrow_limit: Number(fd.get('max_borrow_limit')),
      card_status: fd.get('card_status'),
      address: fd.get('address') || null,
    };
    if (!reader) {
      payload.username = fd.get('username');
      payload.password = fd.get('password');
    }
    try {
      if (reader) {
        await apiFetch(`/readers/${reader.user_id}`, { method: 'PUT', body: JSON.stringify(payload) });
        showToast('Cập nhật độc giả thành công');
      } else {
        await apiFetch('/readers', { method: 'POST', body: JSON.stringify(payload) });
        showToast('Thêm độc giả thành công');
      }
      closeModal();
      loadReaders();
    } catch (err) {
      setBoxError('modal-error', err.message);
    } finally {
      submitBtn.disabled = false;
    }
  });
};

window.deleteReader = async function (id) {
  if (!confirm(`Xóa độc giả #${id}?`)) return;
  try {
    await apiFetch(`/readers/${id}`, { method: 'DELETE' });
    showToast('Đã xóa độc giả');
    loadReaders();
  } catch (err) {
    showToast(err.message, 'error');
  }
};

// ============================================================================
// TAB 5: BÁO CÁO THỐNG KÊ
// ============================================================================
async function loadReports() {
  setBoxError('reports-error', '');
  const from = document.getElementById('report-from').value;
  const to = document.getElementById('report-to').value;
  const cat = document.getElementById('report-category').value;

  const qsBook = new URLSearchParams();
  const qsOverdue = new URLSearchParams();
  if (from) { qsBook.set('from', from); qsOverdue.set('from', from); }
  if (to) { qsBook.set('to', to); qsOverdue.set('to', to); }
  if (cat) qsBook.set('category_id', cat);

  try {
    const [topRes, monthRes, overdueRes] = await Promise.all([
      apiFetch(`/reports/top-books?${qsBook.toString()}`),
      apiFetch(`/reports/monthly-borrows?${qsBook.toString()}`),
      apiFetch(`/reports/overdue-readers?${qsOverdue.toString()}`),
    ]);

    const topSlice = topRes.data.slice(0, 5);
    const maxBorrowed = Math.max(1, ...topSlice.map((r) => r.total_borrowed));
    document.getElementById('chart-top-books').innerHTML =
      topSlice.length === 0
        ? '<div class="muted">Chưa có dữ liệu biểu đồ.</div>'
        : topSlice
            .map((r) => {
              const pct = Math.round((r.total_borrowed / maxBorrowed) * 100);
              return `
                <div class="bar-row" title="${escapeHtml(r.title)}: ${r.total_borrowed} lượt">
                  <div class="bar-meta">
                    <span class="bar-label">${escapeHtml(r.title)}</span>
                    <span class="bar-val">${r.total_borrowed} lượt</span>
                  </div>
                  <div class="bar-track"><div class="bar-teal" style="width:${pct}%"></div></div>
                </div>`;
            })
            .join('');

    document.getElementById('report-top-books').innerHTML =
      topRes.data.length === 0
        ? '<tr><td colspan="4" class="empty-row">Chưa có dữ liệu.</td></tr>'
        : topRes.data
            .map((r) => `
              <tr>
                <td><div class="cell-title">${escapeHtml(r.title)}</div><div class="muted"><code>${escapeHtml(r.isbn)}</code></div></td>
                <td>${escapeHtml(r.category_name)}</td>
                <td class="num-cell"><span class="tag tag-teal">${r.total_borrowed}</span></td>
                <td class="num-cell">${r.available_copies}/${r.total_copies}</td>
              </tr>`)
            .join('');

    const maxMonth = Math.max(1, ...monthRes.data.map((m) => m.total_books_borrowed));
    document.getElementById('chart-monthly').innerHTML =
      monthRes.data.length === 0
        ? '<div class="muted">Chưa có dữ liệu theo tháng.</div>'
        : monthRes.data
            .map((m) => {
              const retPct = Math.round((m.returned_books / maxMonth) * 100);
              const actPct = Math.round((m.active_books / maxMonth) * 100);
              return `
                <div class="bar-row" title="Tháng ${escapeHtml(m.month)}: ${m.returned_books} đã trả, ${m.active_books} đang giữ">
                  <div class="bar-meta">
                    <span class="bar-label">Tháng ${escapeHtml(m.month)} (${m.total_slips} phiếu)</span>
                    <span class="bar-val">${m.total_books_borrowed} cuốn</span>
                  </div>
                  <div class="bar-track">
                    <div class="bar-teal" style="width:${retPct}%"></div>
                    <div class="bar-amber" style="width:${actPct}%"></div>
                  </div>
                </div>`;
            })
            .join('');

    document.getElementById('report-monthly').innerHTML =
      monthRes.data.length === 0
        ? '<tr><td colspan="6" class="empty-row">Chưa có dữ liệu.</td></tr>'
        : monthRes.data
            .map((m) => `
              <tr>
                <td class="num-cell"><strong>${escapeHtml(m.month)}</strong></td>
                <td class="num-cell">${m.total_slips}</td>
                <td class="num-cell"><strong>${m.total_books_borrowed}</strong></td>
                <td class="num-cell"><span class="tag tag-teal">${m.returned_books}</span></td>
                <td class="num-cell"><span class="tag tag-amber">${m.active_books}</span></td>
                <td class="num-cell"><span class="tag ${m.overdue_slips > 0 ? 'tag-danger' : 'tag-neutral'}">${m.overdue_slips}</span></td>
              </tr>`)
            .join('');

    document.getElementById('report-overdue').innerHTML =
      overdueRes.data.length === 0
        ? '<tr><td colspan="5" class="empty-row">Không có độc giả nào quá hạn.</td></tr>'
        : overdueRes.data
            .map((o) => `
              <tr>
                <td class="nowrap-cell">
                  <div class="cell-title">${escapeHtml(o.full_name)}</div>
                  <div class="muted"><code>${escapeHtml(o.card_number)}</code></div>
                </td>
                <td>
                  <div>${escapeHtml(o.email)}</div>
                  <div class="muted">${escapeHtml(o.phone || '—')}</div>
                </td>
                <td class="num-cell"><strong>${o.overdue_slips}</strong> phiếu · <strong>${o.overdue_books}</strong> cuốn</td>
                <td class="num-cell">${formatDate(o.earliest_due_date)}</td>
                <td class="num-cell"><span class="tag tag-danger">${o.max_overdue_days} ngày</span></td>
              </tr>`)
            .join('');
  } catch (err) {
    setBoxError('reports-error', err.message);
  }
}

// ============================================================================
// TAB 6: TÀI KHOẢN
// ============================================================================
function renderAccountProfile() {
  const u = state.user;
  if (!u) return;
  const rows = [
    ['Họ và tên', u.full_name],
    ['Tên đăng nhập', u.username],
    ['Email', u.email],
    ['Số điện thoại', u.phone || '—'],
    ['Vai trò', u.role === 'librarian' ? 'Thủ thư (librarian)' : 'Độc giả (reader)'],
  ];
  if (u.librarian) {
    rows.push(['Mã nhân viên', u.librarian.employee_code]);
    rows.push(['Bộ phận', u.librarian.department]);
  }
  if (u.reader) {
    rows.push(['Mã thẻ độc giả', u.reader.card_number]);
    rows.push(['Trạng thái thẻ', u.reader.card_status]);
    rows.push(['Sách đang mượn / Hạn mức', `${u.reader.active_borrows} / ${u.reader.max_borrow_limit}`]);
  }
  document.getElementById('account-profile').innerHTML = rows
    .map(([k, v]) => `<div class="profile-row"><span class="muted">${k}</span><strong>${escapeHtml(v)}</strong></div>`)
    .join('');
}

// ---------------- Khởi động ----------------
document.addEventListener('DOMContentLoaded', () => {
  applyTheme(state.theme);

  document.querySelectorAll('.theme-toggle-btn').forEach((btn) => {
    btn.addEventListener('click', () => applyTheme(state.theme === 'dark' ? 'light' : 'dark'));
  });

  document.getElementById('toggle-password-btn').addEventListener('click', (e) => {
    const input = document.getElementById('login-password');
    const isPwd = input.type === 'password';
    input.type = isPwd ? 'text' : 'password';
    e.currentTarget.setAttribute('aria-pressed', String(isPwd));
  });

  document.querySelectorAll('[data-demo-user]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.getElementById('login-username').value = btn.dataset.demoUser;
      document.getElementById('login-password').value = btn.dataset.demoPass;
    });
  });

  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    setBoxError('login-error', '');
    const username = document.getElementById('login-username').value.trim();
    const password = document.getElementById('login-password').value;
    if (!username || !password) return setBoxError('login-error', 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.');
    const btn = document.getElementById('login-submit-btn');
    btn.disabled = true;
    btn.textContent = 'Đang đăng nhập...';
    try {
      const res = await apiFetch('/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) });
      state.token = res.token;
      state.user = res.user;
      localStorage.setItem('lib_token', state.token);
      showToast(`Chào mừng ${res.user.full_name}!`);
      enterApp();
    } catch (err) {
      setBoxError('login-error', err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Tiếp tục';
    }
  });

  document.getElementById('btn-logout').addEventListener('click', async () => {
    try { await apiFetch('/auth/logout', { method: 'POST' }); } catch { /* ignore */ }
    handleForceLogout();
    showToast('Đã đăng xuất');
  });

  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
  document.querySelectorAll('[data-tab-jump]').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tabJump));
  });
  document.querySelectorAll('[data-books-view]').forEach((btn) => {
    btn.addEventListener('click', () => applyBooksViewMode(btn.dataset.booksView));
  });

  document.getElementById('modal-close').addEventListener('click', closeModal);
  document.getElementById('modal-overlay').addEventListener('click', (e) => {
    if (e.target.id === 'modal-overlay') closeModal();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

  // Lọc tức thì khi đổi dropdown / checkbox và tìm kiếm mượt (debounce 250ms)
  const debounce = (fn, ms = 250) => {
    let t;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...args), ms);
    };
  };

  document.getElementById('books-q').addEventListener('keydown', (e) => { if (e.key === 'Enter') loadBooks(1); });
  document.getElementById('books-q').addEventListener('input', debounce(() => loadBooks(1)));
  document.getElementById('books-category').addEventListener('change', () => loadBooks(1));
  document.getElementById('books-sort').addEventListener('change', () => loadBooks(1));
  document.getElementById('books-available').addEventListener('change', () => loadBooks(1));

  document.getElementById('categories-q').addEventListener('keydown', (e) => { if (e.key === 'Enter') loadCategories(1); });
  document.getElementById('categories-q').addEventListener('input', debounce(() => loadCategories(1)));

  document.getElementById('borrows-q').addEventListener('keydown', (e) => { if (e.key === 'Enter') loadBorrows(1); });
  document.getElementById('borrows-q').addEventListener('input', debounce(() => loadBorrows(1)));
  document.getElementById('borrows-status').addEventListener('change', () => loadBorrows(1));

  document.getElementById('readers-q').addEventListener('keydown', (e) => { if (e.key === 'Enter') loadReaders(1); });
  document.getElementById('readers-q').addEventListener('input', debounce(() => loadReaders(1)));
  document.getElementById('readers-status').addEventListener('change', () => loadReaders(1));

  document.getElementById('report-from').addEventListener('change', loadReports);
  document.getElementById('report-to').addEventListener('change', loadReports);
  document.getElementById('report-category').addEventListener('change', loadReports);

  document.getElementById('books-search-btn').addEventListener('click', () => loadBooks(1));
  document.getElementById('btn-add-book').addEventListener('click', () => openBookModal(null));
  document.getElementById('categories-search-btn').addEventListener('click', () => loadCategories(1));
  document.getElementById('btn-add-category').addEventListener('click', () => openCategoryModal(null));
  document.getElementById('borrows-search-btn').addEventListener('click', () => loadBorrows(1));
  document.getElementById('btn-add-borrow').addEventListener('click', openBorrowModal);
  document.getElementById('readers-search-btn').addEventListener('click', () => loadReaders(1));
  document.getElementById('btn-add-reader').addEventListener('click', () => openReaderModal(null));
  document.getElementById('report-run-btn').addEventListener('click', loadReports);

  document.getElementById('password-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    setBoxError('password-error', '');
    const btn = e.target.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      await apiFetch('/auth/password', {
        method: 'PUT',
        body: JSON.stringify({
          current_password: document.getElementById('cur-password').value,
          new_password: document.getElementById('new-password').value,
        }),
      });
      e.target.reset();
      showToast('Đổi mật khẩu thành công!');
    } catch (err) {
      setBoxError('password-error', err.message);
    } finally {
      btn.disabled = false;
    }
  });

  initSession();
});
