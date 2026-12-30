import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../db.js';
import { audit } from '../lib/audit.js';
import { HttpError, parse } from '../lib/http.js';
import { authenticate, managerOnly, publicEmployee, requireRole } from '../middleware/auth.js';

const router = Router();
router.use(authenticate, managerOnly);

const rate = (label, max) => z.number({ error: `${label}ต้องเป็นตัวเลข` }).min(0, `${label}ต้องไม่ติดลบ`).max(max, `${label}สูงเกินไป`);
const password = z.string({ error: 'กรุณาตั้งรหัสผ่าน' }).min(8, 'รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร').max(72, 'รหัสผ่านยาวเกินไป');

const base = z.object({
  employeeCode: z.string({ error: 'กรุณากรอกรหัสพนักงาน' }).trim().min(1, 'กรุณากรอกรหัสพนักงาน').max(20, 'รหัสพนักงานยาวเกินไป'),
  name: z.string({ error: 'กรุณากรอกชื่อ' }).trim().min(1, 'กรุณากรอกชื่อ').max(120, 'ชื่อยาวเกินไป'),
  email: z.string({ error: 'กรุณากรอกอีเมล' }).trim().toLowerCase().pipe(z.email('อีเมลไม่ถูกต้อง')),
  role: z.enum(['ADMIN', 'MANAGER', 'EMPLOYEE'], { error: 'สิทธิ์ไม่ถูกต้อง' }),
  position: z.string().trim().max(120),
  department: z.string().trim().max(120),
  hourlyRate: rate('เรทรายชั่วโมง', 100_000),
  otRateMultiplier: rate('ตัวคูณ OT', 10),
  holidayRateMultiplier: rate('ตัวคูณวันหยุด', 10),
  avatarColor: z.string().regex(/^#[0-9a-f]{6}$/i, 'สีไม่ถูกต้อง'),
});
const createSchema = base.partial().required({ employeeCode: true, name: true, email: true }).extend({ password });
const updateSchema = base.partial().extend({ isActive: z.boolean().optional(), password: password.optional() });

/** ผู้จัดการแก้ได้เฉพาะพนักงานทั่วไป และตั้งสิทธิ์สูงกว่านั้นไม่ได้ */
function assertCanManage(actor, target, newRole) {
  if (actor.role === 'ADMIN') return;
  if ((target && target.role !== 'EMPLOYEE' && target.id !== actor.id) || (newRole && newRole !== (target?.role ?? 'EMPLOYEE'))) {
    throw new HttpError(403, 'เฉพาะผู้ดูแลระบบที่จัดการสิทธิ์ผู้จัดการหรือผู้ดูแลได้');
  }
}

async function assertNotLastAdmin(target) {
  if (target.role !== 'ADMIN' || !target.isActive) return;
  const admins = await prisma.employee.count({ where: { role: 'ADMIN', isActive: true } });
  if (admins <= 1) throw new HttpError(409, 'ต้องมีผู้ดูแลระบบอย่างน้อย 1 คน');
}

router.get('/', async (_req, res) => {
  res.json(await prisma.employee.findMany({ select: publicEmployee, orderBy: { employeeCode: 'asc' } }));
});

router.get('/:id', async (req, res) => {
  res.json(await prisma.employee.findUniqueOrThrow({ where: { id: req.params.id }, select: publicEmployee }));
});

router.post('/', async (req, res) => {
  const { password: plain, ...data } = parse(createSchema, req.body);
  assertCanManage(req.user, null, data.role);
  const employee = await prisma.employee.create({
    data: { ...data, password: await bcrypt.hash(plain, 10) },
    select: publicEmployee,
  });
  await audit(prisma, { action: 'CREATE_EMPLOYEE', details: `เพิ่มพนักงาน ${employee.name}`, employeeId: employee.id, actor: req.user.name });
  res.status(201).json(employee);
});

router.put('/:id', async (req, res) => {
  const { password: plain, ...data } = parse(updateSchema, req.body);
  const target = await prisma.employee.findUniqueOrThrow({ where: { id: req.params.id } });
  assertCanManage(req.user, target, data.role);
  if ((data.role && data.role !== 'ADMIN') || data.isActive === false) await assertNotLastAdmin(target);

  const employee = await prisma.employee.update({
    where: { id: target.id },
    data: { ...data, ...(plain && { password: await bcrypt.hash(plain, 10) }) },
    select: publicEmployee,
  });
  const rateChanged = data.hourlyRate !== undefined && data.hourlyRate !== target.hourlyRate;
  const details = [
    `แก้ไขข้อมูล ${employee.name}`,
    rateChanged && `เรท ${target.hourlyRate} → ${employee.hourlyRate}`,
    plain && 'ตั้งรหัสผ่านใหม่',
  ].filter(Boolean).join(' · ');
  await audit(prisma, { action: 'UPDATE_EMPLOYEE', details, employeeId: employee.id, actor: req.user.name });
  res.json(employee);
});

// ถ้ามีประวัติกะหรือเงินเดือน จะปิดบัญชีแทนการลบ เพื่อไม่ให้ประวัติหาย
router.delete('/:id', requireRole('ADMIN'), async (req, res) => {
  const target = await prisma.employee.findUniqueOrThrow({
    where: { id: req.params.id },
    include: { _count: { select: { shifts: true, payrolls: true } } },
  });
  if (target.id === req.user.id) throw new HttpError(409, 'ลบบัญชีของตัวเองไม่ได้');
  await assertNotLastAdmin(target);

  if (target._count.shifts || target._count.payrolls) {
    await prisma.employee.update({ where: { id: target.id }, data: { isActive: false } });
    await audit(prisma, { action: 'DEACTIVATE_EMPLOYEE', details: `ปิดบัญชี ${target.name}`, employeeId: target.id, actor: req.user.name });
    return res.json({ deactivated: true, message: `ปิดบัญชี ${target.name} แล้ว ประวัติยังอยู่ครบ` });
  }
  await prisma.employee.delete({ where: { id: target.id } });
  await audit(prisma, { action: 'DELETE_EMPLOYEE', details: `ลบพนักงาน ${target.name}`, actor: req.user.name });
  res.json({ deactivated: false, message: `ลบ ${target.name} แล้ว` });
});

export default router;
