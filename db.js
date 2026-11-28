const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');

// Normalize asset paths so nested pages (/admin/*) never get broken relative URLs
function normalizeImgPath(img) {
  if (!img) return '/assets/images/kebab-large.jpg';
  if (img.startsWith('data:') || img.startsWith('http://') || img.startsWith('https://') || img.startsWith('/')) {
    return img;
  }
  return '/' + img;
}

// Normalize Indonesian WhatsApp numbers ("0812...", "+62 812...", "62812...") -> "812..."
function normalizeWaDigits(str) {
  let d = String(str || '').replace(/\D/g, '');
  if (d.startsWith('62')) d = d.slice(2);
  else if (d.startsWith('0')) d = d.slice(1);
  return d;
}

function matchesWaQuery(orderWa, queryWa) {
  const q = normalizeWaDigits(queryWa);
  const o = normalizeWaDigits(orderWa);
  if (q.length < 6 || !o) return false;
  return o.includes(q) || q.includes(o);
}

// Generate a clean, realistic SVG payment receipt Data URI for seeded historical orders
function makeDemoReceiptSvg(orderNo, amountRp, senderWa, timeStr) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="520" viewBox="0 0 420 520">
    <rect width="420" height="520" rx="24" fill="#f8fafc"/>
    <rect x="20" y="20" width="380" height="480" rx="20" fill="#ffffff" stroke="#e2e8f0" stroke-width="1.5"/>
    <circle cx="210" cy="78" r="28" fill="#dcfce7"/>
    <path d="M198 78l8 8 16-16" fill="none" stroke="#16a34a" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="210" y="130" text-anchor="middle" font-family="sans-serif" font-size="16" font-weight="bold" fill="#0f172a">TRANSAKSI QRIS BERHASIL</text>
    <text x="210" y="150" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#64748b">${timeStr}</text>
    <text x="210" y="196" text-anchor="middle" font-family="sans-serif" font-size="28" font-weight="bold" fill="#c92a2a">${amountRp}</text>
    <line x1="48" y1="224" x2="372" y2="224" stroke="#e2e8f0" stroke-dasharray="4 4"/>
    <text x="48" y="258" font-family="sans-serif" font-size="12" fill="#64748b">Merchant Tujuan</text>
    <text x="372" y="258" text-anchor="end" font-family="sans-serif" font-size="12" font-weight="bold" fill="#0f172a">KEBAB SIMPANG</text>
    <text x="48" y="292" font-family="sans-serif" font-size="12" fill="#64748b">Lokasi Merchant</text>
    <text x="372" y="292" text-anchor="end" font-family="sans-serif" font-size="12" fill="#0f172a">Counter Utama</text>
    <text x="48" y="326" font-family="sans-serif" font-size="12" fill="#64748b">Metode Pembayaran</text>
    <text x="372" y="326" text-anchor="end" font-family="sans-serif" font-size="12" fill="#0f172a">QRIS Dinamis</text>
    <text x="48" y="360" font-family="sans-serif" font-size="12" fill="#64748b">Pengirim / WA</text>
    <text x="372" y="360" text-anchor="end" font-family="sans-serif" font-size="12" fill="#0f172a">${senderWa}</text>
    <text x="48" y="394" font-family="sans-serif" font-size="12" fill="#64748b">No. Referensi Pesanan</text>
    <text x="372" y="394" text-anchor="end" font-family="sans-serif" font-size="12" font-weight="bold" fill="#0f172a">#${orderNo}</text>
    <line x1="48" y1="422" x2="372" y2="422" stroke="#e2e8f0"/>
    <rect x="48" y="440" width="324" height="36" rx="10" fill="#f0fdf4"/>
    <text x="210" y="463" text-anchor="middle" font-family="sans-serif" font-size="11" font-weight="bold" fill="#15803d">Nominal Sesuai Kode Unik • Siap Diverifikasi</text>
  </svg>`;
  return 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored) return false;
  if (stored.startsWith('scrypt:')) {
    const [, salt, key] = stored.split(':');
    const hashBuffer = crypto.scryptSync(password, salt, 64);
    const keyBuffer = Buffer.from(key, 'hex');
    return hashBuffer.length === keyBuffer.length && crypto.timingSafeEqual(hashBuffer, keyBuffer);
  }
  return stored === password;
}

const { DEFAULT_STATIC_QRIS } = require('./qris');
const DEFAULT_GOOGLE_CLIENT_ID =
  '235776414333-ogh6vi79e0eo9bd0gt9om65ffr9r5j1e.apps.googleusercontent.com';

const DEFAULT_SETTINGS = {
  store_name: 'KEBAB SIMPANG',
  store_tagline: 'Pesan online · Ambil di counter',
  store_address: 'Jl. Simpang Raya No. 12, Counter Utama KEBAB SIMPANG',
  store_wa: '0812 3456 7890',
  store_hours: 'Setiap Hari · 10.00 - 22.00 WIB',
  prep_time: '5-10 menit',
  is_open: '1',
  default_spice: 'Sedang',
  qris_image: '/assets/images/qris-code.jpg',
  qris_merchant: 'KEBAB SIMPANG (Drapay)',
  qris_nmid: 'ID1026536282472',
  qris_static_payload: process.env.QRIS_STATIC_PAYLOAD || DEFAULT_STATIC_QRIS,
  google_client_id: process.env.GOOGLE_CLIENT_ID || DEFAULT_GOOGLE_CLIENT_ID
};

function enrichSettingsDefaults(out) {
  if (!out.qris_static_payload || !String(out.qris_static_payload).trim().startsWith('000201')) {
    out.qris_static_payload = process.env.QRIS_STATIC_PAYLOAD || DEFAULT_STATIC_QRIS;
  }
  if (!out.qris_nmid || out.qris_nmid === 'ID1026000143001') {
    out.qris_nmid = 'ID1026536282472';
  }
  if (!out.google_client_id || !String(out.google_client_id).includes('.apps.googleusercontent.com')) {
    out.google_client_id = process.env.GOOGLE_CLIENT_ID || DEFAULT_GOOGLE_CLIENT_ID;
  }
  return out;
}

const SEED_MENU = [
  { name: 'Kebab Mini', category: 'Kebab', price: 5000, description: 'Kebab ukuran mini, pas buat camilan.', image: '/assets/images/kebab-mini.jpg', is_available: 1 },
  { name: 'Kebab Large', category: 'Kebab', price: 10000, description: 'Kebab ukuran besar, lebih puas dan kenyang.', image: '/assets/images/kebab-large.jpg', is_available: 1 },
  { name: 'Kebab Black', category: 'Kebab', price: 12000, description: 'Kebab dengan kulit hitam, isian daging dan sayur.', image: '/assets/images/kebab-black.jpg', is_available: 1 },
  { name: 'Burger', category: 'Burger', price: 8000, description: 'Roti burger isi daging dan sayuran segar.', image: '/assets/images/burger.jpg', is_available: 1 }
];

const SEED_TOPPINGS = [
  { name: 'Keju', price: 2000, is_available: 1 },
  { name: 'Telor', price: 3000, is_available: 1 }
];

function getSeedOrders() {
  return [
    {
      order_no: 'KS-0142',
      customer_name: 'Rizky Pratama',
      customer_wa: '0812 3456 7890',
      notes: 'Saus tomat agak banyak ya kak',
      items: [
        { name: 'Kebab Mini', basePrice: 5000, price: 5000, qty: 2, variant: 'Sedang', image: '/assets/images/kebab-mini.jpg' },
        { name: 'Burger', basePrice: 8000, price: 8000, qty: 1, variant: 'Pedas', image: '/assets/images/burger.jpg' }
      ],
      subtotal: 18000,
      unique_code: 137,
      total_amount: 18137,
      payment_method: 'QRIS',
      proof_image: makeDemoReceiptSvg('KS-0142', 'Rp 18.137', '0812 3456 7890', '12:40 WIB'),
      status: 'Perlu konfirmasi',
      created_at: new Date(Date.now() - 8 * 60 * 1000).toISOString()
    },
    {
      order_no: 'KS-0141',
      customer_name: 'Nadia Putri',
      customer_wa: '0857 1122 3344',
      notes: 'Jangan pakai bawang bombay',
      items: [
        { name: 'Kebab Black', basePrice: 12000, price: 15000, qty: 1, variant: 'Pedas · + Telor Rp 3.000', image: '/assets/images/kebab-black.jpg' }
      ],
      subtotal: 15000,
      unique_code: 82,
      total_amount: 15082,
      payment_method: 'QRIS',
      proof_image: makeDemoReceiptSvg('KS-0141', 'Rp 15.082', '0857 1122 3344', '12:25 WIB'),
      status: 'Diproses',
      created_at: new Date(Date.now() - 22 * 60 * 1000).toISOString()
    },
    {
      order_no: 'KS-0140',
      customer_name: 'Dimas Saputra',
      customer_wa: '0821 9988 7766',
      notes: '',
      items: [
        { name: 'Kebab Large', basePrice: 10000, price: 10000, qty: 3, variant: 'Tidak pedas', image: '/assets/images/kebab-large.jpg' }
      ],
      subtotal: 30000,
      unique_code: 215,
      total_amount: 30215,
      payment_method: 'QRIS',
      proof_image: makeDemoReceiptSvg('KS-0140', 'Rp 30.215', '0821 9988 7766', '12:05 WIB'),
      status: 'Diproses',
      created_at: new Date(Date.now() - 40 * 60 * 1000).toISOString()
    },
    {
      order_no: 'KS-0139',
      customer_name: 'Ayu Lestari',
      customer_wa: '0813 4455 6677',
      notes: 'Kulit kebab dipanggang agak kering',
      items: [
        { name: 'Kebab Large', basePrice: 10000, price: 12000, qty: 1, variant: 'Sedang · + Keju Rp 2.000', image: '/assets/images/kebab-large.jpg' }
      ],
      subtotal: 12000,
      unique_code: 64,
      total_amount: 12064,
      payment_method: 'QRIS',
      proof_image: makeDemoReceiptSvg('KS-0139', 'Rp 12.064', '0813 4455 6677', '11:50 WIB'),
      status: 'Siap diambil',
      created_at: new Date(Date.now() - 55 * 60 * 1000).toISOString()
    },
    {
      order_no: 'KS-0138',
      customer_name: 'Fajar Ramadhan',
      customer_wa: '0878 2211 0099',
      notes: '',
      items: [
        { name: 'Burger', basePrice: 8000, price: 8000, qty: 2, variant: 'Pedas', image: '/assets/images/burger.jpg' }
      ],
      subtotal: 16000,
      unique_code: 98,
      total_amount: 16098,
      payment_method: 'QRIS',
      proof_image: null,
      status: 'Menunggu bayar',
      created_at: new Date(Date.now() - 18 * 60 * 1000).toISOString()
    }
  ];
}

function nextOrderNoFromList(orderNos, minBase = 142) {
  let maxNum = minBase;
  (orderNos || []).forEach(no => {
    const m = String(no).match(/KS-(\d+)/i);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxNum) maxNum = n;
    }
  });
  return 'KS-' + String(maxNum + 1).padStart(4, '0');
}

// ============================================================================
// STORAGE ADAPTER SELECTION:
// 1. Cloud Postgres (@neondatabase/serverless) if DATABASE_URL / POSTGRES_URL set
// 2. First-Party Vercel Cloud Blob (@vercel/blob) if BLOB_READ_WRITE_TOKEN set
// 3. Local SQLite (better-sqlite3) when running locally (non-Vercel)
// 4. Writable /tmp JSON store fallback
// ============================================================================

let adapter = null;
let initPromise = null;

function getPostgresUrl() {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
}

// ============================================================================
// ADAPTER 1: CLOUD POSTGRES (@neondatabase/serverless)
// ============================================================================
async function createPostgresAdapter(connStr) {
  const { neon } = require('@neondatabase/serverless');
  const sql = neon(connStr);

  await sql`
    CREATE TABLE IF NOT EXISTS ks_users (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      phone TEXT DEFAULT '',
      password TEXT NOT NULL,
      role TEXT DEFAULT 'customer',
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS ks_menu_items (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      price INTEGER NOT NULL,
      description TEXT DEFAULT '',
      image TEXT NOT NULL,
      is_available INTEGER DEFAULT 1,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS ks_toppings (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      price INTEGER NOT NULL,
      is_available INTEGER DEFAULT 1
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS ks_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS ks_orders (
      id SERIAL PRIMARY KEY,
      order_no TEXT UNIQUE NOT NULL,
      customer_name TEXT DEFAULT 'Pelanggan',
      customer_wa TEXT NOT NULL,
      notes TEXT DEFAULT '',
      items_json TEXT NOT NULL,
      subtotal INTEGER NOT NULL,
      unique_code INTEGER NOT NULL,
      total_amount INTEGER NOT NULL,
      payment_method TEXT DEFAULT 'QRIS',
      proof_image TEXT,
      status TEXT DEFAULT 'Menunggu bayar',
      user_id INTEGER,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `;

  const adminRows = await sql`SELECT id FROM ks_users WHERE LOWER(email) = 'admin@email.com' LIMIT 1`;
  if (adminRows.length === 0) {
    await sql`
      INSERT INTO ks_users (name, email, phone, password, role)
      VALUES ('Admin Kebab Simpang', 'admin@email.com', '081200000000', ${hashPassword('admin123')}, 'admin')
    `;
  }
  const custRows = await sql`SELECT id FROM ks_users WHERE LOWER(email) = 'budi@gmail.com' LIMIT 1`;
  if (custRows.length === 0) {
    await sql`
      INSERT INTO ks_users (name, email, phone, password, role)
      VALUES ('Budi Santoso', 'budi@gmail.com', '081234567890', ${hashPassword('budi123')}, 'customer')
    `;
  }

  const menuCount = await sql`SELECT COUNT(*)::int AS cnt FROM ks_menu_items`;
  if (menuCount[0].cnt === 0) {
    for (const m of SEED_MENU) {
      await sql`
        INSERT INTO ks_menu_items (name, category, price, description, image, is_available)
        VALUES (${m.name}, ${m.category}, ${m.price}, ${m.description}, ${m.image}, ${m.is_available})
      `;
    }
  }

  const topCount = await sql`SELECT COUNT(*)::int AS cnt FROM ks_toppings`;
  if (topCount[0].cnt === 0) {
    for (const t of SEED_TOPPINGS) {
      await sql`
        INSERT INTO ks_toppings (name, price, is_available)
        VALUES (${t.name}, ${t.price}, ${t.is_available})
      `;
    }
  }

  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
    await sql`
      INSERT INTO ks_settings (key, value)
      VALUES (${k}, ${v})
      ON CONFLICT (key) DO NOTHING
    `;
  }

  const ordCount = await sql`SELECT COUNT(*)::int AS cnt FROM ks_orders`;
  if (ordCount[0].cnt === 0) {
    for (const o of getSeedOrders().reverse()) {
      await sql`
        INSERT INTO ks_orders (
          order_no, customer_name, customer_wa, notes, items_json,
          subtotal, unique_code, total_amount, payment_method, proof_image, status, created_at
        ) VALUES (
          ${o.order_no}, ${o.customer_name}, ${o.customer_wa}, ${o.notes}, ${JSON.stringify(o.items)},
          ${o.subtotal}, ${o.unique_code}, ${o.total_amount}, ${o.payment_method}, ${o.proof_image}, ${o.status}, ${o.created_at}
        )
      `;
    }
  }

  return {
    type: 'postgres',
    async findUserByEmail(email) {
      const rows = await sql`SELECT * FROM ks_users WHERE LOWER(email) = LOWER(${email}) LIMIT 1`;
      return rows[0] || null;
    },
    async findUserById(id) {
      const rows = await sql`SELECT id, name, email, phone, role, created_at FROM ks_users WHERE id = ${id} LIMIT 1`;
      return rows[0] || null;
    },
    async createUser({ name, email, phone, password, role = 'customer' }) {
      const hashed = password.startsWith('scrypt:') || password === 'google-oauth' ? password : hashPassword(password);
      const rows = await sql`
        INSERT INTO ks_users (name, email, phone, password, role)
        VALUES (${name}, ${email.toLowerCase()}, ${phone || ''}, ${hashed}, ${role})
        RETURNING id, name, email, phone, role
      `;
      return rows[0];
    },
    async getMenu() {
      const rows = await sql`SELECT * FROM ks_menu_items ORDER BY id ASC`;
      return rows.map(r => ({ ...r, price: Number(r.price), is_available: Number(r.is_available), image: normalizeImgPath(r.image) }));
    },
    async createMenuItem({ name, category, price, description, image }) {
      const rows = await sql`
        INSERT INTO ks_menu_items (name, category, price, description, image, is_available)
        VALUES (${name}, ${category}, ${Number(price)}, ${description || ''}, ${normalizeImgPath(image)}, 1)
        RETURNING *
      `;
      return rows[0];
    },
    async updateMenuItem(id, { name, category, price, description, image }) {
      if (image) {
        await sql`
          UPDATE ks_menu_items
          SET name = ${name}, category = ${category}, price = ${Number(price)}, description = ${description || ''}, image = ${normalizeImgPath(image)}
          WHERE id = ${Number(id)}
        `;
      } else {
        await sql`
          UPDATE ks_menu_items
          SET name = ${name}, category = ${category}, price = ${Number(price)}, description = ${description || ''}
          WHERE id = ${Number(id)}
        `;
      }
      return true;
    },
    async toggleMenuItem(id) {
      const rows = await sql`SELECT is_available FROM ks_menu_items WHERE id = ${Number(id)}`;
      if (!rows[0]) return null;
      const next = Number(rows[0].is_available) === 1 ? 0 : 1;
      await sql`UPDATE ks_menu_items SET is_available = ${next} WHERE id = ${Number(id)}`;
      return next;
    },
    async deleteMenuItem(id) {
      await sql`DELETE FROM ks_menu_items WHERE id = ${Number(id)}`;
      return true;
    },
    async getToppings() {
      const rows = await sql`SELECT * FROM ks_toppings ORDER BY id ASC`;
      return rows.map(r => ({ ...r, price: Number(r.price), is_available: Number(r.is_available) }));
    },
    async createTopping({ name, price }) {
      const rows = await sql`
        INSERT INTO ks_toppings (name, price, is_available)
        VALUES (${name}, ${Number(price)}, 1)
        RETURNING *
      `;
      return rows[0];
    },
    async updateTopping(id, { name, price }) {
      await sql`UPDATE ks_toppings SET name = ${name}, price = ${Number(price)} WHERE id = ${Number(id)}`;
      return true;
    },
    async toggleTopping(id) {
      const rows = await sql`SELECT is_available FROM ks_toppings WHERE id = ${Number(id)}`;
      if (!rows[0]) return null;
      const next = Number(rows[0].is_available) === 1 ? 0 : 1;
      await sql`UPDATE ks_toppings SET is_available = ${next} WHERE id = ${Number(id)}`;
      return next;
    },
    async deleteTopping(id) {
      await sql`DELETE FROM ks_toppings WHERE id = ${Number(id)}`;
      return true;
    },
    async getSettings() {
      const rows = await sql`SELECT key, value FROM ks_settings`;
      const out = { ...DEFAULT_SETTINGS };
      rows.forEach(r => { out[r.key] = r.value; });
      return enrichSettingsDefaults(out);
    },
    async updateSettings(updates) {
      for (const [k, v] of Object.entries(updates)) {
        if (k in DEFAULT_SETTINGS) {
          await sql`
            INSERT INTO ks_settings (key, value)
            VALUES (${k}, ${String(v ?? '')})
            ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
          `;
        }
      }
      return this.getSettings();
    },
    async getAllOrderNumbers() {
      const rows = await sql`SELECT order_no FROM ks_orders`;
      return rows.map(r => r.order_no);
    },
    async createOrder(orderData) {
      for (let attempt = 0; attempt < 6; attempt++) {
        const orderNos = await this.getAllOrderNumbers();
        const orderNo = attempt === 0 && orderData.order_no
          ? orderData.order_no
          : nextOrderNoFromList(orderNos, 142 + attempt);
        try {
          const rows = await sql`
            INSERT INTO ks_orders (
              order_no, customer_name, customer_wa, notes, items_json,
              subtotal, unique_code, total_amount, payment_method, status, user_id
            ) VALUES (
              ${orderNo}, ${orderData.customer_name}, ${orderData.customer_wa},
              ${orderData.notes}, ${JSON.stringify(orderData.items)},
              ${orderData.subtotal}, ${orderData.unique_code}, ${orderData.total_amount},
              'QRIS', 'Menunggu bayar', ${orderData.user_id || null}
            )
            RETURNING *
          `;
          return formatOrderRow(rows[0]);
        } catch (err) {
          if (attempt === 5) throw err;
        }
      }
    },
    async getOrderByNo(orderNo) {
      const cleanNo = String(orderNo || '').replace(/^#/, '').trim().toUpperCase();
      const rows = await sql`SELECT * FROM ks_orders WHERE UPPER(order_no) = ${cleanNo} LIMIT 1`;
      return rows[0] ? formatOrderRow(rows[0]) : null;
    },
    async updateOrderProof(orderNo, proofImage) {
      const cleanNo = String(orderNo || '').replace(/^#/, '').trim().toUpperCase();
      const rows = await sql`
        UPDATE ks_orders
        SET proof_image = ${proofImage}, status = 'Perlu konfirmasi', updated_at = NOW()
        WHERE UPPER(order_no) = ${cleanNo}
        RETURNING *
      `;
      return rows[0] ? formatOrderRow(rows[0]) : null;
    },
    async updateOrderStatus(orderNo, status) {
      const cleanNo = String(orderNo || '').replace(/^#/, '').trim().toUpperCase();
      const rows = await sql`
        UPDATE ks_orders
        SET status = ${status}, updated_at = NOW()
        WHERE UPPER(order_no) = ${cleanNo}
        RETURNING *
      `;
      return rows[0] ? formatOrderRow(rows[0]) : null;
    },
    async listOrders({ status, search } = {}) {
      const rows = await sql`SELECT * FROM ks_orders ORDER BY id DESC`;
      return filterOrdersInMemory(rows.map(formatOrderRow), { status, search });
    },
    async listCustomerOrders({ wa, userId }) {
      const rows = await sql`SELECT * FROM ks_orders ORDER BY id DESC`;
      const formatted = rows.map(formatOrderRow);
      return formatted.filter(o => {
        if (userId && Number(o.user_id) === Number(userId)) return true;
        if (wa && matchesWaQuery(o.customer_wa, wa)) return true;
        return false;
      });
    }
  };
}

// ============================================================================
// ADAPTER 2: FIRST-PARTY VERCEL CLOUD BLOB (@vercel/blob)
// Globally persistent across all serverless instances, regions & deployments!
// Each order is stored atomically at `ks_v2/orders/KS-XXXX.json` with `useCache: false`
// for instant read-after-write consistency and zero cross-order write contention.
// ============================================================================
async function createVercelBlobAdapter() {
  const { put, get, list } = require('@vercel/blob');

  const PREFIX = 'ks_v2';
  const USERS_KEY = `${PREFIX}/users.json`;
  const MENU_KEY = `${PREFIX}/menu.json`;
  const TOPPINGS_KEY = `${PREFIX}/toppings.json`;
  const SETTINGS_KEY = `${PREFIX}/settings.json`;
  const ORDERS_PREFIX = `${PREFIX}/orders/`;

  // ETag-validated memory cache for fast listOrders() while staying 100% strongly consistent
  const orderEtagCache = new Map();

  const blobToken = process.env.BLOB_READ_WRITE_TOKEN;

  async function readJson(pathname) {
    try {
      const res = await get(pathname, { access: 'private', useCache: false, token: blobToken });
      if (!res || res.statusCode !== 200 || !res.stream) return null;
      const data = await new Response(res.stream).json();
      return { data, etag: res.blob ? res.blob.etag : '' };
    } catch (err) {
      if (err && (err.name === 'BlobNotFoundError' || String(err.message).includes('not found'))) {
        return null;
      }
      throw err;
    }
  }

  async function writeJson(pathname, value, allowOverwrite = true) {
    const res = await put(pathname, JSON.stringify(value), {
      access: 'private',
      addRandomSuffix: false,
      allowOverwrite,
      contentType: 'application/json',
      token: blobToken
    });
    return res;
  }

  async function listAllOrderBlobs() {
    const all = [];
    let cursor;
    do {
      const page = await list({ prefix: ORDERS_PREFIX, limit: 1000, cursor, token: blobToken });
      if (page && Array.isArray(page.blobs)) {
        all.push(...page.blobs);
      }
      cursor = page && page.hasMore ? page.cursor : undefined;
    } while (cursor);
    return all;
  }

  // Bootstrap / Seed initial store if not yet initialized
  const existingSettings = await readJson(SETTINGS_KEY);
  if (!existingSettings) {
    const seedUsers = [
      {
        id: 1,
        name: 'Admin Kebab Simpang',
        email: 'admin@email.com',
        phone: '081200000000',
        password: hashPassword('admin123'),
        role: 'admin',
        created_at: new Date().toISOString()
      },
      {
        id: 2,
        name: 'Budi Santoso',
        email: 'budi@gmail.com',
        phone: '081234567890',
        password: hashPassword('budi123'),
        role: 'customer',
        created_at: new Date().toISOString()
      }
    ];
    const seedMenu = SEED_MENU.map((m, i) => ({ id: i + 1, ...m }));
    const seedToppings = SEED_TOPPINGS.map((t, i) => ({ id: i + 1, ...t }));

    await Promise.all([
      writeJson(USERS_KEY, seedUsers, true),
      writeJson(MENU_KEY, seedMenu, true),
      writeJson(TOPPINGS_KEY, seedToppings, true),
      writeJson(SETTINGS_KEY, { ...DEFAULT_SETTINGS }, true)
    ]);

    const seedOrders = getSeedOrders().reverse();
    await Promise.all(seedOrders.map((o, i) => {
      const row = {
        id: i + 1,
        ...o,
        items_json: JSON.stringify(o.items),
        updated_at: o.created_at
      };
      return writeJson(`${ORDERS_PREFIX}${o.order_no.toUpperCase()}.json`, row, true);
    }));
  }

  async function getUsersList() {
    const r = await readJson(USERS_KEY);
    return (r && Array.isArray(r.data)) ? r.data : [];
  }

  async function getMenuList() {
    const r = await readJson(MENU_KEY);
    return (r && Array.isArray(r.data)) ? r.data : [];
  }

  async function getToppingsList() {
    const r = await readJson(TOPPINGS_KEY);
    return (r && Array.isArray(r.data)) ? r.data : [];
  }

  async function fetchAllOrdersSorted() {
    const blobs = await listAllOrderBlobs();
    const concurrency = 15;
    const rows = [];

    for (let i = 0; i < blobs.length; i += concurrency) {
      const chunk = blobs.slice(i, i + concurrency);
      const loaded = await Promise.all(chunk.map(async (b) => {
        const cached = orderEtagCache.get(b.pathname);
        if (cached && cached.etag && cached.etag === b.etag) {
          return cached.row;
        }
        const res = await readJson(b.pathname);
        if (res && res.data) {
          orderEtagCache.set(b.pathname, { etag: res.etag || b.etag, row: res.data });
          return res.data;
        }
        return null;
      }));
      loaded.forEach(r => { if (r) rows.push(r); });
    }

    rows.sort((a, b) => {
      const numA = parseInt(String(a.order_no || '').replace(/\D/g, ''), 10) || 0;
      const numB = parseInt(String(b.order_no || '').replace(/\D/g, ''), 10) || 0;
      if (numB !== numA) return numB - numA;
      return String(b.created_at || '').localeCompare(String(a.created_at || ''));
    });

    return rows.map(formatOrderRow);
  }

  return {
    type: 'vercel-blob',
    async findUserByEmail(email) {
      const users = await getUsersList();
      return users.find(u => String(u.email).toLowerCase() === String(email).toLowerCase()) || null;
    },
    async findUserById(id) {
      const users = await getUsersList();
      const u = users.find(x => Number(x.id) === Number(id));
      if (!u) return null;
      const { password: _, ...safe } = u;
      return safe;
    },
    async createUser({ name, email, phone, password, role = 'customer' }) {
      const users = await getUsersList();
      const id = users.reduce((m, x) => Math.max(m, Number(x.id) || 0), 0) + 1;
      const hashed = password.startsWith('scrypt:') || password === 'google-oauth' ? password : hashPassword(password);
      const user = {
        id,
        name,
        email: email.toLowerCase(),
        phone: phone || '',
        password: hashed,
        role,
        created_at: new Date().toISOString()
      };
      users.push(user);
      await writeJson(USERS_KEY, users, true);
      const { password: _, ...safe } = user;
      return safe;
    },
    async getMenu() {
      const menu = await getMenuList();
      return menu.map(m => ({ ...m, price: Number(m.price), is_available: Number(m.is_available), image: normalizeImgPath(m.image) }));
    },
    async createMenuItem({ name, category, price, description, image }) {
      const menu = await getMenuList();
      const id = menu.reduce((m, x) => Math.max(m, Number(x.id) || 0), 0) + 1;
      const item = {
        id,
        name,
        category,
        price: Number(price),
        description: description || '',
        image: normalizeImgPath(image),
        is_available: 1
      };
      menu.push(item);
      await writeJson(MENU_KEY, menu, true);
      return item;
    },
    async updateMenuItem(id, { name, category, price, description, image }) {
      const menu = await getMenuList();
      const idx = menu.findIndex(x => Number(x.id) === Number(id));
      if (idx >= 0) {
        menu[idx] = {
          ...menu[idx],
          name,
          category,
          price: Number(price),
          description: description || '',
          image: image ? normalizeImgPath(image) : menu[idx].image
        };
        await writeJson(MENU_KEY, menu, true);
      }
      return true;
    },
    async toggleMenuItem(id) {
      const menu = await getMenuList();
      const item = menu.find(x => Number(x.id) === Number(id));
      if (!item) return null;
      item.is_available = Number(item.is_available) === 1 ? 0 : 1;
      await writeJson(MENU_KEY, menu, true);
      return item.is_available;
    },
    async deleteMenuItem(id) {
      const menu = await getMenuList();
      const next = menu.filter(x => Number(x.id) !== Number(id));
      await writeJson(MENU_KEY, next, true);
      return true;
    },
    async getToppings() {
      const listTop = await getToppingsList();
      return listTop.map(t => ({ ...t, price: Number(t.price), is_available: Number(t.is_available) }));
    },
    async createTopping({ name, price }) {
      const toppings = await getToppingsList();
      const id = toppings.reduce((m, x) => Math.max(m, Number(x.id) || 0), 0) + 1;
      const t = { id, name, price: Number(price), is_available: 1 };
      toppings.push(t);
      await writeJson(TOPPINGS_KEY, toppings, true);
      return t;
    },
    async updateTopping(id, { name, price }) {
      const toppings = await getToppingsList();
      const t = toppings.find(x => Number(x.id) === Number(id));
      if (t) {
        t.name = name;
        t.price = Number(price);
        await writeJson(TOPPINGS_KEY, toppings, true);
      }
      return true;
    },
    async toggleTopping(id) {
      const toppings = await getToppingsList();
      const t = toppings.find(x => Number(x.id) === Number(id));
      if (!t) return null;
      t.is_available = Number(t.is_available) === 1 ? 0 : 1;
      await writeJson(TOPPINGS_KEY, toppings, true);
      return t.is_available;
    },
    async deleteTopping(id) {
      const toppings = await getToppingsList();
      const next = toppings.filter(x => Number(x.id) !== Number(id));
      await writeJson(TOPPINGS_KEY, next, true);
      return true;
    },
    async getSettings() {
      const r = await readJson(SETTINGS_KEY);
      const out = { ...DEFAULT_SETTINGS, ...((r && r.data) || {}) };
      return enrichSettingsDefaults(out);
    },
    async updateSettings(updates) {
      const current = await this.getSettings();
      const next = { ...current };
      for (const [k, v] of Object.entries(updates)) {
        if (k in DEFAULT_SETTINGS) next[k] = String(v ?? '');
      }
      await writeJson(SETTINGS_KEY, next, true);
      return next;
    },
    async getAllOrderNumbers() {
      const blobs = await listAllOrderBlobs();
      return blobs.map(b => path.basename(b.pathname, '.json'));
    },
    async createOrder(orderData) {
      for (let attempt = 0; attempt < 8; attempt++) {
        const orderNos = await this.getAllOrderNumbers();
        const orderNo = (attempt === 0 && orderData.order_no)
          ? orderData.order_no.toUpperCase()
          : nextOrderNoFromList(orderNos, 142 + attempt);

        const numId = parseInt(orderNo.replace(/\D/g, ''), 10) || Date.now();
        const now = new Date().toISOString();
        const row = {
          id: numId,
          order_no: orderNo,
          customer_name: orderData.customer_name,
          customer_wa: orderData.customer_wa,
          notes: orderData.notes,
          items_json: JSON.stringify(orderData.items),
          subtotal: orderData.subtotal,
          unique_code: orderData.unique_code,
          total_amount: orderData.total_amount,
          payment_method: 'QRIS',
          proof_image: null,
          status: 'Menunggu bayar',
          user_id: orderData.user_id || null,
          created_at: now,
          updated_at: now
        };

        const blobKey = `${ORDERS_PREFIX}${orderNo}.json`;
        try {
          // allowOverwrite: false guarantees atomic creation — never overwrites a concurrent order!
          const saved = await writeJson(blobKey, row, false);
          orderEtagCache.set(blobKey, { etag: saved.etag, row });
          return formatOrderRow(row);
        } catch (err) {
          if (attempt === 7) throw err;
        }
      }
    },
    async getOrderByNo(orderNo) {
      const cleanNo = String(orderNo || '').replace(/^#/, '').trim().toUpperCase();
      if (!cleanNo) return null;
      const blobKey = `${ORDERS_PREFIX}${cleanNo}.json`;
      const res = await readJson(blobKey);
      if (!res || !res.data) return null;
      orderEtagCache.set(blobKey, { etag: res.etag, row: res.data });
      return formatOrderRow(res.data);
    },
    async updateOrderProof(orderNo, proofImage) {
      const cleanNo = String(orderNo || '').replace(/^#/, '').trim().toUpperCase();
      const blobKey = `${ORDERS_PREFIX}${cleanNo}.json`;
      const res = await readJson(blobKey);
      if (!res || !res.data) return null;
      const updated = {
        ...res.data,
        proof_image: proofImage,
        status: 'Perlu konfirmasi',
        updated_at: new Date().toISOString()
      };
      const saved = await writeJson(blobKey, updated, true);
      orderEtagCache.set(blobKey, { etag: saved.etag, row: updated });
      return formatOrderRow(updated);
    },
    async updateOrderStatus(orderNo, status) {
      const cleanNo = String(orderNo || '').replace(/^#/, '').trim().toUpperCase();
      const blobKey = `${ORDERS_PREFIX}${cleanNo}.json`;
      const res = await readJson(blobKey);
      if (!res || !res.data) return null;
      const updated = {
        ...res.data,
        status,
        updated_at: new Date().toISOString()
      };
      const saved = await writeJson(blobKey, updated, true);
      orderEtagCache.set(blobKey, { etag: saved.etag, row: updated });
      return formatOrderRow(updated);
    },
    async listOrders({ status, search } = {}) {
      const orders = await fetchAllOrdersSorted();
      return filterOrdersInMemory(orders, { status, search });
    },
    async listCustomerOrders({ wa, userId }) {
      const orders = await fetchAllOrdersSorted();
      return orders.filter(o => {
        if (userId && Number(o.user_id) === Number(userId)) return true;
        if (wa && matchesWaQuery(o.customer_wa, wa)) return true;
        return false;
      });
    }
  };
}

// ============================================================================
// ADAPTER 3: LOCAL SQLITE (better-sqlite3)
// ============================================================================
function createSqliteAdapter() {
  const Database = require('better-sqlite3');
  const dbPath = path.join(__dirname, 'database.sqlite');
  const sqlite = new Database(dbPath);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE,
      phone TEXT,
      password TEXT NOT NULL,
      role TEXT DEFAULT 'customer',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS menu_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      price INTEGER NOT NULL,
      description TEXT,
      image TEXT NOT NULL,
      is_available INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS toppings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      price INTEGER NOT NULL,
      is_available INTEGER DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_no TEXT UNIQUE NOT NULL,
      customer_name TEXT,
      customer_wa TEXT NOT NULL,
      notes TEXT,
      items_json TEXT NOT NULL,
      subtotal INTEGER NOT NULL,
      unique_code INTEGER NOT NULL,
      total_amount INTEGER NOT NULL,
      payment_method TEXT DEFAULT 'QRIS',
      proof_image TEXT,
      status TEXT DEFAULT 'Menunggu bayar',
      user_id INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users (id)
    );
  `);

  if (!sqlite.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get('admin@email.com')) {
    sqlite.prepare('INSERT INTO users (name, email, phone, password, role) VALUES (?, ?, ?, ?, ?)').run(
      'Admin Kebab Simpang', 'admin@email.com', '081200000000', hashPassword('admin123'), 'admin'
    );
  }
  if (!sqlite.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get('budi@gmail.com')) {
    sqlite.prepare('INSERT INTO users (name, email, phone, password, role) VALUES (?, ?, ?, ?, ?)').run(
      'Budi Santoso', 'budi@gmail.com', '081234567890', hashPassword('budi123'), 'customer'
    );
  }

  if (sqlite.prepare('SELECT COUNT(*) AS cnt FROM menu_items').get().cnt === 0) {
    const ins = sqlite.prepare('INSERT INTO menu_items (name, category, price, description, image, is_available) VALUES (?, ?, ?, ?, ?, ?)');
    SEED_MENU.forEach(m => ins.run(m.name, m.category, m.price, m.description, m.image, m.is_available));
  } else {
    const allMenu = sqlite.prepare('SELECT id, image FROM menu_items').all();
    const updImg = sqlite.prepare('UPDATE menu_items SET image = ? WHERE id = ?');
    allMenu.forEach(m => {
      const fixed = normalizeImgPath(m.image);
      if (fixed !== m.image) updImg.run(fixed, m.id);
    });
  }

  if (sqlite.prepare('SELECT COUNT(*) AS cnt FROM toppings').get().cnt === 0) {
    const ins = sqlite.prepare('INSERT INTO toppings (name, price, is_available) VALUES (?, ?, ?)');
    SEED_TOPPINGS.forEach(t => ins.run(t.name, t.price, t.is_available));
  }

  const insSetting = sqlite.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
    insSetting.run(k, v);
  }

  if (sqlite.prepare('SELECT COUNT(*) AS cnt FROM orders').get().cnt === 0) {
    const insOrder = sqlite.prepare(`
      INSERT INTO orders (order_no, customer_name, customer_wa, notes, items_json, subtotal, unique_code, total_amount, payment_method, proof_image, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    getSeedOrders().reverse().forEach(o => {
      insOrder.run(
        o.order_no, o.customer_name, o.customer_wa, o.notes, JSON.stringify(o.items),
        o.subtotal, o.unique_code, o.total_amount, o.payment_method, o.proof_image, o.status, o.created_at
      );
    });
  }

  return {
    type: 'sqlite',
    async findUserByEmail(email) {
      return sqlite.prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)').get(email) || null;
    },
    async findUserById(id) {
      return sqlite.prepare('SELECT id, name, email, phone, role, created_at FROM users WHERE id = ?').get(id) || null;
    },
    async createUser({ name, email, phone, password, role = 'customer' }) {
      const hashed = password.startsWith('scrypt:') || password === 'google-oauth' ? password : hashPassword(password);
      const res = sqlite.prepare('INSERT INTO users (name, email, phone, password, role) VALUES (?, ?, ?, ?, ?)').run(
        name, email.toLowerCase(), phone || '', hashed, role
      );
      return { id: Number(res.lastInsertRowid), name, email: email.toLowerCase(), phone: phone || '', role };
    },
    async getMenu() {
      return sqlite.prepare('SELECT * FROM menu_items ORDER BY id ASC').all().map(r => ({
        ...r,
        image: normalizeImgPath(r.image)
      }));
    },
    async createMenuItem({ name, category, price, description, image }) {
      const img = normalizeImgPath(image);
      const res = sqlite.prepare(
        'INSERT INTO menu_items (name, category, price, description, image, is_available) VALUES (?, ?, ?, ?, ?, 1)'
      ).run(name, category, Number(price), description || '', img);
      return sqlite.prepare('SELECT * FROM menu_items WHERE id = ?').get(res.lastInsertRowid);
    },
    async updateMenuItem(id, { name, category, price, description, image }) {
      if (image) {
        sqlite.prepare('UPDATE menu_items SET name = ?, category = ?, price = ?, description = ?, image = ? WHERE id = ?')
          .run(name, category, Number(price), description || '', normalizeImgPath(image), Number(id));
      } else {
        sqlite.prepare('UPDATE menu_items SET name = ?, category = ?, price = ?, description = ? WHERE id = ?')
          .run(name, category, Number(price), description || '', Number(id));
      }
      return true;
    },
    async toggleMenuItem(id) {
      const row = sqlite.prepare('SELECT is_available FROM menu_items WHERE id = ?').get(Number(id));
      if (!row) return null;
      const next = row.is_available === 1 ? 0 : 1;
      sqlite.prepare('UPDATE menu_items SET is_available = ? WHERE id = ?').run(next, Number(id));
      return next;
    },
    async deleteMenuItem(id) {
      sqlite.prepare('DELETE FROM menu_items WHERE id = ?').run(Number(id));
      return true;
    },
    async getToppings() {
      return sqlite.prepare('SELECT * FROM toppings ORDER BY id ASC').all();
    },
    async createTopping({ name, price }) {
      const res = sqlite.prepare('INSERT INTO toppings (name, price, is_available) VALUES (?, ?, 1)').run(name, Number(price));
      return sqlite.prepare('SELECT * FROM toppings WHERE id = ?').get(res.lastInsertRowid);
    },
    async updateTopping(id, { name, price }) {
      sqlite.prepare('UPDATE toppings SET name = ?, price = ? WHERE id = ?').run(name, Number(price), Number(id));
      return true;
    },
    async toggleTopping(id) {
      const row = sqlite.prepare('SELECT is_available FROM toppings WHERE id = ?').get(Number(id));
      if (!row) return null;
      const next = row.is_available === 1 ? 0 : 1;
      sqlite.prepare('UPDATE toppings SET is_available = ? WHERE id = ?').run(next, Number(id));
      return next;
    },
    async deleteTopping(id) {
      sqlite.prepare('DELETE FROM toppings WHERE id = ?').run(Number(id));
      return true;
    },
    async getSettings() {
      const rows = sqlite.prepare('SELECT key, value FROM settings').all();
      const out = { ...DEFAULT_SETTINGS };
      rows.forEach(r => { out[r.key] = r.value; });
      return enrichSettingsDefaults(out);
    },
    async updateSettings(updates) {
      const stmt = sqlite.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
      for (const [k, v] of Object.entries(updates)) {
        if (k in DEFAULT_SETTINGS) stmt.run(k, String(v ?? ''));
      }
      return this.getSettings();
    },
    async getAllOrderNumbers() {
      return sqlite.prepare('SELECT order_no FROM orders').all().map(r => r.order_no);
    },
    async createOrder(orderData) {
      const orderNos = await this.getAllOrderNumbers();
      const orderNo = orderData.order_no || nextOrderNoFromList(orderNos, 142);
      const res = sqlite.prepare(`
        INSERT INTO orders (
          order_no, customer_name, customer_wa, notes, items_json,
          subtotal, unique_code, total_amount, payment_method, status, user_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'QRIS', 'Menunggu bayar', ?)
      `).run(
        orderNo, orderData.customer_name, orderData.customer_wa,
        orderData.notes, JSON.stringify(orderData.items),
        orderData.subtotal, orderData.unique_code, orderData.total_amount,
        orderData.user_id || null
      );
      return formatOrderRow(sqlite.prepare('SELECT * FROM orders WHERE id = ?').get(res.lastInsertRowid));
    },
    async getOrderByNo(orderNo) {
      const cleanNo = String(orderNo || '').replace(/^#/, '').trim().toUpperCase();
      const row = sqlite.prepare('SELECT * FROM orders WHERE UPPER(order_no) = ?').get(cleanNo);
      return row ? formatOrderRow(row) : null;
    },
    async updateOrderProof(orderNo, proofImage) {
      const cleanNo = String(orderNo || '').replace(/^#/, '').trim().toUpperCase();
      sqlite.prepare(`
        UPDATE orders
        SET proof_image = ?, status = 'Perlu konfirmasi', updated_at = CURRENT_TIMESTAMP
        WHERE UPPER(order_no) = ?
      `).run(proofImage, cleanNo);
      const row = sqlite.prepare('SELECT * FROM orders WHERE UPPER(order_no) = ?').get(cleanNo);
      return row ? formatOrderRow(row) : null;
    },
    async updateOrderStatus(orderNo, status) {
      const cleanNo = String(orderNo || '').replace(/^#/, '').trim().toUpperCase();
      sqlite.prepare('UPDATE orders SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE UPPER(order_no) = ?').run(status, cleanNo);
      const row = sqlite.prepare('SELECT * FROM orders WHERE UPPER(order_no) = ?').get(cleanNo);
      return row ? formatOrderRow(row) : null;
    },
    async listOrders({ status, search } = {}) {
      const rows = sqlite.prepare('SELECT * FROM orders ORDER BY id DESC').all();
      return filterOrdersInMemory(rows.map(formatOrderRow), { status, search });
    },
    async listCustomerOrders({ wa, userId }) {
      const rows = sqlite.prepare('SELECT * FROM orders ORDER BY id DESC').all().map(formatOrderRow);
      return rows.filter(o => {
        if (userId && Number(o.user_id) === Number(userId)) return true;
        if (wa && matchesWaQuery(o.customer_wa, wa)) return true;
        return false;
      });
    }
  };
}

// ============================================================================
// ADAPTER 4: WRITABLE /TMP JSON FALLBACK
// ============================================================================
function createTmpJsonAdapter() {
  const filePath = path.join(os.tmpdir(), 'kebab_simpang_store.json');
  function load() {
    if (fs.existsSync(filePath)) {
      try { return JSON.parse(fs.readFileSync(filePath, 'utf8')); } catch (_) {}
    }
    const initial = {
      users: [
        { id: 1, name: 'Admin Kebab Simpang', email: 'admin@email.com', phone: '081200000000', password: hashPassword('admin123'), role: 'admin', created_at: new Date().toISOString() },
        { id: 2, name: 'Budi Santoso', email: 'budi@gmail.com', phone: '081234567890', password: hashPassword('budi123'), role: 'customer', created_at: new Date().toISOString() }
      ],
      menu_items: SEED_MENU.map((m, idx) => ({ id: idx + 1, ...m })),
      toppings: SEED_TOPPINGS.map((t, idx) => ({ id: idx + 1, ...t })),
      settings: { ...DEFAULT_SETTINGS },
      orders: getSeedOrders().reverse().map((o, idx) => ({
        id: idx + 1,
        ...o,
        items_json: JSON.stringify(o.items),
        updated_at: o.created_at
      }))
    };
    fs.writeFileSync(filePath, JSON.stringify(initial));
    return initial;
  }
  function save(state) {
    fs.writeFileSync(filePath, JSON.stringify(state));
  }

  return {
    type: 'tmp-json',
    async findUserByEmail(email) {
      const s = load();
      return s.users.find(u => u.email.toLowerCase() === email.toLowerCase()) || null;
    },
    async findUserById(id) {
      const s = load();
      const u = s.users.find(x => x.id === Number(id));
      if (!u) return null;
      const { password: _, ...safe } = u;
      return safe;
    },
    async createUser({ name, email, phone, password, role = 'customer' }) {
      const s = load();
      const id = (s.users.reduce((m, x) => Math.max(m, x.id), 0)) + 1;
      const hashed = password.startsWith('scrypt:') || password === 'google-oauth' ? password : hashPassword(password);
      const user = { id, name, email: email.toLowerCase(), phone: phone || '', password: hashed, role, created_at: new Date().toISOString() };
      s.users.push(user);
      save(s);
      const { password: _, ...safe } = user;
      return safe;
    },
    async getMenu() {
      return load().menu_items.map(m => ({ ...m, image: normalizeImgPath(m.image) }));
    },
    async createMenuItem({ name, category, price, description, image }) {
      const s = load();
      const id = (s.menu_items.reduce((m, x) => Math.max(m, x.id), 0)) + 1;
      const item = { id, name, category, price: Number(price), description: description || '', image: normalizeImgPath(image), is_available: 1 };
      s.menu_items.push(item);
      save(s);
      return item;
    },
    async updateMenuItem(id, { name, category, price, description, image }) {
      const s = load();
      const idx = s.menu_items.findIndex(x => x.id === Number(id));
      if (idx >= 0) {
        s.menu_items[idx] = {
          ...s.menu_items[idx],
          name, category, price: Number(price), description: description || '',
          image: image ? normalizeImgPath(image) : s.menu_items[idx].image
        };
        save(s);
      }
      return true;
    },
    async toggleMenuItem(id) {
      const s = load();
      const item = s.menu_items.find(x => x.id === Number(id));
      if (!item) return null;
      item.is_available = item.is_available === 1 ? 0 : 1;
      save(s);
      return item.is_available;
    },
    async deleteMenuItem(id) {
      const s = load();
      s.menu_items = s.menu_items.filter(x => x.id !== Number(id));
      save(s);
      return true;
    },
    async getToppings() {
      return load().toppings;
    },
    async createTopping({ name, price }) {
      const s = load();
      const id = (s.toppings.reduce((m, x) => Math.max(m, x.id), 0)) + 1;
      const t = { id, name, price: Number(price), is_available: 1 };
      s.toppings.push(t);
      save(s);
      return t;
    },
    async updateTopping(id, { name, price }) {
      const s = load();
      const t = s.toppings.find(x => x.id === Number(id));
      if (t) { t.name = name; t.price = Number(price); save(s); }
      return true;
    },
    async toggleTopping(id) {
      const s = load();
      const t = s.toppings.find(x => x.id === Number(id));
      if (!t) return null;
      t.is_available = t.is_available === 1 ? 0 : 1;
      save(s);
      return t.is_available;
    },
    async deleteTopping(id) {
      const s = load();
      s.toppings = s.toppings.filter(x => x.id !== Number(id));
      save(s);
      return true;
    },
    async getSettings() {
      const s = load();
      const out = { ...DEFAULT_SETTINGS, ...(s.settings || {}) };
      return enrichSettingsDefaults(out);
    },
    async updateSettings(updates) {
      const s = load();
      s.settings = { ...DEFAULT_SETTINGS, ...(s.settings || {}) };
      for (const [k, v] of Object.entries(updates)) {
        if (k in DEFAULT_SETTINGS) s.settings[k] = String(v ?? '');
      }
      save(s);
      return s.settings;
    },
    async getAllOrderNumbers() {
      return load().orders.map(o => o.order_no);
    },
    async createOrder(orderData) {
      const s = load();
      const id = (s.orders.reduce((m, x) => Math.max(m, x.id), 0)) + 1;
      const orderNo = orderData.order_no || nextOrderNoFromList(s.orders.map(o => o.order_no), 142);
      const now = new Date().toISOString();
      const row = {
        id,
        order_no: orderNo,
        customer_name: orderData.customer_name,
        customer_wa: orderData.customer_wa,
        notes: orderData.notes,
        items_json: JSON.stringify(orderData.items),
        subtotal: orderData.subtotal,
        unique_code: orderData.unique_code,
        total_amount: orderData.total_amount,
        payment_method: 'QRIS',
        proof_image: null,
        status: 'Menunggu bayar',
        user_id: orderData.user_id || null,
        created_at: now,
        updated_at: now
      };
      s.orders.push(row);
      save(s);
      return formatOrderRow(row);
    },
    async getOrderByNo(orderNo) {
      const cleanNo = String(orderNo || '').replace(/^#/, '').trim().toUpperCase();
      const row = load().orders.find(o => o.order_no.toUpperCase() === cleanNo);
      return row ? formatOrderRow(row) : null;
    },
    async updateOrderProof(orderNo, proofImage) {
      const s = load();
      const cleanNo = String(orderNo || '').replace(/^#/, '').trim().toUpperCase();
      const row = s.orders.find(o => o.order_no.toUpperCase() === cleanNo);
      if (!row) return null;
      row.proof_image = proofImage;
      row.status = 'Perlu konfirmasi';
      row.updated_at = new Date().toISOString();
      save(s);
      return formatOrderRow(row);
    },
    async updateOrderStatus(orderNo, status) {
      const s = load();
      const cleanNo = String(orderNo || '').replace(/^#/, '').trim().toUpperCase();
      const row = s.orders.find(o => o.order_no.toUpperCase() === cleanNo);
      if (!row) return null;
      row.status = status;
      row.updated_at = new Date().toISOString();
      save(s);
      return formatOrderRow(row);
    },
    async listOrders({ status, search } = {}) {
      const rows = [...load().orders].sort((a, b) => b.id - a.id).map(formatOrderRow);
      return filterOrdersInMemory(rows, { status, search });
    },
    async listCustomerOrders({ wa, userId }) {
      const rows = [...load().orders].sort((a, b) => b.id - a.id).map(formatOrderRow);
      return rows.filter(o => {
        if (userId && Number(o.user_id) === Number(userId)) return true;
        if (wa && matchesWaQuery(o.customer_wa, wa)) return true;
        return false;
      });
    }
  };
}

function formatOrderRow(row) {
  let items = [];
  try {
    items = typeof row.items_json === 'string' ? JSON.parse(row.items_json) : (row.items || []);
  } catch (_) {
    items = [];
  }
  items = items.map(it => ({ ...it, image: normalizeImgPath(it.image) }));
  return {
    id: Number(row.id),
    order_no: row.order_no,
    customer_name: row.customer_name || 'Pelanggan',
    customer_wa: row.customer_wa,
    notes: row.notes || '',
    items,
    subtotal: Number(row.subtotal),
    unique_code: Number(row.unique_code),
    total_amount: Number(row.total_amount),
    payment_method: row.payment_method || 'QRIS',
    proof_image: row.proof_image ? normalizeImgPath(row.proof_image) : null,
    status: row.status,
    user_id: row.user_id ? Number(row.user_id) : null,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

function filterOrdersInMemory(orders, { status, search } = {}) {
  let out = orders;
  if (status && status !== 'Semua') {
    out = out.filter(o => o.status === status);
  }
  if (search && search.trim()) {
    const q = search.trim().toLowerCase();
    out = out.filter(o =>
      o.order_no.toLowerCase().includes(q) ||
      (o.customer_wa || '').toLowerCase().includes(q) ||
      matchesWaQuery(o.customer_wa, q) ||
      (o.customer_name || '').toLowerCase().includes(q) ||
      (o.notes || '').toLowerCase().includes(q)
    );
  }
  return out;
}

async function getDb() {
  if (adapter) return adapter;
  if (!initPromise) {
    initPromise = (async () => {
      try {
        const pgUrl = getPostgresUrl();
        if (pgUrl) {
          console.log('[DB] Using Cloud Postgres (Neon/Vercel)');
          adapter = await createPostgresAdapter(pgUrl);
          return adapter;
        }
        if (process.env.BLOB_READ_WRITE_TOKEN) {
          console.log('[DB] Using Persistent Vercel Cloud Blob Store');
          adapter = await createVercelBlobAdapter();
          return adapter;
        }
        if (!process.env.VERCEL) {
          try {
            adapter = createSqliteAdapter();
            console.log('[DB] Using Local SQLite (database.sqlite)');
            return adapter;
          } catch (err) {
            console.warn('[DB] SQLite unavailable, falling back to JSON store:', err.message);
          }
        }
        console.log('[DB] Using Serverless /tmp JSON Store');
        adapter = createTmpJsonAdapter();
        return adapter;
      } catch (err) {
        initPromise = null;
        throw err;
      }
    })();
  }
  return initPromise;
}

module.exports = {
  getDb,
  hashPassword,
  verifyPassword,
  normalizeImgPath,
  normalizeWaDigits
};
