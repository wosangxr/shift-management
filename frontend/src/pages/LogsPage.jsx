import { useState } from 'react';
import { Loadable, PageHeader, Person } from '../components/Ui.jsx';
import { api } from '../lib/api.js';
import { dateTime } from '../lib/format.js';
import { useAsync } from '../lib/useAsync.js';

const ACTIONS = {
  PUNCH_IN: ['ลงเวลาเข้า', 'punch'], PUNCH_OUT: ['ลงเวลาออก', 'punch'], UPDATE_ATTENDANCE: ['แก้เวลาลงจริง', 'punch'],
  CREATE_SHIFT: ['เพิ่มกะ', 'shift'], UPDATE_SHIFT: ['แก้กะ', 'shift'], DELETE_SHIFT: ['ลบกะ', 'shift'], IMPORT_SHIFTS: ['นำเข้ากะ', 'shift'],
  CREATE_EMPLOYEE: ['เพิ่มพนักงาน', 'staff'], UPDATE_EMPLOYEE: ['แก้พนักงาน', 'staff'], DEACTIVATE_EMPLOYEE: ['ปิดบัญชี', 'staff'], DELETE_EMPLOYEE: ['ลบพนักงาน', 'staff'],
  PAYROLL_STATUS: ['สถานะเงินเดือน', 'staff'],
};
const GROUPS = { all: 'ทั้งหมด', punch: 'การลงเวลา', shift: 'กะ', staff: 'พนักงานและเงินเดือน' };

export default function LogsPage() {
  const state = useAsync(() => api.logs(), []);
  const [group, setGroup] = useState('all');
  return (
    <>
      <PageHeader title="ประวัติรายการ">
        <select aria-label="กรองประเภท" value={group} onChange={(e) => setGroup(e.target.value)}>{Object.entries(GROUPS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <button type="button" className="button" onClick={state.reload} disabled={state.loading}>โหลดใหม่</button>
      </PageHeader>
      <Loadable state={state}>
        {(logs) => {
          const shown = logs.filter((l) => group === 'all' || ACTIONS[l.action]?.[1] === group);
          if (!shown.length) return <div className="empty"><p>ยังไม่มีรายการในหมวดนี้</p></div>;
          return (
            <div className="table-wrap">
              <table>
                <thead><tr><th>เวลา</th><th>รายการ</th><th>รายละเอียด</th><th>พนักงาน</th><th>ทำโดย</th></tr></thead>
                <tbody>
                  {shown.map((l) => (
                    <tr key={l.id}>
                      <td className="nowrap">{dateTime(l.createdAt)}</td>
                      <td className="nowrap"><strong>{ACTIONS[l.action]?.[0] ?? l.action}</strong></td>
                      <td>{l.details}</td>
                      <td>{l.employee ? <Person person={l.employee} /> : '-'}</td>
                      <td>{l.actor || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }}
      </Loadable>
    </>
  );
}
