// วันที่ของกะเก็บเป็น DATE ในฐานข้อมูล ซึ่ง Prisma อ่านและเขียนเป็นเที่ยงคืน UTC
// ส่วนเวลาเข้า-ออกเป็นเวลาจริง (instant) ไฟล์นี้เป็นที่เดียวที่แปลงระหว่างสองแบบ
export const DEFAULT_TIME_ZONE = 'Asia/Bangkok';
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

function zonedParts(instant, timeZone) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone, hourCycle: 'h23', calendar: 'gregory',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(instant);
  return Object.fromEntries(parts.map((p) => [p.type, p.value]));
}

/** วันที่ตามปฏิทินของร้าน เช่น "2026-12-23" */
export function localDate(instant, timeZone = DEFAULT_TIME_ZONE) {
  const p = zonedParts(instant, timeZone);
  return `${p.year}-${p.month}-${p.day}`;
}

/** เวลาตามนาฬิกาของร้าน เช่น "09:05" */
export function localTime(instant, timeZone = DEFAULT_TIME_ZONE) {
  const p = zonedParts(instant, timeZone);
  return `${p.hour}:${p.minute}`;
}

/** "2026-12-23" -> ค่าที่ใช้กับคอลัมน์ DATE */
export function toDbDate(dateStr) {
  const date = new Date(`${dateStr}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || fromDbDate(date) !== dateStr) {
    throw new RangeError(`วันที่ไม่ถูกต้อง: ${dateStr}`);
  }
  return date;
}

export function fromDbDate(date) {
  return date.toISOString().slice(0, 10);
}

export function addDays(dateStr, days) {
  return fromDbDate(new Date(toDbDate(dateStr).getTime() + days * DAY));
}

/** ช่วงวันที่ของเดือน ใช้กับคอลัมน์ DATE (month เริ่มที่ 1) */
export function monthRange(year, month) {
  return { gte: new Date(Date.UTC(year, month - 1, 1)), lt: new Date(Date.UTC(year, month, 1)) };
}

/** วันที่และเวลาตามนาฬิการ้าน -> เวลาจริง */
export function toInstant(dateStr, time, timeZone = DEFAULT_TIME_ZONE) {
  const wanted = Date.parse(`${dateStr}T${time}:00.000Z`);
  let guess = wanted;
  // สองรอบพอสำหรับโซนที่มีการปรับเวลาออมแสง
  for (let i = 0; i < 2; i++) {
    const shown = Date.parse(`${localDate(new Date(guess), timeZone)}T${localTime(new Date(guess), timeZone)}:00.000Z`);
    guess += wanted - shown;
  }
  return new Date(guess);
}

export function minutesOfDay(time) {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}
