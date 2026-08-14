import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { PrismaClient } from '@prisma/client';
import multer from 'multer';
import * as XLSX from 'xlsx';
import pdf from 'pdf-parse';

// 1. Inicialização do App e Prisma
const app = express();
const prisma = new PrismaClient();
const upload = multer({ storage: multer.memoryStorage() });

// 2. Middlewares
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// 3. Rotas - Importação de Arquivos
app.post('/api/importar-processo', upload.single('file'), async (req, res) => {
  try {
    const file = req.file;
    if (!file) return res.status(400).json({ error: "Arquivo não enviado" });

    let dadosExtraidos = {};

    if (file.mimetype === 'application/pdf') {
      const data = await pdf(file.buffer);
      dadosExtraidos = { rawText: data.text };
    } else {
      const workbook = XLSX.read(file.buffer, { type: 'buffer' });
      const sheetName = workbook.SheetNames[0];
      dadosExtraidos = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName]);
    }

    res.json({ message: "Dados extraídos com sucesso", data: dadosExtraidos });
  } catch (error) {
    res.status(500).json({ error: "Erro ao processar arquivo" });
  }
});

// 4. Rotas - Usuários e Processos
app.get('/api/users', async (req, res) => {
  const users = await prisma.user.findMany();
  res.json(users);
});

app.post('/api/processos', async (req, res) => {
  try {
    const { numero, identificacao, status, categoria, fase, assunto, clienteId, valor, observacoes } = req.body;
    
    const novoProcesso = await prisma.processo.create({
      data: {
        numero,
        identificacao,
        status,
        categoria,
        fase,
        assunto,
        clienteId,
        valor: valor ? parseFloat(valor) : 0,
        observacoes,
        tenantId: (req.headers['x-tenant-id'] as string) || 'default-tenant'
      }
    });
    
    res.status(201).json(novoProcesso);
  } catch (error) {
    res.status(400).json({ error: "Erro ao salvar processo" });
  }
});

// 5. Rotas - Sincronização Google
app.post('/api/sincronizar-google', async (req, res) => {
  const { userId, authCode } = req.body;
  res.json({ status: "Sincronização iniciada com sucesso" });
});

// 6. Inicialização do Servidor
app.listen(3000, () => {
  console.log('🚀 SAFC Platform rodando em http://localhost:3000');
});