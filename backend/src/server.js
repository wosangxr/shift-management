import { createApp } from './app.js';
import { config } from './config.js';
import { prisma } from './db.js';

const server = createApp().listen(config.port, (error) => {
  if (error) throw error;
  console.log(`ShiftFlow API: http://localhost:${config.port}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  }));
}
