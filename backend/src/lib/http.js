import { z } from 'zod';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function parse(schema, data) {
  const result = schema.safeParse(data ?? {});
  if (!result.success) throw new HttpError(400, result.error.issues[0].message);
  return result.data;
}

export const zDate = z.string({ error: 'กรุณาระบุวันที่' })
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'วันที่ต้องเป็นรูปแบบ YYYY-MM-DD')
  .refine((v) => {
    const d = new Date(`${v}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v);
  }, 'วันที่ไม่ถูกต้อง');
export const zTime = z.string({ error: 'กรุณาระบุเวลา' })
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'เวลาต้องเป็นรูปแบบ HH:mm');
export const zShiftType = z.enum(['NORMAL', 'OT', 'HOLIDAY'], { error: 'ประเภทกะต้องเป็น NORMAL, OT หรือ HOLIDAY' });

const PRISMA_ERRORS = {
  P2002: [409, 'ข้อมูลซ้ำ: อีเมลหรือรหัสพนักงานนี้มีอยู่แล้ว'],
  P2003: [400, 'ไม่พบพนักงานที่ระบุ'],
  P2025: [404, 'ไม่พบข้อมูล'],
};

export function errorHandler(err, req, res, _next) {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (PRISMA_ERRORS[err.code]) {
    const [status, message] = PRISMA_ERRORS[err.code];
    return res.status(status).json({ error: message });
  }
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'รูปแบบข้อมูลไม่ถูกต้อง' });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'ข้อมูลมีขนาดใหญ่เกินไป' });
  console.error(`${req.method} ${req.originalUrl}`, err);
  res.status(500).json({ error: 'เกิดข้อผิดพลาดในระบบ' });
}
