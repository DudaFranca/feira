// O Mercado do Mês — servidor HTTP + banco SQLite (sem dependências externas)
// Requer Node.js 22.13+ (módulo nativo node:sqlite)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'data', 'mercado.db');
const PUBLIC_DIR = path.join(__dirname, 'public');

// ---------------------------------------------------------------------------
// Banco de dados
// ---------------------------------------------------------------------------
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const db = new DatabaseSync(DB_PATH);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS lists (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT    NOT NULL,
    color       TEXT    NOT NULL DEFAULT '#16a34a',
    is_monthly  INTEGER NOT NULL DEFAULT 0,   -- 1 = "lista do mês"
    month       TEXT,                         -- AAAA-MM (mês da feira)
    archived    INTEGER NOT NULL DEFAULT 0,   -- 1 = mês encerrado (histórico)
    reminder    INTEGER NOT NULL DEFAULT 0,   -- 1 = mostrar lembrete de atualizar preços
    created_at  TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
  );

  -- Garante no banco que só existe UMA lista do mês ativa
  CREATE UNIQUE INDEX IF NOT EXISTS uq_one_monthly
    ON lists(is_monthly) WHERE is_monthly = 1 AND archived = 0;

  CREATE TABLE IF NOT EXISTS items (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    list_id        INTEGER NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
    name           TEXT    NOT NULL,
    price          REAL,                       -- preço por kg ou por unidade
    category       TEXT    NOT NULL DEFAULT 'Diversos',
    qty_type       TEXT,                       -- 'kg' | 'un' | NULL
    qty            REAL,
    details        TEXT    NOT NULL DEFAULT '',
    status         TEXT    NOT NULL DEFAULT 'pendente', -- pendente | comprado | nao_tinha | depois
    price_outdated INTEGER NOT NULL DEFAULT 0, -- 1 = preço copiado do mês anterior
    created_at     TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
  );
  CREATE INDEX IF NOT EXISTS idx_items_list ON items(list_id);
`);

const SUBTOTAL = `COALESCE(i.price,0) * COALESCE(i.qty,1)`;
const LIST_SELECT = `
  SELECT l.*,
         COUNT(i.id) AS item_count,
         COALESCE(SUM(CASE WHEN i.status='comprado' THEN 1 ELSE 0 END),0) AS bought_count,
         COALESCE(SUM(CASE WHEN i.status='comprado' THEN ${SUBTOTAL} ELSE 0 END),0) AS total,
         COALESCE(SUM(${SUBTOTAL}),0) AS estimated
  FROM lists l LEFT JOIN items i ON i.list_id = l.id`;

const q = {
  activeLists: db.prepare(`${LIST_SELECT} WHERE l.archived = 0 GROUP BY l.id ORDER BY l.is_monthly DESC, l.created_at DESC, l.id DESC`),
  listById: db.prepare(`${LIST_SELECT} WHERE l.id = ? GROUP BY l.id`),
  rawList: db.prepare(`SELECT * FROM lists WHERE id = ?`),
  monthly: db.prepare(`SELECT * FROM lists WHERE is_monthly = 1 AND archived = 0`),
  itemsOf: db.prepare(`SELECT * FROM items WHERE list_id = ? ORDER BY category COLLATE NOCASE, name COLLATE NOCASE`),
  item: db.prepare(`SELECT * FROM items WHERE id = ?`),
  history: db.prepare(`${LIST_SELECT} WHERE (l.is_monthly = 1 OR l.archived = 1) AND l.month IS NOT NULL GROUP BY l.id ORDER BY l.month DESC, l.id DESC`),
  prices: db.prepare(`
    SELECT i.name, i.price, i.qty_type, i.qty, l.month, l.id AS list_id, l.archived
    FROM items i JOIN lists l ON l.id = i.list_id
    WHERE (l.is_monthly = 1 OR l.archived = 1) AND l.month IS NOT NULL
      AND i.status = 'comprado' AND i.price IS NOT NULL
    ORDER BY l.month ASC, i.id ASC`),
};

function tx(fn) {
  db.exec('BEGIN');
  try { const r = fn(); db.exec('COMMIT'); return r; }
  catch (e) { db.exec('ROLLBACK'); throw e; }
}

// ---------------------------------------------------------------------------
// Validação
// ---------------------------------------------------------------------------
class HttpError extends Error {
  constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; }
}
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const STATUSES = new Set(['pendente', 'comprado', 'nao_tinha', 'depois']);

function currentServerMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function monthFrom(v) { return typeof v === 'string' && MONTH_RE.test(v) ? v : currentServerMonth(); }
function str(v, max, field, required = false) {
  const s = typeof v === 'string' ? v.trim() : '';
  if (required && !s) throw new HttpError(400, `Informe o campo "${field}".`);
  return s.slice(0, max);
}
function num(v, field) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw new HttpError(400, `Valor inválido para "${field}".`);
  return Math.round(n * 1000) / 1000;
}

function itemFields(b, partial) {
  const out = {};
  if (!partial || 'name' in b) out.name = str(b.name, 100, 'Nome', true);
  if (!partial || 'price' in b) out.price = num(b.price, 'Preço');
  if (!partial || 'category' in b) out.category = str(b.category, 50, 'Categoria') || 'Diversos';
  if (!partial || 'qty' in b || 'qty_type' in b) {
    const qty = num(b.qty, 'Quantidade');
    const type = b.qty_type === 'kg' || b.qty_type === 'un' ? b.qty_type : null;
    out.qty = qty && type ? qty : null;
    out.qty_type = qty && type ? type : null;
  }
  if (!partial || 'details' in b) out.details = str(b.details, 1000, 'Detalhes');
  if (!partial || 'status' in b) {
    const s = b.status ?? 'pendente';
    if (!STATUSES.has(s)) throw new HttpError(400, 'Situação inválida.');
    out.status = s;
  }
  if ('price_outdated' in b) out.price_outdated = b.price_outdated ? 1 : 0;
  return out;
}

function getListFull(id) {
  const list = q.listById.get(id);
  if (!list) throw new HttpError(404, 'Lista não encontrada.');
  list.items = q.itemsOf.all(id);
  return list;
}

function monthlyConflict(exceptId) {
  const m = q.monthly.get();
  return m && m.id !== exceptId ? m : null;
}

// Vira o mês: arquiva a lista do mês anterior e cria a do mês atual com os mesmos itens
function rollover(month) {
  const cur = q.monthly.get();
  if (!cur || !cur.month || cur.month >= month) return { rolled: false };
  return tx(() => {
    db.prepare(`UPDATE lists SET archived = 1, reminder = 0 WHERE id = ?`).run(cur.id);
    const { lastInsertRowid } = db.prepare(
      `INSERT INTO lists (name, color, is_monthly, month, reminder) VALUES (?, ?, 1, ?, 1)`
    ).run(cur.name, cur.color, month);
    db.prepare(`
      INSERT INTO items (list_id, name, price, category, qty_type, qty, details, status, price_outdated)
      SELECT ?, name, price, category, qty_type, qty, details, 'pendente',
             CASE WHEN price IS NULL THEN 0 ELSE 1 END
      FROM items WHERE list_id = ?`).run(lastInsertRowid, cur.id);
    return { rolled: true, list_id: Number(lastInsertRowid), previous_id: cur.id };
  });
}

// ---------------------------------------------------------------------------
// Rotas da API
// ---------------------------------------------------------------------------
const routes = [];
const route = (method, pattern, handler) => routes.push({ method, pattern, handler });

route('GET', /^\/api\/lists$/, () => q.activeLists.all());

route('POST', /^\/api\/lists$/, (_, b) => {
  const name = str(b.name, 60, 'Nome', true);
  const color = COLOR_RE.test(b.color) ? b.color : '#16a34a';
  const isMonthly = b.is_monthly ? 1 : 0;
  return tx(() => {
    if (isMonthly) {
      const other = monthlyConflict(null);
      if (other && !b.replace) throw new HttpError(409, 'Já existe uma lista do mês.', { conflict: other });
      if (other) db.prepare(`UPDATE lists SET is_monthly = 0 WHERE id = ?`).run(other.id);
    }
    const r = db.prepare(`INSERT INTO lists (name, color, is_monthly, month) VALUES (?, ?, ?, ?)`)
      .run(name, color, isMonthly, isMonthly ? monthFrom(b.month) : null);
    return getListFull(Number(r.lastInsertRowid));
  });
});

route('GET', /^\/api\/lists\/(\d+)$/, ([id]) => getListFull(Number(id)));

route('PUT', /^\/api\/lists\/(\d+)$/, ([id], b) => {
  id = Number(id);
  const list = q.rawList.get(id);
  if (!list) throw new HttpError(404, 'Lista não encontrada.');
  return tx(() => {
    const set = {};
    if ('name' in b) set.name = str(b.name, 60, 'Nome', true);
    if ('color' in b && COLOR_RE.test(b.color)) set.color = b.color;
    if ('reminder' in b) set.reminder = b.reminder ? 1 : 0;
    if ('is_monthly' in b && !list.archived) {
      if (b.is_monthly && !list.is_monthly) {
        const other = monthlyConflict(id);
        if (other && !b.replace) throw new HttpError(409, 'Já existe uma lista do mês.', { conflict: other });
        if (other) db.prepare(`UPDATE lists SET is_monthly = 0 WHERE id = ?`).run(other.id);
        set.is_monthly = 1;
        set.month = monthFrom(b.month);
      } else if (!b.is_monthly && list.is_monthly) {
        set.is_monthly = 0;
        set.reminder = 0;
      }
    }
    const keys = Object.keys(set);
    if (keys.length) {
      db.prepare(`UPDATE lists SET ${keys.map(k => `${k} = ?`).join(', ')} WHERE id = ?`)
        .run(...keys.map(k => set[k]), id);
    }
    return getListFull(id);
  });
});

route('DELETE', /^\/api\/lists\/(\d+)$/, ([id]) => {
  const r = db.prepare(`DELETE FROM lists WHERE id = ?`).run(Number(id));
  if (!r.changes) throw new HttpError(404, 'Lista não encontrada.');
  return { ok: true };
});

route('POST', /^\/api\/lists\/(\d+)\/items$/, ([id], b) => {
  id = Number(id);
  if (!q.rawList.get(id)) throw new HttpError(404, 'Lista não encontrada.');
  const f = itemFields(b, false);
  const r = db.prepare(`
    INSERT INTO items (list_id, name, price, category, qty_type, qty, details, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(id, f.name, f.price, f.category, f.qty_type, f.qty, f.details, f.status);
  return q.item.get(Number(r.lastInsertRowid));
});

route('PUT', /^\/api\/items\/(\d+)$/, ([id], b) => {
  id = Number(id);
  if (!q.item.get(id)) throw new HttpError(404, 'Item não encontrado.');
  const f = itemFields(b, true);
  const keys = Object.keys(f);
  if (keys.length) {
    db.prepare(`UPDATE items SET ${keys.map(k => `${k} = ?`).join(', ')} WHERE id = ?`)
      .run(...keys.map(k => f[k]), id);
  }
  return q.item.get(id);
});

route('DELETE', /^\/api\/items\/(\d+)$/, ([id]) => {
  const r = db.prepare(`DELETE FROM items WHERE id = ?`).run(Number(id));
  if (!r.changes) throw new HttpError(404, 'Item não encontrado.');
  return { ok: true };
});

route('POST', /^\/api\/rollover$/, (_, b) => rollover(monthFrom(b.month)));
route('GET', /^\/api\/history$/, () => q.history.all());
route('GET', /^\/api\/prices$/, () => q.prices.all());

// ---------------------------------------------------------------------------
// Servidor HTTP
// ---------------------------------------------------------------------------
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ico': 'image/x-icon',
};

function send(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > 1e6) { reject(new HttpError(413, 'Requisição muito grande.')); req.destroy(); }
      else chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { const v = JSON.parse(Buffer.concat(chunks).toString('utf8')); resolve(v && typeof v === 'object' ? v : {}); }
      catch { reject(new HttpError(400, 'JSON inválido.')); }
    });
    req.on('error', reject);
  });
}

function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) {
      // SPA: qualquer rota desconhecida devolve o index
      return fs.readFile(path.join(PUBLIC_DIR, 'index.html'), (e2, html) => {
        if (e2) { res.writeHead(404); return res.end('Not found'); }
        res.writeHead(200, { 'Content-Type': MIME['.html'] }); res.end(html);
      });
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  if (!pathname.startsWith('/api/')) return serveStatic(req, res, pathname);
  try {
    const r = routes.find(r => r.method === req.method && r.pattern.test(pathname));
    if (!r) throw new HttpError(404, 'Rota não encontrada.');
    const params = pathname.match(r.pattern).slice(1);
    const body = ['POST', 'PUT', 'PATCH'].includes(req.method) ? await readBody(req) : {};
    send(res, 200, r.handler(params, body));
  } catch (e) {
    if (e instanceof HttpError) return send(res, e.status, { error: e.message, ...(e.extra || {}) });
    console.error(e);
    send(res, 500, { error: 'Erro interno no servidor.' });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`\n🛒  O Mercado do Mês rodando!`);
  console.log(`   Neste computador:  http://localhost:${PORT}`);
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family === 'IPv4' && !a.internal) console.log(`   No celular (mesma rede Wi-Fi):  http://${a.address}:${PORT}`);
    }
  }
  console.log(`   Banco de dados: ${DB_PATH}\n`);
});
