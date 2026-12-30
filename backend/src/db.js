import prismaClient from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { config } from './config.js';

export const prisma = new prismaClient.PrismaClient({
  adapter: new PrismaPg({ connectionString: config.databaseUrl }),
});
