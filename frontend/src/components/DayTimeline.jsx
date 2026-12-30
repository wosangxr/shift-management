import { SHIFT_LABEL, time } from '../lib/format.js';
import { Person } from './Ui.jsx';

const DAY = 24 * 60;
const STATUS = { done: 'เลิกงานแล้ว', working: 'กำลังทำงาน', missing: 'ยังไม่มา', absent: 'ไม่ได้ลงเวลา', upcoming: 'ยังไม่ถึงเวลา' };
const minutesOf = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
const box = (from, to) => {
  const start = Math.max(0, Math.min(DAY, from));
  const end = Math.max(start, Math.min(DAY, to));
  return { left: `${(start / DAY) * 100}%`, width: `${((end - start) / DAY) * 100}%` };
};

/** กรอบคือกะตามแผน แถบทึบคือเวลาที่ลงจริง เส้นแดงคือเวลาตอนนี้ */
export function DayTimeline({ shifts, today }) {
  const [y, m, d] = today.split('-').map(Number);
  const midnight = new Date(y, m - 1, d).getTime();
  const minuteOf = (instant) => (new Date(instant).getTime() - midnight) / 60_000;
  const now = minuteOf(Date.now());

  return (
    <div className="timeline">
      <div className="timeline-row timeline-scale" aria-hidden="true">
        <span />
        <div className="track">{[0, 6, 12, 18, 24].map((h) => <i key={h} style={{ left: `${(h / 24) * 100}%` }}>{h}</i>)}</div>
        <span />
      </div>
      {shifts.map((s) => {
        const start = minutesOf(s.startTime);
        let end = minutesOf(s.endTime);
        if (end < start) end += DAY;
        const { checkIn, checkOut } = s.attendance ?? {};
        const label = `กะ ${s.startTime} ถึง ${s.endTime}${checkIn ? ` ลงเวลาเข้า ${time(checkIn)}` : ''}${checkOut ? ` ออก ${time(checkOut)}` : ''}`;
        return (
          <div key={s.id} className={`timeline-row type-${s.shiftType.toLowerCase()}`}>
            <Person person={s.employee} detail={`${s.startTime} ถึง ${s.endTime}${s.shiftType === 'NORMAL' ? '' : ` ${SHIFT_LABEL[s.shiftType]}`}`} />
            <div className="track" role="img" aria-label={label} title={label}>
              <span className={`plan ${end > DAY ? 'continues' : ''}`} style={box(start, end)} />
              {checkIn && <span className="actual" style={box(minuteOf(checkIn), checkOut ? minuteOf(checkOut) : now)} />}
              <span className="now" style={{ left: `${(now / DAY) * 100}%` }} />
            </div>
            <span className={`day-status is-${s.status}`}>{STATUS[s.status]}</span>
          </div>
        );
      })}
    </div>
  );
}
