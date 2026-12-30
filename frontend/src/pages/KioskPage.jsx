import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Logo } from '../components/Layout.jsx';
import { Avatar, Loadable } from '../components/Ui.jsx';
import { api } from '../lib/api.js';
import { dateKey, longDate, time } from '../lib/format.js';
import { useAsync } from '../lib/useAsync.js';

const RESET_MS = 6000;
const IDLE_MS = 30_000;

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

function elapsed(from, now) {
  const minutes = Math.max(0, Math.floor((now - new Date(from)) / 60_000));
  return `${Math.floor(minutes / 60)} ชม. ${minutes % 60} นาที`;
}

function PunchPanel({ person, now, onDone }) {
  const status = useAsync(() => api.kioskStatus(person.id), [person.id]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const done = useRef(onDone);
  done.current = onDone;

  // กลับหน้ารายชื่อเองเพื่อให้คนถัดไปใช้ต่อ
  useEffect(() => {
    const timer = setTimeout(() => done.current(), result?.ok ? RESET_MS : IDLE_MS);
    return () => clearTimeout(timer);
  }, [result]);

  const punch = async () => {
    setBusy(true);
    try {
      setResult({ ok: true, ...(await api.punch(person.id)) });
    } catch (err) {
      setResult({ ok: false, message: err.message });
    } finally {
      setBusy(false);
    }
  };

  if (result?.ok) {
    return (
      <div className={`stamp stamp-${result.action}`} role="status">
        <span>{result.action === 'checkin' ? 'เข้างาน' : 'ออกงาน'}</span>
        <strong>{time(result.action === 'checkin' ? result.checkIn : result.checkOut)}</strong>
        <span>{person.name}</span>
      </div>
    );
  }
  return (
    <div className="punch">
      <div className="punch-person"><Avatar person={person} size={56} /><h2>{person.name}</h2></div>
      <Loadable state={status}>
        {({ isClockedIn, currentRecord, todayRecords, nextShift }) => (
          <>
            <p className="punch-status">
              {isClockedIn ? `เข้างาน ${time(currentRecord.checkIn)} ทำงานมาแล้ว ${elapsed(currentRecord.checkIn, now)}`
                : nextShift ? `กะวันนี้ ${nextShift.startTime} ถึง ${nextShift.endTime}` : 'วันนี้ไม่มีกะในตาราง ลงเวลาได้ตามปกติ'}
            </p>
            {result && <p className="notice notice-error" role="alert">{result.message}</p>}
            <button type="button" className={`punch-button ${isClockedIn ? 'is-out' : ''}`} onClick={punch} disabled={busy}>
              {busy ? 'กำลังบันทึก' : isClockedIn ? 'ลงเวลาออก' : 'ลงเวลาเข้า'}
            </button>
            {todayRecords.some((r) => r.checkOut) && (
              <ul className="punch-records">
                {todayRecords.filter((r) => r.checkOut).map((r) => <li key={r.id}>เข้า {time(r.checkIn)} ออก {time(r.checkOut)}</li>)}
              </ul>
            )}
          </>
        )}
      </Loadable>
      <button type="button" className="button" onClick={onDone}><ArrowLeft size={18} />เลือกชื่ออื่น</button>
    </div>
  );
}

export default function KioskPage() {
  const now = useNow();
  const people = useAsync(() => api.kioskEmployees(), []);
  const [person, setPerson] = useState(null);

  return (
    <div className="kiosk">
      <header className="kiosk-header"><Logo /><Link to="/">เข้าสู่ระบบจัดการ</Link></header>
      <section className="kiosk-clock" aria-label="เวลาปัจจุบัน">
        <time>{now.toLocaleTimeString('en-GB')}</time>
        <p>{longDate(dateKey(now))}</p>
      </section>
      <section className="kiosk-body">
        {person ? <PunchPanel key={person.id} person={person} now={now} onDone={() => setPerson(null)} /> : (
          <>
            <h1>แตะชื่อของคุณเพื่อลงเวลา</h1>
            <Loadable state={people}>
              {(list) => list.length ? (
                <div className="kiosk-people">
                  {list.map((p) => (
                    <button type="button" key={p.id} onClick={() => setPerson(p)}><Avatar person={p} size={44} /><span>{p.name}<small>{p.employeeCode}</small></span></button>
                  ))}
                </div>
              ) : <div className="empty"><p>ยังไม่มีพนักงาน ให้ผู้จัดการเพิ่มที่หน้าพนักงานก่อน</p></div>}
            </Loadable>
          </>
        )}
      </section>
    </div>
  );
}
