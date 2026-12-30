import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { prisma } from '../db.js';
import { HttpError } from '../lib/http.js';

export const publicEmployee = {
  id: true, employeeCode: true, name: true, email: true, role: true,
  position: true, department: true, hourlyRate: true, otRateMultiplier: true,
  holidayRateMultiplier: true, avatarColor: true, isActive: true, createdAt: true,
};

export function signToken(employee) {
  return jwt.sign({ sub: employee.id }, config.jwtSecret, { algorithm: 'HS256', expiresIn: '12h' });
}

/** อ่านสิทธิ์จากฐานข้อมูลทุกครั้ง การปิดบัญชีหรือลดสิทธิ์จึงมีผลทันที */
export async function authenticate(req, _res, next) {
  const [scheme, token] = (req.headers.authorization ?? '').split(' ');
  if (scheme !== 'Bearer' || !token) throw new HttpError(401, 'กรุณาเข้าสู่ระบบ');

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    throw new HttpError(401, 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง');
  }

  const user = await prisma.employee.findUnique({ where: { id: String(payload.sub) }, select: publicEmployee });
  if (!user?.isActive) throw new HttpError(401, 'บัญชีนี้ถูกปิดใช้งาน');
  req.user = user;
  next();
}

export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!roles.includes(req.user.role)) throw new HttpError(403, 'คุณไม่มีสิทธิ์ทำรายการนี้');
    next();
  };
}

export const managerOnly = requireRole('ADMIN', 'MANAGER');
export const isManager = (user) => user.role === 'ADMIN' || user.role === 'MANAGER';
