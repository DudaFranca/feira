// Feirou — núcleo da API e banco de dados (usado localmente em server.js e na Vercel em api/index.js)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Modos de armazenamento:
// 1. "turso"     -> SQLite na nuvem via HTTP (TURSO_DATABASE_URL + TURSO_AUTH_TOKEN)
// 2. "blob"      -> SQLite persistido automaticamente no Vercel Blob privado (BLOB_READ_WRITE_TOKEN)
// 3. "sqlite"    -> Arquivo SQLite local (data/feirou.db ou DB_PATH) — persistente no computador/VPS
// 4. "ephemeral" -> /tmp/feirou.db na Vercel caso nenhum storage esteja conectado
const HAS_TURSO = Boolean(process.env.TURSO_DATABASE_URL && process.env.TURSO_DATABASE_URL.trim());
const HAS_BLOB = !HAS_TURSO && Boolean(
  (process.env.BLOB_READ_WRITE_TOKEN && process.env.BLOB_READ_WRITE_TOKEN.trim()) ||
  (process.env.BLOB_STORE_ID && process.env.BLOB_STORE_ID.trim())
);
const IS_VERCEL = Boolean(process.env.VERCEL);
const IS_EPHEMERAL = IS_VERCEL && !HAS_TURSO && !HAS_BLOB && !process.env.DB_PATH;
const STORAGE_MODE = HAS_TURSO ? 'turso' : HAS_BLOB ? 'blob' : IS_EPHEMERAL ? 'ephemeral' : 'sqlite';
const BLOB_DB_PATHNAME = 'feirou.sqlite';

function resolveLocalDbPath() {
  if (process.env.DB_PATH) return process.env.DB_PATH;
  if (IS_VERCEL) return path.join(os.tmpdir(), 'feirou.db');
  const legacy = path.join(ROOT_DIR, 'data', 'mercado.db');
  const current = path.join(ROOT_DIR, 'data', 'feirou.db');
  if (!fs.existsSync(current) && fs.existsSync(legacy)) {
    for (const ext of ['', '-wal', '-shm']) {
      if (fs.existsSync(legacy + ext)) fs.renameSync(legacy + ext, current + ext);
    }
  }
  return current;
}

export function getStorageInfo() {
  return {
    mode: STORAGE_MODE,
    location: HAS_TURSO
      ? process.env.TURSO_DATABASE_URL.split('?')[0]
      : HAS_BLOB
        ? `vercel-blob://${BLOB_DB_PATHNAME}`
        : resolveLocalDbPath(),
  };
}

// ---------------------------------------------------------------------------
// Drivers de banco (SQLite local | SQLite + Vercel Blob | Turso HTTP)
// ---------------------------------------------------------------------------
const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS lists (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT    NOT NULL,
    color       TEXT    NOT NULL DEFAULT '#16a34a',
    is_monthly  INTEGER NOT NULL DEFAULT 0,
    month       TEXT,
    archived    INTEGER NOT NULL DEFAULT 0,
    reminder    INTEGER NOT NULL DEFAULT 0,
    created_at  TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS uq_one_monthly
    ON lists(is_monthly) WHERE is_monthly = 1 AND archived = 0`,
  `CREATE TABLE IF NOT EXISTS items (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    list_id        INTEGER NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
    name           TEXT    NOT NULL,
    price          REAL,
    category       TEXT    NOT NULL DEFAULT 'Diversos',
    qty_type       TEXT,
    qty            REAL,
    details        TEXT    NOT NULL DEFAULT '',
    status         TEXT    NOT NULL DEFAULT 'pendente',
    price_outdated INTEGER NOT NULL DEFAULT 0,
    created_at     TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_items_list ON items(list_id)`,
];

async function createLocalSqliteAdapter() {
  const { DatabaseSync } = await import('node:sqlite');
  const dbPath = resolveLocalDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const sqlite = new DatabaseSync(dbPath);
  sqlite.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  for (const sql of SCHEMA_STATEMENTS) sqlite.exec(sql);

  const stmtCache = new Map();
  const prep = (sql) => {
    let s = stmtCache.get(sql);
    if (!s) { s = sqlite.prepare(sql); stmtCache.set(sql, s); }
    return s;
  };
  const runOne = (sql, params = []) => {
    const r = prep(sql).run(...params);
    return { changes: Number(r.changes || 0), lastInsertRowid: Number(r.lastInsertRowid || 0) };
  };

  return {
    async all(sql, params = []) { return prep(sql).all(...params); },
    async get(sql, params = []) { return prep(sql).get(...params); },
    async run(sql, params = []) { return runOne(sql, params); },
    async batch(stmts) {
      sqlite.exec('BEGIN');
      try {
        const out = stmts.map(s => runOne(s.sql, s.params || []));
        sqlite.exec('COMMIT');
        return out;
      } catch (e) {
        try { sqlite.exec('ROLLBACK'); } catch { /* ignore */ }
        throw e;
      }
    },
  };
}

async function createBlobSqliteAdapter() {
  const [{ DatabaseSync }, { put, get }] = await Promise.all([
    import('node:sqlite'),
    import('@vercel/blob'),
  ]);
  const dbPath = path.join(os.tmpdir(), 'feirou-blob.db');
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  let sqlite = null;
  let lastEtag = null;
  const stmtCache = new Map();

  function closeDb() {
    stmtCache.clear();
    if (sqlite) {
      try { sqlite.close(); } catch { /* ignore */ }
      sqlite = null;
    }
  }

  function openDb() {
    closeDb();
    sqlite = new DatabaseSync(dbPath);
    sqlite.exec('PRAGMA journal_mode = DELETE; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON;');
    for (const sql of SCHEMA_STATEMENTS) sqlite.exec(sql);
  }

  function prep(sql) {
    let s = stmtCache.get(sql);
    if (!s) { s = sqlite.prepare(sql); stmtCache.set(sql, s); }
    return s;
  }

  function runOne(sql, params = []) {
    const r = prep(sql).run(...params);
    return { changes: Number(r.changes || 0), lastInsertRowid: Number(r.lastInsertRowid || 0) };
  }

  async function syncFromBlob() {
    let res = null;
    try {
      const opts = { access: 'private', useCache: false };
      if (sqlite && lastEtag) opts.ifNoneMatch = lastEtag;
      res = await get(BLOB_DB_PATHNAME, opts);
    } catch (err) {
      if (err?.name !== 'BlobNotFoundError' && !/not found/i.test(String(err?.message || ''))) {
        throw err;
      }
      res = null;
    }

    if (!res) {
      if (!sqlite || lastEtag !== null) {
        closeDb();
        fs.rmSync(dbPath, { force: true });
        openDb();
      }
      lastEtag = null;
      return;
    }

    if (res.statusCode === 304 && sqlite) {
      return;
    }

    if (res.stream) {
      const ab = await new Response(res.stream).arrayBuffer();
      const buf = Buffer.from(ab);
      closeDb();
      const tmp = `${dbPath}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, buf);
      fs.renameSync(tmp, dbPath);
      openDb();
      lastEtag = res.blob?.etag || res.etag || null;
    } else if (!sqlite) {
      openDb();
    }
  }

  async function flushToBlob() {
    lastEtag = null;
    const buf = fs.readFileSync(dbPath);
    const uploaded = await put(BLOB_DB_PATHNAME, buf, {
      access: 'private',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: 'application/vnd.sqlite3',
    });
    lastEtag = uploaded?.etag || null;
  }

  await syncFromBlob();

  return {
    sync: syncFromBlob,
    async all(sql, params = []) { return prep(sql).all(...params); },
    async get(sql, params = []) { return prep(sql).get(...params); },
    async run(sql, params = []) {
      const out = runOne(sql, params);
      await flushToBlob();
      return out;
    },
    async batch(stmts) {
      sqlite.exec('BEGIN');
      let out;
      try {
        out = stmts.map(s => runOne(s.sql, s.params || []));
        sqlite.exec('COMMIT');
      } catch (e) {
        try { sqlite.exec('ROLLBACK'); } catch { /* ignore */ }
        throw e;
      }
      await flushToBlob();
      return out;
    },
  };
}

function parseTursoConfig(rawUrl, rawToken) {
  const normalized = rawUrl.trim()
    .replace(/^libsql:\/\//i, 'https://')
    .replace(/^wss:\/\//i, 'https://')
    .replace(/^ws:\/\//i, 'http://');
  const u = new URL(normalized);
  const token = (rawToken || u.searchParams.get('authToken') || '').trim();
  u.search = '';
  u.pathname = u.pathname.replace(/\/+$/, '') + '/v2/pipeline';
  return { endpoint: u.toString(), token };
}

function encodeTursoArg(v) {
  if (v === null || v === undefined) return { type: 'null' };
  if (typeof v === 'boolean') return { type: 'integer', value: v ? '1' : '0' };
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return { type: 'null' };
    return Number.isInteger(v)
      ? { type: 'integer', value: String(v) }
      : { type: 'float', value: v };
  }
  return { type: 'text', value: String(v) };
}

function decodeTursoCell(c) {
  if (!c || c.type === 'null') return null;
  if (c.type === 'integer' || c.type === 'float') return Number(c.value);
  return c.value;
}

function decodeTursoResult(res) {
  const cols = (res.cols || []).map(c => c.name);
  const rows = (res.rows || []).map(r => {
    const obj = {};
    for (let i = 0; i < cols.length; i++) obj[cols[i]] = decodeTursoCell(r[i]);
    return obj;
  });
  return {
    rows,
    changes: Number(res.affected_row_count || 0),
    lastInsertRowid: res.last_insert_rowid != null ? Number(res.last_insert_rowid) : 0,
  };
}

async function createTursoAdapter() {
  const { endpoint, token } = parseTursoConfig(process.env.TURSO_DATABASE_URL, process.env.TURSO_AUTH_TOKEN);

  async function pipeline(stmts) {
    const requests = stmts.map(s => ({
      type: 'execute',
      stmt: { sql: s.sql, args: (s.params || []).map(encodeTursoArg) },
    }));
    requests.push({ type: 'close' });

    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(endpoint, { method: 'POST', headers, body: JSON.stringify({ requests }) });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`Erro ao conectar ao banco Turso (${res.status}): ${txt.slice(0, 200)}`);
    }
    const data = await res.json();
    const out = [];
    for (let i = 0; i < stmts.length; i++) {
      const item = data.results && data.results[i];
      if (!item) throw new Error('Resposta incompleta do banco Turso.');
      if (item.type === 'error') throw new Error(item.error?.message || 'Erro SQL no Turso.');
      out.push(decodeTursoResult(item.response.result));
    }
    return out;
  }

  await pipeline(SCHEMA_STATEMENTS.map(sql => ({ sql })));

  return {
    async all(sql, params = []) { return (await pipeline([{ sql, params }]))[0].rows; },
    async get(sql, params = []) { return (await pipeline([{ sql, params }]))[0].rows[0]; },
    async run(sql, params = []) {
      const r = (await pipeline([{ sql: 'PRAGMA foreign_keys = ON' }, { sql, params }]))[1];
      return { changes: r.changes, lastInsertRowid: r.lastInsertRowid };
    },
    async batch(stmts) {
      const res = await pipeline([
        { sql: 'PRAGMA foreign_keys = ON' },
        { sql: 'BEGIN' },
        ...stmts,
        { sql: 'COMMIT' },
      ]);
      return res.slice(2, 2 + stmts.length).map(r => ({ changes: r.changes, lastInsertRowid: r.lastInsertRowid }));
    },
  };
}

let dbPromise = null;
function getDb() {
  if (!dbPromise) {
    const factory = HAS_TURSO
      ? createTursoAdapter
      : HAS_BLOB
        ? createBlobSqliteAdapter
        : createLocalSqliteAdapter;
    dbPromise = factory().catch(err => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

let requestQueue = Promise.resolve();
function withLock(fn) {
  const next = requestQueue.then(fn, fn);
  requestQueue = next.catch(() => {});
  return next;
}

// ---------------------------------------------------------------------------
// Consultas e regras de negócio
// ---------------------------------------------------------------------------
const SUBTOTAL = `COALESCE(i.price,0) * COALESCE(i.qty,1)`;
const LIST_SELECT = `
  SELECT l.*,
         COUNT(i.id) AS item_count,
         COALESCE(SUM(CASE WHEN i.status='comprado' THEN 1 ELSE 0 END),0) AS bought_count,
         COALESCE(SUM(CASE WHEN i.status='comprado' THEN ${SUBTOTAL} ELSE 0 END),0) AS total,
         COALESCE(SUM(${SUBTOTAL}),0) AS estimated
  FROM lists l LEFT JOIN items i ON i.list_id = l.id`;

const SQL = {
  activeLists: `${LIST_SELECT} WHERE l.archived = 0 GROUP BY l.id ORDER BY l.is_monthly DESC, l.created_at DESC, l.id DESC`,
  listById: `${LIST_SELECT} WHERE l.id = ? GROUP BY l.id`,
  rawList: `SELECT * FROM lists WHERE id = ?`,
  monthly: `SELECT * FROM lists WHERE is_monthly = 1 AND archived = 0`,
  itemsOf: `SELECT * FROM items WHERE list_id = ? ORDER BY category COLLATE NOCASE, name COLLATE NOCASE`,
  item: `SELECT * FROM items WHERE id = ?`,
  history: `
    SELECT l.id, l.name, l.color, l.is_monthly,
           COALESCE(l.month, substr(l.created_at, 1, 7)) AS month,
           l.archived, l.reminder, l.created_at,
           COUNT(i.id) AS item_count,
           COALESCE(SUM(CASE WHEN i.status='comprado' THEN 1 ELSE 0 END),0) AS bought_count,
           COALESCE(SUM(CASE WHEN i.status='comprado' THEN ${SUBTOTAL} ELSE 0 END),0) AS total,
           COALESCE(SUM(${SUBTOTAL}),0) AS estimated
    FROM lists l LEFT JOIN items i ON i.list_id = l.id
    GROUP BY l.id
    HAVING l.is_monthly = 1 OR l.archived = 1 OR bought_count > 0
    ORDER BY month DESC, l.is_monthly DESC, l.id DESC`,
  prices: `
    SELECT i.name, i.price, i.qty_type, i.qty,
           COALESCE(l.month, substr(l.created_at, 1, 7)) AS month,
           l.id AS list_id, l.archived
    FROM items i JOIN lists l ON l.id = i.list_id
    WHERE i.status = 'comprado' AND i.price IS NOT NULL
    ORDER BY month ASC, i.id ASC`,
};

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

async function getListFull(db, id) {
  const list = await db.get(SQL.listById, [id]);
  if (!list) throw new HttpError(404, 'Lista não encontrada.');
  list.items = await db.all(SQL.itemsOf, [id]);
  return list;
}

async function monthlyConflict(db, exceptId) {
  const m = await db.get(SQL.monthly);
  return m && m.id !== exceptId ? m : null;
}

async function rollover(db, month) {
  const cur = await db.get(SQL.monthly);
  if (!cur || !cur.month || cur.month >= month) return { rolled: false };
  const res = await db.batch([
    { sql: `UPDATE OR ROLLBACK lists SET archived = 1, reminder = 0 WHERE id = ?`, params: [cur.id] },
    {
      sql: `INSERT OR ROLLBACK INTO lists (name, color, is_monthly, month, reminder) VALUES (?, ?, 1, ?, 1)`,
      params: [cur.name, cur.color, month],
    },
    {
      sql: `
        INSERT OR ROLLBACK INTO items (list_id, name, price, category, qty_type, qty, details, status, price_outdated)
        SELECT (SELECT id FROM lists WHERE is_monthly = 1 AND archived = 0),
               name, price, category, qty_type, qty, details, 'pendente',
               CASE WHEN price IS NULL THEN 0 ELSE 1 END
        FROM items WHERE list_id = ?`,
      params: [cur.id],
    },
  ]);
  return { rolled: true, list_id: res[1].lastInsertRowid, previous_id: cur.id };
}

// ---------------------------------------------------------------------------
// Rotas da API
// ---------------------------------------------------------------------------
const routes = [];
const route = (method, pattern, handler) => routes.push({ method, pattern, handler });

route('GET', /^\/api\/lists$/, (db) => db.all(SQL.activeLists));

route('POST', /^\/api\/lists$/, async (db, _, b) => {
  const name = str(b.name, 60, 'Nome', true);
  const color = COLOR_RE.test(b.color) ? b.color : '#16a34a';
  const isMonthly = b.is_monthly ? 1 : 0;
  const stmts = [];
  if (isMonthly) {
    const other = await monthlyConflict(db, null);
    if (other && !b.replace) throw new HttpError(409, 'Já existe uma lista do mês.', { conflict: other });
    if (other) stmts.push({ sql: `UPDATE OR ROLLBACK lists SET is_monthly = 0 WHERE id = ?`, params: [other.id] });
  }
  stmts.push({
    sql: `INSERT OR ROLLBACK INTO lists (name, color, is_monthly, month) VALUES (?, ?, ?, ?)`,
    params: [name, color, isMonthly, isMonthly ? monthFrom(b.month) : null],
  });
  const res = await db.batch(stmts);
  const newId = res[res.length - 1].lastInsertRowid;
  return getListFull(db, newId);
});

route('GET', /^\/api\/lists\/(\d+)$/, (db, [id]) => getListFull(db, Number(id)));

route('PUT', /^\/api\/lists\/(\d+)$/, async (db, [id], b) => {
  id = Number(id);
  const list = await db.get(SQL.rawList, [id]);
  if (!list) throw new HttpError(404, 'Lista não encontrada.');
  const stmts = [];
  const set = {};
  if ('name' in b) set.name = str(b.name, 60, 'Nome', true);
  if ('color' in b && COLOR_RE.test(b.color)) set.color = b.color;
  if ('reminder' in b) set.reminder = b.reminder ? 1 : 0;
  if ('is_monthly' in b && !list.archived) {
    if (b.is_monthly && !list.is_monthly) {
      const other = await monthlyConflict(db, id);
      if (other && !b.replace) throw new HttpError(409, 'Já existe uma lista do mês.', { conflict: other });
      if (other) stmts.push({ sql: `UPDATE OR ROLLBACK lists SET is_monthly = 0 WHERE id = ?`, params: [other.id] });
      set.is_monthly = 1;
      set.month = monthFrom(b.month);
    } else if (!b.is_monthly && list.is_monthly) {
      set.is_monthly = 0;
      set.reminder = 0;
    }
  }
  const keys = Object.keys(set);
  if (keys.length) {
    stmts.push({
      sql: `UPDATE OR ROLLBACK lists SET ${keys.map(k => `${k} = ?`).join(', ')} WHERE id = ?`,
      params: [...keys.map(k => set[k]), id],
    });
  }
  if (stmts.length) await db.batch(stmts);
  return getListFull(db, id);
});

route('DELETE', /^\/api\/lists\/(\d+)$/, async (db, [id]) => {
  id = Number(id);
  const res = await db.batch([
    { sql: `DELETE FROM items WHERE list_id = ?`, params: [id] },
    { sql: `DELETE FROM lists WHERE id = ?`, params: [id] },
  ]);
  if (!res[1].changes) throw new HttpError(404, 'Lista não encontrada.');
  return { ok: true };
});

route('POST', /^\/api\/lists\/(\d+)\/items$/, async (db, [id], b) => {
  id = Number(id);
  if (!(await db.get(SQL.rawList, [id]))) throw new HttpError(404, 'Lista não encontrada.');
  const f = itemFields(b, false);
  const r = await db.run(
    `INSERT INTO items (list_id, name, price, category, qty_type, qty, details, status, price_outdated)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, f.name, f.price, f.category, f.qty_type, f.qty, f.details, f.status, f.price_outdated ?? 0]
  );
  return db.get(SQL.item, [r.lastInsertRowid]);
});

route('PUT', /^\/api\/items\/(\d+)$/, async (db, [id], b) => {
  id = Number(id);
  if (!(await db.get(SQL.item, [id]))) throw new HttpError(404, 'Item não encontrado.');
  const f = itemFields(b, true);
  const keys = Object.keys(f);
  if (keys.length) {
    await db.run(
      `UPDATE items SET ${keys.map(k => `${k} = ?`).join(', ')} WHERE id = ?`,
      [...keys.map(k => f[k]), id]
    );
  }
  return db.get(SQL.item, [id]);
});

route('DELETE', /^\/api\/items\/(\d+)$/, async (db, [id]) => {
  const r = await db.run(`DELETE FROM items WHERE id = ?`, [Number(id)]);
  if (!r.changes) throw new HttpError(404, 'Item não encontrado.');
  return { ok: true };
});

route('POST', /^\/api\/rollover$/, (db, _, b) => rollover(db, monthFrom(b.month)));
route('GET', /^\/api\/history$/, (db) => db.all(SQL.history));
route('GET', /^\/api\/prices$/, (db) => db.all(SQL.prices));

// Backup / migração inicial quando o banco começa vazio
route('GET', /^\/api\/backup$/, async (db) => ({
  storage: STORAGE_MODE,
  lists: await db.all(`SELECT * FROM lists ORDER BY id ASC`),
  items: await db.all(`SELECT * FROM items ORDER BY id ASC`),
}));

route('POST', /^\/api\/backup$/, async (db, _, b) => {
  if (!IS_EPHEMERAL && STORAGE_MODE !== 'blob') return { restored: false, storage: STORAGE_MODE };
  const lists = Array.isArray(b.lists) ? b.lists : [];
  const items = Array.isArray(b.items) ? b.items : [];
  if (!lists.length) return { restored: false, storage: STORAGE_MODE };
  const cur = await db.get(`SELECT COUNT(*) AS n FROM lists`);
  if (cur && cur.n > 0) return { restored: false, storage: STORAGE_MODE };

  const stmts = [];
  let monthlyTaken = false;
  for (const l of lists) {
    const id = Number(l.id);
    if (!Number.isInteger(id) || id <= 0) continue;
    const name = str(l.name, 60, 'Nome', false) || 'Lista';
    const color = COLOR_RE.test(l.color) ? l.color : '#16a34a';
    const archived = l.archived ? 1 : 0;
    let isMonthly = l.is_monthly ? 1 : 0;
    if (isMonthly && !archived) {
      if (monthlyTaken) isMonthly = 0;
      else monthlyTaken = true;
    }
    const month = typeof l.month === 'string' && MONTH_RE.test(l.month) ? l.month : null;
    const reminder = l.reminder ? 1 : 0;
    stmts.push({
      sql: `INSERT OR ROLLBACK INTO lists (id, name, color, is_monthly, month, archived, reminder) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      params: [id, name, color, isMonthly, month, archived, reminder],
    });
  }
  for (const it of items) {
    const id = Number(it.id);
    const listId = Number(it.list_id);
    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(listId) || listId <= 0) continue;
    const f = itemFields(it, false);
    stmts.push({
      sql: `INSERT OR ROLLBACK INTO items (id, list_id, name, price, category, qty_type, qty, details, status, price_outdated)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      params: [id, listId, f.name, f.price, f.category, f.qty_type, f.qty, f.details, f.status, f.price_outdated ?? 0],
    });
  }
  if (stmts.length) await db.batch(stmts);
  return { restored: true, storage: STORAGE_MODE };
});

// ---------------------------------------------------------------------------
// Handler HTTP compatível com node:http e Vercel Serverless Functions
// ---------------------------------------------------------------------------
function send(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Feirou-Storage': STORAGE_MODE,
  });
  res.end(body);
}

function readBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return Promise.resolve(req.body);
    if (typeof req.body === 'string' || Buffer.isBuffer(req.body)) {
      const s = req.body.toString('utf8');
      if (!s) return Promise.resolve({});
      try { const v = JSON.parse(s); return Promise.resolve(v && typeof v === 'object' ? v : {}); }
      catch { return Promise.reject(new HttpError(400, 'JSON inválido.')); }
    }
  }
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

function resolveApiPathname(req) {
  const u = new URL(req.url || '/', 'http://localhost');
  if (u.pathname === '/api/index.js' || u.pathname === '/api/index' || u.pathname === '/api') {
    const sub = (u.searchParams.get('__path') || '').replace(/^\/+/, '');
    return sub ? `/api/${sub}` : '/api';
  }
  return u.pathname;
}

export async function handleApi(req, res) {
  try {
    const pathname = resolveApiPathname(req);
    const r = routes.find(r => r.method === req.method && r.pattern.test(pathname));
    if (!r) throw new HttpError(404, 'Rota não encontrada.');
    const params = pathname.match(r.pattern).slice(1);
    const body = ['POST', 'PUT', 'PATCH'].includes(req.method) ? await readBody(req) : {};
    const result = await withLock(async () => {
      const db = await getDb();
      if (db.sync) await db.sync();
      return r.handler(db, params, body);
    });
    send(res, 200, result);
  } catch (e) {
    if (e instanceof HttpError) return send(res, e.status, { error: e.message, ...(e.extra || {}) });
    console.error(e);
    send(res, 500, { error: 'Erro interno no servidor.' });
  }
}
