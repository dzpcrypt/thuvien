const path = require('path');
const express = require('express');
const cors = require('cors');
const swaggerUi = require('swagger-ui-express');
const swaggerSpec = require('./docs/swagger');
const { errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./routes/auth.routes');
const categoriesRoutes = require('./routes/categories.routes');
const authorsRoutes = require('./routes/authors.routes');
const booksRoutes = require('./routes/books.routes');
const readersRoutes = require('./routes/readers.routes');
const borrowsRoutes = require('./routes/borrows.routes');
const reportsRoutes = require('./routes/reports.routes');

const app = express();

app.use(cors());
app.use(express.json());

// Swagger API Documentation
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
app.get('/api-docs.json', (_req, res) => res.json(swaggerSpec));

// Health check
app.get('/api/v1/health', (_req, res) => {
  res.status(200).json({ status: 'ok', version: 'v1', service: 'library-management-api' });
});

// REST API v1 routes (27 core endpoints + 2 author helpers)
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/categories', categoriesRoutes);
app.use('/api/v1/authors', authorsRoutes);
app.use('/api/v1/books', booksRoutes);
app.use('/api/v1/readers', readersRoutes);
app.use('/api/v1/borrows', borrowsRoutes);
app.use('/api/v1/reports', reportsRoutes);

// Phục vụ giao diện Frontend tĩnh từ thư mục frontend/
const frontendDir = path.resolve(__dirname, '../../frontend');
app.use(express.static(frontendDir));

// 404 cho các route /api không tồn tại
app.use('/api', (req, res) => {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: `Không tìm thấy endpoint: ${req.method} ${req.originalUrl}`,
    },
  });
});

// Middleware xử lý lỗi tập trung
app.use(errorHandler);

module.exports = app;
