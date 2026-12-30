import { audit, KIOSK_ACTOR } from './audit.js';
import { HttpError } from './http.js';
import { localDate, localTime, minutesOfDay, toDbDate } from './time.js';

export const AUTO_SHIFT_NOTE = 'บันทึกอัตโนมัติจากระบบลงเวลา';
// เข้างานนานกว่านี้โดยไม่ลงเวลาออก ถือว่าลืม และให้หัวหน้าแก้เวลาออกเอง
export const MAX_SHIFT_HOURS = 16;
const DOUBLE_TAP_MS = 60_000;

const include = {
  shift: true,
  employee: { select: { id: true, name: true, employeeCode: true, avatarColor: true } },
};

export function openSince(now) {
  return new Date(now.getTime() - MAX_SHIFT_HOURS * 3_600_000);
}

export function findOpen(db, employeeId, now) {
  return db.attendance.findFirst({
    where: { employeeId, checkOut: null, checkIn: { gte: openSince(now) } },
    orderBy: { checkIn: 'desc' },
    include,
  });
}

/** กดครั้งแรกคือเข้า กดอีกครั้งคือออก */
export function punch(prisma, { employeeId, timeZone, now = new Date() }) {
  return prisma.$transaction(async (tx) => {
    // กันสองเครื่องกดพร้อมกันแล้วได้สองกะ
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${employeeId}))`;

    const employee = await tx.employee.findUnique({ where: { id: employeeId } });
    if (!employee?.isActive) throw new HttpError(404, 'ไม่พบพนักงาน หรือบัญชีถูกปิดใช้งาน');

    const time = localTime(now, timeZone);
    const last = await tx.attendance.findFirst({ where: { employeeId }, orderBy: { updatedAt: 'desc' } });
    const lastPunch = last?.checkOut ?? last?.checkIn;
    if (lastPunch && Math.abs(now - lastPunch) < DOUBLE_TAP_MS) {
      throw new HttpError(409, 'เพิ่งลงเวลาไป กรุณารอ 1 นาทีก่อนกดอีกครั้ง');
    }

    const open = await findOpen(tx, employeeId, now);
    if (open) {
      if (open.shift.note === AUTO_SHIFT_NOTE) {
        await tx.shift.update({ where: { id: open.shiftId }, data: { endTime: time } });
      }
      const attendance = await tx.attendance.update({ where: { id: open.id }, data: { checkOut: now }, include });
      await audit(tx, { action: 'PUNCH_OUT', details: `ลงเวลาออกงาน ${time}`, employeeId, actor: KIOSK_ACTOR });
      return { action: 'checkout', attendance, message: `ลงเวลาออก ${time} เรียบร้อย` };
    }

    const today = toDbDate(localDate(now, timeZone));
    const scheduled = await tx.shift.findMany({ where: { employeeId, date: today, attendance: null } });
    const distance = (s) => Math.abs(minutesOfDay(s.startTime) - minutesOfDay(time));
    scheduled.sort((a, b) => distance(a) - distance(b));

    const shift = scheduled[0] ?? await tx.shift.create({
      data: { employeeId, date: today, startTime: time, endTime: time, note: AUTO_SHIFT_NOTE },
    });
    const attendance = await tx.attendance.create({ data: { employeeId, shiftId: shift.id, checkIn: now }, include });
    await audit(tx, { action: 'PUNCH_IN', details: `ลงเวลาเข้างาน ${time}`, employeeId, actor: KIOSK_ACTOR });
    return { action: 'checkin', attendance, message: `ลงเวลาเข้า ${time} เรียบร้อย` };
  });
}
