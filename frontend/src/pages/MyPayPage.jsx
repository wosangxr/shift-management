import { useState } from 'react';
import { Payslip } from '../components/Payslip.jsx';
import { Loadable, PageHeader } from '../components/Ui.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { hours, money, PAY_STATUS, period } from '../lib/format.js';
import { useAsync } from '../lib/useAsync.js';

export default function MyPayPage() {
  const { user } = useAuth();
  const state = useAsync(() => api.employeePayroll(user.id), [user.id]);
  const [slip, setSlip] = useState(null);
  return (
    <>
      <PageHeader title="สลิปของฉัน" />
      <Loadable state={state}>
        {(all) => {
          const list = all.filter((p) => p.status !== 'DRAFT');
          if (!list.length) return <div className="empty"><p>ยังไม่มีสลิป สลิปจะขึ้นที่นี่เมื่อผู้จัดการอนุมัติเงินเดือนแล้ว</p></div>;
          return (
            <div className="table-wrap">
              <table>
                <thead><tr><th>งวด</th><th className="num">ชั่วโมงรวม</th><th className="num">รวม (บาท)</th><th>สถานะ</th><th><span className="sr-only">สลิป</span></th></tr></thead>
                <tbody>
                  {list.map((p) => (
                    <tr key={p.id}>
                      <td><strong>{period(p.month, p.year)}</strong></td>
                      <td className="num">{hours(p.normalHours + p.otHours + p.holidayHours)}</td>
                      <td className="num"><strong>{money(p.totalPay)}</strong></td>
                      <td><span className={`tag tag-${p.status.toLowerCase()}`}>{PAY_STATUS[p.status]}</span></td>
                      <td className="row-actions"><button type="button" className="button button-small" onClick={() => setSlip(p)}>ดูสลิป</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }}
      </Loadable>
      {slip && <Payslip slip={slip} onClose={() => setSlip(null)} />}
    </>
  );
}
