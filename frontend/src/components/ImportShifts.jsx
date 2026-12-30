import { useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { api } from '../lib/api.js';
import { downloadShiftTemplate, readShiftFile } from '../lib/excel.js';
import { parseShiftRows } from '../lib/shiftImport.js';
import { Modal, useUi } from './Ui.jsx';

export function ImportShifts({ onImported }) {
  const { toast } = useUi();
  const input = useRef(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);

  const choose = async (e) => {
    const [file] = e.target.files;
    e.target.value = '';
    if (!file) return;
    try {
      const [rows, employees] = await Promise.all([readShiftFile(file), api.employees()]);
      setPreview({ name: file.name, ...parseShiftRows(rows, employees) });
    } catch (err) {
      toast(err.message, 'error');
    }
  };
  const save = async () => {
    setBusy(true);
    try {
      const { count, skipped } = await api.importShifts(preview.shifts);
      toast(`นำเข้า ${count} กะแล้ว${skipped ? ` ข้ามกะที่มีอยู่แล้ว ${skipped} กะ` : ''}`);
      setPreview(null);
      onImported();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" className="button" onClick={() => downloadShiftTemplate().catch((e) => toast(e.message, 'error'))}><Download size={17} />แบบฟอร์มกะ</button>
      <button type="button" className="button button-primary" onClick={() => input.current.click()}><Upload size={17} />นำเข้ากะจาก Excel</button>
      <input ref={input} type="file" accept=".xlsx" hidden onChange={choose} />
      {preview && (
        <Modal title="ตรวจก่อนนำเข้า" onClose={() => setPreview(null)}>
          <p className="modal-text">{preview.name} มีกะที่นำเข้าได้ {preview.shifts.length} กะ</p>
          {preview.errors.length > 0 && (
            <div className="notice notice-error">
              <strong>จะข้าม {preview.errors.length} แถวที่มีปัญหา</strong>
              <ul>{preview.errors.slice(0, 20).map((e) => <li key={e.row}>แถว {e.row}: {e.message}</li>)}</ul>
              {preview.errors.length > 20 && <p>และอีก {preview.errors.length - 20} แถว</p>}
            </div>
          )}
          <footer className="modal-footer">
            <button type="button" className="button" onClick={() => setPreview(null)}>ยกเลิก</button>
            <button type="button" className="button button-primary" disabled={busy || !preview.shifts.length} onClick={save}>นำเข้า {preview.shifts.length} กะ</button>
          </footer>
        </Modal>
      )}
    </>
  );
}
