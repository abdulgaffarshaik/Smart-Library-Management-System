import compression from 'compression';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';

import adminRoutes from './routes/admin_routes.js';
import authRoutes from './routes/auth_routes.js';
import booksRoutes from './routes/books_routes.js';
import circulationRoutes from './routes/circulation_routes.js';
import digitalRoutes from './routes/digital_routes.js';
import finesRoutes from './routes/fines_routes.js';
import reportsRoutes from './routes/reports_routes.js';
import reservationRoutes from './routes/reservation_routes.js';

const app = express();

app.use(helmet());
app.use(compression());
app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    credentials: true,
  })
);
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
});

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/books', booksRoutes);
app.use('/api/circulation', circulationRoutes);
app.use('/api/reservations', reservationRoutes);
app.use('/api/digital', digitalRoutes);
app.use('/api/fines', finesRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/admin', adminRoutes);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'shelfdesk-backend' });
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({
    message: err.message || 'Internal server error',
  });
});

export default app;
