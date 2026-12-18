require('dotenv').config();
const app = require('./app');
const db = require('./config/db');

const PORT = Number(process.env.PORT || 3000);

async function start() {
  try {
    await db.query('SELECT 1');
    app.listen(PORT, () => {
      console.log(`Server đang chạy tại: http://localhost:${PORT}`);
      console.log(`Swagger UI:           http://localhost:${PORT}/api-docs`);
    });
  } catch (err) {
    console.error('Không thể kết nối tới PostgreSQL. Hãy kiểm tra file backend/.env và dịch vụ PostgreSQL.');
    console.error(err.message);
    process.exit(1);
  }
}

start();
