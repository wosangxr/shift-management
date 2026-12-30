export const KIOSK_ACTOR = 'เครื่องลงเวลา';

export function audit(db, { action, details, employeeId, actor }) {
  return db.auditLog.create({ data: { action, details, employeeId, actor: actor ?? '' } });
}
