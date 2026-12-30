export const MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
export const SHIFT_LABEL = { NORMAL: 'ปกติ', OT: 'ล่วงเวลา', HOLIDAY: 'วันหยุด' };
export const ROLE_LABEL = { ADMIN: 'ผู้ดูแลระบบ', MANAGER: 'ผู้จัดการ', EMPLOYEE: 'พนักงาน' };
export const PAY_STATUS = { DRAFT: 'ร่าง', APPROVED: 'อนุมัติแล้ว', PAID: 'จ่ายแล้ว' };

const WEEKDAYS = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
const pad = (n) => String(n).padStart(2, '0');

/** วันที่ตามเครื่อง เช่น "2026-12-23" (toISOString จะได้เมื่อวาน ถ้าเรียกก่อน 7 โมงเช้า) */
export const dateKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const addDays = (key, days) => {
  const [y, m, d] = key.split('-').map(Number);
  return dateKey(new Date(y, m - 1, d + days));
};
/** คอลัมน์วันที่จาก API เป็นเที่ยงคืน UTC จึงตัดเอาเฉพาะส่วนวันที่ */
export const shiftDate = (shift) => shift.date.slice(0, 10);

const dateFrom = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const longDate = (key) => dateFrom(key).toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const shortDay = (key) => `${WEEKDAYS[dateFrom(key).getDay()]} ${Number(key.slice(8))}`;
export const time = (instant) => {
  if (!instant) return '';
  const d = new Date(instant);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const dateTime = (instant) => new Date(instant).toLocaleString('th-TH', { day: 'numeric', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' });
export const money = (n) => (n ?? 0).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const hours = (n) => (n ?? 0).toLocaleString('th-TH', { maximumFractionDigits: 2 });
export const period = (month, year) => `${MONTHS[month - 1]} ${year + 543}`;
