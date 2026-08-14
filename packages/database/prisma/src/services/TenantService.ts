import { PrismaClient } from "@prisma/client";

// Agora o PrismaClient recebe a URL diretamente do sistema
const prisma = new PrismaClient({
  datasources: {
    db: {
      url: process.env.DATABASE_URL,
    },
  },
});

export const PersonService = {
  async create(tenantId: string, name: string, type: 'CLIENT' | 'LAWYER') {
    return await prisma.person.create({
      data: { tenantId, name, type },
    });
  },

  async findAll() {
    return await prisma.person.findMany();
  }
};