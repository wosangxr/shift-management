// แปลงแถวจากไฟล์ Excel เป็นกะ แยกจากการอ่านไฟล์เพื่อให้ทดสอบได้
export const COLUMNS = ['รหัสพนักงาน', 'วันที่', 'เวลาเข้า', 'เวลาออก', 'ประเภทกะ', 'หมายเหตุ'];

const pad = (n) => String(n).padStart(2, '0');
const TYPES = { normal: 'NORMAL', ปกติ: 'NORMAL', ot: 'OT', ล่วงเวลา: 'OT', holiday: 'HOLIDAY', วันหยุด: 'HOLIDAY' };

export function parseDate(value) {
  if (value instanceof Date) return parseDate(value.toISOString().slice(0, 10));
  const text = String(value ?? '').trim();
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  let parts = match && [match[1], match[2], match[3]];
  if (!parts) {
    match = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(text);
    parts = match && [match[3], match[2], match[1]];
  }
  if (!parts) return null;
  let [year, month, day] = parts.map(Number);
  if (year > 2400) year -= 543; // พ.ศ.
  const date = new Date(Date.UTC(year, month - 1, day));
  const key = `${year}-${pad(month)}-${pad(day)}`;
  return date.toISOString().slice(0, 10) === key ? key : null;
}

function fromMinutes(total) {
  const minutes = Math.round(total) % 1440;
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

export function parseTime(value) {
  if (value instanceof Date) return fromMinutes((((value.getTime() / 60_000) % 1440) + 1440) % 1440);
  if (typeof value === 'number') {
    if (value >= 0 && value < 1) return fromMinutes(value * 1440); // Excel เก็บเวลาเป็นเศษส่วนของวัน
    return parseTime(value.toFixed(2)); // พิมพ์ 9.30 แทน 9:30
  }
  const match = /^(\d{1,2})[:.](\d{2})(?::\d{2})?$/.exec(String(value ?? '').trim());
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) return null;
  return `${pad(match[1])}:${match[2]}`;
}

/** @returns {{ shifts: object[], errors: { row: number, message: string }[] }} */
export function parseShiftRows(rows, employees) {
  const header = (rows[0] ?? []).map((h) => String(h ?? '').trim());
  const missing = COLUMNS.slice(0, 4).filter((c) => !header.includes(c));
  if (missing.length) return { shifts: [], errors: [{ row: 1, message: `ไม่พบคอลัมน์ ${missing.join(', ')}` }] };

  const byCode = new Map(employees.map((e) => [e.employeeCode.toLowerCase(), e]));
  const shifts = [];
  const errors = [];

  rows.slice(1).forEach((cells, i) => {
    if (cells.every((c) => c === null || c === undefined || c === '')) return;
    const row = i + 2;
    const cell = (name) => cells[header.indexOf(name)];
    const code = String(cell('รหัสพนักงาน') ?? '').trim();
    const employee = byCode.get(code.toLowerCase());
    const date = parseDate(cell('วันที่'));
    const startTime = parseTime(cell('เวลาเข้า'));
    const endTime = parseTime(cell('เวลาออก'));
    const shiftType = TYPES[String(cell('ประเภทกะ') || 'NORMAL').trim().toLowerCase()];

    const message = (!employee && `ไม่พบรหัสพนักงาน "${code}"`)
      || (!date && 'วันที่ไม่ถูกต้อง')
      || (!startTime && 'เวลาเข้าไม่ถูกต้อง')
      || (!endTime && 'เวลาออกไม่ถูกต้อง')
      || (startTime === endTime && 'เวลาเข้าและเวลาออกเท่ากัน')
      || (!shiftType && 'ประเภทกะต้องเป็น ปกติ, OT หรือ วันหยุด');
    if (message) errors.push({ row, message });
    else shifts.push({ employeeId: employee.id, date, startTime, endTime, shiftType, note: String(cell('หมายเหตุ') ?? '').trim() });
  });
  return { shifts, errors };
}
