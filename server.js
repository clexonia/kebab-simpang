const express = require('express');
const cors = require('cors');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const { getDb, verifyPassword } = require('./db');
const { generateDynamicQris } = require('./qris');

const app = express();
const PORT = process.env.PORT || 3000;
const AUTH_SECRET = process.env.AUTH_SECRET || 'kebab-simpang-hmac-secret-2026';

// Middleware
app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));

// Allow Google OAuth 2.0 popup windows to postMessage back cleanly on mobile & desktop browsers
app.use((_req, res, next) => {
  res.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  next();
});

// Prevent any browser/CDN caching of live API responses
app.use('/api', (_req, res, next) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');
  next();
});

// Memory storage for serverless compatibility (no EROFS read-only filesystem crashes on Vercel)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: function (_req, file, cb) {
    if (!file.mimetype.startsWith('image/')) {
      return cb(new Error('Hanya file gambar (JPG, PNG, WEBP) yang diperbolehkan!'));
    }
    cb(null, true);
  }
});

// ==========================================
// TOKEN SIGNING & AUTH MIDDLEWARE
// ==========================================
function signToken(user) {
  const payload = Buffer.from(JSON.stringify({
    id: user.id,
    email: user.email,
    name: user.name,
    phone: user.phone || '',
    role: user.role,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000 // 7 days
  })).toString('base64url');
  const sig = crypto.createHmac('sha256', AUTH_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function parseToken(req) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', AUTH_SECRET).update(payload).digest('base64url');
  if (sig !== expected) return null;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (decoded.exp && decoded.exp < Date.now()) return null;
    return decoded;
  } catch (_) {
    return null;
  }
}

function requireAdmin(req, res, next) {
  const user = parseToken(req);
  if (!user || user.role !== 'admin') {
    return res.status(401).json({ success: false, message: 'Akses ditolak. Silakan login sebagai Admin terlebih dahulu.' });
  }
  req.user = user;
  next();
}

// ==========================================
// PUBLIC HEALTH, CONFIG & AUTH APIs
// ==========================================

app.get('/api/health', async (_req, res) => {
  try {
    const db = await getDb();
    res.json({ success: true, storage: db.type, timestamp: new Date().toISOString() });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.get('/api/config', async (_req, res) => {
  try {
    const db = await getDb();
    const settings = await db.getSettings();
    res.json({ success: true, settings });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.get('/api/auth/me', async (req, res) => {
  try {
    const tokenUser = parseToken(req);
    if (!tokenUser) {
      return res.status(401).json({ success: false, message: 'Belum login' });
    }
    const db = await getDb();
    const fresh = await db.findUserById(tokenUser.id);
    res.json({ success: true, user: fresh || tokenUser });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email dan kata sandi wajib diisi.' });
    }

    const db = await getDb();
    const user = await db.findUserByEmail(email.trim());
    if (!user || !verifyPassword(password, user.password)) {
      return res.status(401).json({ success: false, message: 'Email atau kata sandi tidak sesuai.' });
    }

    const safeUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone || '',
      role: user.role
    };
    res.json({ success: true, user: safeUser, token: signToken(safeUser) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, phone, password } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ success: false, message: 'Nama lengkap, email, dan kata sandi wajib diisi.' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ success: false, message: 'Kata sandi minimal 6 karakter.' });
    }

    const db = await getDb();
    const existing = await db.findUserByEmail(email.trim());
    if (existing) {
      return res.status(400).json({ success: false, message: 'Email sudah terdaftar. Silakan masuk menggunakan akun tersebut.' });
    }

    const created = await db.createUser({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      phone: (phone || '').trim(),
      password,
      role: 'customer'
    });

    res.json({ success: true, user: created, token: signToken(created) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

function extractGoogleClientId(raw) {
  const m = String(raw || '').match(/[0-9]+-[a-zA-Z0-9_]+\.apps\.googleusercontent\.com/);
  return m ? m[0] : '';
}

app.post('/api/auth/google', async (req, res) => {
  try {
    const db = await getDb();
    const settings = await db.getSettings();
    const configuredClientId = extractGoogleClientId(settings.google_client_id);

    const { email, name, credential, access_token } = req.body || {};
    let userEmail = email ? String(email).trim().toLowerCase() : '';
    let userName = name ? String(name).trim() : '';
    let isVerifiedGoogleToken = false;

    if (access_token) {
      // Verify Google OAuth 2.0 Access Token (from google.accounts.oauth2.initTokenClient — works on Mobile, Brave & Safari!)
      const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${access_token}` }
      });
      if (!userInfoRes.ok) {
        return res.status(401).json({ success: false, message: 'Sesi token Google tidak valid atau kedaluwarsa. Silakan coba lagi.' });
      }
      const profile = await userInfoRes.json();
      if (!profile || !profile.email) {
        return res.status(400).json({ success: false, message: 'Gagal mengambil alamat email dari akun Google.' });
      }
      userEmail = String(profile.email).trim().toLowerCase();
      userName = profile.name || profile.given_name || userName || 'Pengguna Google';
      isVerifiedGoogleToken = true;
    } else if (credential) {
      // Verify Google ID Token (from google.accounts.id)
      let verifiedPayload = null;
      try {
        const verifyRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
        if (verifyRes.ok) {
          verifiedPayload = await verifyRes.json();
        }
      } catch (_) {}

      if (!verifiedPayload) {
        try {
          const payloadBase64 = credential.split('.')[1];
          const payloadJson = Buffer.from(payloadBase64, 'base64url').toString('utf8');
          verifiedPayload = JSON.parse(payloadJson);
        } catch (_) {
          return res.status(400).json({ success: false, message: 'Token Google tidak valid.' });
        }
      }

      if (configuredClientId && verifiedPayload.aud && verifiedPayload.aud !== configuredClientId) {
        return res.status(401).json({ success: false, message: 'Client ID Google tidak cocok.' });
      }

      userEmail = String(verifiedPayload.email || '').trim().toLowerCase();
      userName = verifiedPayload.name || verifiedPayload.given_name || userName || 'Pengguna Google';
      isVerifiedGoogleToken = true;
    }

    if (!userEmail || !userEmail.includes('@')) {
      return res.status(400).json({ success: false, message: 'Alamat email Google tidak valid.' });
    }

    let user = await db.findUserByEmail(userEmail);

    // Block passwordless takeover of admin account when using unverified quick login
    if (!isVerifiedGoogleToken && (userEmail === 'admin@email.com' || (user && user.role === 'admin'))) {
      return res.status(403).json({
        success: false,
        message: 'Akun Admin wajib masuk menggunakan form Email & Kata Sandi resmi.'
      });
    }

    if (!user) {
      user = await db.createUser({
        name: userName || userEmail.split('@')[0],
        email: userEmail,
        phone: '',
        password: 'google-oauth',
        role: 'customer'
      });
    } else {
      user = {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone || '',
        role: user.role
      };
    }

    res.json({ success: true, user, token: signToken(user) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==========================================
// MENU, TOPPINGS & SETTINGS APIs
// ==========================================

app.get('/api/menu', async (_req, res) => {
  try {
    const db = await getDb();
    const [menu, toppings, settings] = await Promise.all([
      db.getMenu(),
      db.getToppings(),
      db.getSettings()
    ]);
    res.json({
      success: true,
      menu,
      toppings,
      default_spice: settings.default_spice || 'Sedang',
      is_open: settings.is_open !== '0'
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/menu', requireAdmin, async (req, res) => {
  try {
    const { name, category, price, description, image } = req.body;
    if (!name || !category || !price) {
      return res.status(400).json({ success: false, message: 'Nama, kategori, dan harga wajib diisi.' });
    }
    const db = await getDb();
    const item = await db.createMenuItem({ name: name.trim(), category: category.trim(), price, description, image });
    res.json({ success: true, item });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.put('/api/menu/:id', requireAdmin, async (req, res) => {
  try {
    const db = await getDb();
    await db.updateMenuItem(req.params.id, req.body);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.patch('/api/menu/:id/toggle', requireAdmin, async (req, res) => {
  try {
    const db = await getDb();
    const next = await db.toggleMenuItem(req.params.id);
    if (next === null) return res.status(404).json({ success: false, message: 'Menu tidak ditemukan.' });
    res.json({ success: true, is_available: next });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.delete('/api/menu/:id', requireAdmin, async (req, res) => {
  try {
    const db = await getDb();
    await db.deleteMenuItem(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/toppings', requireAdmin, async (req, res) => {
  try {
    const { name, price } = req.body;
    if (!name || price === undefined) {
      return res.status(400).json({ success: false, message: 'Nama dan harga topping wajib diisi.' });
    }
    const db = await getDb();
    const topping = await db.createTopping({ name: name.trim(), price });
    res.json({ success: true, topping });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.put('/api/toppings/:id', requireAdmin, async (req, res) => {
  try {
    const db = await getDb();
    await db.updateTopping(req.params.id, req.body);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.patch('/api/toppings/:id/toggle', requireAdmin, async (req, res) => {
  try {
    const db = await getDb();
    const next = await db.toggleTopping(req.params.id);
    if (next === null) return res.status(404).json({ success: false, message: 'Topping tidak ditemukan.' });
    res.json({ success: true, is_available: next });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.delete('/api/toppings/:id', requireAdmin, async (req, res) => {
  try {
    const db = await getDb();
    await db.deleteTopping(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.get('/api/settings', requireAdmin, async (_req, res) => {
  try {
    const db = await getDb();
    const settings = await db.getSettings();
    res.json({ success: true, settings });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.put('/api/settings', requireAdmin, async (req, res) => {
  try {
    const db = await getDb();
    const updates = { ...(req.body || {}) };
    if (typeof updates.google_client_id === 'string' && updates.google_client_id.trim()) {
      const cleanCid = extractGoogleClientId(updates.google_client_id);
      updates.google_client_id = cleanCid || updates.google_client_id.trim();
    }
    const settings = await db.updateSettings(updates);
    res.json({ success: true, settings });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/qris/preview', requireAdmin, async (req, res) => {
  try {
    const { static_payload, merchant_name, nmid, amount = 15123, order_no = 'KS-TEST' } = req.body || {};
    const qris = await generateDynamicQris({
      staticPayload: static_payload || '',
      merchantName: merchant_name || 'KEBAB SIMPANG',
      nmid: nmid || 'ID1026000143001',
      amount,
      orderNo: order_no
    });
    res.json({
      success: true,
      is_live_merchant: qris.isLiveMerchant,
      qris_payload: qris.payload,
      qr_data_url: qris.qrDataUrl
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==========================================
// ORDERS & TRANSACTIONS APIs
// ==========================================

// Guest or Logged-in Customer Checkout (NO LOGIN REQUIRED)
app.post('/api/orders', async (req, res) => {
  try {
    const db = await getDb();
    const settings = await db.getSettings();
    if (settings.is_open === '0') {
      return res.status(400).json({ success: false, message: 'Maaf, counter KEBAB SIMPANG sedang tutup sementara.' });
    }

    const { customer_name, customer_wa, notes, items } = req.body;
    const tokenUser = parseToken(req);

    const cleanDigits = String(customer_wa || '').replace(/\D/g, '');
    if (cleanDigits.length < 9) {
      return res.status(400).json({ success: false, message: 'Masukkan nomor WhatsApp aktif yang valid (minimal 9 digit).' });
    }

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: 'Keranjang belanja masih kosong.' });
    }

    let subtotal = 0;
    const sanitizedItems = items.map(it => {
      const qty = Math.max(1, parseInt(it.qty, 10) || 1);
      const price = Math.max(0, parseInt(it.price, 10) || 0);
      subtotal += price * qty;
      return {
        name: String(it.name || 'Menu'),
        basePrice: parseInt(it.basePrice, 10) || price,
        price,
        qty,
        variant: String(it.variant || 'Sedang'),
        image: it.image || '/assets/images/kebab-large.jpg'
      };
    });

    if (subtotal <= 0) {
      return res.status(400).json({ success: false, message: 'Total harga pesanan tidak valid.' });
    }

    const unique_code = Math.floor(101 + Math.random() * 198); // 101 - 298
    const total_amount = subtotal + unique_code;

    // db.createOrder atomically generates & claims the next unique KS-XXXX order_no
    const created = await db.createOrder({
      customer_name: (customer_name || '').trim() || (tokenUser ? tokenUser.name : 'Pelanggan'),
      customer_wa: String(customer_wa).trim(),
      notes: (notes || '').trim(),
      items: sanitizedItems,
      subtotal,
      unique_code,
      total_amount,
      user_id: tokenUser ? tokenUser.id : (req.body.user_id || null)
    });

    res.json({
      success: true,
      message: 'Pesanan berhasil dibuat. Silakan selesaikan pembayaran QRIS.',
      order: created
    });
  } catch (err) {
    console.error('Error creating order:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// Upload Payment Proof (Multipart file OR Base64 Data URL)
app.post('/api/orders/:orderNo/proof', (req, res, next) => {
  upload.single('proof')(req, res, function (err) {
    if (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
    next();
  });
}, async (req, res) => {
  try {
    const db = await getDb();
    const { orderNo } = req.params;
    const order = await db.getOrderByNo(orderNo);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Pesanan tidak ditemukan.' });
    }
    if (order.status === 'Dibatalkan') {
      return res.status(400).json({ success: false, message: 'Pesanan ini sudah dibatalkan sehingga tidak dapat menerima bukti bayar.' });
    }

    let proofDataUrl = '';
    if (req.file && req.file.buffer) {
      proofDataUrl = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;
    } else if (req.body && req.body.proof_data_url && String(req.body.proof_data_url).startsWith('data:image/')) {
      proofDataUrl = req.body.proof_data_url;
    }

    if (!proofDataUrl) {
      return res.status(400).json({ success: false, message: 'Silakan pilih foto bukti pembayaran terlebih dahulu sebelum mengirim.' });
    }

    const updated = await db.updateOrderProof(orderNo, proofDataUrl);
    res.json({
      success: true,
      message: 'Bukti pembayaran berhasil dikirim! Admin sedang memeriksa pesananmu.',
      order: updated
    });
  } catch (err) {
    console.error('Error uploading proof:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// Customer: Search / History Orders by WA or Logged-in User
app.get('/api/customer/orders', async (req, res) => {
  try {
    const tokenUser = parseToken(req);
    const wa = (req.query.wa || '').trim();
    const userId = tokenUser ? tokenUser.id : (req.query.userId || null);

    if (!wa && !userId) {
      return res.status(400).json({ success: false, message: 'Masukkan nomor WhatsApp atau login untuk melihat riwayat pesanan.' });
    }

    const db = await getDb();
    const orders = await db.listCustomerOrders({ wa, userId });
    const lightOrders = orders.map(({ proof_image, ...rest }) => ({ ...rest, has_proof: Boolean(proof_image) }));
    res.json({ success: true, orders: lightOrders });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Admin: Get Dashboard & Sales Report Stats
app.get('/api/stats', requireAdmin, async (_req, res) => {
  try {
    const db = await getDb();
    const orders = await db.listOrders();

    const totalPesanan = orders.length;
    const perluKonfirmasi = orders.filter(o => o.status === 'Perlu konfirmasi').length;
    const diproses = orders.filter(o => o.status === 'Diproses').length;
    const perluDiproses = perluKonfirmasi + diproses;
    const siapDiambil = orders.filter(o => o.status === 'Siap diambil').length;
    const selesai = orders.filter(o => o.status === 'Selesai').length;
    const menungguBayar = orders.filter(o => o.status === 'Menunggu bayar').length;
    const dibatalkan = orders.filter(o => o.status === 'Dibatalkan').length;

    const paidOrders = orders.filter(o => ['Diproses', 'Siap diambil', 'Selesai'].includes(o.status));
    const pendapatanHariIni = paidOrders.reduce((sum, o) => sum + (o.total_amount || 0), 0);
    const rataRataTransaksi = paidOrders.length > 0 ? Math.round(pendapatanHariIni / paidOrders.length) : 0;

    // Top menu items aggregation (from non-cancelled orders)
    const itemMap = {};
    orders.filter(o => o.status !== 'Dibatalkan').forEach(o => {
      (o.items || []).forEach(it => {
        if (!itemMap[it.name]) {
          itemMap[it.name] = { name: it.name, qty: 0, revenue: 0 };
        }
        itemMap[it.name].qty += Number(it.qty || 1);
        itemMap[it.name].revenue += Number(it.price || 0) * Number(it.qty || 1);
      });
    });
    const topItems = Object.values(itemMap).sort((a, b) => b.qty - a.qty);

    res.json({
      success: true,
      stats: {
        pesananHariIni: totalPesanan,
        perluKonfirmasi,
        diproses,
        perluDiproses,
        siapDiambil,
        selesai,
        menungguBayar,
        dibatalkan,
        pendapatanHariIni,
        paidOrdersCount: paidOrders.length,
        rataRataTransaksi,
        topItems
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Admin: List All Orders
app.get('/api/orders', requireAdmin, async (req, res) => {
  try {
    const db = await getDb();
    const orders = await db.listOrders({
      status: req.query.status,
      search: req.query.search
    });
    res.json({ success: true, orders });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Public: Generate Dynamic QRIS + Return Full Order in One Round-Trip
app.get('/api/orders/:orderNo/qris', async (req, res) => {
  try {
    const db = await getDb();
    const [order, settings] = await Promise.all([
      db.getOrderByNo(req.params.orderNo),
      db.getSettings()
    ]);

    if (!order) {
      return res.status(404).json({ success: false, message: 'Pesanan tidak ditemukan.' });
    }

    const qris = await generateDynamicQris({
      staticPayload: settings.qris_static_payload || '',
      amount: order.total_amount
    });

    res.json({
      success: true,
      order,
      order_no: order.order_no,
      total_amount: order.total_amount,
      subtotal: order.subtotal,
      unique_code: order.unique_code,
      merchant_name: `${settings.store_name || 'KEBAB SIMPANG'} · ${qris.merchantName}`,
      qris_acquirer_merchant: qris.merchantName,
      nmid: qris.nmid || settings.qris_nmid || 'ID1026536282472',
      prep_time: settings.prep_time || '5-10 menit',
      is_live_merchant: qris.isLiveMerchant,
      qris_payload: qris.payload,
      qr_data_url: qris.qrDataUrl
    });
  } catch (err) {
    console.error('Error generating dynamic QRIS:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// Public: Cancel Unpaid Order (Allowed only while status === 'Menunggu bayar')
app.post('/api/orders/:orderNo/cancel', async (req, res) => {
  try {
    const db = await getDb();
    const order = await db.getOrderByNo(req.params.orderNo);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Pesanan tidak ditemukan.' });
    }
    if (order.status === 'Dibatalkan') {
      return res.json({ success: true, message: 'Pesanan sudah dibatalkan sebelumnya.', order });
    }
    if (order.status !== 'Menunggu bayar') {
      return res.status(400).json({
        success: false,
        message: 'Pesanan yang sudah dikirim bukti bayarnya atau sedang diproses tidak dapat dibatalkan sendiri.'
      });
    }

    const updated = await db.updateOrderStatus(order.order_no, 'Dibatalkan');
    res.json({
      success: true,
      message: `Pesanan #${order.order_no} berhasil dibatalkan.`,
      order: updated
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Public / Admin: Get Single Order by Order Number (for Payment & Tracking pages)
app.get('/api/orders/:orderNo', async (req, res) => {
  try {
    const db = await getDb();
    const order = await db.getOrderByNo(req.params.orderNo);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Nomor pesanan tidak ditemukan.' });
    }
    res.json({ success: true, order });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Admin: Update Order Status
app.patch('/api/orders/:orderNo/status', requireAdmin, async (req, res) => {
  try {
    const { status } = req.body;
    const validStatuses = ['Menunggu bayar', 'Perlu konfirmasi', 'Diproses', 'Siap diambil', 'Selesai', 'Dibatalkan'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: 'Status pesanan tidak valid.' });
    }
    const db = await getDb();
    const updated = await db.updateOrderStatus(req.params.orderNo, status);
    if (!updated) {
      return res.status(404).json({ success: false, message: 'Pesanan tidak ditemukan.' });
    }
    res.json({ success: true, status: updated.status, order: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==========================================
// STATIC ASSETS & CLEAN MULTI-PAGE ROUTES
// ==========================================
const publicDir = path.join(__dirname, 'public');
app.use('/assets', express.static(path.join(publicDir, 'assets')));
app.use('/assets', express.static(path.join(__dirname, 'assets')));

const pageRoutes = {
  '/': 'index.html',
  '/menu': 'menu.html',
  '/cara-pesan': 'cara-pesan.html',
  '/kontak': 'cara-pesan.html',
  '/lacak': 'lacak.html',
  '/checkout': 'checkout.html',
  '/pembayaran': 'pembayaran.html',
  '/status': 'status.html',
  '/login': 'login.html',
  '/admin': 'admin/index.html',
  '/admin/': 'admin/index.html',
  '/admin/menu': 'admin/menu.html',
  '/admin/laporan': 'admin/laporan.html',
  '/admin/pengaturan': 'admin/pengaturan.html'
};

for (const [routePath, fileRel] of Object.entries(pageRoutes)) {
  app.get(routePath, (_req, res) => {
    res.sendFile(path.join(publicDir, fileRel));
  });
}

app.use(express.static(publicDir, { extensions: ['html'], redirect: false }));

// Fallback 404 for unknown routes
app.use((req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ success: false, message: 'Endpoint API tidak ditemukan.' });
  }
  res.status(404).sendFile(path.join(publicDir, 'index.html'));
});

// Start local server when run directly (`node server.js`)
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`====================================================`);
    console.log(`  KEBAB SIMPANG Multi-Page Web App running at:`);
    console.log(`  http://localhost:${PORT}`);
    console.log(`====================================================`);
  });
}

module.exports = app;
