const express = require('express');
const db = require('../config/db');
const { authenticate, requireRole } = require('../middleware/auth');
const { AppError } = require('../middleware/errorHandler');
const { parsePositiveInt, parsePaginationAndSort } = require('../utils/pagination');

const router = express.Router();

const SORT_COLUMNS = {
  book_id: 'b.book_id',
  title: 'b.title',
  publish_year: 'b.publish_year',
  available_copies: 'b.available_copies',
  total_copies: 'b.total_copies',
  created_at: 'b.created_at',
};

async function fetchBookById(client, bookId) {
  const res = await client.query(
    `SELECT b.book_id, b.isbn, b.title, b.category_id, c.name AS category_name,
            b.publish_year, b.publisher, b.total_copies, b.available_copies,
            b.shelf_location, b.description, b.created_at,
            COALESCE(
              json_agg(
                json_build_object('author_id', a.author_id, 'full_name', a.full_name)
                ORDER BY a.full_name
              ) FILTER (WHERE a.author_id IS NOT NULL),
              '[]'::json
            ) AS authors
     FROM books b
     JOIN categories c ON c.category_id = b.category_id
     LEFT JOIN book_authors ba ON ba.book_id = b.book_id
     LEFT JOIN authors a ON a.author_id = ba.author_id
     WHERE b.book_id = $1
     GROUP BY b.book_id, c.name`,
    [bookId]
  );
  return res.rows[0] || null;
}

// GET /api/books
router.get('/', authenticate, async (req, res, next) => {
  try {
    const { page, limit, offset, orderByClause } = parsePaginationAndSort(
      req.query,
      SORT_COLUMNS,
      'book_id'
    );

    const conditions = [];
    const params = [];

    if (req.query.q && String(req.query.q).trim() !== '') {
      params.push(`%${String(req.query.q).trim()}%`);
      const idx = params.length;
      conditions.push(`(
        LOWER(b.title) LIKE LOWER($${idx})
        OR b.isbn ILIKE $${idx}
        OR COALESCE(b.publisher, '') ILIKE $${idx}
        OR EXISTS (
          SELECT 1 FROM book_authors ba2
          JOIN authors a2 ON a2.author_id = ba2.author_id
          WHERE ba2.book_id = b.book_id AND a2.full_name ILIKE $${idx}
        )
      )`);
    }

    if (req.query.category_id !== undefined && req.query.category_id !== '') {
      const categoryId = parsePositiveInt(req.query.category_id, 'category_id');
      params.push(categoryId);
      conditions.push(`b.category_id = $${params.length}`);
    }

    if (req.query.publish_year !== undefined && req.query.publish_year !== '') {
      const year = Number(req.query.publish_year);
      if (!Number.isInteger(year) || year < 1800 || year > 2100) {
        throw new AppError(400, 'Tham số publish_year không hợp lệ');
      }
      params.push(year);
      conditions.push(`b.publish_year = $${params.length}`);
    }

    if (req.query.available_only === 'true') {
      conditions.push('b.available_copies > 0');
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countRes = await db.query(
      `SELECT COUNT(*)::INT AS total FROM books b ${whereClause}`,
      params
    );
    const total = countRes.rows[0].total;

    const listParams = [...params, limit, offset];
    const dataRes = await db.query(
      `SELECT b.book_id, b.isbn, b.title, b.category_id, c.name AS category_name,
              b.publish_year, b.publisher, b.total_copies, b.available_copies,
              b.shelf_location, b.description, b.created_at,
              COALESCE(
                json_agg(
                  json_build_object('author_id', a.author_id, 'full_name', a.full_name)
                  ORDER BY a.full_name
                ) FILTER (WHERE a.author_id IS NOT NULL),
                '[]'::json
              ) AS authors
       FROM books b
       JOIN categories c ON c.category_id = b.category_id
       LEFT JOIN book_authors ba ON ba.book_id = b.book_id
       LEFT JOIN authors a ON a.author_id = ba.author_id
       ${whereClause}
       GROUP BY b.book_id, c.name
       ORDER BY ${orderByClause}
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      listParams
    );

    return res.status(200).json({
      data: dataRes.rows,
      pagination: {
        page,
        limit,
        total,
        total_pages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/books/:id
router.get('/:id', authenticate, async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'id');
    const book = await fetchBookById(db, id);
    if (!book) {
      throw new AppError(404, `Không tìm thấy sách có mã ${id}`);
    }
    return res.status(200).json({ data: book });
  } catch (err) {
    return next(err);
  }
});

// POST /api/books
router.post('/', authenticate, requireRole('librarian'), async (req, res, next) => {
  try {
    const {
      isbn,
      title,
      category_id,
      publish_year,
      publisher,
      total_copies,
      available_copies,
      shelf_location,
      description,
      author_ids,
    } = req.body || {};

    if (!isbn || typeof isbn !== 'string' || isbn.trim().length < 5) {
      throw new AppError(400, 'Mã ISBN là bắt buộc và phải có ít nhất 5 ký tự');
    }
    if (!title || typeof title !== 'string' || title.trim().length < 2) {
      throw new AppError(400, 'Tên sách là bắt buộc và phải có ít nhất 2 ký tự');
    }
    const catId = parsePositiveInt(category_id, 'category_id');

    const total = total_copies !== undefined ? Number(total_copies) : 1;
    const avail = available_copies !== undefined ? Number(available_copies) : total;
    if (!Number.isInteger(total) || total < 0) {
      throw new AppError(400, 'total_copies phải là số nguyên >= 0');
    }
    if (!Number.isInteger(avail) || avail < 0 || avail > total) {
      throw new AppError(400, 'available_copies phải nằm trong khoảng 0 đến total_copies');
    }
    if (publish_year !== undefined && publish_year !== null && publish_year !== '') {
      const y = Number(publish_year);
      if (!Number.isInteger(y) || y < 1800 || y > 2100) {
        throw new AppError(400, 'publish_year phải nằm trong khoảng 1800 đến 2100');
      }
    }

    const uniqueAuthors = Array.isArray(author_ids)
      ? [...new Set(author_ids.map((a) => parsePositiveInt(a, 'author_ids[]')))]
      : [];

    const createdBook = await db.withTransaction(async (client) => {
      const catCheck = await client.query('SELECT 1 FROM categories WHERE category_id = $1', [catId]);
      if (catCheck.rowCount === 0) {
        throw new AppError(404, `Không tìm thấy thể loại có mã ${catId}`);
      }

      const insertRes = await client.query(
        `INSERT INTO books (isbn, title, category_id, publish_year, publisher, total_copies, available_copies, shelf_location, description)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING book_id`,
        [
          isbn.trim(),
          title.trim(),
          catId,
          publish_year ? Number(publish_year) : null,
          publisher ? String(publisher).trim() : null,
          total,
          avail,
          shelf_location ? String(shelf_location).trim() : null,
          description ? String(description).trim() : null,
        ]
      );
      const bookId = insertRes.rows[0].book_id;

      for (const authorId of uniqueAuthors) {
        const aCheck = await client.query('SELECT 1 FROM authors WHERE author_id = $1', [authorId]);
        if (aCheck.rowCount === 0) {
          throw new AppError(404, `Không tìm thấy tác giả có mã ${authorId}`);
        }
        await client.query(
          'INSERT INTO book_authors (book_id, author_id) VALUES ($1, $2)',
          [bookId, authorId]
        );
      }

      return fetchBookById(client, bookId);
    });

    return res
      .status(201)
      .location(`/api/v1/books/${createdBook.book_id}`)
      .json({ data: createdBook });
  } catch (err) {
    return next(err);
  }
});

// PUT /api/books/:id
router.put('/:id', authenticate, requireRole('librarian'), async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'id');
    const {
      isbn,
      title,
      category_id,
      publish_year,
      publisher,
      total_copies,
      available_copies,
      shelf_location,
      description,
      author_ids,
    } = req.body || {};

    if (!isbn || typeof isbn !== 'string' || isbn.trim().length < 5) {
      throw new AppError(400, 'Mã ISBN là bắt buộc và phải có ít nhất 5 ký tự');
    }
    if (!title || typeof title !== 'string' || title.trim().length < 2) {
      throw new AppError(400, 'Tên sách là bắt buộc và phải có ít nhất 2 ký tự');
    }
    const catId = parsePositiveInt(category_id, 'category_id');

    const total = Number(total_copies);
    const avail = Number(available_copies);
    if (!Number.isInteger(total) || total < 0) {
      throw new AppError(400, 'total_copies phải là số nguyên >= 0');
    }
    if (!Number.isInteger(avail) || avail < 0 || avail > total) {
      throw new AppError(400, 'available_copies phải nằm trong khoảng 0 đến total_copies');
    }

    const updatedBook = await db.withTransaction(async (client) => {
      const existing = await client.query('SELECT book_id FROM books WHERE book_id = $1', [id]);
      if (existing.rowCount === 0) {
        throw new AppError(404, `Không tìm thấy sách có mã ${id}`);
      }

      const catCheck = await client.query('SELECT 1 FROM categories WHERE category_id = $1', [catId]);
      if (catCheck.rowCount === 0) {
        throw new AppError(404, `Không tìm thấy thể loại có mã ${catId}`);
      }

      await client.query(
        `UPDATE books
         SET isbn = $1, title = $2, category_id = $3, publish_year = $4,
             publisher = $5, total_copies = $6, available_copies = $7,
             shelf_location = $8, description = $9
         WHERE book_id = $10`,
        [
          isbn.trim(),
          title.trim(),
          catId,
          publish_year ? Number(publish_year) : null,
          publisher ? String(publisher).trim() : null,
          total,
          avail,
          shelf_location ? String(shelf_location).trim() : null,
          description ? String(description).trim() : null,
          id,
        ]
      );

      if (Array.isArray(author_ids)) {
        const uniqueAuthors = [...new Set(author_ids.map((a) => parsePositiveInt(a, 'author_ids[]')))];
        await client.query('DELETE FROM book_authors WHERE book_id = $1', [id]);
        for (const authorId of uniqueAuthors) {
          const aCheck = await client.query('SELECT 1 FROM authors WHERE author_id = $1', [authorId]);
          if (aCheck.rowCount === 0) {
            throw new AppError(404, `Không tìm thấy tác giả có mã ${authorId}`);
          }
          await client.query(
            'INSERT INTO book_authors (book_id, author_id) VALUES ($1, $2)',
            [id, authorId]
          );
        }
      }

      return fetchBookById(client, id);
    });

    return res.status(200).json({ data: updatedBook });
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/books/:id
router.delete('/:id', authenticate, requireRole('librarian'), async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id, 'id');
    const result = await db.query('DELETE FROM books WHERE book_id = $1 RETURNING book_id', [id]);
    if (result.rowCount === 0) {
      throw new AppError(404, `Không tìm thấy sách có mã ${id}`);
    }
    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
