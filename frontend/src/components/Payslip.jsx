import { Printer } from 'lucide-react';
import { hours, money, PAY_STATUS, period } from '../lib/format.js';
import { Modal } from './Ui.jsx';

export function Payslip({ slip, onClose, children }) {
  const { employee } = slip;
  // งวดเก่าก่อนอัปเดตระบบไม่ได้เก็บเรทไว้ จึงใช้เรทปัจจุบันแทน
  const rate = slip.hourlyRate ?? employee.hourlyRate;
  const rows = [
    ['เวลาปกติ', slip.normalHours, 1, slip.normalPay],
    ['ล่วงเวลา', slip.otHours, slip.otRateMultiplier ?? employee.otRateMultiplier, slip.otPay],
    ['วันหยุด', slip.holidayHours, slip.holidayRateMultiplier ?? employee.holidayRateMultiplier, slip.holidayPay],
  ];
  return (
    <Modal title="สลิปเงินเดือน" onClose={onClose} className="payslip-modal">
      <div className="payslip">
        <div className="payslip-head">
          <div><strong>{employee.name}</strong><span>{employee.employeeCode} {employee.position}</span><span>{employee.department}</span></div>
          <div><strong>{period(slip.month, slip.year)}</strong><span>{PAY_STATUS[slip.status]}</span></div>
        </div>
        <table className="payslip-table">
          <thead><tr><th>รายการ</th><th className="num">ชั่วโมง</th><th className="num">บาท/ชม.</th><th className="num">จำนวนเงิน</th></tr></thead>
          <tbody>
            {rows.map(([label, h, multiplier, pay]) => (
              <tr key={label}><td>{label}</td><td className="num">{hours(h)}</td><td className="num">{money(rate * multiplier)}</td><td className="num">{money(pay)}</td></tr>
            ))}
          </tbody>
          <tfoot><tr><td colSpan={3}>รวมทั้งสิ้น</td><td className="num">{money(slip.totalPay)}</td></tr></tfoot>
        </table>
      </div>
      <footer className="modal-footer">
        <button type="button" className="button" onClick={() => window.print()}><Printer size={17} />พิมพ์สลิป</button>
        {children}
      </footer>
    </Modal>
  );
}
