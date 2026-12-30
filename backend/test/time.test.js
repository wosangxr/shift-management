import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays, fromDbDate, localDate, localTime, monthRange, toDbDate, toInstant } from '../src/lib/time.js';

test('ตี 1 ของไทยเป็นวันเดียวกับปฏิทินไทย แม้ UTC ยังเป็นเมื่อวาน', () => {
  const instant = new Date('2026-11-30T18:00:00Z');
  assert.equal(localDate(instant), '2026-12-01');
  assert.equal(localTime(instant), '01:00');
  assert.equal(toDbDate('2026-12-01').toISOString(), '2026-12-01T00:00:00.000Z');
});

test('ช่วงเดือนครอบคลุมวันแรกถึงวันสุดท้ายพอดี', () => {
  const { gte, lt } = monthRange(2026, 12);
  assert.equal(fromDbDate(gte), '2026-12-01');
  assert.equal(fromDbDate(lt), '2027-01-01');
});

test('แปลงเวลาร้านเป็นเวลาจริง รวมโซนที่มีเวลาออมแสง', () => {
  assert.equal(toInstant('2026-12-01', '09:00').toISOString(), '2026-12-01T02:00:00.000Z');
  assert.equal(toInstant('2026-07-01', '09:00', 'America/New_York').toISOString(), '2026-07-01T13:00:00.000Z');
});

test('บวกวันข้ามปี และปฏิเสธวันที่ไม่มีจริง', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.throws(() => toDbDate('2026-02-30'), RangeError);
});
