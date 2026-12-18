const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = Number(process.env.DB_PORT || 5432);
const DB_NAME = process.env.DB_NAME || 'library_db';
const DB_USER = process.env.DB_USER || 'postgres';
const DB_PASSWORD = process.env.DB_PASSWORD || 'postgres';

async function ensureDatabaseExists() {
  const adminClient = new Client({
    host: DB_HOST,
    port: DB_PORT,
    database: 'postgres',
    user: DB_USER,
    password: DB_PASSWORD,
  });

  await adminClient.connect();
  try {
    const existsRes = await adminClient.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [DB_NAME]
    );
    if (existsRes.rowCount === 0) {
      if (!/^[a-zA-Z0-9_]+$/.test(DB_NAME)) {
        throw new Error(`Tên database không hợp lệ: ${DB_NAME}`);
      }
      await adminClient.query(`CREATE DATABASE ${DB_NAME}`);
      console.log(`Đã tạo mới database "${DB_NAME}".`);
    } else {
      console.log(`Database "${DB_NAME}" đã tồn tại.`);
    }
  } finally {
    await adminClient.end();
  }
}

async function runSqlFiles() {
  const dbDir = path.resolve(__dirname, '../../../database');
  const files = ['01_schema.sql', '02_routines.sql', '03_seed.sql'];

  const client = new Client({
    host: DB_HOST,
    port: DB_PORT,
    database: DB_NAME,
    user: DB_USER,
    password: DB_PASSWORD,
  });

  await client.connect();
  try {
    for (const file of files) {
      const fullPath = path.join(dbDir, file);
      const sql = fs.readFileSync(fullPath, 'utf8');
      console.log(`Đang chạy ${file}...`);
      await client.query(sql);
      console.log(`Hoàn tất ${file}.`);
    }
  } finally {
    await client.end();
  }
}

async function main() {
  try {
    await ensureDatabaseExists();
    await runSqlFiles();
    console.log('Khởi tạo CSDL PostgreSQL thành công!');
  } catch (err) {
    console.error('Lỗi khởi tạo CSDL:', err.message);
    process.exit(1);
  }
}

main();
