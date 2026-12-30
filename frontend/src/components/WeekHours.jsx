import { hours, SHIFT_LABEL, shortDay } from '../lib/format.js';

const TYPES = ['NORMAL', 'OT', 'HOLIDAY'];
const totalOf = (day) => TYPES.reduce((sum, t) => sum + day[t], 0);

/** ชั่วโมงทำงาน 7 วันล่าสุด แยกตามประเภทกะ */
export function WeekHours({ week }) {
  const max = Math.max(...week.map(totalOf), 1);
  return (
    <figure className="week">
      <div className="week-bars">
        {week.map((day) => {
          const total = totalOf(day);
          const parts = TYPES.filter((t) => day[t] > 0);
          return (
            <div key={day.date} className="week-day" tabIndex={0} aria-label={`${shortDay(day.date)} รวม ${hours(total)} ชั่วโมง ${parts.map((t) => `${SHIFT_LABEL[t]} ${hours(day[t])}`).join(' ')}`}>
              <span className="week-total">{total ? hours(Math.round(total)) : ''}</span>
              <div className="week-stack" style={{ height: `${(total / max) * 100}%` }}>
                {[...parts].reverse().map((t) => <i key={t} className={`type-${t.toLowerCase()}`} style={{ flexGrow: day[t] }} />)}
              </div>
              <span className="week-label">{shortDay(day.date)}</span>
              {total > 0 && (
                <div className="week-tip" aria-hidden="true">
                  {parts.map((t) => <span key={t}><b className={`type-${t.toLowerCase()}`} />{SHIFT_LABEL[t]} {hours(day[t])} ชม.</span>)}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <figcaption className="legend">{TYPES.map((t) => <span key={t} className={`shift-type type-${t.toLowerCase()}`}>{SHIFT_LABEL[t]}</span>)}</figcaption>
    </figure>
  );
}
