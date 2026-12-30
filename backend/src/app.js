import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { config } from './config.js';
import { errorHandler, HttpError } from './lib/http.js';
import attendance from './routes/attendance.js';
import auth from './routes/auth.js';
import dashboard from './routes/dashboard.js';
import employees from './routes/employees.js';
import kiosk from './routes/kiosk.js';
import logs from './routes/logs.js';
import payroll from './routes/payroll.js';
import shifts from './routes/shifts.js';

const frontendDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../frontend/dist');

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (config.corsOrigin) app.use(cors({ origin: config.corsOrigin.split(',').map((s) => s.trim()) }));
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
  app.use('/api/auth', auth);
  app.use('/api/kiosk', kiosk);
  app.use('/api/employees', employees);
  app.use('/api/shifts', shifts);
  app.use('/api/attendance', attendance);
  app.use('/api/payroll', payroll);
  app.use('/api/logs', logs);
  app.use('/api/dashboard', dashboard);
  app.use('/api', () => { throw new HttpError(404, 'ไม่พบ API นี้'); });

  // หลัง npm run build ฝั่ง frontend แล้ว เซิร์ฟเวอร์ตัวเดียวเสิร์ฟได้ทั้งเว็บและ API
  if (existsSync(frontendDist)) {
    app.use(express.static(frontendDist));
    app.get('/{*path}', (_req, res) => res.sendFile(path.join(frontendDist, 'index.html')));
  }
  app.use(errorHandler);
  return app;
}
