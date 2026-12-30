// ข้อมูลตัวอย่างสำหรับทดลองใช้ จะไม่ทำงานถ้ามีข้อมูลอยู่แล้ว
// ล้างแล้วลงใหม่: npm run db:seed -- --reset
import bcrypt from 'bcryptjs';
import { config } from '../src/config.js';
import { prisma } from '../src/db.js';
import { addDays, localDate, toDbDate, toInstant } from '../src/lib/time.js';

const PEOPLE = [
  ['EMP001', 'สมชาย วงศ์ดี', 'somchai@company.com', 'ADMIN', 'ผู้จัดการทั่วไป', 'บริหาร', 250, '#0f766e'],
  ['EMP002', 'สุดา แสงจันทร์', 'suda@company.com', 'MANAGER', 'หัวหน้าแผนก', 'ฝ่ายผลิต', 200, '#be185d'],
  ['EMP003', 'วิชัย เจริญสุข', 'wichai@company.com', 'EMPLOYEE', 'พนักงานทั่วไป', 'ฝ่ายผลิต', 150, '#1d4ed8'],
  ['EMP004', 'นภา พรมมา', 'napa@company.com', 'EMPLOYEE', 'พนักงานทั่วไป', 'ฝ่ายบริการ', 150, '#b45309'],
  ['EMP005', 'ธนา สมบูรณ์', 'tana@company.com', 'EMPLOYEE', 'ช่างเทคนิค', 'ฝ่ายผลิต', 180, '#b91c1c'],
  ['EMP006', 'ปิยะ รุ่งเรือง', 'piya@company.com', 'EMPLOYEE', 'พนักงานทั่วไป', 'ฝ่ายบริการ', 150, '#6d28d9'],
];
const TIMES = [['06:00', '14:00'], ['14:00', '22:00'], ['22:00', '06:00'], ['09:00', '17:00']];
const minutes = (n) => n * 60_000;

async function main() {
  const existing = await prisma.employee.count();
  if (existing && !process.argv.includes('--reset')) {
    console.log(`มีพนักงานอยู่แล้ว ${existing} คน จึงไม่ลงข้อมูลตัวอย่าง (ใช้ --reset เพื่อลบทั้งหมดแล้วลงใหม่)`);
    return;
  }
  await prisma.$transaction([
    prisma.auditLog.deleteMany(), prisma.payroll.deleteMany(), prisma.attendance.deleteMany(),
    prisma.shift.deleteMany(), prisma.employee.deleteMany(),
  ]);

  const password = await bcrypt.hash('password123', 10);
  const employees = await prisma.employee.createManyAndReturn({
    data: PEOPLE.map(([employeeCode, name, email, role, position, department, hourlyRate, avatarColor]) => (
      { employeeCode, name, email, role, position, department, hourlyRate, avatarColor, password })),
  });

  const today = localDate(new Date(), config.timeZone);
  const shifts = [];
  employees.forEach((employee, i) => {
    for (let offset = -20; offset <= 7; offset++) {
      const date = addDays(today, offset);
      const weekday = toDbDate(date).getUTCDay();
      if (weekday === 0 && (i + offset) % 3 !== 0) continue;
      const [startTime, endTime] = TIMES[(i + Math.floor((offset + 21) / 7)) % TIMES.length];
      const shiftType = weekday === 0 ? 'HOLIDAY' : weekday === 6 ? 'OT' : 'NORMAL';
      shifts.push({ employeeId: employee.id, date: toDbDate(date), startTime, endTime, shiftType, day: date, offset });
    }
  });
  const created = await prisma.shift.createManyAndReturn({ data: shifts.map(({ day, offset, ...s }) => s) });

  const attendance = created.flatMap((shift, i) => {
    const { day, offset, startTime, endTime } = shifts[i];
    if (offset >= 0) return [];
    const checkIn = new Date(toInstant(day, startTime, config.timeZone).getTime() + minutes(i % 8));
    const outDay = endTime < startTime ? addDays(day, 1) : day;
    const checkOut = new Date(toInstant(outDay, endTime, config.timeZone).getTime() + minutes(i % 5));
    // ตัวอย่างคนลืมลงเวลาออก 1 รายการ
    const forgot = shift.employeeId === employees[3].id && offset === -3;
    return [{ employeeId: shift.employeeId, shiftId: shift.id, checkIn, checkOut: forgot || checkOut > new Date() ? null : checkOut }];
  });
  await prisma.attendance.createMany({ data: attendance });
  console.log(`ลงข้อมูลตัวอย่างแล้ว: พนักงาน ${employees.length} คน, กะ ${created.length} รายการ`);
}

try {
  await main();
} finally {
  await prisma.$disconnect();
}
