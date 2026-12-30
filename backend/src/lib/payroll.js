import { fromDbDate, minutesOfDay } from './time.js';

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

/** ชั่วโมงระหว่างเวลา HH:mm สองค่า รองรับกะข้ามคืน */
export function scheduledHours(startTime, endTime) {
  let minutes = minutesOfDay(endTime) - minutesOfDay(startTime);
  if (minutes < 0) minutes += 24 * 60;
  return round2(minutes / 60);
}

export function actualHours(checkIn, checkOut) {
  return round2(Math.max(0, new Date(checkOut) - new Date(checkIn)) / 3_600_000);
}

/**
 * ชั่วโมงที่คิดเงินของหนึ่งกะ
 * - ลงเวลาครบ: คิดตามเวลาจริง
 * - ลงเวลาเข้าแต่ยังไม่ออก: 0 จนกว่าจะแก้เวลาออก
 * - ไม่มีการลงเวลา: คิดตามตาราง เฉพาะกะก่อนวันนี้
 */
export function payableHours(shift, today) {
  const attendance = shift.attendance;
  if (attendance?.checkIn && attendance.checkOut) {
    return { hours: actualHours(attendance.checkIn, attendance.checkOut), basis: 'actual' };
  }
  if (attendance?.checkIn) return { hours: 0, basis: 'open' };
  if (fromDbDate(shift.date) >= today) return { hours: 0, basis: 'future' };
  return { hours: scheduledHours(shift.startTime, shift.endTime), basis: 'scheduled' };
}

export function calculatePayroll(shifts, employee, today) {
  const hours = { NORMAL: 0, OT: 0, HOLIDAY: 0 };
  const counts = { actual: 0, open: 0, future: 0, scheduled: 0 };

  for (const shift of shifts) {
    const result = payableHours(shift, today);
    hours[shift.shiftType] += result.hours;
    counts[result.basis] += 1;
  }

  const normalHours = round2(hours.NORMAL);
  const otHours = round2(hours.OT);
  const holidayHours = round2(hours.HOLIDAY);
  const normalPay = round2(normalHours * employee.hourlyRate);
  const otPay = round2(otHours * employee.hourlyRate * employee.otRateMultiplier);
  const holidayPay = round2(holidayHours * employee.hourlyRate * employee.holidayRateMultiplier);

  return {
    amounts: {
      normalHours, otHours, holidayHours,
      normalPay, otPay, holidayPay,
      totalPay: round2(normalPay + otPay + holidayPay),
    },
    counts,
  };
}

const NEXT_STATUS = { DRAFT: ['APPROVED'], APPROVED: ['PAID', 'DRAFT'], PAID: [] };

export function canChangeStatus(from, to) {
  return NEXT_STATUS[from]?.includes(to) ?? false;
}

export function sumPayroll(rows) {
  const keys = ['normalHours', 'otHours', 'holidayHours', 'normalPay', 'otPay', 'holidayPay', 'totalPay'];
  return Object.fromEntries(keys.map((k) => [k, round2(rows.reduce((sum, r) => sum + r[k], 0))]));
}
