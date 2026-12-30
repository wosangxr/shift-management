import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { config } from '../config.js';
import { prisma } from '../db.js';
import { HttpError, parse } from '../lib/http.js';
import { findOpen, punch } from '../lib/punch.js';
import { localDate, toDbDate } from '../lib/time.js';

// หน้าลงเวลาส่วนกลาง: ไม่ต้องล็อกอิน จึงส่งออกเฉพาะชื่อและเวลาของวันนี้
const router = Router();

router.use((_req, _res, next) => {
  if (!config.kioskEnabled) throw new HttpError(404, 'ปิดใช้งานหน้าลงเวลาส่วนกลางอยู่');
  next();
});
router.use(rateLimit({ windowMs: 60_000, limit: 120, message: { error: 'กดถี่เกินไป กรุณารอสักครู่' } }));

const body = z.object({ employeeId: z.string({ error: 'กรุณาเลือกพนักงาน' }).min(1, 'กรุณาเลือกพนักงาน') });

router.get('/employees', async (_req, res) => {
  res.json(await prisma.employee.findMany({
    where: { isActive: true },
    select: { id: true, name: true, employeeCode: true, avatarColor: true },
    orderBy: { employeeCode: 'asc' },
  }));
});

router.get('/status/:employeeId', async (req, res) => {
  const { employeeId } = req.params;
  const today = toDbDate(localDate(new Date(), config.timeZone));
  const select = { id: true, checkIn: true, checkOut: true };
  const [open, todayRecords, nextShift] = await Promise.all([
    findOpen(prisma, employeeId, new Date()),
    prisma.attendance.findMany({ where: { employeeId, shift: { date: today } }, select, orderBy: { checkIn: 'asc' } }),
    prisma.shift.findFirst({
      where: { employeeId, date: today, attendance: null },
      select: { startTime: true, endTime: true, shiftType: true },
      orderBy: { startTime: 'asc' },
    }),
  ]);
  res.json({
    isClockedIn: Boolean(open),
    currentRecord: open && { id: open.id, checkIn: open.checkIn },
    todayRecords,
    nextShift,
  });
});

router.post('/punch', async (req, res) => {
  const { employeeId } = parse(body, req.body);
  const { action, message, attendance } = await punch(prisma, { employeeId, timeZone: config.timeZone });
  res.status(action === 'checkin' ? 201 : 200).json({
    action, message, checkIn: attendance.checkIn, checkOut: attendance.checkOut,
  });
});

export default router;
