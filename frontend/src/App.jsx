import { lazy, Suspense } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import { useAuth } from './lib/auth.jsx';
import KioskPage from './pages/KioskPage.jsx';
import LoginPage from './pages/LoginPage.jsx';

const DashboardPage = lazy(() => import('./pages/DashboardPage.jsx'));
const CalendarPage = lazy(() => import('./pages/CalendarPage.jsx'));
const EmployeesPage = lazy(() => import('./pages/EmployeesPage.jsx'));
const PayrollPage = lazy(() => import('./pages/PayrollPage.jsx'));
const MyPayPage = lazy(() => import('./pages/MyPayPage.jsx'));
const LogsPage = lazy(() => import('./pages/LogsPage.jsx'));

function RequireLogin() {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return null;
  return user ? <Layout /> : <Navigate to="/login" replace state={{ from: location.pathname }} />;
}

function RequireManager() {
  const { isManager } = useAuth();
  return isManager ? <Outlet /> : <Navigate to="/calendar" replace />;
}

export default function App() {
  return (
    <Suspense fallback={<div className="empty" aria-busy="true"><p>กำลังโหลด</p></div>}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/clock" element={<KioskPage />} />
        <Route element={<RequireLogin />}>
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/my-pay" element={<MyPayPage />} />
          <Route element={<RequireManager />}>
            <Route index element={<DashboardPage />} />
            <Route path="/employees" element={<EmployeesPage />} />
            <Route path="/payroll" element={<PayrollPage />} />
            <Route path="/logs" element={<LogsPage />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
