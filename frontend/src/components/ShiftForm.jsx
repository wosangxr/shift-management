import { useState } from 'react';
import { api } from '../lib/api.js';
import { dateKey, longDate, SHIFT_LABEL, shiftDate, time } from '../lib/format.js';
import { Field, Modal, Person, useUi } from './Ui.jsx';

export function ShiftForm({ shift, date, employees, onClose, onSaved }) {
  const { toast, confirm } = useUi();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const punched = shift?.attendance;
  const canPunch = shift && shiftDate(shift) <= dateKey();

  const run = async (work, message) => {
    setBusy(true);
    setError('');
    try {
      await work();
      toast(message);
      onSaved();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };
  const submit = (e) => {
    e.preventDefault();
    const { checkIn, checkOut, ...data } = Object.fromEntries(new FormData(e.currentTarget));
    run(async () => {
      if (!shift) return api.createShift(data);
      if (checkOut && !checkIn) throw new Error('กรุณาใส่เวลาเข้าด้วย');
      const before = { ...shift, date: shiftDate(shift) };
      if (Object.keys(data).some((k) => data[k] !== before[k])) await api.updateShift(shift.id, data);
      const changed = checkIn !== time(punched?.checkIn) || checkOut !== time(punched?.checkOut);
      if (checkIn && changed) await api.setAttendance(shift.id, { checkIn, checkOut: checkOut || null });
    }, shift ? 'บันทึกกะแล้ว' : 'เพิ่มกะแล้ว');
  };
  const remove = async () => {
    const ok = await confirm({ title: 'ลบกะนี้', action: 'ลบกะ', danger: true, message: punched ? 'เวลาที่พนักงานลงไว้ในกะนี้จะถูกลบด้วย และชั่วโมงจะหายจากเงินเดือน' : 'กะจะหายจากตารางและเงินเดือน' });
    if (ok) run(() => api.deleteShift(shift.id), 'ลบกะแล้ว');
  };

  return (
    <Modal title={shift ? 'แก้ไขกะ' : 'เพิ่มกะ'} onClose={onClose}>
      <form onSubmit={submit}>
        {error && <p className="notice notice-error" role="alert">{error}</p>}
        {punched ? (
          <>
            <Person person={shift.employee} detail={longDate(shiftDate(shift))} />
            <input type="hidden" name="employeeId" value={shift.employeeId} /><input type="hidden" name="date" value={shiftDate(shift)} />
          </>
        ) : (
          <div className="fields">
            <Field label="พนักงาน">
              <select name="employeeId" defaultValue={shift?.employeeId ?? ''} required>
                <option value="" disabled>เลือกพนักงาน</option>
                {employees.filter((e) => e.isActive || e.id === shift?.employeeId).map((e) => <option key={e.id} value={e.id}>{e.employeeCode} {e.name}</option>)}
              </select>
            </Field>
            <Field label="วันที่"><input name="date" type="date" defaultValue={shift ? shiftDate(shift) : date} required /></Field>
          </div>
        )}
        <div className="fields fields-3">
          <Field label="เริ่มกะ"><input name="startTime" type="time" defaultValue={shift?.startTime ?? '09:00'} required /></Field>
          <Field label="เลิกกะ"><input name="endTime" type="time" defaultValue={shift?.endTime ?? '17:00'} required /></Field>
          <Field label="ประเภท"><select name="shiftType" defaultValue={shift?.shiftType ?? 'NORMAL'}>{Object.entries(SHIFT_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        </div>
        {canPunch && (
          <fieldset>
            <legend>เวลาที่ลงจริง</legend>
            <div className="fields">
              <Field label="เข้า"><input name="checkIn" type="time" defaultValue={time(punched?.checkIn)} required={Boolean(punched)} /></Field>
              <Field label="ออก"><input name="checkOut" type="time" defaultValue={time(punched?.checkOut)} /></Field>
            </div>
            <small>เงินเดือนคิดจากเวลาที่ลงจริง ถ้าออกก่อนเวลาเข้าจะนับเป็นวันถัดไป</small>
          </fieldset>
        )}
        <Field label="หมายเหตุ"><input name="note" defaultValue={shift?.note} maxLength={500} /></Field>
        <footer className="modal-footer">
          {shift && <button type="button" className="button button-danger-quiet push-left" onClick={remove} disabled={busy}>ลบกะ</button>}
          <button type="button" className="button" onClick={onClose}>ยกเลิก</button>
          <button className="button button-primary" disabled={busy}>{shift ? 'บันทึก' : 'เพิ่มกะ'}</button>
        </footer>
      </form>
    </Modal>
  );
}
