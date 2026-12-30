import { useState } from 'react';
import { ChevronLeft, ChevronRight, Download, TriangleAlert } from 'lucide-react';
import { Payslip } from '../components/Payslip.jsx';
import { Loadable, PageHeader, Person, useUi } from '../components/Ui.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { downloadPayroll } from '../lib/excel.js';
import { hours, money, MONTHS, PAY_STATUS, period } from '../lib/format.js';
import { useAsync } from '../lib/useAsync.js';

function warningsOf({ warnings, status }) {
  return [
    warnings.openShifts > 0 && `ยังไม่ลงเวลาออก ${warnings.openShifts} กะ (ยังไม่คิดเงิน)`,
    status === 'DRAFT' && warnings.unpunchedShifts > 0 && `ไม่ได้ลงเวลา ${warnings.unpunchedShifts} กะ (คิดตามตาราง)`,
    warnings.changedAfterApproval && 'ชั่วโมงเปลี่ยนหลังอนุมัติ',
  ].filter(Boolean);
}

export default function PayrollPage() {
  const { isAdmin } = useAuth();
  const { toast, confirm } = useUi();
  const now = new Date();
  const [{ month, year }, setPeriod] = useState({ month: now.getMonth() + 1, year: now.getFullYear() });
  const [slip, setSlip] = useState(null);
  const [busy, setBusy] = useState(false);
  const state = useAsync(() => api.payroll(month, year), [month, year]);
  const isCurrentPeriod = month === now.getMonth() + 1 && year === now.getFullYear();
  const years = Array.from({ length: 6 }, (_, i) => now.getFullYear() + 1 - i);
  if (!years.includes(year)) years.push(year);

  const step = (n) => {
    const d = new Date(year, month - 1 + n, 1);
    setPeriod({ month: d.getMonth() + 1, year: d.getFullYear() });
  };

  const setStatus = async (rows, status) => {
    const total = money(rows.reduce((sum, r) => sum + r.totalPay, 0));
    const who = rows.length === 1 ? rows[0].employee.name : `${rows.length} คน`;
    const text = {
      APPROVED: { title: `อนุมัติเงินเดือน ${who}`, action: 'อนุมัติ', message: `ยอดรวม ${total} บาท เมื่ออนุมัติแล้วยอดจะไม่คำนวณใหม่${isCurrentPeriod ? ' และเดือนนี้ยังไม่จบ กะที่เหลือจะไม่ถูกนับ' : ''}` },
      PAID: { title: `บันทึกว่าจ่ายแล้ว ${who}`, action: 'จ่ายแล้ว', message: `ยอดรวม ${total} บาท บันทึกแล้วย้อนกลับไม่ได้` },
      DRAFT: { title: `ยกเลิกการอนุมัติ ${who}`, action: 'ยกเลิกการอนุมัติ', danger: true, message: 'ยอดจะกลับเป็นร่างและคำนวณใหม่จากกะปัจจุบัน' },
    }[status];
    setSlip(null);
    if (!await confirm(text)) return;

    setBusy(true);
    const results = await Promise.allSettled(rows.map((r) => api.setPayrollStatus(r.id, status)));
    const failed = results.filter((r) => r.status === 'rejected');
    if (failed.length < rows.length) toast(`${PAY_STATUS[status]} ${rows.length - failed.length} คน`);
    failed.forEach((f) => toast(f.reason.message, 'error'));
    setBusy(false);
    state.reload();
  };

  return (
    <>
      <PageHeader title="เงินเดือน">
        <div className="period">
          <button type="button" className="icon-button" onClick={() => step(-1)} aria-label="เดือนก่อนหน้า"><ChevronLeft /></button>
          <select aria-label="เดือน" value={month} onChange={(e) => setPeriod({ year, month: Number(e.target.value) })}>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select>
          <select aria-label="ปี" value={year} onChange={(e) => setPeriod({ month, year: Number(e.target.value) })}>{years.map((y) => <option key={y} value={y}>{y + 543}</option>)}</select>
          <button type="button" className="icon-button" onClick={() => step(1)} aria-label="เดือนถัดไป"><ChevronRight /></button>
        </div>
        <button type="button" className="button" disabled={!state.data?.payroll.length} onClick={() => downloadPayroll(state.data).catch((e) => toast(e.message, 'error'))}><Download size={17} />ดาวน์โหลด Excel</button>
      </PageHeader>
      <Loadable state={state}>
        {({ payroll, totals }) => {
          const ready = payroll.filter((p) => p.status === 'DRAFT' && p.totalPay > 0 && !p.warnings.openShifts);
          const approved = payroll.filter((p) => p.status === 'APPROVED');
          return (
            <div className={state.loading || busy ? 'is-stale' : ''}>
              <section className="pay-total">
                <div><span>ยอดจ่าย {period(month, year)}</span><strong>{money(totals.totalPay)} <small>บาท</small></strong></div>
                <dl>
                  <div><dt>เวลาปกติ</dt><dd>{hours(totals.normalHours)} ชม.</dd></div>
                  <div><dt>ล่วงเวลา</dt><dd>{hours(totals.otHours)} ชม.</dd></div>
                  <div><dt>วันหยุด</dt><dd>{hours(totals.holidayHours)} ชม.</dd></div>
                </dl>
                <div className="pay-actions">
                  {ready.length > 0 && <button type="button" className="button button-primary" disabled={busy} onClick={() => setStatus(ready, 'APPROVED')}>อนุมัติ {ready.length} คน</button>}
                  {approved.length > 0 && <button type="button" className="button" disabled={busy} onClick={() => setStatus(approved, 'PAID')}>บันทึกว่าจ่ายแล้ว {approved.length} คน</button>}
                </div>
              </section>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>ชื่อ</th><th className="num">ปกติ (ชม.)</th><th className="num">OT (ชม.)</th><th className="num">วันหยุด (ชม.)</th><th className="num">รวม (บาท)</th><th>สถานะ</th><th><span className="sr-only">สลิป</span></th></tr></thead>
                  <tbody>
                    {payroll.map((p) => (
                      <tr key={p.id}>
                        <td>
                          <Person person={p.employee} detail={p.employee.department || p.employee.employeeCode} />
                          {warningsOf(p).map((w) => <span key={w} className="row-warning"><TriangleAlert size={14} />{w}</span>)}
                        </td>
                        <td className="num">{hours(p.normalHours)}</td><td className="num">{hours(p.otHours)}</td><td className="num">{hours(p.holidayHours)}</td>
                        <td className="num"><strong>{money(p.totalPay)}</strong></td>
                        <td><span className={`tag tag-${p.status.toLowerCase()}`}>{PAY_STATUS[p.status]}</span></td>
                        <td className="row-actions"><button type="button" className="button button-small" onClick={() => setSlip(p)}>ดูสลิป</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        }}
      </Loadable>
      {slip && (
        <Payslip slip={slip} onClose={() => setSlip(null)}>
          {slip.status === 'DRAFT' && <button type="button" className="button button-primary" disabled={slip.warnings.openShifts > 0} onClick={() => setStatus([slip], 'APPROVED')}>อนุมัติ</button>}
          {slip.status === 'APPROVED' && isAdmin && <button type="button" className="button button-danger-quiet" onClick={() => setStatus([slip], 'DRAFT')}>ยกเลิกการอนุมัติ</button>}
          {slip.status === 'APPROVED' && <button type="button" className="button button-primary" onClick={() => setStatus([slip], 'PAID')}>จ่ายแล้ว</button>}
        </Payslip>
      )}
    </>
  );
}
