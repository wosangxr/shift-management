import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { prisma } from '../db.js';
import { audit } from '../lib/audit.js';
import { HttpError, parse } from '../lib/http.js';
import { calculatePayroll, canChangeStatus, sumPayroll } from '../lib/payroll.js';
import { localDate, monthRange } from '../lib/time.js';
import { authenticate, isManager, managerOnly } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

const employeeSelect = {
  id: true, employeeCode: true, name: true, department: true, position: true,
  hourlyRate: true, otRateMultiplier: true, holidayRateMultiplier: true, avatarColor: true,
};
const periodSchema = z.object({
  month: z.coerce.number({ error: 'เดือนไม่ถูกต้อง' }).int('เดือนไม่ถูกต้อง').min(1, 'เดือนไม่ถูกต้อง').max(12, 'เดือนไม่ถูกต้อง'),
  year: z.coerce.number({ error: 'ปีไม่ถูกต้อง' }).int('ปีไม่ถูกต้อง').min(2000, 'ปีต้องเป็น ค.ศ.').max(2200, 'ปีต้องเป็น ค.ศ.'),
});
const statusSchema = z.object({ status: z.enum(['DRAFT', 'APPROVED', 'PAID'], { error: 'สถานะไม่ถูกต้อง' }) });
const STATUS_LABEL = { DRAFT: 'ร่าง', APPROVED: 'อนุมัติ', PAID: 'จ่ายแล้ว' };

const today = () => localDate(new Date(), config.timeZone);

function shiftsOf(employeeId, year, month) {
  return prisma.shift.findMany({ where: { employeeId, date: monthRange(year, month) }, include: { attendance: true } });
}

// ต้องอยู่ก่อน /:month/:year ไม่อย่างนั้น "employee" จะถูกอ่านเป็นเดือน
router.get('/employee/:employeeId', async (req, res) => {
  const { employeeId } = req.params;
  if (!isManager(req.user) && employeeId !== req.user.id) throw new HttpError(403, 'ดูได้เฉพาะเงินเดือนของตัวเอง');
  res.json(await prisma.payroll.findMany({
    // พนักงานเห็นเฉพาะงวดที่อนุมัติแล้ว เพราะร่างยังเปลี่ยนได้
    where: { employeeId, ...(!isManager(req.user) && { status: { not: 'DRAFT' } }) },
    include: { employee: { select: employeeSelect } },
    orderBy: [{ year: 'desc' }, { month: 'desc' }],
  }));
});

// คำนวณใหม่เฉพาะงวดที่ยังเป็นร่าง งวดที่อนุมัติหรือจ่ายแล้วจะไม่ถูกแก้
router.get('/:month/:year', managerOnly, async (req, res) => {
  const { month, year } = parse(periodSchema, req.params);
  const employees = await prisma.employee.findMany({
    where: { OR: [{ isActive: true }, { payrolls: { some: { month, year } } }, { shifts: { some: { date: monthRange(year, month) } } }] },
    select: { ...employeeSelect, payrolls: { where: { month, year } } },
    orderBy: { employeeCode: 'asc' },
  });

  const payroll = await Promise.all(employees.map(async ({ payrolls: [saved], ...employee }) => {
    const { amounts, counts } = calculatePayroll(await shiftsOf(employee.id, year, month), employee, today());
    const warnings = { openShifts: counts.open, unpunchedShifts: counts.scheduled, changedAfterApproval: false };

    if (saved && saved.status !== 'DRAFT') {
      const hoursKeys = ['normalHours', 'otHours', 'holidayHours'];
      warnings.changedAfterApproval = hoursKeys.some((k) => Math.abs(saved[k] - amounts[k]) > 0.01);
      return { ...saved, employee, warnings };
    }
    const data = {
      ...amounts,
      hourlyRate: employee.hourlyRate,
      otRateMultiplier: employee.otRateMultiplier,
      holidayRateMultiplier: employee.holidayRateMultiplier,
    };
    const row = await prisma.payroll.upsert({
      where: { employeeId_month_year: { employeeId: employee.id, month, year } },
      update: data,
      create: { employeeId: employee.id, month, year, ...data },
    });
    return { ...row, employee, warnings };
  }));

  res.json({ payroll, totals: sumPayroll(payroll), month, year });
});

router.put('/:id/status', managerOnly, async (req, res) => {
  const { status } = parse(statusSchema, req.body);
  const row = await prisma.payroll.findUniqueOrThrow({ where: { id: req.params.id }, include: { employee: { select: employeeSelect } } });
  if (!canChangeStatus(row.status, status)) {
    throw new HttpError(409, `เปลี่ยนสถานะจาก "${STATUS_LABEL[row.status]}" เป็น "${STATUS_LABEL[status]}" ไม่ได้`);
  }
  if (status === 'DRAFT' && req.user.role !== 'ADMIN') throw new HttpError(403, 'เฉพาะผู้ดูแลระบบที่ยกเลิกการอนุมัติได้');

  const data = { status };
  if (status === 'APPROVED') {
    // คำนวณอีกครั้ง ณ ตอนอนุมัติ เพราะหน้าจอที่เปิดค้างไว้อาจเก่าแล้ว
    const { amounts, counts } = calculatePayroll(await shiftsOf(row.employeeId, row.year, row.month), row.employee, today());
    if (counts.open) throw new HttpError(409, `${row.employee.name} มี ${counts.open} กะที่ยังไม่ลงเวลาออก กรุณาแก้ก่อนอนุมัติ`);
    const { hourlyRate, otRateMultiplier, holidayRateMultiplier } = row.employee;
    Object.assign(data, amounts, { hourlyRate, otRateMultiplier, holidayRateMultiplier });
  }
  // เงื่อนไข status กันสองคนกดพร้อมกัน
  const { count } = await prisma.payroll.updateMany({ where: { id: row.id, status: row.status }, data });
  if (!count) throw new HttpError(409, 'สถานะเพิ่งถูกเปลี่ยนโดยผู้อื่น กรุณาโหลดใหม่');
  await audit(prisma, {
    action: 'PAYROLL_STATUS',
    details: `เงินเดือน ${row.month}/${row.year}: ${STATUS_LABEL[row.status]} → ${STATUS_LABEL[status]}`,
    employeeId: row.employeeId, actor: req.user.name,
  });
  res.json(await prisma.payroll.findUnique({ where: { id: row.id } }));
});

export default router;
