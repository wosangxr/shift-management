import { useEffect, useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import { DayTimeline } from '../components/DayTimeline.jsx';
import { ImportShifts } from '../components/ImportShifts.jsx';
import { ShiftForm } from '../components/ShiftForm.jsx';
import { Loadable, PageHeader, Person } from '../components/Ui.jsx';
import { WeekHours } from '../components/WeekHours.jsx';
import { api } from '../lib/api.js';
import { longDate, shiftDate, time } from '../lib/format.js';
import { useAsync } from '../lib/useAsync.js';

export default function DashboardPage() {
  const state = useAsync(() => api.dashboard(), []);
  const [fixing, setFixing] = useState(null);
  const { reload } = state;

  useEffect(() => {
    const timer = setInterval(reload, 60_000);
    return () => clearInterval(timer);
  }, [reload]);

  return (
    <>
      <PageHeader title="วันนี้"><ImportShifts onImported={reload} /></PageHeader>
      <Loadable state={state}>
        {({ today, totalEmployees, workingNow, todayShifts, forgotten, week }) => {
          const missing = todayShifts.filter((s) => s.status === 'missing').length;
          return (
            <>
              <p className="day-summary">
                {longDate(today)} กำลังทำงาน <strong>{workingNow}</strong> จาก {totalEmployees} คน
                {missing > 0 && <> และถึงเวลาแล้วแต่ยังไม่มา <strong className="is-late">{missing}</strong> คน</>}
              </p>

              <section className="panel" aria-labelledby="timeline-title">
                <h2 id="timeline-title">เส้นเวลาของวันนี้</h2>
                {todayShifts.length ? <DayTimeline shifts={todayShifts} today={today} /> : <div className="empty"><p>วันนี้ไม่มีกะ เพิ่มได้ที่ปฏิทินกะ หรือนำเข้าจาก Excel</p></div>}
              </section>

              <div className="split">
                <section className="panel" aria-labelledby="week-title">
                  <h2 id="week-title">ชั่วโมงทำงาน 7 วันล่าสุด</h2>
                  <WeekHours week={week} />
                </section>
                <section className="panel" aria-labelledby="fix-title">
                  <h2 id="fix-title">ลืมลงเวลาออก</h2>
                  {forgotten.length ? (
                    <>
                      <p className="panel-note"><TriangleAlert size={16} />กะเหล่านี้ยังไม่คิดเงินจนกว่าจะใส่เวลาออก</p>
                      <ul className="fix-list">
                        {forgotten.map((s) => (
                          <li key={s.id}>
                            <Person person={s.employee} detail={`${longDate(shiftDate(s))} เข้า ${time(s.attendance.checkIn)}`} />
                            <button type="button" className="button button-small" onClick={() => setFixing(s)}>ใส่เวลาออก</button>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : <div className="empty"><p>ทุกคนลงเวลาครบ</p></div>}
                </section>
              </div>
            </>
          );
        }}
      </Loadable>
      {fixing && <ShiftForm shift={fixing} employees={[]} onClose={() => setFixing(null)} onSaved={() => { setFixing(null); reload(); }} />}
    </>
  );
}
