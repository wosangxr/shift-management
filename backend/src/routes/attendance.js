import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.js';
import { prisma } from '../db.js';
import { audit } from '../lib/audit.js';
import { HttpError, parse, zTime } from '../lib/http.js';
import { addDays, fromDbDate, toInstant } from '../lib/time.js';
import { authenticate, managerOnly } from '../middleware/auth.js';

const router = Router();
router.use(authenticate, managerOnly);

const schema = z.object({ checkIn: zTime, checkOut: zTime.nullable() });

// แก้เวลาลงจริงของกะ ใช้เมื่อพนักงานลืมกดหรือกดผิด
// เวลาออกที่น้อยกว่าเวลาเข้าหมายถึงออกในวันถัดไป
router.put('/shift/:shiftId', async (req, res) => {
  const { checkIn, checkOut } = parse(schema, req.body);
  if (checkIn === checkOut) throw new HttpError(400, 'เวลาเข้าและเวลาออกต้องไม่เท่ากัน');
  const shift = await prisma.shift.findUniqueOrThrow({ where: { id: req.params.shiftId } });
  const date = fromDbDate(shift.date);
  const data = {
    checkIn: toInstant(date, checkIn, config.timeZone),
    checkOut: checkOut && toInstant(checkOut < checkIn ? addDays(date, 1) : date, checkOut, config.timeZone),
  };
  if (data.checkIn > new Date() || data.checkOut > new Date()) throw new HttpError(400, 'ลงเวลาล่วงหน้าไม่ได้');

  const attendance = await prisma.attendance.upsert({
    where: { shiftId: shift.id },
    update: data,
    create: { ...data, shiftId: shift.id, employeeId: shift.employeeId },
  });
  await audit(prisma, {
    action: 'UPDATE_ATTENDANCE',
    details: `แก้เวลาลงจริง ${date} เข้า ${checkIn} ออก ${checkOut ?? '-'}`,
    employeeId: shift.employeeId, actor: req.user.name,
  });
  res.json(attendance);
});

export default router;
