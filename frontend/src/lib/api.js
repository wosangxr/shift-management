const TOKEN_KEY = 'token';

export const token = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (value) => localStorage.setItem(TOKEN_KEY, value),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

async function request(method, path, body) {
  const auth = token.get();
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(auth && { Authorization: `Bearer ${auth}` }) },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Error('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้ง');
  }
  const data = await res.json().catch(() => null);
  if (res.status === 401 && auth) {
    token.clear();
    window.dispatchEvent(new Event('session-expired'));
  }
  if (!res.ok) throw new Error(data?.error ?? 'เซิร์ฟเวอร์ไม่ตอบสนอง ลองใหม่อีกครั้ง');
  return data;
}

const get = (path) => request('GET', path);
const post = (path, body) => request('POST', path, body);
const put = (path, body) => request('PUT', path, body);
const del = (path) => request('DELETE', path);

export const api = {
  login: (email, password) => post('/auth/login', { email, password }),
  me: () => get('/auth/me'),

  kioskEmployees: () => get('/kiosk/employees'),
  kioskStatus: (id) => get(`/kiosk/status/${id}`),
  punch: (employeeId) => post('/kiosk/punch', { employeeId }),

  employees: () => get('/employees'),
  createEmployee: (data) => post('/employees', data),
  updateEmployee: (id, data) => put(`/employees/${id}`, data),
  deleteEmployee: (id) => del(`/employees/${id}`),

  shifts: (startDate, endDate) => get(`/shifts?${new URLSearchParams({ startDate, endDate })}`),
  createShift: (data) => post('/shifts', data),
  importShifts: (shifts) => post('/shifts/bulk', { shifts }),
  updateShift: (id, data) => put(`/shifts/${id}`, data),
  deleteShift: (id) => del(`/shifts/${id}`),
  setAttendance: (shiftId, data) => put(`/attendance/shift/${shiftId}`, data),

  payroll: (month, year) => get(`/payroll/${month}/${year}`),
  employeePayroll: (id) => get(`/payroll/employee/${id}`),
  setPayrollStatus: (id, status) => put(`/payroll/${id}/status`, { status }),

  logs: () => get('/logs'),
  dashboard: () => get('/dashboard/stats'),
};
