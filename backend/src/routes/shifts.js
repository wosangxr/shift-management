import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.js';
import { audit } from '../lib/audit.js';
import { HttpError, parse, zDate, zShiftType, zTime } from '../lib/http.js';
import { fromDbDate, toDbDate } from '../lib/time.js';
import { authenticate, isManager, managerOnly } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

const include = {
  employee: { select: { id: true, name: true, employeeCode: true, avatarColor: true, department: true } },
  attendance: true,
};

const shiftFields = z.object({
  employeeId: z.string({ error: 'กรุณาเลือกพนักงาน' }).min(1, 'กรุณาเลือกพนักงาน'),
  date: zDate,
  startTime: zTime,
  endTime: zTime,
  shiftType: zShiftType.optional(),
  note: z.string().trim().max(500, 'หมายเหตุยาวเกินไป').optional(),
});
const listSchema = z.object({ employeeId: z.string().optional(), startDate: zDate, endDate: zDate });
const bulkSchema = z.object({
  shifts: z.array(shiftFields, { error: 'ไม่พบรายการกะ' }).min(1, 'ไม่พบรายการกะ').max(2000, 'นำเข้าได้ครั้งละไม่เกิน 2,000 กะ'),
});

const describe = (s) => `${fromDbDate(s.date)} เวลา ${s.startTime}-${s.endTime}`;

function assertDuration({ startTime, endTime }) {
  if (startTime === endTime) throw new HttpError(400, 'เวลาเริ่มและเวลาสิ้นสุดต้องไม่เท่ากัน');
}

// startDate และ endDate นับรวมทั้งสองวัน
router.get('/', async (req, res) => {
  const query = parse(listSchema, req.query);
  const employeeId = isManager(req.user) ? query.employeeId : req.user.id;
  res.json(await prisma.shift.findMany({
    where: { ...(employeeId && { employeeId }), date: { gte: toDbDate(query.startDate), lte: toDbDate(query.endDate) } },
    include,
    orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
  }));
});

router.post('/', managerOnly, async (req, res) => {
  const data = parse(shiftFields, req.body);
  assertDuration(data);
  const shift = await prisma.shift.create({ data: { ...data, date: toDbDate(data.date) }, include });
  await audit(prisma, { action: 'CREATE_SHIFT', details: `เพิ่มกะ ${describe(shift)}`, employeeId: shift.employeeId, actor: req.user.name });
  res.status(201).json(shift);
});

// ข้ามกะที่ซ้ำกับของเดิม นำเข้าไฟล์เดิมสองครั้งจึงไม่ทำให้จ่ายเงินซ้ำ
router.post('/bulk', managerOnly, async (req, res) => {
  const { shifts } = parse(bulkSchema, req.body);
  shifts.forEach(assertDuration);
  const dates = shifts.map((s) => s.date).sort();
  const key = (s, date) => [s.employeeId, date, s.startTime, s.endTime].join('|');

  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.shift.findMany({
      where: { date: { gte: toDbDate(dates[0]), lte: toDbDate(dates.at(-1)) } },
      select: { employeeId: true, date: true, startTime: true, endTime: true },
    });
    const seen = new Set(existing.map((s) => key(s, fromDbDate(s.date))));
    const fresh = shifts.filter((s) => !seen.has(key(s, s.date)) && seen.add(key(s, s.date)));
    const { count } = await tx.shift.createMany({ data: fresh.map((s) => ({ ...s, date: toDbDate(s.date) })) });
    await audit(tx, { action: 'IMPORT_SHIFTS', details: `นำเข้ากะ ${count} รายการ (${dates[0]} ถึง ${dates.at(-1)})`, actor: req.user.name });
    return { count, skipped: shifts.length - count };
  });
  res.status(201).json(result);
});

router.put('/:id', managerOnly, async (req, res) => {
  const { date, ...data } = parse(shiftFields.partial(), req.body);
  const before = await prisma.shift.findUniqueOrThrow({ where: { id: req.params.id }, include: { attendance: true } });
  if (data.startTime || data.endTime) assertDuration({ ...before, ...data });
  if (before.attendance && data.employeeId && data.employeeId !== before.employeeId) {
    throw new HttpError(409, 'กะนี้ลงเวลาแล้ว เปลี่ยนพนักงานไม่ได้');
  }
  if (before.attendance && date && date !== fromDbDate(before.date)) {
    throw new HttpError(409, 'กะนี้ลงเวลาแล้ว ย้ายวันไม่ได้');
  }
  const shift = await prisma.shift.update({
    where: { id: before.id },
    data: { ...data, ...(date && { date: toDbDate(date) }) },
    include,
  });
  await audit(prisma, { action: 'UPDATE_SHIFT', details: `แก้กะ ${describe(before)} → ${describe(shift)}`, employeeId: shift.employeeId, actor: req.user.name });
  res.json(shift);
});

router.delete('/:id', managerOnly, async (req, res) => {
  const shift = await prisma.shift.delete({ where: { id: req.params.id } });
  await audit(prisma, { action: 'DELETE_SHIFT', details: `ลบกะ ${describe(shift)}`, employeeId: shift.employeeId, actor: req.user.name });
  res.json({ message: 'ลบกะเรียบร้อย' });
});

export default router;
