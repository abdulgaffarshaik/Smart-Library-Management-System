import express from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import {
  deleteDigitalResource,
  downloadDigitalResource,
  getDigitalResources,
  uploadDigitalResource,
  viewDigitalResourceInline,
} from '../controllers/digital_controller.js';
import { protect, requireRole } from '../middleware/auth_middleware.js';

const uploadDir = path.resolve('uploads/digital');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}-${safeName}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 },
});

const router = express.Router();

router.use(protect);

router.get('/', getDigitalResources);
router.get('/:id/download', downloadDigitalResource);
router.get('/:id/view', viewDigitalResourceInline);
router.post('/', requireRole('admin', 'librarian'), upload.single('file'), uploadDigitalResource);
router.delete('/:id', requireRole('admin', 'librarian'), deleteDigitalResource);

export default router;
