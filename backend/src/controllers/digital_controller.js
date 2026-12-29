import fs from 'fs';
import path from 'path';
import pool from '../config/db.js';

// Lists uploaded digital e-books and PDFs with optional filters
export const getDigitalResources = async (req, res, next) => {
  try {
    const { format, category_id, search = '' } = req.query;
    const conditions = [];
    const params = [];

    if (format && ['PDF', 'E-book'].includes(format)) {
      params.push(format);
      conditions.push(`d.format = $${params.length}`);
    }
    if (category_id) {
      params.push(Number(category_id));
      conditions.push(`d.category_id = $${params.length}`);
    }
    if (search.trim()) {
      params.push(`%${search.trim()}%`);
      conditions.push(
        `(d.title ILIKE $${params.length} OR d.author_source ILIKE $${params.length})`
      );
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const result = await pool.query(
      `SELECT d.*, c.name AS category_name
       FROM digital_resources d
       LEFT JOIN categories c ON c.id = d.category_id
       ${whereClause}
       ORDER BY d.created_at DESC`,
      params
    );

    res.json({ resources: result.rows });
  } catch (err) {
    next(err);
  }
};

// Saves an uploaded PDF or EPUB resource record
export const uploadDigitalResource = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'PDF or E-book file is required' });
    }
    const {
      title,
      author_source = '',
      format = 'PDF',
      pages = 0,
      category_id = null,
    } = req.body;

    if (!title?.trim()) {
      return res.status(400).json({ message: 'Resource title is required' });
    }

    const inserted = await pool.query(
      `INSERT INTO digital_resources
       (title, author_source, format, file_name, file_path, file_size_bytes, pages, category_id, uploaded_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        title.trim(),
        author_source.trim(),
        format === 'E-book' ? 'E-book' : 'PDF',
        req.file.originalname,
        req.file.path,
        req.file.size,
        Number(pages) || 0,
        category_id ? Number(category_id) : null,
        req.user.id,
      ]
    );

    res.status(201).json({ resource: inserted.rows[0] });
  } catch (err) {
    next(err);
  }
};

// Streams a digital resource as a file download
export const downloadDigitalResource = async (req, res, next) => {
  try {
    const { id } = req.params;
    const result = await pool.query('SELECT * FROM digital_resources WHERE id = $1', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Digital resource not found' });
    }
    const resource = result.rows[0];
    const resolvedPath = path.resolve(resource.file_path);
    if (!fs.existsSync(resolvedPath)) {
      return res.status(404).json({ message: 'File missing on server storage' });
    }

    res.download(resolvedPath, resource.file_name);
  } catch (err) {
    next(err);
  }
};

// Serves a PDF or EPUB inline for the in-browser reader
export const viewDigitalResourceInline = async (req, res, next) => {
  try {
    const { id } = req.params;
    const result = await pool.query('SELECT * FROM digital_resources WHERE id = $1', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Digital resource not found' });
    }
    const resource = result.rows[0];
    const resolvedPath = path.resolve(resource.file_path);
    if (!fs.existsSync(resolvedPath)) {
      return res.status(404).json({ message: 'File missing on server storage' });
    }

    const ext = path.extname(resource.file_name || '').toLowerCase();
    const mimeType = ext === '.epub' ? 'application/epub+zip' : 'application/pdf';
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${resource.file_name}"`);
    res.sendFile(resolvedPath);
  } catch (err) {
    next(err);
  }
};

// Deletes a digital resource record and removes its file from disk
export const deleteDigitalResource = async (req, res, next) => {
  try {
    const { id } = req.params;
    const deleted = await pool.query(
      'DELETE FROM digital_resources WHERE id = $1 RETURNING *',
      [id]
    );
    if (deleted.rows.length === 0) {
      return res.status(404).json({ message: 'Digital resource not found' });
    }
    const filePath = deleted.rows[0].file_path;
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
    res.json({ message: 'Digital resource deleted' });
  } catch (err) {
    next(err);
  }
};
