/* ============================================
   MINU CAKE — MAIN.JS
   Auth + Cart + Wishlist + Slideshow + UI
   ============================================ */

'use strict';

/* ── HELPERS ── */
const $ = (s, ctx = document) => ctx.querySelector(s);
const $$ = (s, ctx = document) => [...ctx.querySelectorAll(s)];

/* ── STORAGE ── */
const store = {
  get: (k) => JSON.parse(localStorage.getItem(k) || 'null'),
  set: (k, v) => localStorage.setItem(k, JSON.stringify(v)),
  del: (k) => localStorage.removeItem(k),
};

/* ============================================
   WEATHER WIDGET — Open-Meteo API (no key needed)
   Fetches current weather for Hanoi, VN
   ============================================ */
const Weather = {
  // WMO weather code → emoji + label
  WMO: {
    0:  { icon: '☀️',  label: 'Clear' },
    1:  { icon: '🌤️', label: 'Mostly Clear' },
    2:  { icon: '⛅',  label: 'Partly Cloudy' },
    3:  { icon: '☁️',  label: 'Overcast' },
    45: { icon: '🌫️', label: 'Foggy' },
    48: { icon: '🌫️', label: 'Icy Fog' },
    51: { icon: '🌦️', label: 'Light Drizzle' },
    53: { icon: '🌦️', label: 'Drizzle' },
    55: { icon: '🌧️', label: 'Heavy Drizzle' },
    61: { icon: '🌧️', label: 'Light Rain' },
    63: { icon: '🌧️', label: 'Rain' },
    65: { icon: '🌧️', label: 'Heavy Rain' },
    71: { icon: '❄️',  label: 'Light Snow' },
    73: { icon: '❄️',  label: 'Snow' },
    75: { icon: '❄️',  label: 'Heavy Snow' },
    80: { icon: '🌦️', label: 'Showers' },
    81: { icon: '🌧️', label: 'Heavy Showers' },
    82: { icon: '⛈️', label: 'Violent Showers' },
    95: { icon: '⛈️', label: 'Thunderstorm' },
    96: { icon: '⛈️', label: 'Hail Storm' },
    99: { icon: '⛈️', label: 'Heavy Hail' },
  },

  async fetch() {
    try {
      // Hanoi coordinates: 21.0285°N, 105.8542°E
      const url = 'https://api.open-meteo.com/v1/forecast'
        + '?latitude=21.0285&longitude=105.8542'
        + '&current=temperature_2m,weathercode,relative_humidity_2m'
        + '&timezone=Asia%2FBangkok';

      const res = await fetch(url);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();

      const temp  = Math.round(data.current.temperature_2m);
      const code  = data.current.weathercode;
      const humid = data.current.relative_humidity_2m;
      const wmo   = this.WMO[code] || { icon: '🌡️', label: 'Unknown' };

      this.render(temp, wmo.icon, wmo.label, humid);
    } catch (err) {
      // Silently fail — don't break the page
      const el = document.getElementById('topbar-weather');
      if (el) el.style.display = 'none';
    }
  },

  render(temp, icon, label, humid) {
    const iconEl = document.getElementById('weather-icon');
    const textEl = document.getElementById('weather-text');
    if (!iconEl || !textEl) return;

    iconEl.textContent = icon;
    textEl.innerHTML =
      `<span class="weather-temp">${temp}°C</span>`
      + `<span class="weather-desc">${label} · 💧${humid}%</span>`;
  },
};

/* ============================================
   TOAST
   ============================================ */
function showToast(msg, type = 'success') {
  let t = document.getElementById('mc-toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'mc-toast';
    t.className = 'mc-toast';
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.className = `mc-toast ${type}`;
  t.classList.add('show');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove('show'), 3000);
}

/* ============================================
   AUTH
   ============================================ */
const Auth = {
  getUsers: () => store.get('mc_users') || [],
  saveUsers: (u) => store.set('mc_users', u),
  getCurrent: () => store.get('mc_current'),
  setCurrent: (u) => store.set('mc_current', u),
  logout() {
    store.del('mc_current');
    Header.renderAuth();
    showToast('Signed out successfully!', 'info');
  },
  login(email, pw) {
    const user = this.getUsers().find(u => u.email === email && u.password === pw);
    if (!user) return { ok: false, msg: '❌ Incorrect email or password.' };
    this.setCurrent({ name: user.name, email: user.email });
    return { ok: true, user };
  },
  register(data) {
    const users = this.getUsers();
    if (users.find(u => u.email === data.email)) return { ok: false, msg: '❌ Email already registered.' };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) return { ok: false, msg: '❌ Invalid email address.' };
    if (data.password.length < 6) return { ok: false, msg: '❌ Password must be at least 6 characters.' };
    if (data.password !== data.password2) return { ok: false, msg: '❌ Passwords do not match.' };
    users.push({ name: data.name, email: data.email, phone: data.phone, password: data.password });
    this.saveUsers(users);
    this.setCurrent({ name: data.name, email: data.email });
    return { ok: true };
  }
};

/* ── Auth Modal ── */
const AuthModal = {
  el: null,
  init() {
    this.el = document.getElementById('auth-modal');
    if (!this.el) return;
    this.el.querySelector('.auth-overlay').addEventListener('click', () => this.close());
    this.el.querySelector('.auth-close').addEventListener('click', () => this.close());
  },
  open(tab = 'login') {
    this.el.classList.add('open');
    document.body.style.overflow = 'hidden';
    this.switchTab(tab);
    this.clearErrors();
  },
  close() {
    this.el.classList.remove('open');
    document.body.style.overflow = '';
  },
  switchTab(tab) {
    $$('.auth-tab', this.el).forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
    $$('.auth-form', this.el).forEach(f => f.classList.toggle('hidden', f.id !== `form-${tab}`));
    this.clearErrors();
  },
  clearErrors() {
    $$('.auth-error', this.el).forEach(e => e.textContent = '');
  },
  handleLogin() {
    const email = $('#login-email').value.trim();
    const pw    = $('#login-pw').value;
    if (!email || !pw) { $('#login-err').textContent = '⚠️ Please fill in all fields.'; return; }
    const res = Auth.login(email, pw);
    if (!res.ok) { $('#login-err').textContent = res.msg; return; }
    this.close();
    Header.renderAuth();
    showToast(`Welcome back, ${res.user.name}! 🎂`);
  },
  handleRegister() {
    const data = {
      name:      $('#reg-name').value.trim(),
      email:     $('#reg-email').value.trim(),
      phone:     $('#reg-phone').value.trim(),
      password:  $('#reg-pw').value,
      password2: $('#reg-pw2').value,
    };
    if (!data.name || !data.email || !data.phone || !data.password || !data.password2) {
      $('#reg-err').textContent = '⚠️ Please fill in all fields.'; return;
    }
    const res = Auth.register(data);
    if (!res.ok) { $('#reg-err').textContent = res.msg; return; }
    this.close();
    Header.renderAuth();
    showToast(`Account created! Welcome, ${data.name} 🌸`);
  },
};

/* ============================================
   CART
   ============================================ */
const Cart = {
  get: () => store.get('mc_cart') || [],
  save: (c) => store.set('mc_cart', c),
  count: () => Cart.get().reduce((s, i) => s + i.quantity, 0),
  total: () => Cart.get().reduce((s, i) => s + i.price * i.quantity, 0),

  add(item) {
    const cart = this.get();
    const ex = cart.find(i => i.id === item.id);
    if (ex) ex.quantity++;
    else cart.push({ ...item, quantity: 1 });
    this.save(cart);
    Header.updateBadges();
    CartDrawer.render();
    showToast(`${item.name} added to cart! 🛒`);
  },
  remove(id) {
    this.save(this.get().filter(i => i.id !== id));
    Header.updateBadges();
    CartDrawer.render();
  },
  changeQty(id, delta) {
    const cart = this.get();
    const item = cart.find(i => i.id === id);
    if (!item) return;
    item.quantity += delta;
    if (item.quantity <= 0) return this.remove(id);
    this.save(cart);
    Header.updateBadges();
    CartDrawer.render();
  },
};

const CartDrawer = {
  el: null, overlay: null,
  init() {
    this.el = document.getElementById('cart-drawer');
    this.overlay = document.getElementById('cart-overlay');
    if (!this.el) return;
    this.overlay.addEventListener('click', () => this.close());
    $('#cart-close').addEventListener('click', () => this.close());
  },
  open() { this.el.classList.add('open'); this.overlay.classList.add('open'); document.body.style.overflow = 'hidden'; this.render(); },
  close() { this.el.classList.remove('open'); this.overlay.classList.remove('open'); document.body.style.overflow = ''; },
  render() {
    const cart = Cart.get();
    const body = $('#cart-body');
    if (cart.length === 0) {
      body.innerHTML = `<div class="cart-empty-msg"><div class="empty-icon">🛒</div><p>Your cart is empty</p></div>`;
      $('#cart-total').textContent = '0 ₫';
      return;
    }
    body.innerHTML = cart.map(item => `
      <div class="cart-item">
        <img class="cart-item-img" src="${item.image}" alt="${item.name}" />
        <div class="cart-item-info">
          <div class="cart-item-name">${item.name}</div>
          <div class="cart-item-price">${(item.price * item.quantity).toLocaleString('vi-VN')} ₫</div>
        </div>
        <div class="cart-qty">
          <button class="qty-btn" onclick="Cart.changeQty('${item.id}',-1)">−</button>
          <span class="qty-num">${item.quantity}</span>
          <button class="qty-btn" onclick="Cart.changeQty('${item.id}',1)">+</button>
        </div>
        <button class="cart-item-remove" onclick="Cart.remove('${item.id}')">✕</button>
      </div>
    `).join('');
    $('#cart-total').textContent = Cart.total().toLocaleString('vi-VN') + ' ₫';
  },
};

/* ============================================
   WISHLIST
   ============================================ */
const Wishlist = {
  get: () => store.get('mc_wish') || [],
  save: (w) => store.set('mc_wish', w),
  count: () => Wishlist.get().length,

  has: (id) => Wishlist.get().some(i => i.id === id),
  toggle(item) {
    const list = this.get();
    const idx = list.findIndex(i => i.id === item.id);
    if (idx >= 0) { list.splice(idx, 1); showToast('Removed from wishlist', 'info'); }
    else { list.push(item); showToast('Added to wishlist ❤️'); }
    this.save(list);
    Header.updateBadges();
    this.updateButtons();
    WishModal.render();
  },
  remove(id) {
    this.save(this.get().filter(i => i.id !== id));
    Header.updateBadges();
    this.updateButtons();
    WishModal.render();
  },
  updateButtons() {
    $$('.card-wish').forEach(btn => {
      const id = btn.dataset.id;
      btn.classList.toggle('active', this.has(id));
      btn.textContent = this.has(id) ? '❤️' : '🤍';
    });
  },
};

const WishModal = {
  el: null,
  init() {
    this.el = document.getElementById('wishlist-modal');
    if (!this.el) return;
    this.el.querySelector('.wish-overlay').addEventListener('click', () => this.close());
    this.el.querySelector('.wish-close').addEventListener('click', () => this.close());
  },
  open() { this.el.classList.add('open'); document.body.style.overflow = 'hidden'; this.render(); },
  close() { this.el.classList.remove('open'); document.body.style.overflow = ''; },
  render() {
    const list = Wishlist.get();
    const body = $('#wish-body');
    if (list.length === 0) {
      body.innerHTML = `<div class="wish-empty"><div class="wish-empty-icon">🤍</div><p>Your wishlist is empty</p></div>`;
      return;
    }
    body.innerHTML = `<div class="wish-grid">${list.map(item => `
      <div class="wish-item">
        <img src="${item.image}" alt="${item.name}" />
        <div class="wish-item-info">
          <div class="wish-item-name">${item.name}</div>
          <div class="wish-item-price">${item.price.toLocaleString('vi-VN')} ₫</div>
          <div class="wish-item-actions">
            <button class="btn-wish-cart" onclick="Cart.add(${JSON.stringify(item).replace(/"/g,"'")});WishModal.close()">Add to Cart</button>
            <button class="btn-wish-remove" onclick="Wishlist.remove('${item.id}')">✕</button>
          </div>
        </div>
      </div>
    `).join('')}</div>`;
  },
};

/* ============================================
   HEADER
   ============================================ */
const Header = {
  updateBadges() {
    const cartBadge = document.getElementById('cart-badge');
    const wishBadge = document.getElementById('wish-badge');
    const cc = Cart.count();
    const wc = Wishlist.count();
    if (cartBadge) { cartBadge.textContent = cc; cartBadge.style.display = cc > 0 ? 'flex' : 'none'; }
    if (wishBadge) { wishBadge.textContent = wc; wishBadge.style.display = wc > 0 ? 'flex' : 'none'; }
  },
  renderAuth() {
    const user = Auth.getCurrent();
    const wrap = document.getElementById('hdr-auth-wrap');
    if (!wrap) return;
    if (user) {
      wrap.innerHTML = `
        <div style="display:flex;align-items:center;gap:8px;">
          <button class="user-pill" onclick="AuthModal.open('login')">
            <div class="user-avatar">${user.name.charAt(0).toUpperCase()}</div>
            <span>${user.name.split(' ').slice(-1)[0]}</span>
          </button>
          <button class="hdr-btn" onclick="Auth.logout()" title="Sign out" style="font-size:0.8rem;width:36px;height:36px;">↩</button>
        </div>`;
    } else {
      wrap.innerHTML = `
        <div class="hdr-auth">
          <button class="btn-login" onclick="AuthModal.open('login')">Sign In</button>
          <button class="btn-signup" onclick="AuthModal.open('register')">Sign Up</button>
        </div>`;
    }
  },
};

/* ============================================
   HERO SLIDESHOW
   ============================================ */
const HeroSlider = {
  track: null, dots: [], current: 0, total: 3, timer: null,
  init() {
    this.track = document.getElementById('slides-track');
    this.dots = $$('.dot');
    if (!this.track) return;
    this.start();
  },
  go(idx) {
    this.current = (idx + this.total) % this.total;
    this.track.style.transform = `translateX(-${this.current * 100}%)`;
    this.dots.forEach((d, i) => d.classList.toggle('active', i === this.current));
  },
  next() { this.go(this.current + 1); },
  prev() { this.go(this.current - 1); },
  start() { this.timer = setInterval(() => this.next(), 4500); },
  pause() { clearInterval(this.timer); },
};

/* ============================================
   REVIEWS SLIDESHOW
   ============================================ */
const ReviewSlider = {
  track: null, current: 0, perView: 3,
  init() {
    this.track = document.getElementById('reviews-track');
    if (!this.track) return;
    this.calcPerView();
    window.addEventListener('resize', () => this.calcPerView());
  },
  calcPerView() {
    this.perView = window.innerWidth < 768 ? 1 : window.innerWidth < 1024 ? 2 : 3;
  },
  go(dir) {
    const cards = this.track.children.length;
    const max = Math.max(0, cards - this.perView);
    this.current = Math.max(0, Math.min(this.current + dir, max));
    const w = this.track.children[0].offsetWidth + 24;
    this.track.style.transform = `translateX(-${this.current * w}px)`;
  },
};

/* ============================================
   CATEGORY TABS (product filter)
   ============================================ */
function initCategoryTabs() {
  $$('.cat-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      $$('.cat-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      const cat = tab.dataset.cat;
      $$('.product-card').forEach(card => {
        const match = cat === 'all' || card.dataset.cat === cat;
        card.style.display = match ? '' : 'none';
      });
    });
  });
}

/* ============================================
   TOGGLE PASSWORD VISIBILITY
   ============================================ */
function togglePw(id, btn) {
  const input = document.getElementById(id);
  input.type = input.type === 'password' ? 'text' : 'password';
  btn.textContent = input.type === 'password' ? '👁' : '🙈';
}

/* ============================================
   INIT
   ============================================ */
document.addEventListener('DOMContentLoaded', () => {
  AuthModal.init();
  CartDrawer.init();
  WishModal.init();
  HeroSlider.init();
  ReviewSlider.init();
  Header.renderAuth();
  Header.updateBadges();
  Wishlist.updateButtons();
  initCategoryTabs();
  Weather.fetch(); // 🌤️ Load Hanoi weather from Open-Meteo
});
