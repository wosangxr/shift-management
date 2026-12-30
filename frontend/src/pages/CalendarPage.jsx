import { useMemo, useState } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import interactionPlugin from '@fullcalendar/interaction';
import multiMonthPlugin from '@fullcalendar/multimonth';
import thLocale from '@fullcalendar/core/locales/th';
import { Plus } from 'lucide-react';
import { ShiftForm } from '../components/ShiftForm.jsx';
import { Modal, PageHeader, Person, useUi } from '../components/Ui.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { addDays, dateKey, longDate, SHIFT_LABEL, shiftDate, time } from '../lib/format.js';
import { useAsync } from '../lib/useAsync.js';

function punchText({ attendance }) {
  if (!attendance) return 'ยังไม่ลงเวลา';
  return attendance.checkOut ? `${time(attendance.checkIn)} ถึง ${time(attendance.checkOut)}` : `เข้า ${time(attendance.checkIn)} ยังไม่ออก`;
}

function DayModal({ date, shifts, canEdit, onAdd, onEdit, onClose }) {
  return (
    <Modal title={longDate(date)} onClose={onClose} wide>
      {shifts.length ? (
        <div className="table-wrap">
          <table>
            <thead><tr><th>ชื่อ</th><th>กะ</th><th>ประเภท</th><th>ลงเวลาจริง</th>{canEdit && <th><span className="sr-only">จัดการ</span></th>}</tr></thead>
            <tbody>
              {shifts.map((s) => (
                <tr key={s.id}>
                  <td><Person person={s.employee} /></td>
                  <td className="nowrap">{s.startTime} ถึง {s.endTime}</td>
                  <td><span className={`shift-type type-${s.shiftType.toLowerCase()}`}>{SHIFT_LABEL[s.shiftType]}</span></td>
                  <td className="nowrap">{punchText(s)}</td>
                  {canEdit && <td className="row-actions"><button type="button" className="button button-small" onClick={() => onEdit(s)}>แก้ไข</button></td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <div className="empty"><p>ไม่มีกะในวันนี้</p></div>}
      <footer className="modal-footer">
        {canEdit && <button type="button" className="button button-primary" onClick={onAdd}><Plus size={18} />เพิ่มกะ</button>}
      </footer>
    </Modal>
  );
}

export default function CalendarPage() {
  const { isManager } = useAuth();
  const { toast } = useUi();
  const [range, setRange] = useState(null);
  const [day, setDay] = useState(null);
  const [form, setForm] = useState(null); // { shift } | { date }
  const employees = useAsync(() => (isManager ? api.employees() : Promise.resolve([])), [isManager]);
  const shifts = useAsync(() => (range ? api.shifts(range.start, range.end) : Promise.resolve([])), [range?.start, range?.end]);

  const events = useMemo(() => (shifts.data ?? []).map((s) => ({
    id: s.id,
    title: isManager ? `${s.startTime} ${s.employee.name}` : `${s.startTime} ถึง ${s.endTime}`,
    start: shiftDate(s), allDay: true,
    editable: isManager && !s.attendance, // กะที่ลงเวลาแล้วย้ายวันไม่ได้
    classNames: [`type-${s.shiftType.toLowerCase()}`],
  })), [shifts.data, isManager]);

  const move = async (info) => {
    try {
      await api.updateShift(info.event.id, { date: info.event.startStr });
      toast('ย้ายกะแล้ว');
      shifts.reload();
    } catch (err) {
      info.revert();
      toast(err.message, 'error');
    }
  };
  const saved = () => { setForm(null); shifts.reload(); };

  return (
    <>
      <PageHeader title={isManager ? 'ปฏิทินกะ' : 'กะของฉัน'}>
        <span className="legend">{Object.entries(SHIFT_LABEL).map(([k, l]) => <span key={k} className={`shift-type type-${k.toLowerCase()}`}>{l}</span>)}</span>
        {isManager && <button type="button" className="button button-primary" onClick={() => setForm({ date: dateKey() })}><Plus size={18} />เพิ่มกะ</button>}
      </PageHeader>
      {shifts.error && <p className="notice notice-error" role="alert">{shifts.error.message}</p>}
      <div className="calendar">
        <FullCalendar
          plugins={[dayGridPlugin, multiMonthPlugin, interactionPlugin]} locale={thLocale}
          initialView="dayGridMonth" height="auto" dayMaxEvents={4} events={events}
          headerToolbar={{ left: 'prev,next today', center: 'title', right: 'dayGridMonth,multiMonthYear' }}
          datesSet={(info) => setRange({ start: info.startStr.slice(0, 10), end: addDays(info.endStr.slice(0, 10), -1) })}
          dateClick={(info) => setDay(info.dateStr)} eventClick={(info) => setDay(info.event.startStr)} eventDrop={move}
        />
      </div>
      {day && !form && (
        <DayModal
          date={day} canEdit={isManager} shifts={(shifts.data ?? []).filter((s) => shiftDate(s) === day)}
          onAdd={() => setForm({ date: day })} onEdit={(shift) => setForm({ shift })} onClose={() => setDay(null)}
        />
      )}
      {form && <ShiftForm {...form} employees={employees.data ?? []} onClose={() => setForm(null)} onSaved={saved} />}
    </>
  );
}
