// ต้องมีฐานข้อมูลทดสอบแยกต่างหาก เพราะเทสต์นี้ลบข้อมูลทั้งหมด
// ตั้ง TEST_DATABASE_URL ให้ชื่อฐานข้อมูลมีคำว่า test
import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';

const url = process.env.TEST_DATABASE_URL;
const skip = url ? false : 'ยังไม่ได้ตั้ง TEST_DATABASE_URL';
if (url && !new URL(url).pathname.includes('test')) throw new Error('ชื่อฐานข้อมูลใน TEST_DATABASE_URL ต้องมีคำว่า test');

let prisma, server, base, punch, bcrypt, people, tokens;
const TZ = 'Asia/Bangkok';
const PASSWORD = 'correct-horse';

if (url) {
  process.env.DATABASE_URL = url;
  process.env.JWT_SECRET = 'test-only-secret-test-only-secret-test';
  process.env.KIOSK_ENABLED = 'true';
}

async function call(method, path, { as, body } = {}) {
  const res = await fetch(`${base}/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(as && { Authorization: `Bearer ${tokens[as]}` }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
}

before(async () => {
  if (skip) return;
  ({ prisma } = await import('../src/db.js'));
  ({ punch } = await import('../src/lib/punch.js'));
  bcrypt = (await import('bcryptjs')).default;
  const { createApp } = await import('../src/app.js');
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});

beforeEach(async () => {
  if (skip) return;
  await prisma.auditLog.deleteMany();
  await prisma.employee.deleteMany();
  const { signToken } = await import('../src/middleware/auth.js');
  const password = await bcrypt.hash(PASSWORD, 4);
  people = {}; tokens = {};
  for (const [key, role] of [['admin', 'ADMIN'], ['manager', 'MANAGER'], ['worker', 'EMPLOYEE'], ['other', 'EMPLOYEE']]) {
    people[key] = await prisma.employee.create({ data: { employeeCode: key, name: key, email: `${key}@example.com`, role, password, hourlyRate: 100 } });
    tokens[key] = signToken(people[key]);
  }
});

after(async () => {
  if (skip) return;
  server.close();
  await prisma.$disconnect();
});

const addShift = (over = {}) => prisma.shift.create({
  data: { employeeId: people.worker.id, date: new Date('2026-11-10T00:00:00Z'), startTime: '09:00', endTime: '17:00', ...over },
});
const bkk = (s) => new Date(`${s}:00+07:00`);

test('ไม่ล็อกอินเข้าหน้าจัดการไม่ได้เลย', { skip }, async () => {
  for (const path of ['/employees', '/shifts?startDate=2026-01-01&endDate=2026-01-02', '/payroll/11/2026', '/logs', '/dashboard/stats']) {
    assert.equal((await call('GET', path)).status, 401, path);
  }
});

test('ล็อกอินได้ ไม่ส่งรหัสผ่านกลับ และบัญชีที่ปิดแล้วเข้าไม่ได้', { skip }, async () => {
  const ok = await call('POST', '/auth/login', { body: { email: 'ADMIN@example.com', password: PASSWORD } });
  assert.equal(ok.status, 200);
  assert.equal('password' in ok.data.employee, false);
  assert.equal((await call('POST', '/auth/login', { body: { email: 'admin@example.com', password: 'wrong' } })).status, 401);
  await prisma.employee.update({ where: { id: people.worker.id }, data: { isActive: false } });
  assert.equal((await call('POST', '/auth/login', { body: { email: 'worker@example.com', password: PASSWORD } })).status, 401);
  assert.equal((await call('GET', '/auth/me', { as: 'worker' })).status, 401);
});

test('พนักงานเห็นเฉพาะกะและเงินเดือนของตัวเอง', { skip }, async () => {
  await addShift();
  await addShift({ employeeId: people.other.id });
  const { data } = await call('GET', `/shifts?startDate=2026-11-01&endDate=2026-11-30&employeeId=${people.other.id}`, { as: 'worker' });
  assert.deepEqual(data.map((s) => s.employeeId), [people.worker.id]);
  assert.equal((await call('GET', '/payroll/11/2026', { as: 'worker' })).status, 403);
  assert.equal((await call('GET', `/payroll/employee/${people.other.id}`, { as: 'worker' })).status, 403);
  assert.equal((await call('GET', `/payroll/employee/${people.worker.id}`, { as: 'worker' })).status, 200);
});

test('ผู้จัดการตั้งตัวเองหรือคนอื่นเป็นผู้ดูแลไม่ได้', { skip }, async () => {
  for (const id of [people.manager.id, people.worker.id]) {
    assert.equal((await call('PUT', `/employees/${id}`, { as: 'manager', body: { role: 'ADMIN' } })).status, 403);
  }
  assert.equal((await call('PUT', `/employees/${people.admin.id}`, { as: 'manager', body: { password: 'new-password' } })).status, 403);
  assert.equal((await call('PUT', `/employees/${people.admin.id}`, { as: 'admin', body: { role: 'EMPLOYEE' } })).status, 409);
});

test('เพิ่มพนักงานต้องตั้งรหัสผ่าน และรหัสซ้ำแจ้งเตือนชัดเจน', { skip }, async () => {
  const body = { employeeCode: 'N1', name: 'ใหม่', email: 'new@example.com', hourlyRate: 120 };
  assert.equal((await call('POST', '/employees', { as: 'manager', body })).status, 400);
  assert.equal((await call('POST', '/employees', { as: 'manager', body: { ...body, password: 'long-enough' } })).status, 201);
  assert.equal((await call('POST', '/employees', { as: 'manager', body: { ...body, password: 'long-enough' } })).status, 409);
});

test('ลงเวลาใช้กะที่มีในตาราง ไม่สร้างกะซ้ำ', { skip }, async () => {
  const shift = await addShift();
  const employeeId = people.worker.id;
  const inn = await punch(prisma, { employeeId, timeZone: TZ, now: bkk('2026-11-10T09:05') });
  assert.equal(inn.attendance.shiftId, shift.id);
  const out = await punch(prisma, { employeeId, timeZone: TZ, now: bkk('2026-11-10T17:05') });
  assert.equal(out.action, 'checkout');
  assert.equal(await prisma.shift.count(), 1);
  const { data } = await call('GET', '/payroll/11/2026', { as: 'admin' });
  assert.equal(data.payroll.find((p) => p.employeeId === employeeId).totalPay, 800);
});

test('กะข้ามคืนลงเวลาออกตอนเช้าได้ และนับเป็นวันที่เริ่มงาน', { skip }, async () => {
  const employeeId = people.worker.id;
  await punch(prisma, { employeeId, timeZone: TZ, now: bkk('2026-11-30T22:00') });
  const out = await punch(prisma, { employeeId, timeZone: TZ, now: bkk('2026-12-01T06:00') });
  assert.equal(out.action, 'checkout');
  const [shift] = await prisma.shift.findMany();
  assert.deepEqual([shift.date.toISOString().slice(0, 10), shift.startTime, shift.endTime], ['2026-11-30', '22:00', '06:00']);
});

test('ลืมลงเวลาออก วันถัดไปเริ่มกะใหม่ได้ และอนุมัติไม่ได้จนกว่าจะแก้', { skip }, async () => {
  const employeeId = people.worker.id;
  await punch(prisma, { employeeId, timeZone: TZ, now: bkk('2026-11-10T09:00') });
  assert.equal((await punch(prisma, { employeeId, timeZone: TZ, now: bkk('2026-11-11T09:00') })).action, 'checkin');
  await punch(prisma, { employeeId, timeZone: TZ, now: bkk('2026-11-11T17:00') });

  const find = async () => (await call('GET', '/payroll/11/2026', { as: 'admin' })).data.payroll.find((p) => p.employeeId === employeeId);
  let row = await find();
  assert.deepEqual([row.normalHours, row.warnings.openShifts], [8, 1]);
  assert.equal((await call('PUT', `/payroll/${row.id}/status`, { as: 'admin', body: { status: 'APPROVED' } })).status, 409);

  const open = await prisma.shift.findFirst({ where: { attendance: { checkOut: null } } });
  assert.equal((await call('PUT', `/attendance/shift/${open.id}`, { as: 'manager', body: { checkIn: '09:00', checkOut: '18:00' } })).status, 200);
  row = await find();
  assert.deepEqual([row.normalHours, row.warnings.openShifts], [17, 0]);
  assert.equal((await call('PUT', `/payroll/${row.id}/status`, { as: 'admin', body: { status: 'APPROVED' } })).status, 200);
});

test('งวดที่จ่ายแล้วไม่ถูกคำนวณทับ แต่เตือนเมื่อชั่วโมงเปลี่ยน', { skip }, async () => {
  await addShift();
  const employeeId = people.worker.id;
  const find = async () => (await call('GET', '/payroll/11/2026', { as: 'admin' })).data.payroll.find((p) => p.employeeId === employeeId);
  const { id } = await find();
  assert.equal((await call('PUT', `/payroll/${id}/status`, { as: 'admin', body: { status: 'PAID' } })).status, 409);
  await call('PUT', `/payroll/${id}/status`, { as: 'manager', body: { status: 'APPROVED' } });
  assert.equal((await call('PUT', `/payroll/${id}/status`, { as: 'manager', body: { status: 'DRAFT' } })).status, 403);
  await call('PUT', `/payroll/${id}/status`, { as: 'manager', body: { status: 'PAID' } });

  await prisma.employee.update({ where: { id: employeeId }, data: { hourlyRate: 999 } });
  await addShift({ date: new Date('2026-11-11T00:00:00Z') });
  const row = await find();
  assert.deepEqual([row.totalPay, row.hourlyRate, row.status, row.warnings.changedAfterApproval], [800, 100, 'PAID', true]);
});

test('กะวันสุดท้ายของเดือนอยู่ในงวดที่ถูกต้อง', { skip }, async () => {
  await addShift({ date: new Date('2026-11-30T00:00:00Z') });
  await addShift({ date: new Date('2026-10-31T00:00:00Z') });
  const hours = async (m) => (await call('GET', `/payroll/${m}/2026`, { as: 'admin' })).data.totals.normalHours;
  assert.deepEqual([await hours(10), await hours(11)], [8, 8]);
});

test('นำเข้าไฟล์เดิมซ้ำไม่เพิ่มกะ และข้อมูลผิดไม่ถูกบันทึกบางส่วน', { skip }, async () => {
  const good = { employeeId: people.worker.id, date: '2026-11-10', startTime: '09:00', endTime: '17:00' };
  assert.deepEqual((await call('POST', '/shifts/bulk', { as: 'manager', body: { shifts: [good, good] } })).data, { count: 1, skipped: 1 });
  assert.deepEqual((await call('POST', '/shifts/bulk', { as: 'manager', body: { shifts: [good] } })).data, { count: 0, skipped: 1 });
  const bad = { ...good, date: '2026-11-12', startTime: '25:00' };
  assert.equal((await call('POST', '/shifts/bulk', { as: 'manager', body: { shifts: [{ ...good, date: '2026-11-11' }, bad] } })).status, 400);
  assert.equal(await prisma.shift.count(), 1);
});

test('ลบพนักงานที่มีประวัติ จะปิดบัญชีแทนและประวัติยังอยู่', { skip }, async () => {
  await addShift();
  const { data } = await call('DELETE', `/employees/${people.worker.id}`, { as: 'admin' });
  assert.equal(data.deactivated, true);
  assert.equal(await prisma.shift.count(), 1);
  assert.equal((await call('DELETE', `/employees/${people.other.id}`, { as: 'admin' })).data.deactivated, false);
  assert.equal((await call('DELETE', `/employees/${people.admin.id}`, { as: 'admin' })).status, 409);
});

test('หน้าลงเวลาส่วนกลาง: ไม่เปิดเผยเงินเดือนหรืออีเมล และกันกดซ้ำ', { skip }, async () => {
  const list = await call('GET', '/kiosk/employees');
  assert.deepEqual(Object.keys(list.data[0]).sort(), ['avatarColor', 'employeeCode', 'id', 'name']);
  const body = { employeeId: people.worker.id };
  const results = await Promise.all([1, 2, 3].map(() => call('POST', '/kiosk/punch', { body })));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409, 409]);
  assert.equal((await call('GET', `/kiosk/status/${people.worker.id}`)).data.isClockedIn, true);
});

test('แดชบอร์ดและประวัติทำงาน', { skip }, async () => {
  await call('POST', '/kiosk/punch', { body: { employeeId: people.worker.id } });
  const { status, data } = await call('GET', '/dashboard/stats', { as: 'manager' });
  assert.equal(status, 200);
  assert.deepEqual([data.workingNow, data.todayShifts[0].status, data.week.length], [1, 'working', 7]);
  assert.equal((await call('GET', '/logs', { as: 'manager' })).data[0].action, 'PUNCH_IN');
});
