// สร้างผู้ดูแลระบบคนแรกโดยไม่ลงข้อมูลตัวอย่าง
// ใช้: npm run admin:create -- <อีเมล> <ชื่อ>   แล้วพิมพ์รหัสผ่านเมื่อถูกถาม
import { createInterface } from 'node:readline/promises';
import bcrypt from 'bcryptjs';
import { prisma } from '../src/db.js';

const [email, ...nameParts] = process.argv.slice(2);
if (!email?.includes('@') || !nameParts.length) {
  console.error('ใช้: npm run admin:create -- <อีเมล> <ชื่อ>');
  process.exit(1);
}
const rl = createInterface({ input: process.stdin, output: process.stdout });
const password = await rl.question('รหัสผ่าน (อย่างน้อย 8 ตัว): ');
rl.close();
if (password.length < 8) {
  console.error('รหัสผ่านสั้นเกินไป');
  process.exit(1);
}
const count = await prisma.employee.count();
const admin = await prisma.employee.create({
  data: {
    employeeCode: `ADM${String(count + 1).padStart(3, '0')}`,
    name: nameParts.join(' '), email: email.toLowerCase(), role: 'ADMIN',
    password: await bcrypt.hash(password, 10),
  },
});
console.log(`สร้างผู้ดูแล ${admin.name} (${admin.employeeCode}) แล้ว`);
await prisma.$disconnect();
