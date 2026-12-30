import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { Clock } from 'lucide-react';
import { Logo } from '../components/Layout.jsx';
import { Field } from '../components/Ui.jsx';
import { useAuth } from '../lib/auth.jsx';

export default function LoginPage() {
  const { user, login } = useAuth();
  const { state } = useLocation();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to={state?.from ?? '/'} replace />;

  const submit = async (e) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    try {
      await login(form.get('email'), form.get('password'));
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="login">
      <form className="login-form" onSubmit={submit}>
        <Logo />
        <h1>เข้าสู่ระบบ</h1>
        {error && <p className="notice notice-error" role="alert">{error}</p>}
        <Field label="อีเมล"><input name="email" type="email" autoComplete="username" required autoFocus /></Field>
        <Field label="รหัสผ่าน"><input name="password" type="password" autoComplete="current-password" required /></Field>
        <button className="button button-primary button-large" disabled={busy}>{busy ? 'กำลังเข้าสู่ระบบ' : 'เข้าสู่ระบบ'}</button>
        {import.meta.env.DEV && <p className="login-hint">ข้อมูลตัวอย่าง: somchai@company.com รหัส password123</p>}
      </form>
      <Link to="/clock" className="button login-clock"><Clock size={18} />มาลงเวลาเข้าหรือออกงาน</Link>
    </div>
  );
}
