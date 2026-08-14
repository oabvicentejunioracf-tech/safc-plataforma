import 'dotenv/config'; // <--- ADICIONE ESTA LINHA NO TOPO
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Iniciando o plantio de dados (Seed)...');

  // 1. Criar os Escritórios (Tenants)
  const filialAcu = await prisma.tenant.create({
    data: { name: 'Filial Açu - RN', city: 'Açu' },
  });

  const filialNatal = await prisma.tenant.create({
    data: { name: 'Filial Natal - RN', city: 'Natal' },
  });

  console.log('🏢 Filiais criadas com sucesso!');

  // 2. Criar os Usuários de Teste
  await prisma.user.create({
    data: {
      name: 'Vicente Admin',
      email: 'vicente@advocacia.com',
      password: '12345', // Senha simples para o protótipo
      role: 'ADMIN',
      tenantId: filialAcu.id, // O Admin precisa estar vinculado a uma filial base
    },
  });

  await prisma.user.create({
    data: {
      name: 'Vanessa Advogada',
      email: 'vanessa@advocacia.com',
      password: '123',
      role: 'ADVOGADO',
      tenantId: filialAcu.id,
    },
  });

  console.log('👥 Usuários Vicente e Vanessa criados com sucesso!');
  console.log('✅ Banco de dados populado!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });