import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculatePayroll, canChangeStatus, scheduledHours } from '../src/lib/payroll.js';
import { toDbDate } from '../src/lib/time.js';

const employee = { hourlyRate: 100, otRateMultiplier: 1.5, holidayRateMultiplier: 2 };
const TODAY = '2026-12-15';
const shift = (over = {}) => ({ date: toDbDate('2026-12-10'), startTime: '09:00', endTime: '17:00', shiftType: 'NORMAL', attendance: null, ...over });
const at = (checkIn, checkOut) => ({ checkIn: new Date(checkIn), checkOut: checkOut && new Date(checkOut) });

test('กะข้ามคืน 22:00-06:00 คือ 8 ชั่วโมง', () => assert.equal(scheduledHours('22:00', '06:00'), 8));

test('ลืมลงเวลาออก ไม่คิดเงินจนถึงเที่ยงคืนเหมือนเดิม', () => {
  const { amounts, counts } = calculatePayroll([shift({ endTime: '00:00', attendance: at('2026-12-10T02:00Z', null) })], employee, TODAY);
  assert.equal(amounts.totalPay, 0);
  assert.equal(counts.open, 1);
});

test('ลงเวลาครบ คิดตามเวลาจริง', () => {
  const { amounts } = calculatePayroll([shift({ attendance: at('2026-12-10T03:00Z', '2026-12-10T10:00Z') })], employee, TODAY);
  assert.equal(amounts.normalHours, 7);
  assert.equal(amounts.totalPay, 700);
});

test('กะของวันนี้และอนาคตยังไม่คิดเงิน ส่วนกะที่ผ่านมาแล้วแต่ไม่ลงเวลาคิดตามตาราง', () => {
  const { amounts, counts } = calculatePayroll([shift(), shift({ date: toDbDate(TODAY) }), shift({ date: toDbDate('2026-12-20') })], employee, TODAY);
  assert.equal(amounts.totalPay, 800);
  assert.deepEqual([counts.scheduled, counts.future], [1, 2]);
});

test('ใช้ตัวคูณ OT และวันหยุดถูกต้อง', () => {
  const { amounts } = calculatePayroll([shift({ shiftType: 'OT' }), shift({ shiftType: 'HOLIDAY' })], employee, TODAY);
  assert.deepEqual([amounts.otPay, amounts.holidayPay, amounts.totalPay], [1200, 1600, 2800]);
});

test('สถานะเงินเดือนข้ามขั้นไม่ได้ และแก้หลังจ่ายไม่ได้', () => {
  assert.equal(canChangeStatus('DRAFT', 'APPROVED'), true);
  assert.equal(canChangeStatus('DRAFT', 'PAID'), false);
  assert.equal(canChangeStatus('PAID', 'DRAFT'), false);
});
