import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Banknote, CalendarDays, Clock, History, LayoutDashboard, LogOut, Menu, Moon, ReceiptText, Sun, Users, X } from 'lucide-react';
import { useAuth } from '../lib/auth.jsx';
import { ROLE_LABEL } from '../lib/format.js';
import { Avatar } from './Ui.jsx';

const NAV = [
  { to: '/', label: 'วันนี้', Icon: LayoutDashboard, manager: true },
  { to: '/calendar', label: 'ปฏิทินกะ', Icon: CalendarDays },
  { to: '/employees', label: 'พนักงาน', Icon: Users, manager: true },
  { to: '/payroll', label: 'เงินเดือน', Icon: Banknote, manager: true },
  { to: '/my-pay', label: 'สลิปของฉัน', Icon: ReceiptText },
  { to: '/logs', label: 'ประวัติรายการ', Icon: History, manager: true },
];

export function Logo() {
  return <span className="logo"><img src="/favicon.svg" alt="" width="32" height="32" />ShiftFlow</span>;
}

export function useTheme() {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme);
  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('theme', next);
    setTheme(next);
  };
  return [theme, toggle];
}

export default function Layout() {
  const { user, isManager, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [theme, toggleTheme] = useTheme();
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);

  return (
    <div className="app">
      <div className="topbar">
        <button type="button" className="icon-button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="sidebar" aria-label={open ? 'ปิดเมนู' : 'เปิดเมนู'}>
          {open ? <X /> : <Menu />}
        </button>
        <Logo />
      </div>
      <aside id="sidebar" className={`sidebar ${open ? 'is-open' : ''}`}>
        <Logo />
        <nav aria-label="เมนูหลัก">
          {NAV.filter((n) => isManager || !n.manager).map(({ to, label, Icon }) => (
            <NavLink key={to} to={to} end><Icon size={19} />{label}</NavLink>
          ))}
        </nav>
        <Link to="/clock" className="clock-link"><Clock size={19} />เปิดเครื่องลงเวลา</Link>
        <div className="account">
          <Avatar person={user} />
          <span className="account-name"><strong>{user.name}</strong><small>{ROLE_LABEL[user.role]}</small></span>
          <button type="button" className="icon-button" onClick={toggleTheme} aria-label={theme === 'dark' ? 'ใช้ธีมสว่าง' : 'ใช้ธีมมืด'}>{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button>
          <button type="button" className="icon-button" onClick={logout} aria-label="ออกจากระบบ"><LogOut size={18} /></button>
        </div>
      </aside>
      {open && <div className="scrim" onClick={() => setOpen(false)} />}
      <main><Outlet /></main>
    </div>
  );
}
