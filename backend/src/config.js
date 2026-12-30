import 'dotenv/config';

function required(name, hint) {
  const value = process.env[name];
  if (!value) throw new Error(`ยังไม่ได้ตั้งค่า ${name} ในไฟล์ backend/.env (${hint})`);
  return value;
}

export const config = {
  databaseUrl: required('DATABASE_URL', 'ดูตัวอย่างใน .env.example'),
  jwtSecret: required('JWT_SECRET', 'วิธีสุ่มค่าอยู่ใน .env.example'),
  port: Number(process.env.PORT) || 4000,
  timeZone: process.env.APP_TIMEZONE || 'Asia/Bangkok',
  kioskEnabled: process.env.KIOSK_ENABLED !== 'false',
  corsOrigin: process.env.CORS_ORIGIN || '',
};

if (config.jwtSecret.length < 32) {
  throw new Error('JWT_SECRET สั้นเกินไป ต้องยาวอย่างน้อย 32 ตัวอักษร');
}
