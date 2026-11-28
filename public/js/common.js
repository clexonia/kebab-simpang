// Shared Frontend Utilities, Persistent Cart, Mobile-First Navbar/Footer & Customization Modal for KEBAB SIMPANG
window.KS = (function () {
  const CART_KEY = 'ks_cart_v2';
  const USER_KEY = 'ks_user';
  const TOKEN_KEY = 'ks_token';
  const RECENT_ORDERS_KEY = 'ks_recent_orders';
  const GUEST_PROFILE_KEY = 'ks_guest_profile';

  let cachedConfig = null;
  let cachedMenuData = null;

  function formatRupiah(num) {
    return 'Rp ' + Number(num || 0).toLocaleString('id-ID');
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // --- Auth & Guest Profile Helpers ---
  function getUser() {
    try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null'); } catch (_) { return null; }
  }
  function getToken() {
    return localStorage.getItem(TOKEN_KEY) || '';
  }
  function setAuth(user, token) {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    if (token) localStorage.setItem(TOKEN_KEY, token);
  }
  function clearAuth() {
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(TOKEN_KEY);
  }
  function saveGuestProfile({ name, wa }) {
    try {
      localStorage.setItem(GUEST_PROFILE_KEY, JSON.stringify({ name: name || '', wa: wa || '' }));
    } catch (_) {}
  }
  function getGuestProfile() {
    try { return JSON.parse(localStorage.getItem(GUEST_PROFILE_KEY) || '{}'); } catch (_) { return {}; }
  }

  async function apiFetch(url, options = {}) {
    const headers = { ...(options.headers || {}) };
    const token = getToken();
    if (token) headers['Authorization'] = 'Bearer ' + token;
    if (options.body && !(options.body instanceof FormData) && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    try {
      const res = await fetch(url, { cache: 'no-store', ...options, headers });
      const data = await res.json().catch(() => ({ success: false, message: 'Respons server tidak valid' }));
      if (res.status === 401 && url.startsWith('/api/') && !url.startsWith('/api/auth/login')) {
        if (window.location.pathname.startsWith('/admin')) {
          clearAuth();
          window.location.href = '/login?redirect=' + encodeURIComponent(window.location.pathname);
        }
      }
      return { ok: res.ok, status: res.status, data };
    } catch (_) {
      return { ok: false, status: 0, data: { success: false, message: 'Gagal terhubung ke server. Periksa koneksi internetmu.' } };
    }
  }

  async function getConfig(force = false) {
    if (cachedConfig && !force) return cachedConfig;
    const { data } = await apiFetch('/api/config');
    cachedConfig = data.settings || {};
    return cachedConfig;
  }

  async function getMenuData(force = false) {
    if (cachedMenuData && !force) return cachedMenuData;
    const { data } = await apiFetch('/api/menu');
    if (data.success) cachedMenuData = data;
    return data;
  }

  function invalidateCache() {
    cachedConfig = null;
    cachedMenuData = null;
  }

  // --- Toast Notification (Mobile-safe positioning above floating cart bar) ---
  let toastTimer = null;
  function showToast(text, isError = false) {
    let el = document.getElementById('ks-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ks-toast';
      el.className = 'fixed bottom-20 sm:bottom-6 left-4 right-4 sm:left-auto sm:right-6 z-[70] bg-[#1c1917] text-white px-4 py-3 rounded-2xl shadow-2xl border border-white/10 flex items-center gap-3 text-xs sm:max-w-sm pointer-events-none';
      el.innerHTML = `<div id="ks-toast-icon" class="w-5 h-5 rounded-full flex items-center justify-center font-bold text-xs shrink-0">✓</div><div id="ks-toast-text" class="font-medium leading-snug"></div>`;
      document.body.appendChild(el);
    }
    const icon = document.getElementById('ks-toast-icon');
    const txt = document.getElementById('ks-toast-text');
    txt.textContent = text;
    if (isError) {
      icon.textContent = '!';
      icon.className = 'w-5 h-5 rounded-full bg-red-500 text-white flex items-center justify-center font-bold text-xs shrink-0';
    } else {
      icon.textContent = '✓';
      icon.className = 'w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center font-bold text-xs shrink-0';
    }
    el.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
  }

  // --- Persistent Cart ---
  function getCart() {
    try {
      const parsed = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function saveCart(items) {
    localStorage.setItem(CART_KEY, JSON.stringify(items));
    updateCartBadges();
    window.dispatchEvent(new CustomEvent('ks:cart-updated', { detail: items }));
  }

  function clearCart() {
    saveCart([]);
  }

  function addToCart(newItem) {
    const cart = getCart();
    const existingIdx = cart.findIndex(x => x.name === newItem.name && x.variant === newItem.variant);
    if (existingIdx >= 0) {
      cart[existingIdx].qty += Number(newItem.qty || 1);
    } else {
      cart.push({
        id: 'item-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        ...newItem,
        qty: Number(newItem.qty || 1)
      });
    }
    saveCart(cart);
  }

  function updateCartQty(index, delta) {
    const cart = getCart();
    if (!cart[index]) return;
    cart[index].qty += delta;
    if (cart[index].qty <= 0) {
      cart.splice(index, 1);
    }
    saveCart(cart);
  }

  function getCartSummary() {
    const cart = getCart();
    let totalQty = 0;
    let subtotal = 0;
    cart.forEach(it => {
      totalQty += Number(it.qty || 0);
      subtotal += Number(it.price || 0) * Number(it.qty || 0);
    });
    return { cart, totalQty, subtotal };
  }

  function updateCartBadges() {
    const { totalQty } = getCartSummary();
    document.querySelectorAll('.ks-cart-badge').forEach(el => {
      el.textContent = totalQty;
    });
  }

  // --- Recent Orders (Guest Local History) ---
  function addRecentOrder(orderNo, customerWa) {
    try {
      const cleanNo = String(orderNo || '').toUpperCase();
      const list = JSON.parse(localStorage.getItem(RECENT_ORDERS_KEY) || '[]');
      const filtered = list.filter(x => String(x.order_no).toUpperCase() !== cleanNo);
      filtered.unshift({ order_no: cleanNo, customer_wa: customerWa || '', saved_at: new Date().toISOString() });
      localStorage.setItem(RECENT_ORDERS_KEY, JSON.stringify(filtered.slice(0, 10)));
    } catch (_) {}
  }

  function removeRecentOrder(orderNo) {
    try {
      const cleanNo = String(orderNo || '').toUpperCase();
      const list = JSON.parse(localStorage.getItem(RECENT_ORDERS_KEY) || '[]');
      const filtered = list.filter(x => String(x.order_no).toUpperCase() !== cleanNo);
      localStorage.setItem(RECENT_ORDERS_KEY, JSON.stringify(filtered));
    } catch (_) {}
  }

  function getRecentOrders() {
    try { return JSON.parse(localStorage.getItem(RECENT_ORDERS_KEY) || '[]'); } catch (_) { return []; }
  }

  // --- Shared Customer Navbar (Responsive 320px+ Mobile & Desktop) ---
  function renderNavbar(activeKey = 'beranda') {
    const mount = document.getElementById('ks-navbar');
    if (!mount) return;
    const user = getUser();
    const { totalQty } = getCartSummary();

    const navLinks = [
      { key: 'beranda', label: 'Beranda', href: '/' },
      { key: 'menu', label: 'Menu', href: '/menu' },
      { key: 'cara-pesan', label: 'Cara Pesan', href: '/cara-pesan' },
      { key: 'lacak', label: 'Lacak Pesanan', href: '/lacak' },
      { key: 'kontak', label: 'Kontak', href: '/cara-pesan#kontak' }
    ];

    const linksHtml = navLinks.map(l => {
      const isActive = l.key === activeKey;
      return `<a href="${l.href}" class="text-sm ${isActive ? 'font-bold text-[#c92a2a]' : 'font-medium text-gray-600 hover:text-[#c92a2a]'} transition-colors whitespace-nowrap">${l.label}</a>`;
    }).join('');

    const mobileLinksHtml = navLinks.map(l => {
      const isActive = l.key === activeKey;
      return `<a href="${l.href}" class="block px-4 py-3 rounded-xl text-sm ${isActive ? 'bg-red-50 text-[#c92a2a] font-bold' : 'text-gray-700 hover:bg-gray-100 font-medium'}">${l.label}</a>`;
    }).join('');

    // Desktop Auth Dropdown (hidden on narrow mobile, placed inside mobile drawer below)
    let desktopAuthHtml = '';
    let mobileAccountHtml = '';

    if (user) {
      const isAdmin = user.role === 'admin';
      desktopAuthHtml = `
        <div class="relative hidden sm:block" id="ks-user-dropdown-wrap">
          <button type="button" id="ks-user-dropdown-btn" class="text-xs font-semibold text-gray-800 ${isAdmin ? 'bg-amber-50 border border-amber-300' : 'bg-white border border-gray-200'} px-3.5 py-2 rounded-full flex items-center gap-1.5 hover:border-gray-300 transition-all shadow-sm">
            <span class="w-2 h-2 rounded-full ${isAdmin ? 'bg-amber-500' : 'bg-emerald-500'}"></span>
            <span class="max-w-[105px] truncate">${escapeHtml(user.name || 'Akun')}</span>
            <svg class="w-3.5 h-3.5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg>
          </button>
          <div id="ks-user-dropdown-menu" class="hidden absolute right-0 mt-2 w-52 bg-white rounded-2xl shadow-xl border border-gray-100 p-2 z-50 text-xs">
            <div class="px-3 py-2 border-b border-gray-100">
              <div class="font-bold text-gray-900 truncate">${escapeHtml(user.name)}</div>
              <div class="text-[11px] text-gray-400 truncate">${escapeHtml(user.email)}</div>
            </div>
            ${isAdmin ? `
              <a href="/admin" class="flex items-center gap-2 px-3 py-2 mt-1 text-gray-700 hover:text-[#c92a2a] hover:bg-red-50 rounded-xl font-semibold">Dashboard Admin</a>
              <a href="/admin/menu" class="flex items-center gap-2 px-3 py-2 text-gray-700 hover:text-[#c92a2a] hover:bg-red-50 rounded-xl font-medium">Kelola Menu</a>
              <a href="/admin/laporan" class="flex items-center gap-2 px-3 py-2 text-gray-700 hover:text-[#c92a2a] hover:bg-red-50 rounded-xl font-medium">Laporan Penjualan</a>
            ` : `
              <a href="/lacak" class="flex items-center gap-2 px-3 py-2 mt-1 text-gray-700 hover:text-[#c92a2a] hover:bg-red-50 rounded-xl font-medium">Riwayat & Lacak Pesanan</a>
            `}
            <div class="border-t border-gray-100 my-1"></div>
            <button type="button" class="ks-logout-trigger w-full text-left px-3 py-2 text-red-600 hover:bg-red-50 rounded-xl font-semibold">Keluar</button>
          </div>
        </div>
      `;

      mobileAccountHtml = `
        <div class="pt-3 mt-2 border-t border-gray-100 space-y-2">
          <div class="px-3 py-2 bg-[#fcfaf6] rounded-xl border border-gray-100 flex items-center justify-between gap-2">
            <div class="min-w-0">
              <div class="text-xs font-bold text-gray-900 truncate">${escapeHtml(user.name)}</div>
              <div class="text-[11px] text-gray-400 truncate">${escapeHtml(user.email)}</div>
            </div>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${isAdmin ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'} shrink-0">${isAdmin ? 'Admin' : 'Pembeli'}</span>
          </div>
          ${isAdmin
            ? `<a href="/admin" class="block w-full text-center bg-amber-500 hover:bg-amber-600 text-white py-2.5 rounded-xl text-xs font-bold">Buka Dashboard Admin →</a>`
            : `<a href="/lacak" class="block w-full text-center bg-gray-900 text-white py-2.5 rounded-xl text-xs font-bold">Riwayat Pesanan Saya</a>`}
          <button type="button" class="ks-logout-trigger w-full py-2.5 rounded-xl border border-red-200 text-red-600 text-xs font-bold hover:bg-red-50">Keluar dari Akun</button>
        </div>
      `;
    } else {
      desktopAuthHtml = `
        <a href="/login" class="hidden sm:inline-flex text-xs font-semibold text-gray-700 hover:text-[#c92a2a] bg-white border border-gray-200 hover:border-gray-300 px-4 py-2 rounded-full transition-all items-center gap-1.5 shadow-sm">
          <svg class="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"></path></svg>
          <span>Masuk</span>
        </a>
      `;
      mobileAccountHtml = `
        <div class="pt-3 mt-2 border-t border-gray-100">
          <a href="/login" class="flex items-center justify-center gap-2 w-full bg-white border border-gray-300 hover:bg-gray-50 text-gray-800 py-2.5 rounded-xl text-xs font-bold">
            <svg class="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"></path></svg>
            <span>Masuk / Daftar Akun</span>
          </a>
        </div>
      `;
    }

    mount.innerHTML = `
      <div id="ks-closed-banner" class="hidden bg-amber-100 border-b border-amber-200 text-amber-900 text-[11px] sm:text-xs font-semibold py-2 px-4 text-center">
        Maaf, counter KEBAB SIMPANG saat ini sedang tutup sementara. Silakan cek jam operasional di halaman Kontak.
      </div>
      <nav class="w-full bg-[#fcfaf6]/95 backdrop-blur-md border-b border-gray-200/70 sticky top-0 z-40">
        <div class="max-w-6xl mx-auto px-4 sm:px-6 h-16 sm:h-20 flex items-center justify-between gap-2">
          <a href="/" class="flex items-center gap-2 sm:gap-3 min-w-0">
            <div class="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#c92a2a] text-white font-extrabold flex items-center justify-center text-xs sm:text-sm tracking-tight shadow-sm shrink-0">KS</div>
            <span class="font-extrabold text-gray-900 text-sm sm:text-lg tracking-tight truncate">KEBAB SIMPANG</span>
          </a>

          <div class="hidden md:flex items-center gap-6 lg:gap-7">
            ${linksHtml}
          </div>

          <div class="flex items-center gap-2 shrink-0">
            ${desktopAuthHtml}
            <button type="button" id="ks-nav-cart-btn" class="bg-[#c92a2a] hover:bg-[#b02222] text-white px-3 sm:px-4 py-2 rounded-full font-semibold text-xs sm:text-sm flex items-center gap-1.5 sm:gap-2 transition-all shadow-sm">
              <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2 9m12-9l2 9m-9-4h4"></path></svg>
              <span class="hidden sm:inline">Keranjang ·</span>
              <span class="ks-cart-badge font-extrabold">${totalQty}</span>
            </button>
            <button type="button" id="ks-mobile-menu-btn" aria-label="Buka Menu Navigasi" class="md:hidden p-2 rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-100">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16"></path></svg>
            </button>
          </div>
        </div>

        <div id="ks-mobile-menu" class="hidden md:hidden border-t border-gray-200 bg-white px-4 py-3.5 space-y-1 shadow-xl">
          ${mobileLinksHtml}
          ${mobileAccountHtml}
        </div>
      </nav>
    `;

    const mobileBtn = document.getElementById('ks-mobile-menu-btn');
    const mobileMenu = document.getElementById('ks-mobile-menu');
    if (mobileBtn && mobileMenu) {
      mobileBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        mobileMenu.classList.toggle('hidden');
      });
      mobileMenu.querySelectorAll('a').forEach(link => {
        link.addEventListener('click', () => mobileMenu.classList.add('hidden'));
      });
    }

    const dropBtn = document.getElementById('ks-user-dropdown-btn');
    const dropMenu = document.getElementById('ks-user-dropdown-menu');
    if (dropBtn && dropMenu) {
      dropBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        dropMenu.classList.toggle('hidden');
      });
      document.addEventListener('click', () => dropMenu.classList.add('hidden'));
    }

    mount.querySelectorAll('.ks-logout-trigger').forEach(btn => {
      btn.addEventListener('click', () => {
        clearAuth();
        showToast('Berhasil keluar dari akun');
        setTimeout(() => { window.location.href = '/'; }, 400);
      });
    });

    const cartBtn = document.getElementById('ks-nav-cart-btn');
    if (cartBtn) {
      cartBtn.addEventListener('click', () => {
        const sidebar = document.getElementById('sticky-cart-sidebar');
        const { totalQty: qty } = getCartSummary();
        if (sidebar) {
          sidebar.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } else if (qty > 0) {
          window.location.href = '/checkout';
        } else {
          window.location.href = '/menu';
        }
      });
    }

    getConfig().then(cfg => {
      if (cfg && cfg.is_open === '0') {
        const b = document.getElementById('ks-closed-banner');
        if (b) b.classList.remove('hidden');
      }
    }).catch(() => {});
  }

  function renderFooter() {
    const mount = document.getElementById('ks-footer');
    if (!mount) return;
    const user = getUser();
    const accountLink = user
      ? (user.role === 'admin' ? `<a href="/admin" class="hover:text-white transition-colors">Dashboard Admin</a>` : `<a href="/lacak" class="hover:text-white transition-colors">Riwayat Pesanan</a>`)
      : `<a href="/login" class="hover:text-white transition-colors">Masuk</a>`;

    mount.innerHTML = `
      <footer class="bg-[#1c1917] text-white pt-8 pb-24 lg:pb-8 mt-12 sm:mt-16">
        <div class="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
          <div class="flex items-center gap-2.5">
            <div class="w-7 h-7 rounded-md bg-[#c92a2a] text-white font-extrabold text-xs flex items-center justify-center">KS</div>
            <span class="font-extrabold tracking-wider text-sm">KEBAB SIMPANG</span>
          </div>
          <div class="flex flex-wrap items-center justify-center gap-4 sm:gap-5 text-xs text-gray-400">
            <a href="/menu" class="hover:text-white transition-colors">Menu</a>
            <a href="/cara-pesan" class="hover:text-white transition-colors">Cara Pesan</a>
            <a href="/lacak" class="hover:text-white transition-colors">Lacak Pesanan</a>
            ${accountLink}
            <span class="text-gray-500 w-full sm:w-auto pt-1 sm:pt-0">© 2026 KEBAB SIMPANG.</span>
          </div>
        </div>
      </footer>
    `;
  }

  // --- Shared Sticky Cart Renderer + Mobile Floating Checkout Bar ---
  function renderStickyCart(containerId = 'sticky-cart-sidebar') {
    const wrap = document.getElementById(containerId);
    if (!wrap) return;

    let mobileBar = document.getElementById('ks-mobile-cart-bar');
    if (!mobileBar) {
      mobileBar = document.createElement('div');
      mobileBar.id = 'ks-mobile-cart-bar';
      mobileBar.className = 'fixed bottom-3 left-3 right-3 z-40 lg:hidden hidden';
      document.body.appendChild(mobileBar);
    }

    function draw() {
      const { cart, totalQty, subtotal } = getCartSummary();
      const itemsHtml = cart.length === 0
        ? `<div class="py-8 text-center space-y-2">
             <div class="w-11 h-11 rounded-full bg-gray-100 text-gray-400 flex items-center justify-center mx-auto">
               <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"></path></svg>
             </div>
             <p class="text-xs font-semibold text-gray-600">Keranjang masih kosong</p>
             <p class="text-[11px] text-gray-400">Klik tombol "+ Tambah" pada menu pilihanmu.</p>
           </div>`
        : cart.map((item, idx) => `
            <div class="flex items-center justify-between gap-3 pb-3 border-b border-gray-100 last:border-none">
              <div class="flex items-center gap-3 min-w-0">
                <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}" class="w-12 h-12 rounded-xl object-cover shrink-0 bg-gray-100">
                <div class="min-w-0">
                  <h4 class="font-bold text-xs text-gray-900 truncate">${escapeHtml(item.name)}</h4>
                  <p class="text-[11px] text-gray-500">${formatRupiah(item.price)}</p>
                  <p class="text-[11px] text-[#854d0e] truncate mt-0.5">${escapeHtml(item.variant)}</p>
                </div>
              </div>
              <div class="flex items-center gap-2 shrink-0">
                <button type="button" data-cart-dec="${idx}" class="w-7 h-7 rounded-full border border-gray-300 text-gray-600 flex items-center justify-center text-xs hover:bg-gray-100 font-bold">−</button>
                <span class="text-xs font-bold text-gray-900 w-4 text-center">${item.qty}</span>
                <button type="button" data-cart-inc="${idx}" class="w-7 h-7 rounded-full bg-[#c92a2a] text-white flex items-center justify-center text-xs hover:bg-[#b02222] font-bold">+</button>
              </div>
            </div>
          `).join('');

      wrap.innerHTML = `
        <div class="bg-white rounded-2xl border border-gray-200/90 p-5 shadow-sm space-y-4">
          <div class="flex items-center justify-between pb-2 border-b border-gray-100">
            <h3 class="font-bold text-gray-900 text-base">Keranjang Kamu</h3>
            <span class="text-xs text-gray-500 font-medium">${totalQty} item</span>
          </div>

          <div class="space-y-3 max-h-[320px] overflow-y-auto pr-1">
            ${itemsHtml}
          </div>

          <div class="bg-[#f4f4f5] rounded-xl py-2.5 px-3 text-center text-xs text-gray-600 font-medium">
            Pesanan diambil di counter KEBAB SIMPANG
          </div>

          <div class="space-y-1.5 pt-1 text-xs text-gray-600">
            <div class="flex justify-between">
              <span>Subtotal menu</span>
              <span class="font-semibold text-gray-900">${formatRupiah(subtotal)}</span>
            </div>
            <div class="flex justify-between text-[11px] text-gray-400">
              <span>Kode unik QRIS</span>
              <span>+ 3 digit saat checkout</span>
            </div>
            <div class="flex justify-between items-center text-sm font-bold text-gray-900 pt-1 border-t border-gray-100">
              <span>Estimasi Total</span>
              <span class="text-base font-extrabold text-[#c92a2a]">${formatRupiah(subtotal)}</span>
            </div>
          </div>

          <button type="button" id="ks-sidebar-checkout-btn" ${cart.length === 0 ? 'disabled' : ''} class="w-full ${cart.length === 0 ? 'bg-gray-200 text-gray-400 cursor-not-allowed' : 'bg-[#c92a2a] hover:bg-[#b02222] text-white shadow-sm'} py-3 rounded-xl font-bold text-sm transition-all">
            Lanjut ke Pembayaran
          </button>

          <p class="text-[11px] text-gray-400 text-center">
            Bayar lewat QRIS Dinamis, lalu upload bukti pembayaran.
          </p>
        </div>
      `;

      wrap.querySelectorAll('[data-cart-dec]').forEach(btn => {
        btn.addEventListener('click', () => updateCartQty(Number(btn.dataset.cartDec), -1));
      });
      wrap.querySelectorAll('[data-cart-inc]').forEach(btn => {
        btn.addEventListener('click', () => updateCartQty(Number(btn.dataset.cartInc), 1));
      });
      const checkoutBtn = document.getElementById('ks-sidebar-checkout-btn');
      if (checkoutBtn && cart.length > 0) {
        checkoutBtn.addEventListener('click', () => { window.location.href = '/checkout'; });
      }

      // Floating Mobile Checkout Bar
      if (totalQty > 0) {
        mobileBar.classList.remove('hidden');
        mobileBar.innerHTML = `
          <a href="/checkout" class="bg-[#1c1917] text-white rounded-2xl px-4 py-3 shadow-2xl border border-white/10 flex items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <span class="w-7 h-7 rounded-full bg-[#c92a2a] text-white font-extrabold text-xs flex items-center justify-center shrink-0">${totalQty}</span>
              <div class="min-w-0">
                <div class="text-xs font-extrabold truncate">${formatRupiah(subtotal)}</div>
                <div class="text-[10px] text-gray-400 truncate">Ketuk untuk lanjut ke pembayaran</div>
              </div>
            </div>
            <span class="bg-[#c92a2a] px-3.5 py-2 rounded-xl text-xs font-bold shrink-0">Checkout →</span>
          </a>
        `;
      } else {
        mobileBar.classList.add('hidden');
      }
    }

    draw();
    window.addEventListener('ks:cart-updated', draw);
  }

  // --- Shared Customization Modal (Bottom-Sheet on Mobile, Centered Card on Desktop) ---
  function ensureCustomizeModal() {
    if (document.getElementById('ks-customize-modal')) return;
    const modal = document.createElement('div');
    modal.id = 'ks-customize-modal';
    modal.className = 'fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center sm:p-4 hidden';
    modal.innerHTML = `
      <div class="bg-white rounded-t-3xl sm:rounded-3xl w-full max-w-[480px] overflow-hidden shadow-2xl relative modal-card-anim max-h-[90dvh] flex flex-col">
        <div class="relative h-40 sm:h-48 w-full bg-gray-100 shrink-0">
          <img id="ks-mod-img" src="" alt="" class="w-full h-full object-cover">
          <button type="button" id="ks-mod-close" class="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/95 hover:bg-white text-gray-800 flex items-center justify-center text-base font-bold shadow-md transition-all">✕</button>
        </div>
        <div class="p-5 sm:p-6 space-y-4 sm:space-y-5 overflow-y-auto">
          <div>
            <div class="flex items-center justify-between gap-3">
              <h3 id="ks-mod-title" class="text-lg sm:text-xl font-extrabold text-gray-900 tracking-tight"></h3>
              <span id="ks-mod-price" class="text-base sm:text-lg font-extrabold text-[#c92a2a] shrink-0"></span>
            </div>
            <p id="ks-mod-desc" class="text-xs text-gray-500 mt-1"></p>
          </div>

          <div>
            <div class="flex items-center justify-between mb-2.5">
              <label class="text-xs font-bold text-gray-900">Tingkat kepedasan</label>
              <span class="bg-[#fee2e2] text-[#dc2626] text-[10px] font-bold px-2.5 py-0.5 rounded-full">Wajib pilih</span>
            </div>
            <div class="grid grid-cols-3 gap-2 text-xs font-semibold" id="ks-mod-spices"></div>
          </div>

          <div id="ks-mod-toppings-section">
            <div class="flex items-center justify-between mb-2.5">
              <label class="text-xs font-bold text-gray-900">Tambah topping</label>
              <span class="bg-gray-100 text-gray-500 text-[10px] font-bold px-2.5 py-0.5 rounded-full">Opsional</span>
            </div>
            <div class="space-y-2 text-xs" id="ks-mod-toppings"></div>
          </div>

          <div class="flex items-center gap-2.5 sm:gap-3 pt-2">
            <div class="flex items-center gap-2.5 bg-gray-50 px-2.5 py-2 rounded-full border border-gray-200 shrink-0">
              <button type="button" id="ks-mod-qty-dec" class="w-7 h-7 rounded-full border border-gray-200 bg-white text-gray-600 hover:bg-gray-100 flex items-center justify-center font-bold text-sm">−</button>
              <span id="ks-mod-qty" class="text-xs font-bold text-gray-900 w-4 text-center">1</span>
              <button type="button" id="ks-mod-qty-inc" class="w-7 h-7 rounded-full bg-[#c92a2a] text-white flex items-center justify-center font-bold text-sm hover:bg-[#b02222]">+</button>
            </div>
            <button type="button" id="ks-mod-submit" class="flex-1 bg-[#c92a2a] hover:bg-[#b02222] text-white py-3.5 px-3 rounded-full font-bold text-xs sm:text-sm text-center transition-all shadow-sm truncate">
              + Keranjang · <span id="ks-mod-total"></span>
            </button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.add('hidden');
    });
    document.getElementById('ks-mod-close').addEventListener('click', () => modal.classList.add('hidden'));
  }

  async function openCustomizeModal(item) {
    ensureCustomizeModal();
    const menuData = await getMenuData();
    const activeToppings = (menuData.toppings || []).filter(t => Number(t.is_available) === 1);
    const defaultSpice = menuData.default_spice || 'Sedang';

    let selectedSpice = defaultSpice;
    let qty = 1;

    document.getElementById('ks-mod-img').src = item.image;
    document.getElementById('ks-mod-img').alt = item.name;
    document.getElementById('ks-mod-title').textContent = item.name;
    document.getElementById('ks-mod-price').textContent = formatRupiah(item.price);
    document.getElementById('ks-mod-desc').textContent = item.description || '';
    document.getElementById('ks-mod-qty').textContent = '1';

    const spices = ['Pedas', 'Sedang', 'Tidak pedas'];
    const spicesEl = document.getElementById('ks-mod-spices');

    function renderSpices() {
      spicesEl.innerHTML = spices.map(sp => {
        const checked = sp === selectedSpice;
        return `
          <label class="border ${checked ? 'border-2 border-[#c92a2a] bg-[#fff5f5] font-bold text-[#c92a2a]' : 'border-gray-200 text-gray-700 hover:border-gray-300'} rounded-xl py-2.5 px-2 flex items-center justify-center sm:justify-start gap-1.5 cursor-pointer transition-all text-center">
            <input type="radio" name="ks_spice_radio" value="${sp}" ${checked ? 'checked' : ''} class="hidden sm:inline-block accent-[#c92a2a]">
            <span class="whitespace-nowrap text-[11px] sm:text-xs">${sp}</span>
          </label>
        `;
      }).join('');
      spicesEl.querySelectorAll('input[type="radio"]').forEach(r => {
        r.addEventListener('change', () => {
          selectedSpice = r.value;
          renderSpices();
        });
      });
    }
    renderSpices();

    const topSec = document.getElementById('ks-mod-toppings-section');
    const topEl = document.getElementById('ks-mod-toppings');
    if (activeToppings.length === 0) {
      topSec.classList.add('hidden');
      topEl.innerHTML = '';
    } else {
      topSec.classList.remove('hidden');
      topEl.innerHTML = activeToppings.map(t => `
        <label class="ks-top-row border border-gray-200 rounded-xl p-3 flex items-center justify-between cursor-pointer hover:border-gray-300 transition-all">
          <div class="flex items-center gap-2.5">
            <input type="checkbox" class="w-4 h-4 rounded accent-[#c92a2a] cursor-pointer" data-tname="${escapeHtml(t.name)}" data-tprice="${Number(t.price)}">
            <span class="font-bold text-gray-900">${escapeHtml(t.name)}</span>
          </div>
          <span class="text-gray-500 font-medium">+ ${formatRupiah(t.price)}</span>
        </label>
      `).join('');
    }

    function recalc() {
      let topSum = 0;
      topEl.querySelectorAll('.ks-top-row').forEach(row => {
        const cb = row.querySelector('input[type="checkbox"]');
        if (cb.checked) {
          topSum += Number(cb.dataset.tprice || 0);
          row.className = 'ks-top-row border-2 border-[#c92a2a] bg-[#fff5f5] rounded-xl p-3 flex items-center justify-between cursor-pointer transition-all';
        } else {
          row.className = 'ks-top-row border border-gray-200 rounded-xl p-3 flex items-center justify-between cursor-pointer hover:border-gray-300 transition-all';
        }
      });
      const total = (Number(item.price) + topSum) * qty;
      document.getElementById('ks-mod-total').textContent = formatRupiah(total);
    }

    topEl.querySelectorAll('input[type="checkbox"]').forEach(cb => {
      cb.addEventListener('change', recalc);
    });

    document.getElementById('ks-mod-qty-dec').onclick = () => {
      if (qty > 1) { qty--; document.getElementById('ks-mod-qty').textContent = qty; recalc(); }
    };
    document.getElementById('ks-mod-qty-inc').onclick = () => {
      qty++; document.getElementById('ks-mod-qty').textContent = qty; recalc();
    };

    document.getElementById('ks-mod-submit').onclick = () => {
      let topSum = 0;
      const picked = [];
      topEl.querySelectorAll('input[type="checkbox"]:checked').forEach(cb => {
        const p = Number(cb.dataset.tprice || 0);
        topSum += p;
        picked.push(`+ ${cb.dataset.tname} ${formatRupiah(p)}`);
      });
      const variant = [selectedSpice, ...picked].join(' · ');
      addToCart({
        name: item.name,
        basePrice: Number(item.price),
        toppingPrice: topSum,
        price: Number(item.price) + topSum,
        variant,
        qty,
        image: item.image
      });
      document.getElementById('ks-customize-modal').classList.add('hidden');
      showToast(`${qty}x ${item.name} ditambahkan ke keranjang!`);
    };

    recalc();
    document.getElementById('ks-customize-modal').classList.remove('hidden');
  }

  // --- Shared Menu Card Grid Renderer (Compact Horizontal Card on Mobile, Vertical Card on sm+) ---
  function renderMenuGrid(containerEl, items, isOpen = true) {
    if (!containerEl) return;
    if (!items || items.length === 0) {
      containerEl.innerHTML = `<div class="col-span-full bg-white rounded-2xl border border-gray-200 p-8 text-center text-xs text-gray-500">Tidak ada menu yang cocok dengan pencarian.</div>`;
      return;
    }
    containerEl.innerHTML = items.map((item, idx) => {
      const avail = Number(item.is_available) === 1 && isOpen;
      return `
        <div class="bg-white rounded-2xl border border-gray-200/90 overflow-hidden shadow-sm hover:shadow-md transition-all flex flex-row sm:flex-col justify-between group p-3 sm:p-0 gap-3.5 sm:gap-0">
          <div class="w-28 h-28 sm:w-full sm:h-auto sm:aspect-[16/10] rounded-xl sm:rounded-none bg-gray-100 relative overflow-hidden shrink-0">
            <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 ${!avail ? 'grayscale opacity-60' : ''}">
            ${Number(item.is_available) !== 1 ? '<span class="absolute top-1.5 right-1.5 sm:top-3 sm:right-3 bg-gray-900/85 text-white px-2 sm:px-3 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-[11px] font-bold">Habis</span>' : ''}
          </div>
          <div class="flex-1 flex flex-col justify-between min-w-0 sm:p-4">
            <div>
              <h3 class="font-bold text-gray-900 text-sm sm:text-base truncate">${escapeHtml(item.name)}</h3>
              <p class="text-xs text-gray-500 mt-0.5 sm:mt-1 line-clamp-2">${escapeHtml(item.description || '')}</p>
            </div>
            <div class="pt-2.5 sm:pt-3 flex items-center justify-between gap-2">
              <span class="font-extrabold text-[#c92a2a] text-sm sm:text-base whitespace-nowrap">${formatRupiah(item.price)}</span>
              ${avail ? `
                <button type="button" data-menu-idx="${idx}" class="bg-[#c92a2a] hover:bg-[#b02222] text-white px-3.5 sm:px-4 py-1.5 rounded-full text-xs font-semibold transition-all shadow-sm shrink-0">
                  + Tambah
                </button>
              ` : `
                <button type="button" disabled class="bg-gray-100 text-gray-400 px-3 sm:px-4 py-1.5 rounded-full text-xs font-semibold cursor-not-allowed shrink-0">
                  ${!isOpen ? 'Tutup' : 'Habis'}
                </button>
              `}
            </div>
          </div>
        </div>
      `;
    }).join('');

    containerEl.querySelectorAll('[data-menu-idx]').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = items[Number(btn.dataset.menuIdx)];
        if (item) openCustomizeModal(item);
      });
    });
  }

  // --- Client-Side Image Compression ---
  function compressImage(file, maxDim = 1000, quality = 0.8) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith('image/')) {
        return reject(new Error('Pilih file gambar (JPG/PNG/WEBP).'));
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
      reader.onload = (ev) => {
        const img = new Image();
        img.onerror = () => reject(new Error('Format gambar tidak didukung.'));
        img.onload = () => {
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width >= height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  return {
    formatRupiah,
    escapeHtml,
    getUser,
    getToken,
    setAuth,
    clearAuth,
    saveGuestProfile,
    getGuestProfile,
    apiFetch,
    getConfig,
    getMenuData,
    invalidateCache,
    showToast,
    getCart,
    saveCart,
    clearCart,
    addToCart,
    updateCartQty,
    getCartSummary,
    updateCartBadges,
    addRecentOrder,
    removeRecentOrder,
    getRecentOrders,
    renderNavbar,
    renderFooter,
    renderStickyCart,
    openCustomizeModal,
    renderMenuGrid,
    compressImage
  };
})();
