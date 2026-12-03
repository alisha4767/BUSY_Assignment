import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';

import authRoutes from './routes/auth';
import vehicleRoutes from './routes/vehicles';
import serviceRecordRoutes from './routes/serviceRecords';
import csvRoutes from './routes/csv';
import dashboardRoutes from './routes/dashboard';
import alertRoutes from './routes/alerts';

const app = express();
const PORT = Number(process.env.PORT || 4000);

const allowedOrigins = (process.env.FRONTEND_URL || 'http://localhost:3000,http://127.0.0.1:3000')
  .split(',')
  .map((s) => s.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      const normalized = origin?.replace(/\/+$/, '');
      const isAllowedVercel = normalized
        ? /^https:\/\/busy-assignment(-[a-z0-9-]+)?\.vercel\.app$/i.test(normalized)
        : false;
      if (
        !normalized ||
        allowedOrigins.includes(normalized) ||
        allowedOrigins.includes('*') ||
        isAllowedVercel
      ) {
        callback(null, true);
      } else {
        callback(new Error(`Origin ${origin} not allowed by CORS`));
      }
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());

app.get('/', (_req, res) => {
  res.json({
    service: 'FleetFlow Fleet Maintenance API',
    status: 'running',
    health: '/api/health',
    endpoints: [
      'POST /api/auth/signup',
      'POST /api/auth/login',
      'GET /api/auth/me',
      'GET /api/dashboard',
      'GET /api/vehicles',
      'GET /api/service-records',
      'POST /api/csv/odometer',
      'GET /api/csv/service-history',
      'GET /api/alerts',
    ],
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'fleet-maintenance-api', timestamp: new Date().toISOString() });
});

app.use('/api/auth', authRoutes);
app.use('/api/vehicles', vehicleRoutes);
app.use('/api/service-records', serviceRecordRoutes);
app.use('/api/csv', csvRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/alerts', alertRoutes);

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Unhandled error:', err);
  if (!res.headersSent) {
    res.status(500).json({ error: err.message || 'Internal server error' });
  }
});

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection (kept server alive):', reason);
});

process.on('uncaughtException', (err) => {
  console.error('Uncaught exception (kept server alive):', err);
});

app.listen(PORT, () => {
  console.log(`Fleet Maintenance API listening on http://localhost:${PORT}`);
});
