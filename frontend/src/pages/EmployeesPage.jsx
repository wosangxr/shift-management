import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Field, Loadable, Modal, PageHeader, Person, useUi } from '../components/Ui.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { money, ROLE_LABEL } from '../lib/format.js';
import { useAsync } from '../lib/useAsync.js';

const COLORS = ['#0f766e', '#be185d', '#1d4ed8', '#b45309', '#b91c1c', '#6d28d9', '#4d7c0f', '#0e7490'];

function EmployeeForm({ employee, onClose, onSaved }) {
  const { isAdmin } = useAuth();
  const { toast } = useUi();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const form = Object.fromEntries(new FormData(e.currentTarget));
    const data = {
      ...form,
      hourlyRate: Number(form.hourlyRate),
      otRateMultiplier: Number(form.otRateMultiplier),
      holidayRateMultiplier: Number(form.holidayRateMultiplier),
    };
    if (!data.password) delete data.password;
    if (!employee) data.avatarColor = COLORS[Math.floor(Math.random() * COLORS.length)];
    setBusy(true);
    try {
      if (employee) await api.updateEmployee(employee.id, data);
      else await api.createEmployee(data);
      toast(employee ? 'บันทึกข้อมูลพนักงานแล้ว' : `เพิ่ม ${data.name} แล้ว`);
      onSaved();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const v = employee ?? { hourlyRate: 150, otRateMultiplier: 1.5, holidayRateMultiplier: 2, role: 'EMPLOYEE' };
  return (
    <Modal title={employee ? 'แก้ไขพนักงาน' : 'เพิ่มพนักงาน'} onClose={onClose}>
      <form onSubmit={submit}>
        {error && <p className="notice notice-error" role="alert">{error}</p>}
        <div className="fields">
          <Field label="รหัสพนักงาน"><input name="employeeCode" defaultValue={v.employeeCode} required maxLength={20} /></Field>
          <Field label="ชื่อ-นามสกุล"><input name="name" defaultValue={v.name} required /></Field>
          <Field label="อีเมล"><input name="email" type="email" defaultValue={v.email} required autoComplete="off" /></Field>
          <Field label={employee ? 'รหัสผ่านใหม่' : 'รหัสผ่าน'} hint={employee ? 'เว้นว่างไว้ถ้าไม่เปลี่ยน' : 'อย่างน้อย 8 ตัวอักษร'}>
            <input name="password" type="password" minLength={8} required={!employee} autoComplete="new-password" />
          </Field>
          <Field label="ตำแหน่ง"><input name="position" defaultValue={v.position} /></Field>
          <Field label="แผนก"><input name="department" defaultValue={v.department} /></Field>
        </div>
        <div className="fields fields-3">
          <Field label="บาทต่อชั่วโมง"><input name="hourlyRate" type="number" min="0" step="0.01" defaultValue={v.hourlyRate} required /></Field>
          <Field label="ตัวคูณ OT"><input name="otRateMultiplier" type="number" min="0" step="0.1" defaultValue={v.otRateMultiplier} required /></Field>
          <Field label="ตัวคูณวันหยุด"><input name="holidayRateMultiplier" type="number" min="0" step="0.1" defaultValue={v.holidayRateMultiplier} required /></Field>
        </div>
        {isAdmin && (
          <Field label="สิทธิ์">
            <select name="role" defaultValue={v.role}>{Object.entries(ROLE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          </Field>
        )}
        <footer className="modal-footer">
          <button type="button" className="button" onClick={onClose}>ยกเลิก</button>
          <button className="button button-primary" disabled={busy}>{employee ? 'บันทึก' : 'เพิ่มพนักงาน'}</button>
        </footer>
      </form>
    </Modal>
  );
}

export default function EmployeesPage() {
  const { user, isAdmin } = useAuth();
  const { toast, confirm } = useUi();
  const state = useAsync(() => api.employees(), []);
  const [editing, setEditing] = useState(null); // null | 'new' | employee
  const [query, setQuery] = useState('');

  const act = async (work) => {
    try {
      toast(await work());
      state.reload();
    } catch (err) {
      toast(err.message, 'error');
    }
  };
  const remove = async (e) => {
    const ok = await confirm({
      title: `ลบ ${e.name}`, action: 'ลบพนักงาน', danger: true,
      message: 'ถ้ามีประวัติกะหรือเงินเดือน ระบบจะปิดบัญชีแทนและเก็บประวัติไว้',
    });
    if (ok) act(async () => (await api.deleteEmployee(e.id)).message);
  };
  const reopen = (e) => act(async () => {
    await api.updateEmployee(e.id, { isActive: true });
    return `เปิดบัญชี ${e.name} แล้ว`;
  });

  return (
    <>
      <PageHeader title="พนักงาน">
        <input type="search" placeholder="ค้นหาชื่อ รหัส หรือแผนก" aria-label="ค้นหาพนักงาน" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button type="button" className="button button-primary" onClick={() => setEditing('new')}><Plus size={18} />เพิ่มพนักงาน</button>
      </PageHeader>
      <Loadable state={state}>
        {(list) => {
          const q = query.trim().toLowerCase();
          const shown = list.filter((e) => [e.name, e.employeeCode, e.department, e.email].some((t) => t.toLowerCase().includes(q)));
          return (
            <div className="table-wrap">
              <table>
                <thead><tr><th>ชื่อ</th><th>ตำแหน่ง</th><th>สิทธิ์</th><th className="num">บาท/ชม.</th><th className="num">OT / วันหยุด</th><th><span className="sr-only">จัดการ</span></th></tr></thead>
                <tbody>
                  {shown.map((e) => (
                    <tr key={e.id} className={e.isActive ? '' : 'is-inactive'}>
                      <td><Person person={e} detail={<>{e.employeeCode}<br />{e.email}</>} /></td>
                      <td>{e.position || '-'}<small className="block">{e.department}</small></td>
                      <td>{e.isActive ? ROLE_LABEL[e.role] : 'ปิดบัญชีแล้ว'}</td>
                      <td className="num">{money(e.hourlyRate)}</td><td className="num">×{e.otRateMultiplier} / ×{e.holidayRateMultiplier}</td>
                      <td className="row-actions">
                        {(isAdmin || e.role === 'EMPLOYEE' || e.id === user.id) && <button type="button" className="button button-small" onClick={() => setEditing(e)}>แก้ไข</button>}
                        {isAdmin && e.isActive && e.id !== user.id && <button type="button" className="button button-small button-danger-quiet" onClick={() => remove(e)}>ลบ</button>}
                        {isAdmin && !e.isActive && <button type="button" className="button button-small" onClick={() => reopen(e)}>เปิดบัญชี</button>}
                      </td>
                    </tr>
                  ))}
                  {!shown.length && <tr><td colSpan={6} className="empty-cell">ไม่พบพนักงานที่ตรงกับ "{query}"</td></tr>}
                </tbody>
              </table>
            </div>
          );
        }}
      </Loadable>
      {editing && <EmployeeForm employee={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); state.reload(); }} />}
    </>
  );
}
