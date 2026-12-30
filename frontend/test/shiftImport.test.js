import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readSheet } from 'read-excel-file/node';
import writeExcelFile from 'write-excel-file/node';
import { COLUMNS, parseDate, parseShiftRows, parseTime } from '../src/lib/shiftImport.js';

const employees = [{ id: 'a', employeeCode: 'EMP001' }];

test('อ่านวันที่ได้หลายแบบ รวม พ.ศ.', () => {
  for (const v of ['2026-05-15', '15/5/2026', '15/05/2569', '2569-05-15', new Date('2026-05-15T00:00:00Z')]) assert.equal(parseDate(v), '2026-05-15', String(v));
  for (const v of ['31/02/2026', 'พรุ่งนี้', '', null]) assert.equal(parseDate(v), null, String(v));
});

test('อ่านเวลาได้หลายแบบ', () => {
  for (const v of ['9:00', '09:00:00', '9.00', 0.375, 9, new Date('1899-12-30T09:00:00Z')]) assert.equal(parseTime(v), '09:00', String(v));
  assert.equal(parseTime(9.3), '09:30');
  for (const v of ['25:00', '09:75', '', null]) assert.equal(parseTime(v), null, String(v));
});

test('บอกเลขแถวที่ผิด และข้ามแถวว่าง', () => {
  const { shifts, errors } = parseShiftRows([
    COLUMNS,
    ['emp001', '2026-05-15', '09:00', '17:00', 'OT', 'x'],
    [null, null, null, null, null, null],
    ['EMP999', '2026-05-15', '09:00', '17:00', '', ''],
    ['EMP001', '2026-05-15', '09:00', '09:00', '', ''],
  ], employees);
  assert.deepEqual(shifts, [{ employeeId: 'a', date: '2026-05-15', startTime: '09:00', endTime: '17:00', shiftType: 'OT', note: 'x' }]);
  assert.deepEqual(errors.map((e) => e.row), [4, 5]);
});

test('ไฟล์ .xlsx จริงที่ใช้เซลล์วันที่ของ Excel อ่านได้ตรง', async () => {
  const file = await writeExcelFile([
    COLUMNS,
    ['EMP001', { type: Date, value: new Date('2026-05-15T00:00:00Z'), format: 'dd/mm/yyyy' }, '22:00', '06:00', 'วันหยุด', ''],
  ]).toBuffer();
  const { shifts, errors } = parseShiftRows(await readSheet(file), employees);
  assert.deepEqual(errors, []);
  assert.deepEqual([shifts[0].date, shifts[0].startTime, shifts[0].shiftType], ['2026-05-15', '22:00', 'HOLIDAY']);
});
