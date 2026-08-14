const express = require('express');
const path = require('path');
const { Pool } = require('pg');
const multer = require('multer');
const fs = require('fs');
const crypto = require('crypto');
const cors = require('cors');

const app = express();
const port = 3000;
const NGROK = 'https://unfreeze-symphonic-user.ngrok-free.dev';

// CORS — permite chamadas do safc.adv.br e localhost
app.use(cors({ origin: '*' }));

// DB
const pool = new Pool({
  connectionString: 'postgresql://postgres.frpmgyzanfyejyjziczp:Casa_casa1*@aws-1-sa-east-1.pooler.supabase.com:6543/postgres?pgbouncer=true',
  ssl: { rejectUnauthorized: false }
});

// Uploads
if (!fs.existsSync('uploads')) fs.mkdirSync('uploads');
const upload = multer({ dest: 'uploads/' });

// Middlewares
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Criar tabela se não existir
async function initDB() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS assinaturas (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      cliente_id uuid,
      document_type text NOT NULL DEFAULT 'outro',
      full_name text,
      cpf text,
      celular text,
      email text,
      sign_url text,
      pdf_path text,
      status text NOT NULL DEFAULT 'em_andamento',
      criado_em timestamptz DEFAULT now(),
      assinado_em timestamptz,
      grupo_id uuid
    )
  `);
  console.log('✅ Tabela assinaturas pronta.');
}
initDB().catch(console.error);

// ── ROTAS DE ASSINATURA ────────────────────────────────────────────

// Listar assinaturas de um cliente
app.get('/api/signature/cliente/:cliId', async (req, res) => {
  try {
    const r = await pool.query(
      'SELECT * FROM assinaturas WHERE cliente_id = $1 ORDER BY criado_em DESC',
      [req.params.cliId]
    );
    res.json(r.rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Iniciar assinatura individual
app.post('/api/signature/iniciar', upload.single('pdf'), async (req, res) => {
  try {
    const { client_id, full_name, cpf, document_type, celular, email } = req.body;
    const pdfPath = req.file ? req.file.path : null;

    const r = await pool.query(
      `INSERT INTO assinaturas (cliente_id, document_type, full_name, cpf, celular, email, pdf_path, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'em_andamento') RETURNING id`,
      [client_id, document_type || 'outro', full_name, cpf, celular, email, pdfPath]
    );
    const id = r.rows[0].id;
    const sign_url = `${NGROK}/assinar/${id}`;
    const wa_url = celular
      ? `https://wa.me/55${celular.replace(/\D/g,'')}?text=${encodeURIComponent('Segue link para assinatura do documento:\n' + sign_url)}`
      : null;

    await pool.query('UPDATE assinaturas SET sign_url=$1 WHERE id=$2', [sign_url, id]);

    res.json({ ok: true, id, assinar_url: sign_url, wa_url });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// Iniciar assinatura em grupo
app.post('/api/signature/iniciar-grupo', upload.single('pdf'), async (req, res) => {
  try {
    const { client_id, document_type, signatarios: sigStr } = req.body;
    const signatarios = JSON.parse(sigStr || '[]');
    const pdfPath = req.file ? req.file.path : null;
    const grupoId = crypto.randomUUID();
    const resultado = [];

    for (const s of signatarios) {
      const r = await pool.query(
        `INSERT INTO assinaturas (cliente_id, document_type, full_name, cpf, celular, pdf_path, status, grupo_id)
         VALUES ($1,$2,$3,$4,$5,$6,'em_andamento',$7) RETURNING id`,
        [client_id, document_type || 'outro', s.full_name, s.cpf, s.celular, pdfPath, grupoId]
      );
      const id = r.rows[0].id;
      const sign_url = `${NGROK}/assinar/${id}`;
      const wa_url = s.celular
        ? `https://wa.me/55${s.celular.replace(/\D/g,'')}?text=${encodeURIComponent('Segue link para assinatura do documento:\n' + sign_url)}`
        : null;
      await pool.query('UPDATE assinaturas SET sign_url=$1 WHERE id=$2', [sign_url, id]);
      resultado.push({ ...s, id, assinar_url: sign_url, wa_url });
    }

    res.json({ ok: true, total: resultado.length, signatarios: resultado });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// Obter link de uma assinatura
app.get('/api/signature/:id/link', async (req, res) => {
  try {
    const r = await pool.query('SELECT sign_url, status FROM assinaturas WHERE id=$1', [req.params.id]);
    if (!r.rows.length) return res.status(404).json({ ok: false, error: 'Não encontrado' });
    res.json({ ok: true, assinar_url: r.rows[0].sign_url, status: r.rows[0].status });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// Revogar assinatura
app.post('/api/signature/:id/revogar', async (req, res) => {
  try {
    await pool.query("UPDATE assinaturas SET status='revogado' WHERE id=$1", [req.params.id]);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// Apagar assinatura
app.delete('/api/signature/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM assinaturas WHERE id=$1', [req.params.id]);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// Download PDF (por ora devolve o arquivo original)
app.get('/api/signature/:id/download', async (req, res) => {
  try {
    const r = await pool.query('SELECT pdf_path, full_name, document_type FROM assinaturas WHERE id=$1', [req.params.id]);
    if (!r.rows.length || !r.rows[0].pdf_path) return res.status(404).send('Arquivo não encontrado');
    res.download(r.rows[0].pdf_path, `${r.rows[0].document_type}_${r.rows[0].full_name}.pdf`);
  } catch (e) {
    res.status(500).send('Erro: ' + e.message);
  }
});

// ── PÁGINA PÚBLICA DE ASSINATURA ──────────────────────────────────

app.get('/assinar/:id', async (req, res) => {
  try {
    const r = await pool.query('SELECT * FROM assinaturas WHERE id=$1', [req.params.id]);
    if (!r.rows.length) return res.status(404).send('<h2>Link inválido ou expirado.</h2>');
    const a = r.rows[0];
    if (a.status !== 'em_andamento') {
      return res.send(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Assinatura</title></head><body style="font-family:sans-serif;text-align:center;padding:60px;">
        <h2>Este documento já foi ${a.status === 'concluido' ? 'assinado ✅' : a.status}.</h2>
        <p style="color:#666;">Se precisar de uma nova via, entre em contato com o escritório.</p>
      </body></html>`);
    }
    const tipoLabel = { procuracao:'Procuração', contrato_honorarios:'Contrato de Honorários', termo:'Termo', outro:'Documento' };
    res.send(`<!DOCTYPE html>
<html lang="pt-BR"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Assinatura — SAFC</title>
<style>
  body { font-family: -apple-system, sans-serif; background:#f5f5f5; margin:0; padding:0; }
  .card { max-width:520px; margin:40px auto; background:#fff; border-radius:12px; padding:32px; box-shadow:0 2px 16px #0001; }
  h1 { font-size:20px; color:#1c2b4a; margin:0 0 6px; }
  p { color:#555; font-size:14px; }
  .info { background:#f0f4ff; border-radius:8px; padding:14px; margin:16px 0; font-size:13px; }
  .info b { color:#1c2b4a; }
  label { font-size:13px; font-weight:600; color:#333; display:block; margin-top:16px; }
  input[type=text], input[type=date] { width:100%; padding:10px; border:1px solid #ddd; border-radius:6px; font-size:14px; box-sizing:border-box; margin-top:4px; }
  .check { display:flex; align-items:flex-start; gap:10px; margin:18px 0 8px; font-size:13px; color:#333; }
  .check input { margin-top:2px; width:18px; height:18px; }
  button { width:100%; padding:14px; background:#1c2b4a; color:#fff; border:none; border-radius:8px; font-size:16px; font-weight:700; cursor:pointer; margin-top:16px; }
  button:disabled { background:#aaa; cursor:not-allowed; }
  .ok { background:#e8f5e9; border:1px solid #a5d6a7; border-radius:8px; padding:20px; text-align:center; color:#1b5e20; display:none; }
  .logo { text-align:center; margin-bottom:24px; font-size:22px; font-weight:900; color:#1c2b4a; letter-spacing:1px; }
</style>
</head><body>
<div class="card">
  <div class="logo">⚖️ SAFC</div>
  <h1>Assinatura de Documento</h1>
  <p>Você foi solicitado a assinar o documento abaixo. Leia atentamente antes de assinar.</p>
  <div class="info">
    <b>Documento:</b> ${tipoLabel[a.document_type] || a.document_type}<br>
    <b>Signatário:</b> ${a.full_name || '—'}<br>
    <b>CPF:</b> ${(a.cpf||'—').replace(/(\d{3})(\d{3})(\d{3})(\d{2})/,'$1.$2.$3-$4')}<br>
    <b>Data:</b> ${new Date(a.criado_em).toLocaleDateString('pt-BR')}
  </div>
  ${a.pdf_path ? `<a href="/api/signature/${a.id}/download" target="_blank" style="display:block;text-align:center;padding:10px;background:#f0f4ff;border:1px solid #c5d3f0;border-radius:6px;color:#1c2b4a;text-decoration:none;font-size:13px;font-weight:600;margin-bottom:16px;">📄 Visualizar documento PDF</a>` : ''}
  <div id="formArea">
    <label>Confirme seu nome completo</label>
    <input type="text" id="nome_conf" placeholder="${a.full_name || 'Seu nome'}">
    <label>Data de hoje</label>
    <input type="date" id="data_assin" value="${new Date().toISOString().slice(0,10)}">
    <div class="check">
      <input type="checkbox" id="aceite">
      <span>Li e concordo com o conteúdo do documento acima e autorizo minha assinatura eletrônica com validade legal conforme a Lei nº 14.063/2020.</span>
    </div>
    <button id="btnAssinar" onclick="assinar()">✍️ CONFIRMAR ASSINATURA</button>
  </div>
  <div class="ok" id="okBox">
    <h2>✅ Assinatura confirmada!</h2>
    <p>Seu documento foi assinado com sucesso em ${new Date().toLocaleDateString('pt-BR')}.<br>O escritório receberá a confirmação automaticamente.</p>
  </div>
</div>
<script>
async function assinar() {
  var nome = document.getElementById('nome_conf').value.trim();
  var aceite = document.getElementById('aceite').checked;
  if (!nome) { alert('Confirme seu nome completo.'); return; }
  if (!aceite) { alert('Marque a caixa de concordância para assinar.'); return; }
  var btn = document.getElementById('btnAssinar');
  btn.disabled = true; btn.textContent = 'Processando...';
  try {
    var r = await fetch('/api/signature/${a.id}/confirmar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nome_confirmado: nome, data: new Date().toISOString() })
    });
    var d = await r.json();
    if (d.ok) {
      document.getElementById('formArea').style.display = 'none';
      document.getElementById('okBox').style.display = 'block';
    } else { alert('Erro: ' + (d.error||'Tente novamente.')); btn.disabled = false; btn.textContent = '✍️ CONFIRMAR ASSINATURA'; }
  } catch(e) { alert('Erro de conexão.'); btn.disabled = false; btn.textContent = '✍️ CONFIRMAR ASSINATURA'; }
}
</script>
</body></html>`);
  } catch (e) {
    res.status(500).send('Erro interno: ' + e.message);
  }
});

// Confirmar assinatura (chamado pela página /assinar/:id)
app.post('/api/signature/:id/confirmar', async (req, res) => {
  try {
    const { nome_confirmado, data } = req.body;
    const hash = crypto.createHash('sha256')
      .update(req.params.id + '|' + nome_confirmado + '|' + data)
      .digest('hex');
    await pool.query(
      "UPDATE assinaturas SET status='concluido', assinado_em=$1 WHERE id=$2 AND status='em_andamento'",
      [data || new Date(), req.params.id]
    );
    res.json({ ok: true, hash });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// Página de verificação pública
app.get('/verificar/:id', async (req, res) => {
  try {
    const r = await pool.query('SELECT * FROM assinaturas WHERE id=$1', [req.params.id]);
    if (!r.rows.length) return res.send('<h2>Documento não encontrado.</h2>');
    const a = r.rows[0];
    const statusColor = { em_andamento:'#e65100', concluido:'#1b5e20', revogado:'#b71c1c' };
    const statusLabel = { em_andamento:'⏳ Aguardando assinatura', concluido:'✅ Assinado', revogado:'❌ Revogado' };
    res.send(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Verificação — SAFC</title>
    <style>body{font-family:sans-serif;background:#f5f5f5;padding:40px 20px;} .card{max-width:480px;margin:auto;background:#fff;border-radius:12px;padding:28px;box-shadow:0 2px 12px #0001;} h1{color:#1c2b4a;font-size:18px;margin:0 0 16px;} .row{display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid #f0f0f0;font-size:13px;} .row b{color:#333;} .status{font-weight:700;color:${statusColor[a.status]||'#333'};}</style>
    </head><body><div class="card">
    <div style="text-align:center;font-size:28px;font-weight:900;color:#1c2b4a;margin-bottom:16px;">⚖️ SAFC</div>
    <h1>Verificação de Documento</h1>
    <div class="row"><b>ID</b><span style="font-family:monospace;font-size:11px;">${a.id}</span></div>
    <div class="row"><b>Signatário</b><span>${a.full_name||'—'}</span></div>
    <div class="row"><b>CPF</b><span>${(a.cpf||'—').replace(/(\d{3})(\d{3})(\d{3})(\d{2})/,'$1.$2.$3-$4')}</span></div>
    <div class="row"><b>Documento</b><span>${a.document_type||'—'}</span></div>
    <div class="row"><b>Criado em</b><span>${new Date(a.criado_em).toLocaleString('pt-BR')}</span></div>
    ${a.assinado_em ? `<div class="row"><b>Assinado em</b><span>${new Date(a.assinado_em).toLocaleString('pt-BR')}</span></div>` : ''}
    <div class="row"><b>Status</b><span class="status">${statusLabel[a.status]||a.status}</span></div>
    </div></body></html>`);
  } catch (e) {
    res.status(500).send('Erro: ' + e.message);
  }
});

// ── ROTAS ANTIGAS ─────────────────────────────────────────────────

app.post('/api/clientes', async (req, res) => {
  res.status(501).json({ erro: 'Use o Supabase diretamente.' });
});

app.get('/api/clientes', async (req, res) => {
  res.status(501).json({ erro: 'Use o Supabase diretamente.' });
});

app.get('/', (req, res) => {
  res.send('<h2>🚀 SAFC Assinatura — servidor online</h2>');
});

app.listen(port, () => {
  console.log(`🚀 Sistema SAFC rodando em: http://localhost:${port}`);
});
