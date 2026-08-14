import { PrismaClient } from "@prisma/client";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";

// Cria a conexão com o banco usando o driver 'pg'
const connectionString = process.env.DATABASE_URL;
const pool = new Pool({ connectionString });
const adapter = new PrismaPg(pool);

// Agora passamos o adaptador conforme a nova exigência da versão 7.x
const prisma = new PrismaClient({ adapter });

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