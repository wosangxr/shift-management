import { COLUMNS } from './shiftImport.js';
import { dateKey, PAY_STATUS } from './format.js';

export async function readShiftFile(file) {
  const { readSheet } = await import('read-excel-file/browser');
  try {
    return await readSheet(file);
  } catch {
    throw new Error('อ่านไฟล์ไม่ได้ ต้องเป็นไฟล์ .xlsx (ถ้าเป็น .xls ให้เปิดใน Excel แล้วบันทึกเป็น .xlsx)');
  }
}

export async function downloadShiftTemplate() {
  const { default: write } = await import('write-excel-file/browser');
  const today = dateKey();
  await write([
    COLUMNS.map((value) => ({ value, fontWeight: 'bold' })),
    ['EMP001', today, '09:00', '17:00', 'ปกติ', ''],
    ['EMP002', today, '22:00', '06:00', 'OT', 'กะข้ามคืน'],
  ], { columns: COLUMNS.map(() => ({ width: 16 })) }).toFile('แบบฟอร์มกะ.xlsx');
}

const amount = (value) => ({ type: Number, value, format: '#,##0.00' });
const PAYROLL_COLUMNS = [
  ['รหัส', 10, (p) => p.employee.employeeCode],
  ['ชื่อ', 24, (p) => p.employee.name],
  ['แผนก', 16, (p) => p.employee.department],
  ['ชม.ปกติ', 10, (p) => amount(p.normalHours)],
  ['ชม.OT', 10, (p) => amount(p.otHours)],
  ['ชม.วันหยุด', 11, (p) => amount(p.holidayHours)],
  ['เงินปกติ', 13, (p) => amount(p.normalPay)],
  ['เงิน OT', 13, (p) => amount(p.otPay)],
  ['เงินวันหยุด', 13, (p) => amount(p.holidayPay)],
  ['รวม', 14, (p) => amount(p.totalPay)],
  ['สถานะ', 12, (p) => PAY_STATUS[p.status]],
];

export async function downloadPayroll({ payroll, month, year }) {
  const { default: write } = await import('write-excel-file/browser');
  await write([
    PAYROLL_COLUMNS.map(([value]) => ({ value, fontWeight: 'bold' })),
    ...payroll.map((p) => PAYROLL_COLUMNS.map(([, , cell]) => cell(p))),
  ], { columns: PAYROLL_COLUMNS.map(([, width]) => ({ width })), stickyRowsCount: 1 })
    .toFile(`เงินเดือน-${year}-${String(month).padStart(2, '0')}.xlsx`);
}
