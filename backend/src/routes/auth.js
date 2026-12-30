import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { prisma } from '../db.js';
import { HttpError, parse } from '../lib/http.js';
import { authenticate, publicEmployee, signToken } from '../middleware/auth.js';

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 10,
  skipSuccessfulRequests: true,
  message: { error: 'ลองเข้าสู่ระบบหลายครั้งเกินไป กรุณารอ 15 นาที' },
});

const credentials = z.object({
  email: z.string({ error: 'กรุณากรอกอีเมล' }).trim().min(1, 'กรุณากรอกอีเมล'),
  password: z.string({ error: 'กรุณากรอกรหัสผ่าน' }).min(1, 'กรุณากรอกรหัสผ่าน'),
});

// เทียบกับ hash นี้เมื่อไม่พบอีเมล เพื่อให้เวลาตอบใกล้เคียงกัน
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

router.post('/login', loginLimiter, async (req, res) => {
  const { email, password } = parse(credentials, req.body);
  const account = await prisma.employee.findFirst({ where: { email: { equals: email, mode: 'insensitive' } } });
  const valid = await bcrypt.compare(password, account?.password ?? DUMMY_HASH);
  if (!account || !valid || !account.isActive) throw new HttpError(401, 'อีเมลหรือรหัสผ่านไม่ถูกต้อง');

  const employee = await prisma.employee.findUnique({ where: { id: account.id }, select: publicEmployee });
  res.json({ token: signToken(employee), employee });
});

router.get('/me', authenticate, (req, res) => res.json(req.user));

export default router;
