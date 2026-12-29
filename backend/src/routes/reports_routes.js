import express from 'express';
import { exportLibraryReportCsv, getAnalytics } from '../controllers/reports_controller.js';
import { protect, requireRole } from '../middleware/auth_middleware.js';

const router = express.Router();

router.use(protect, requireRole('admin', 'librarian'));

router.get('/analytics', getAnalytics);
router.get('/export.csv', exportLibraryReportCsv);

export default router;
