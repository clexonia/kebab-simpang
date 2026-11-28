// Shared Admin Auth Guard, Sidebar (Desktop + Mobile Drawer with Close Button) & Helpers
window.KSAdmin = (function () {
  function ensureAdminAuth() {
    const user = KS.getUser();
    const token = KS.getToken();
    if (!user || !token || user.role !== 'admin') {
      window.location.replace('/login?redirect=' + encodeURIComponent(window.location.pathname));
      return null;
    }
    return user;
  }

  function formatIndoDate(date = new Date()) {
    return date.toLocaleDateString('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  }

  function renderSidebar(activeKey = 'orders') {
    const user = ensureAdminAuth();
    if (!user) return;

    const mount = document.getElementById('admin-sidebar-mount');
    if (!mount) return;
    mount.className = 'shrink-0';

    const navItems = [
      {
        key: 'orders',
        label: 'Pesanan Masuk',
        href: '/admin',
        icon: `<svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"></path></svg>`
      },
      {
        key: 'menu',
        label: 'Kelola Menu',
        href: '/admin/menu',
        icon: `<svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 10h16M4 14h16M4 18h16"></path></svg>`
      },
      {
        key: 'laporan',
        label: 'Laporan Penjualan',
        href: '/admin/laporan',
        icon: `<svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"></path></svg>`
      },
      {
        key: 'pengaturan',
        label: 'Pengaturan',
        href: '/admin/pengaturan',
        icon: `<svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path></svg>`
      }
    ];

    const buildNavHtml = () => navItems.map(item => {
      const active = item.key === activeKey;
      return `
        <a href="${item.href}" class="w-full px-4 py-3 rounded-xl flex items-center gap-3 text-sm transition-all ${active ? 'bg-[#c92a2a] text-white font-semibold shadow-sm' : 'text-gray-400 hover:text-white hover:bg-white/5 font-medium'}">
          ${item.icon}
          <span>${item.label}</span>
        </a>
      `;
    }).join('');

    const footerProfileHtml = `
      <div class="bg-white/5 rounded-2xl p-3.5 flex items-center justify-between gap-2">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-8 h-8 rounded-full bg-amber-500 text-white font-extrabold flex items-center justify-center text-xs shrink-0">
            ${KS.escapeHtml((user.name || 'A').charAt(0).toUpperCase())}
          </div>
          <div class="min-w-0">
            <div class="text-xs font-bold text-white truncate">${KS.escapeHtml(user.name || 'Admin')}</div>
            <button type="button" class="ks-admin-logout text-[11px] text-gray-400 hover:text-red-400 transition-colors">Keluar</button>
          </div>
        </div>
        <a href="/" title="Lihat Website Pembeli" class="text-gray-400 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition-colors shrink-0">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"></path></svg>
        </a>
      </div>
    `;

    mount.innerHTML = `
      <!-- Mobile Admin Topbar -->
      <div class="md:hidden bg-[#1c1917] text-white px-4 h-16 flex items-center justify-between sticky top-0 z-40 no-print shadow-md">
        <a href="/admin" class="flex items-center gap-2.5">
          <div class="w-8 h-8 rounded-lg bg-[#c92a2a] text-white font-extrabold flex items-center justify-center text-xs">KS</div>
          <div>
            <div class="font-extrabold text-xs tracking-tight leading-none">KEBAB SIMPANG</div>
            <div class="text-[10px] text-gray-400 mt-0.5">Admin Panel</div>
          </div>
        </a>
        <div class="flex items-center gap-2">
          <a href="/" class="text-[11px] font-semibold text-gray-300 bg-white/10 px-3 py-1.5 rounded-lg">Ke Toko</a>
          <button type="button" id="admin-mobile-open" aria-label="Menu Admin" class="p-2 rounded-lg bg-white/10 text-white">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16"></path></svg>
          </button>
        </div>
      </div>

      <!-- Mobile Drawer -->
      <div id="admin-mobile-drawer" class="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 hidden md:hidden no-print">
        <aside class="w-72 max-w-[82vw] bg-[#1c1917] text-white h-full p-5 flex flex-col justify-between shadow-2xl">
          <div class="space-y-6">
            <div class="flex items-center justify-between">
              <a href="/admin" class="flex items-center gap-3">
                <div class="w-9 h-9 rounded-lg bg-[#c92a2a] text-white font-extrabold flex items-center justify-center text-sm">KS</div>
                <div>
                  <div class="font-extrabold text-sm tracking-tight text-white">KEBAB SIMPANG</div>
                  <div class="text-[11px] text-gray-400">Admin Panel</div>
                </div>
              </a>
              <button type="button" id="admin-mobile-close" class="w-8 h-8 rounded-lg bg-white/10 text-gray-300 flex items-center justify-center font-bold">✕</button>
            </div>
            <div class="space-y-1.5 pt-1">
              ${buildNavHtml()}
            </div>
          </div>
          ${footerProfileHtml}
        </aside>
      </div>

      <!-- Desktop Sidebar -->
      <aside class="w-64 bg-[#1c1917] text-white flex-col justify-between shrink-0 p-5 hidden md:flex min-h-screen sticky top-0 h-screen no-print">
        <div class="space-y-6">
          <a href="/admin" class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-lg bg-[#c92a2a] text-white font-extrabold flex items-center justify-center text-sm">KS</div>
            <div>
              <div class="font-extrabold text-sm tracking-tight text-white">KEBAB SIMPANG</div>
              <div class="text-[11px] text-gray-400">Admin Panel</div>
            </div>
          </a>
          <div class="space-y-1.5 pt-2">
            ${buildNavHtml()}
          </div>
        </div>
        ${footerProfileHtml}
      </aside>
    `;

    const openBtn = document.getElementById('admin-mobile-open');
    const closeBtn = document.getElementById('admin-mobile-close');
    const drawer = document.getElementById('admin-mobile-drawer');
    if (openBtn && drawer) {
      openBtn.addEventListener('click', () => drawer.classList.remove('hidden'));
      if (closeBtn) closeBtn.addEventListener('click', () => drawer.classList.add('hidden'));
      drawer.addEventListener('click', (e) => {
        if (e.target === drawer) drawer.classList.add('hidden');
      });
    }

    mount.querySelectorAll('.ks-admin-logout').forEach(btn => {
      btn.addEventListener('click', () => {
        KS.clearAuth();
        window.location.href = '/login';
      });
    });
  }

  return {
    ensureAdminAuth,
    formatIndoDate,
    renderSidebar
  };
})();
