import pool from '../config/db.js';

// Lists all book categories with book counts
export const getCategories = async (req, res, next) => {
  try {
    const result = await pool.query(`
      SELECT c.*, COUNT(b.id)::int AS books_count
      FROM categories c
      LEFT JOIN books b ON b.category_id = c.id
      GROUP BY c.id
      ORDER BY c.name ASC
    `);
    res.json({ categories: result.rows });
  } catch (err) {
    next(err);
  }
};

// Creates a new book category
export const createCategory = async (req, res, next) => {
  try {
    const { name, description = '' } = req.body;
    if (!name?.trim()) {
      return res.status(400).json({ message: 'Category name is required' });
    }
    const result = await pool.query(
      'INSERT INTO categories (name, description) VALUES ($1, $2) RETURNING *',
      [name.trim(), description.trim()]
    );
    res.status(201).json({ category: result.rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ message: 'Category already exists' });
    }
    next(err);
  }
};

// Lists books with search (title, author, ISBN, category) and filters
export const getBooks = async (req, res, next) => {
  try {
    const { search = '', category_id, subject, author, publisher, availability } = req.query;
    const conditions = [];
    const params = [];

    if (search.trim()) {
      params.push(`%${search.trim()}%`);
      const idx = params.length;
      conditions.push(
        `(b.title ILIKE $${idx} OR b.author ILIKE $${idx} OR b.isbn ILIKE $${idx} OR b.barcode ILIKE $${idx} OR COALESCE(c.name, '') ILIKE $${idx})`
      );
    }
    if (category_id) {
      params.push(Number(category_id));
      conditions.push(`b.category_id = $${params.length}`);
    }
    if (subject?.trim()) {
      params.push(`%${subject.trim()}%`);
      conditions.push(`b.subject ILIKE $${params.length}`);
    }
    if (author?.trim()) {
      params.push(`%${author.trim()}%`);
      conditions.push(`b.author ILIKE $${params.length}`);
    }
    if (publisher?.trim()) {
      params.push(`%${publisher.trim()}%`);
      conditions.push(`b.publisher ILIKE $${params.length}`);
    }
    if (availability === 'available') {
      conditions.push('b.available_copies > 0');
    } else if (availability === 'issued') {
      conditions.push('b.available_copies = 0 AND b.total_copies > 0');
    } else if (availability === 'reserved') {
      conditions.push('b.reserved_copies > 0');
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const result = await pool.query(
      `SELECT
         b.*,
         c.name AS category_name,
         (b.total_copies - b.available_copies)::int AS issued_copies
       FROM books b
       LEFT JOIN categories c ON c.id = b.category_id
       ${whereClause}
       ORDER BY b.updated_at DESC, b.id DESC`,
      params
    );

    res.json({ books: result.rows });
  } catch (err) {
    next(err);
  }
};

// Barcode / QR code or ISBN quick lookup
export const getBookByCode = async (req, res, next) => {
  try {
    const code = String(req.params.code || '').trim();
    const result = await pool.query(
      `SELECT b.*, c.name AS category_name
       FROM books b
       LEFT JOIN categories c ON c.id = b.category_id
       WHERE LOWER(b.barcode) = LOWER($1) OR LOWER(b.isbn) = LOWER($1)
       LIMIT 1`,
      [code]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'No book found for that barcode / QR / ISBN' });
    }
    res.json({ book: result.rows[0] });
  } catch (err) {
    next(err);
  }
};

// Adds a new book record to the catalog
export const createBook = async (req, res, next) => {
  try {
    const {
      isbn,
      barcode,
      title,
      author,
      subject = '',
      publisher = '',
      category_id = null,
      shelf_location = '',
      total_copies = 1,
    } = req.body;

    if (!isbn?.trim() || !title?.trim() || !author?.trim()) {
      return res.status(400).json({ message: 'ISBN, title, and author are required' });
    }

    const total = Math.max(1, Number(total_copies) || 1);
    const finalBarcode = (barcode || `BK-${Date.now().toString().slice(-6)}`).trim();

    const result = await pool.query(
      `INSERT INTO books
       (isbn, barcode, title, author, subject, publisher, category_id, shelf_location, total_copies, available_copies)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9)
       RETURNING *`,
      [
        isbn.trim(),
        finalBarcode,
        title.trim(),
        author.trim(),
        subject.trim(),
        publisher.trim(),
        category_id ? Number(category_id) : null,
        shelf_location.trim(),
        total,
      ]
    );

    res.status(201).json({ book: result.rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ message: 'A book with this ISBN or barcode already exists' });
    }
    next(err);
  }
};

// Updates book details and recalculates available copies
export const updateBook = async (req, res, next) => {
  try {
    const { id } = req.params;
    const existingRes = await pool.query('SELECT * FROM books WHERE id = $1', [id]);
    if (existingRes.rows.length === 0) {
      return res.status(404).json({ message: 'Book not found' });
    }
    const existing = existingRes.rows[0];

    const {
      isbn = existing.isbn,
      barcode = existing.barcode,
      title = existing.title,
      author = existing.author,
      subject = existing.subject,
      publisher = existing.publisher,
      category_id = existing.category_id,
      shelf_location = existing.shelf_location,
      total_copies = existing.total_copies,
    } = req.body;

    const issuedCount = existing.total_copies - existing.available_copies;
    const nextTotal = Math.max(issuedCount, Number(total_copies) || existing.total_copies);
    const nextAvailable = Math.max(0, nextTotal - issuedCount);

    const updated = await pool.query(
      `UPDATE books
       SET isbn = $1, barcode = $2, title = $3, author = $4, subject = $5,
           publisher = $6, category_id = $7, shelf_location = $8,
           total_copies = $9, available_copies = $10, updated_at = CURRENT_TIMESTAMP
       WHERE id = $11
       RETURNING *`,
      [
        isbn.trim(),
        barcode.trim(),
        title.trim(),
        author.trim(),
        subject.trim(),
        publisher.trim(),
        category_id ? Number(category_id) : null,
        shelf_location.trim(),
        nextTotal,
        nextAvailable,
        id,
      ]
    );

    res.json({ book: updated.rows[0] });
  } catch (err) {
    next(err);
  }
};

// Deletes a book record if no copies are currently issued
export const deleteBook = async (req, res, next) => {
  try {
    const { id } = req.params;
    const activeLoans = await pool.query(
      "SELECT COUNT(*)::int AS cnt FROM loans WHERE book_id = $1 AND status IN ('issued', 'overdue')",
      [id]
    );
    if (activeLoans.rows[0].cnt > 0) {
      return res.status(400).json({ message: 'Cannot delete a book that currently has active issued copies' });
    }

    const deleted = await pool.query('DELETE FROM books WHERE id = $1 RETURNING id', [id]);
    if (deleted.rows.length === 0) {
      return res.status(404).json({ message: 'Book not found' });
    }
    res.json({ message: 'Book deleted successfully' });
  } catch (err) {
    next(err);
  }
};
