import { Router } from 'express';
import { config } from '../config.js';
import { prisma } from '../db.js';
import { payableHours } from '../lib/payroll.js';
import { openSince } from '../lib/punch.js';
import { addDays, fromDbDate, localDate, localTime, toDbDate } from '../lib/time.js';
import { authenticate, managerOnly } from '../middleware/auth.js';

const router = Router();
const employee = { select: { id: true, name: true, employeeCode: true, avatarColor: true } };

function statusOf(shift, nowTime) {
  const overnight = shift.endTime < shift.startTime;
  if (shift.attendance?.checkOut) return 'done';
  if (shift.attendance?.checkIn) return 'working';
  if (!overnight && shift.endTime <= nowTime) return 'absent';
  return shift.startTime < nowTime ? 'missing' : 'upcoming';
}

router.get('/stats', authenticate, managerOnly, async (_req, res) => {
  const now = new Date();
  const today = localDate(now, config.timeZone);
  const nowTime = localTime(now, config.timeZone);
  const weekStart = addDays(today, -6);

  const [totalEmployees, workingNow, weekShifts, forgotten] = await Promise.all([
    prisma.employee.count({ where: { isActive: true } }),
    prisma.attendance.count({ where: { checkOut: null, checkIn: { gte: openSince(now) } } }),
    prisma.shift.findMany({
      where: { date: { gte: toDbDate(weekStart), lte: toDbDate(today) } },
      include: { employee, attendance: true },
      orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
    }),
    prisma.shift.findMany({
      where: { attendance: { checkOut: null, checkIn: { lt: openSince(now) } } },
      include: { employee, attendance: true },
      orderBy: { date: 'desc' },
      take: 20,
    }),
  ]);

  const week = Array.from({ length: 7 }, (_, i) => ({ date: addDays(weekStart, i), NORMAL: 0, OT: 0, HOLIDAY: 0 }));
  const byDate = new Map(week.map((d) => [d.date, d]));
  for (const shift of weekShifts) {
    const day = byDate.get(fromDbDate(shift.date));
    day[shift.shiftType] = Math.round((day[shift.shiftType] + payableHours(shift, today).hours) * 100) / 100;
  }

  const todayShifts = weekShifts
    .filter((s) => fromDbDate(s.date) === today)
    .map((s) => ({ ...s, status: statusOf(s, nowTime) }));

  res.json({ today, totalEmployees, workingNow, todayShifts, forgotten, week });
});

export default router;
