import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

const UiContext = createContext(null);
export const useUi = () => useContext(UiContext);

export function Modal({ title, onClose, children, wide = false, className = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref} className={`modal ${wide ? 'modal-wide' : ''} ${className}`} aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onMouseDown={(e) => { if (e.target === ref.current) onClose(); }}
    >
      <div className="modal-inner">
        <header className="modal-header">
          <h2>{title}</h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label="ปิด"><X size={20} /></button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

export function UiProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [question, setQuestion] = useState(null);

  const toast = useCallback((message, kind = 'ok') => {
    const id = crypto.randomUUID?.() ?? String(Math.random());
    setToasts((list) => [...list, { id, message, kind }]);
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), kind === 'error' ? 7000 : 4000);
  }, []);

  /** @returns {Promise<boolean>} */
  const confirm = useCallback((options) => new Promise((resolve) => setQuestion({ ...options, resolve })), []);
  const answer = (value) => {
    question.resolve(value);
    setQuestion(null);
  };

  return (
    <UiContext value={{ toast, confirm }}>
      {children}
      {question && (
        <Modal title={question.title} onClose={() => answer(false)}>
          <p className="modal-text">{question.message}</p>
          <footer className="modal-footer">
            <button type="button" className="button" onClick={() => answer(false)}>ยกเลิก</button>
            <button type="button" className={`button ${question.danger ? 'button-danger' : 'button-primary'}`} onClick={() => answer(true)}>{question.action}</button>
          </footer>
        </Modal>
      )}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => <div key={t.id} className={`toast toast-${t.kind}`}>{t.message}</div>)}
      </div>
    </UiContext>
  );
}

export function Avatar({ person, size = 32 }) {
  return (
    <span className="avatar" aria-hidden="true" style={{ background: person?.avatarColor, width: size, height: size, fontSize: size * 0.42 }}>
      {[...(person?.name ?? '?')].find((c) => !/[เแโใไ]/.test(c))}
    </span>
  );
}

export function Person({ person, detail }) {
  return (
    <span className="person">
      <Avatar person={person} />
      <span><strong>{person?.name}</strong><small>{detail ?? person?.employeeCode}</small></span>
    </span>
  );
}

export function PageHeader({ title, children }) {
  return (
    <header className="page-header">
      <h1>{title}</h1>
      {children && <div className="page-actions">{children}</div>}
    </header>
  );
}

/** แสดงสถานะโหลดหรือผิดพลาด จนกว่าจะมีข้อมูลให้วาด */
export function Loadable({ state, children }) {
  if (state.data) return children(state.data);
  if (state.error) {
    return (
      <div className="empty">
        <p>{state.error.message}</p>
        <button type="button" className="button" onClick={state.reload}>ลองอีกครั้ง</button>
      </div>
    );
  }
  return <div className="empty" aria-busy="true"><p>กำลังโหลด</p></div>;
}

export function Field({ label, hint, children }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}
