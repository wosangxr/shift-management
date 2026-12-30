import { Router } from 'express';
import { prisma } from '../db.js';
import { authenticate, managerOnly } from '../middleware/auth.js';

const router = Router();

router.get('/', authenticate, managerOnly, async (_req, res) => {
  res.json(await prisma.auditLog.findMany({
    include: { employee: { select: { name: true, employeeCode: true, avatarColor: true } } },
    orderBy: { createdAt: 'desc' },
    take: 200,
  }));
});

export default router;
