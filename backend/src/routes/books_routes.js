import express from 'express';
import {
  createBook,
  createCategory,
  deleteBook,
  getBookByCode,
  getBooks,
  getCategories,
  updateBook,
} from '../controllers/books_controller.js';
import { protect, requireRole } from '../middleware/auth_middleware.js';

const router = express.Router();

// Public catalog & category browsing
router.get('/categories', getCategories);
router.get('/', getBooks);
router.get('/scan/:code', protect, getBookByCode);

// Librarian & Admin management routes
router.post('/categories', protect, requireRole('admin', 'librarian'), createCategory);
router.post('/', protect, requireRole('admin', 'librarian'), createBook);
router.put('/:id', protect, requireRole('admin', 'librarian'), updateBook);
router.delete('/:id', protect, requireRole('admin', 'librarian'), deleteBook);

export default router;
