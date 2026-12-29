import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import app from './app.js';
import pool from './config/db.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const port = process.env.PORT || 5000;

// Seeds starter book categories when table is empty
async function seedDefaultCategories() {
  const countRes = await pool.query('SELECT COUNT(*)::int AS cnt FROM categories');
  if (countRes.rows[0].cnt === 0) {
    await pool.query(`
      INSERT INTO categories (name, description) VALUES
      ('Computer Science', 'Programming, algorithms, databases, and systems'),
      ('Design', 'UI/UX, product design, and architecture'),
      ('Science', 'Physics, biology, mathematics, and astronomy'),
      ('Fiction', 'Novels, literature, and classic works'),
      ('Nature', 'Ecology, environment, and natural history')
      ON CONFLICT (name) DO NOTHING
    `);
  }
}

// Seeds sample books with real ISBNs when catalog is empty
async function seedSampleBooks() {
  const countRes = await pool.query('SELECT COUNT(*)::int AS cnt FROM books');
  if (countRes.rows[0].cnt > 0) return;

  const catsRes = await pool.query('SELECT id, name FROM categories');
  const catMap = {};
  for (const c of catsRes.rows) {
    catMap[c.name] = c.id;
  }

  const samples = [
    ['9780132350884', 'BK-01001', 'Clean Code', 'Robert C. Martin', 'Software Engineering', 'Prentice Hall', catMap['Computer Science'] || null, 'A1 / 01', 4],
    ['9780465050659', 'BK-01002', 'The Design of Everyday Things', 'Don Norman', 'Product Design', 'Basic Books', catMap['Design'] || null, 'B2 / 04', 3],
    ['9780553380163', 'BK-01003', 'A Brief History of Time', 'Stephen Hawking', 'Cosmology', 'Bantam Books', catMap['Science'] || null, 'C1 / 02', 3],
    ['9780135957059', 'BK-01004', 'The Pragmatic Programmer', 'David Thomas & Andrew Hunt', 'Software Craft', 'Addison-Wesley', catMap['Computer Science'] || null, 'A1 / 05', 2],
    ['9780441478125', 'BK-01005', 'The Left Hand of Darkness', 'Ursula K. Le Guin', 'Sci-Fi Literature', 'Ace Books', catMap['Fiction'] || null, 'D3 / 12', 2],
    ['9781571313560', 'BK-01006', 'Braiding Sweetgrass', 'Robin Wall Kimmerer', 'Botany & Ecology', 'Milkweed Editions', catMap['Nature'] || null, 'E1 / 03', 3],
  ];

  for (const s of samples) {
    await pool.query(
      `INSERT INTO books (isbn, barcode, title, author, subject, publisher, category_id, shelf_location, total_copies, available_copies)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9)
       ON CONFLICT DO NOTHING`,
      s
    );
  }
}

// Connects to PostgreSQL, initializes schema/seeds, and starts Express server
const startServer = async () => {
  try {
    await pool.query('SELECT 1');
    console.log('Connected to PostgreSQL');

    const schemaPath = path.resolve(__dirname, '../database/schema.sql');
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    await pool.query(schemaSql);
    await seedDefaultCategories();
    await seedSampleBooks();

    const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    if (adminEmail) {
      await pool.query(
        "UPDATE users SET role = 'admin' WHERE email = $1 AND role != 'admin'",
        [adminEmail]
      );
    }

    console.log('Database schema initialized');

    app.listen(port, () => {
      console.log(`ShelfDesk server running on http://localhost:${port}`);
    });
  } catch (err) {
    console.error('Server startup failed:', err.message);
    process.exit(1);
  }
};

startServer();
