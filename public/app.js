// ═══════════════════════════════════════════════════════════
//  Baron Sneakers — App Logic
//  public/app.js
// ═══════════════════════════════════════════════════════════

'use strict';

// ── State ────────────────────────────────────────────────
let currentFilter = 'all';
let currentSort   = '';
let allProducts   = [];
let qaParseResult = null;
let selectedSize  = null;
let toastTimer    = null;

// ── Init ─────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  updateAuthUI();
  updateCartBadge();
  renderCartBody();
  loadHomeProducts();

  // If already admin-logged-in (token still valid), show admin btn
  if (API.isAdmin()) {
    document.getElementById('nb-admin').style.display = '';
  }
});

// ── Page Router ───────────────────────────────────────────
function go(p) {
  if (p === 'admin' && !API.isAdmin()) {
    openModal('admin-login-modal');
    setTimeout(() => {
      const el = document.getElementById('admin-email-input');
      if (el) el.focus();
    }, 320);
    return;
  }

  document.querySelectorAll('.page').forEach(el => el.classList.remove('active'));
  document.getElementById('page-' + p).classList.add('active');
  document.querySelectorAll('.nb').forEach(b => b.classList.remove('on'));
  const nb = document.getElementById('nb-' + p);
  if (nb) nb.classList.add('on');
  window.scrollTo({ top: 0, behavior: 'smooth' });

  if (p === 'shop')  loadShopProducts();
  if (p === 'admin') loadAdminDashboard();
}

// ── Products ──────────────────────────────────────────────
async function loadHomeProducts() {
  try {
    const products = await API.getProducts({ limit: 4 });
    allProducts = products;
    renderGrid('home-grid', products);
  } catch (err) {
    document.getElementById('home-grid').innerHTML =
      `<p style="color:var(--muted)">Could not load products. ${err.message}</p>`;
  }
}

async function loadShopProducts() {
  document.getElementById('shop-grid').innerHTML =
    '<div class="skeleton"></div>'.repeat(6);

  try {
    const params = {};
    if (currentFilter && currentFilter !== 'all') params.brand = currentFilter;
    if (currentSort) params.sort = currentSort;

    const products = await API.getProducts(params);
    allProducts = products;
    renderGrid('shop-grid', products);
    document.getElementById('rcount').textContent =
      `${products.length} result${products.length !== 1 ? 's' : ''}`;
  } catch (err) {
    document.getElementById('shop-grid').innerHTML =
      `<p style="color:var(--muted)">Could not load products. ${err.message}</p>`;
  }
}

function filterBy(f, btn) {
  currentFilter = f;
  document.querySelectorAll('.fchip').forEach(b => b.classList.remove('on'));
  btn.classList.add('on');
  loadShopProducts();
}

function sortBy(v) {
  currentSort = v;
  loadShopProducts();
}

function renderGrid(containerId, products) {
  const grid = document.getElementById(containerId);
  if (!products.length) {
    grid.innerHTML = '<p style="color:var(--muted);padding:20px 0">No products found.</p>';
    return;
  }
  grid.innerHTML = products.map(cardHTML).join('');
}

const TAG_COLORS = { NEW:'#a3e635', HOT:'#ff4545', LIMITED:'#ffd93d', SALE:'#38bdf8' };

function cardHTML(p) {
  const tag = p.tag
    ? `<span class="ptag" style="background:${TAG_COLORS[p.tag]}">${p.tag}</span>` : '';
  const img = p.images && p.images.length
    ? `<img src="${p.images[0]}" alt="${p.name}" class="pcard-img" onerror="this.style.display='none'">`
    : `<div class="pcard-placeholder">👟</div>`;
  return `
    <div class="pcard" onclick="openProduct('${p.id}')">
      <div class="pimg">${img}${tag}
        <div class="poverlay">
          <button class="atcbtn" onclick="event.stopPropagation();quickAddToCart('${p.id}')">Add to Cart</button>
        </div>
      </div>
      <div class="pinfo">
        <div class="pname">${p.name}</div>
        <div class="pcw">${p.colorway || ''}</div>
        <div class="pfooter">
          <span class="pprice">GHS ${Number(p.retail_price).toLocaleString()}</span>
          <span class="psizes">39–45</span>
        </div>
      </div>
    </div>`;
}

// ── Product Detail ─────────────────────────────────────────
async function openProduct(id) {
  selectedSize = null;
  openModal('pd-modal');
  document.getElementById('pd-content').innerHTML =
    '<div style="padding:40px;text-align:center;color:var(--muted)">Loading...</div>';

  try {
    const p = await API.getProduct(id);
    const tag = p.tag
      ? `<span class="pdtag" style="background:${TAG_COLORS[p.tag]}">${p.tag}</span>` : '';

    const sizes = Object.entries(p.sizes || {}).map(([s, q]) => `
      <button class="sbtn${q === 0 ? ' out' : ''}"
        onclick="selectSize(${s},this)" ${q === 0 ? 'disabled' : ''}>
        ${s}${q > 0 ? `<span style="font-size:9px;color:var(--muted);display:block">${q}</span>` : ''}
      </button>`).join('');

    const img = p.images && p.images.length
      ? `<img src="${p.images[0]}" alt="${p.name}" style="width:100%;height:100%;object-fit:cover">`
      : `<div style="font-size:7rem;display:flex;align-items:center;justify-content:center;height:100%">👟</div>`;

    document.getElementById('pd-content').innerHTML = `
      <div class="pdgrid">
        <div class="pdimg">${img}</div>
        <div class="pdinfo">
          ${tag}
          <div class="pdname">${p.name}</div>
          <div class="pdcw">${p.colorway || ''}</div>
          <div class="pdprice">GHS ${Number(p.retail_price).toLocaleString()}</div>
          <div class="slabel">Select Size</div>
          <div class="sgrid" id="size-grid-${p.id}">${sizes}</div>
          <button class="pdadd" onclick="addToCartFromDetail('${p.id}')">Add to Cart</button>
          <div class="pdmeta">
            <div class="metarow"><span class="mkey">SKU</span><span class="mono" style="font-size:11px">${p.sku}</span></div>
            <div class="metarow"><span class="mkey">Brand</span><span>${p.brand || '—'}</span></div>
            <div class="metarow"><span class="mkey">Delivery (Accra)</span><span>GHS 30</span></div>
          </div>
        </div>
      </div>`;
  } catch (err) {
    document.getElementById('pd-content').innerHTML =
      `<div style="padding:40px;text-align:center;color:var(--muted)">Failed to load product.</div>`;
  }
}

function selectSize(s, btn) {
  selectedSize = s;
  document.querySelectorAll('.sbtn').forEach(b => b.classList.remove('sel'));
  btn.classList.add('sel');
}

async function quickAddToCart(productId) {
  try {
    const p = await API.getProduct(productId);
    // Find first available size
    const firstSize = Object.entries(p.sizes || {}).find(([, q]) => q > 0)?.[0];
    if (!firstSize) { showToast('No stock available', 'err'); return; }
    API.addToCart(p, firstSize);
    updateCartBadge();
    renderCartBody();
    showToast(`${p.name} (Sz ${firstSize}) added to cart ✓`);
  } catch (err) {
    showToast('Could not add to cart', 'err');
  }
}

async function addToCartFromDetail(productId) {
  if (!selectedSize) { showToast('Please select a size first', 'err'); return; }
  try {
    const p = await API.getProduct(productId);
    API.addToCart(p, selectedSize);
    updateCartBadge();
    renderCartBody();
    closeModal('pd-modal');
    showToast(`${p.name} (Sz ${selectedSize}) added to cart ✓`);
  } catch {
    showToast('Could not add to cart', 'err');
  }
}

// ── Cart ──────────────────────────────────────────────────
function updateCartBadge() {
  const count = API.cartCount();
  const badge = document.getElementById('cbadge');
  badge.textContent = count;
  badge.style.display = count > 0 ? 'flex' : 'none';
}

function renderCartBody() {
  const cart   = API.getCart();
  const body   = document.getElementById('cart-body');
  const footer = document.getElementById('cart-footer');

  if (!cart.length) {
    body.innerHTML = '<div class="cempty">🛒<br><br>Your cart is empty.<br>Add some fresh kicks!</div>';
    footer.style.display = 'none';
    return;
  }

  body.innerHTML = cart.map(i => `
    <div class="citem">
      <div class="cthumb">${i.image ? `<img src="${i.image}" style="width:100%;height:100%;object-fit:cover;border-radius:6px">` : '👟'}</div>
      <div class="cinfo">
        <div class="cname">${i.name}${i.size ? ` · Sz ${i.size}` : ''}</div>
        <div class="cprice">GHS ${(i.unit_price * i.qty).toLocaleString()}</div>
      </div>
      <div class="cqty">
        <button class="qbtn" onclick="changeQty('${i.key}',-1)">−</button>
        <span>${i.qty}</span>
        <button class="qbtn" onclick="changeQty('${i.key}',1)">+</button>
      </div>
    </div>`).join('');

  const sub = API.cartTotal();
  document.getElementById('cart-sub').textContent   = `GHS ${sub.toLocaleString()}`;
  document.getElementById('cart-total').textContent  = `GHS ${(sub + 30).toLocaleString()}`;
  footer.style.display = 'block';
}

function changeQty(key, d) {
  const cart = API.getCart();
  const item = cart.find(i => i.key === key);
  if (!item) return;
  API.updateCartQty(key, item.qty + d);
  updateCartBadge();
  renderCartBody();
}

function openDrawer() {
  document.getElementById('doverlay').classList.add('open');
  document.getElementById('drawer').classList.add('open');
}
function closeDrawer() {
  document.getElementById('doverlay').classList.remove('open');
  document.getElementById('drawer').classList.remove('open');
}

// ── Checkout ──────────────────────────────────────────────
function startCheckout(method) {
  const cart  = API.getCart();
  if (!cart.length) { showToast('Your cart is empty', 'err'); return; }
  closeDrawer();

  const total = API.cartTotal() + 30;
  const body  = document.getElementById('checkout-body');
  document.getElementById('checkout-title').textContent = 'Checkout';

  body.innerHTML = `
    <div class="fg"><label class="flabel">Full Name *</label><input class="finput" id="co-name" type="text" placeholder="Your name"></div>
    <div class="fg"><label class="flabel">Phone Number *</label><input class="finput" id="co-phone" type="tel" placeholder="0244 000 000"></div>
    <div class="fg"><label class="flabel">Email (for receipt)</label><input class="finput" id="co-email" type="email" placeholder="you@example.com"></div>
    <div class="fg"><label class="flabel">Delivery Address</label><input class="finput" id="co-address" type="text" placeholder="Area, Street, Accra"></div>
    <div class="info-box" style="margin:12px 0">
      ${method === 'momo'
        ? '📱 A MoMo prompt will be sent to your phone after placing the order.'
        : '💳 You will be redirected to Paystack to complete payment securely.'}
      <br>Total: <strong>GHS ${total.toLocaleString()}</strong>
    </div>
    <div class="error-box" id="co-err" style="display:none"></div>
    <div class="mbtns">
      <button class="mbtnp" onclick="placeOrder('${method}')">
        ${method === 'momo' ? 'Place Order & Pay via MoMo' : `Pay GHS ${total.toLocaleString()} →`}
      </button>
      <button class="mbtno" onclick="closeModal('checkout-modal')">Cancel</button>
    </div>`;

  openModal('checkout-modal');
}

async function placeOrder(method) {
  const name    = document.getElementById('co-name').value.trim();
  const phone   = document.getElementById('co-phone').value.trim();
  const email   = document.getElementById('co-email').value.trim();
  const address = document.getElementById('co-address').value.trim();
  const errEl   = document.getElementById('co-err');

  if (!name || !phone) {
    errEl.textContent = 'Name and phone number are required.';
    errEl.style.display = 'block';
    return;
  }

  errEl.style.display = 'none';
  const btn = document.querySelector('#checkout-body .mbtnp');
  btn.textContent = 'Placing order...';
  btn.disabled = true;

  const cart = API.getCart();

  try {
    const order = await API.placeOrder({
      customer_name:    name,
      customer_email:   email || null,
      customer_phone:   phone,
      delivery_address: address || null,
      payment_method:   method,
      items: cart.map(i => ({
        product_id: i.product_id,
        size:       i.size,
        qty:        i.qty
      }))
    });

    // If card, initialize Paystack
    if (method === 'card' && email) {
      try {
        const pay = await API.initializePayment(email, order.total, order.order_id);
        if (pay.authorization_url) {
          window.location.href = pay.authorization_url;
          return;
        }
      } catch {
        // Continue to success screen even if Paystack fails in dev
      }
    }

    API.clearCart();
    updateCartBadge();
    renderCartBody();

    document.getElementById('checkout-title').textContent = 'Order Confirmed!';
    document.getElementById('checkout-body').innerHTML = `
      <div class="success">
        <div class="success-icon">✅</div>
        <div class="success-h">Order Placed!</div>
        <p class="success-p">
          Order <strong>${order.order_number}</strong> received.<br>
          Total: <strong>GHS ${Number(order.total).toLocaleString()}</strong><br>
          We'll contact you on <strong>${phone}</strong> to confirm delivery.
        </p>
        <button class="mbtnp" style="padding:12px 28px" onclick="closeModal('checkout-modal')">Done</button>
      </div>`;

  } catch (err) {
    errEl.textContent = err.message || 'Order failed. Please try again.';
    errEl.style.display = 'block';
    btn.textContent = 'Try Again';
    btn.disabled = false;
  }
}

// ── Auth ──────────────────────────────────────────────────
function updateAuthUI() {
  const user = API.getUser();
  const btn  = document.getElementById('auth-btn');
  if (user) {
    btn.textContent = user.name ? `Hi, ${user.name.split(' ')[0]}` : 'Account';
  } else {
    btn.textContent = 'Sign In';
  }
}

function openAuth() {
  if (API.isLoggedIn()) {
    API.logout();
    updateAuthUI();
    showToast('Signed out');
    return;
  }
  showLoginForm();
  openModal('auth-modal');
}

function showLoginForm() {
  document.getElementById('auth-title').textContent = 'Sign In';
  document.getElementById('auth-body').innerHTML = `
    <div class="fg"><label class="flabel">Email</label>
      <input class="finput" type="email" id="login-email" placeholder="you@example.com" onkeydown="if(event.key==='Enter')doLogin()">
    </div>
    <div class="fg"><label class="flabel">Password</label>
      <input class="finput" type="password" id="login-pw" placeholder="••••••••" onkeydown="if(event.key==='Enter')doLogin()">
    </div>
    <div class="error-box" id="login-err" style="display:none"></div>
    <div class="mbtns">
      <button class="mbtnp" id="login-btn" onclick="doLogin()">Sign In</button>
    </div>
    <div class="divider">or</div>
    <button class="mbtno" style="width:100%;padding:12px;text-align:center" onclick="showRegisterForm()">Create Account</button>
    <p class="mhelper">Wholesale? <span onclick="closeModal('auth-modal');openModal('wmodal')">Apply here →</span></p>`;
}

function showRegisterForm() {
  document.getElementById('auth-title').textContent = 'Create Account';
  document.getElementById('auth-body').innerHTML = `
    <div class="fg"><label class="flabel">Full Name</label>
      <input class="finput" type="text" id="reg-name" placeholder="Your name">
    </div>
    <div class="fg"><label class="flabel">Email</label>
      <input class="finput" type="email" id="reg-email" placeholder="you@example.com">
    </div>
    <div class="fg"><label class="flabel">Password</label>
      <input class="finput" type="password" id="reg-pw" placeholder="Create a password (min 6 chars)" onkeydown="if(event.key==='Enter')doRegister()">
    </div>
    <div class="error-box" id="reg-err" style="display:none"></div>
    <div class="mbtns">
      <button class="mbtnp" id="reg-btn" onclick="doRegister()">Create Account</button>
    </div>
    <p class="mhelper">Already have an account? <span onclick="showLoginForm()">Sign in →</span></p>`;
}

async function doLogin() {
  const email = document.getElementById('login-email').value.trim();
  const pw    = document.getElementById('login-pw').value;
  const err   = document.getElementById('login-err');
  const btn   = document.getElementById('login-btn');

  if (!email || !pw) { err.textContent = 'Email and password required.'; err.style.display = 'block'; return; }
  err.style.display = 'none';
  btn.textContent = 'Signing in...'; btn.disabled = true;

  try {
    await API.login(email, pw);
    updateAuthUI();
    closeModal('auth-modal');
    showToast('Welcome back! ✓');
  } catch (e) {
    err.textContent = e.message;
    err.style.display = 'block';
    btn.textContent = 'Sign In'; btn.disabled = false;
  }
}

async function doRegister() {
  const name  = document.getElementById('reg-name').value.trim();
  const email = document.getElementById('reg-email').value.trim();
  const pw    = document.getElementById('reg-pw').value;
  const err   = document.getElementById('reg-err');
  const btn   = document.getElementById('reg-btn');

  if (!name || !email || !pw) { err.textContent = 'All fields required.'; err.style.display = 'block'; return; }
  err.style.display = 'none';
  btn.textContent = 'Creating...'; btn.disabled = true;

  try {
    await API.register(name, email, pw);
    err.style.cssText = 'display:block;color:var(--green);background:rgba(0,232,122,.08);border-color:rgba(0,232,122,.2)';
    err.textContent = '✓ Account created! Check your email to confirm.';
    btn.textContent = 'Created!';
  } catch (e) {
    err.textContent = e.message;
    err.style.display = 'block';
    btn.textContent = 'Create Account'; btn.disabled = false;
  }
}

// ── Admin Auth ─────────────────────────────────────────────
async function doAdminLogin() {
  const email = document.getElementById('admin-email-input').value.trim();
  const pw    = document.getElementById('admin-pw-input').value;
  const err   = document.getElementById('admin-login-err');
  const btn   = document.getElementById('admin-login-btn');

  if (!email || !pw) {
    err.textContent = '✗ Email and password are required.';
    err.style.display = 'block';
    return;
  }

  err.style.display = 'none';
  btn.textContent = 'Signing in...';
  btn.disabled = true;

  try {
    await API.adminLogin(email, pw);

    document.getElementById('admin-email-input').value = '';
    document.getElementById('admin-pw-input').value = '';
    document.getElementById('admin-label').textContent = email;
    document.getElementById('nb-admin').style.display = '';

    closeModal('admin-login-modal');
    showToast('Welcome back, Baron 👑');

    document.querySelectorAll('.page').forEach(el => el.classList.remove('active'));
    document.getElementById('page-admin').classList.add('active');
    document.querySelectorAll('.nb').forEach(b => b.classList.remove('on'));
    document.getElementById('nb-admin').classList.add('on');

    loadAdminDashboard();
    window.scrollTo({ top: 0, behavior: 'smooth' });

  } catch (e) {
    err.textContent = '✗ ' + (e.message || 'Incorrect email or password.');
    err.style.display = 'block';
    document.getElementById('admin-pw-input').value = '';
    document.getElementById('admin-pw-input').focus();
    btn.textContent = 'Access Admin Panel →';
    btn.disabled = false;
  }
}

function doAdminLogout() {
  API.adminLogout();
  document.getElementById('nb-admin').style.display = 'none';
  go('home');
  showToast('Logged out of admin panel');
}

// ── Admin Dashboard ────────────────────────────────────────
async function loadAdminDashboard() {
  // Load stats
  try {
    const stats = await API.getAdminStats();
    document.getElementById('stat-revenue').textContent  = `${Number(stats.total_revenue).toLocaleString()}`;
    document.getElementById('stat-orders').textContent   = stats.total_orders;
    document.getElementById('stat-products').textContent = `${stats.published_products} / ${stats.total_products}`;
    document.getElementById('stat-rate').textContent     = '22.8';
  } catch { /* silently fail */ }

  // Load recent orders
  try {
    const orders = await API.getAdminOrders({ limit: 5 });
    const tbody  = document.getElementById('recent-orders-body');
    if (!orders.length) {
      tbody.innerHTML = '<tr><td colspan="5" style="color:var(--muted);text-align:center;padding:16px">No orders yet</td></tr>';
      return;
    }
    tbody.innerHTML = orders.map(o => `
      <tr>
        <td class="mono" style="font-size:11.5px">${o.order_number}</td>
        <td>${o.customer_name}</td>
        <td class="mono">GHS ${Number(o.total).toLocaleString()}</td>
        <td>${o.payment_method || '—'}</td>
        <td>${statusBadge(o.payment_status)}</td>
      </tr>`).join('');
  } catch { /* silently fail */ }
}

async function loadAdminProducts() {
  const tbody = document.getElementById('admin-product-table');
  tbody.innerHTML = '<tr><td colspan="6" style="color:var(--muted);text-align:center;padding:20px">Loading...</td></tr>';
  try {
    const products = await API.getAdminProducts();
    if (!products.length) {
      tbody.innerHTML = '<tr><td colspan="6" style="color:var(--muted);text-align:center;padding:20px">No products yet</td></tr>';
      return;
    }
    tbody.innerHTML = products.map(p => {
      const stock = p.total_stock || 0;
      const st = stock === 0 ? 'sold_out' : stock < 5 ? 'low_stock' : p.status;
      return `<tr>
        <td>${p.name}</td>
        <td class="mono" style="font-size:11.5px">${Number(p.cfa_price).toLocaleString()} CFA</td>
        <td style="font-family:var(--display);font-weight:600">GHS ${Number(p.retail_price).toLocaleString()}</td>
        <td class="mono">${stock} pairs</td>
        <td>${statusBadge(st)}</td>
        <td>
          <button style="background:none;border:none;color:var(--muted);cursor:pointer;font-size:12px"
            onclick="toggleProductStatus('${p.id}','${p.status}')">
            ${p.status === 'published' ? 'Unpublish' : 'Publish'}
          </button>
        </td>
      </tr>`;
    }).join('');
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="6" style="color:var(--red);padding:16px">${err.message}</td></tr>`;
  }
}

async function loadAdminOrders() {
  const tbody = document.getElementById('all-orders-body');
  tbody.innerHTML = '<tr><td colspan="7" style="color:var(--muted);text-align:center;padding:20px">Loading...</td></tr>';
  try {
    const orders = await API.getAdminOrders({ limit: 100 });
    if (!orders.length) {
      tbody.innerHTML = '<tr><td colspan="7" style="color:var(--muted);text-align:center;padding:20px">No orders yet</td></tr>';
      return;
    }
    tbody.innerHTML = orders.map(o => `
      <tr>
        <td class="mono" style="font-size:11.5px">${o.order_number}</td>
        <td>${o.customer_name}</td>
        <td class="mono">${o.customer_phone}</td>
        <td class="mono">GHS ${Number(o.total).toLocaleString()}</td>
        <td>${o.payment_method || '—'}</td>
        <td>${statusBadge(o.order_status)}</td>
        <td>
          <select class="sortsel" style="font-size:11px;padding:4px 6px"
            onchange="updateOrderStatus('${o.id}', this.value)">
            <option value="">Update</option>
            <option value="paid">Paid</option>
            <option value="processing">Processing</option>
            <option value="shipped">Shipped</option>
            <option value="delivered">Delivered</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </td>
      </tr>`).join('');
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="7" style="color:var(--red);padding:16px">${err.message}</td></tr>`;
  }
}

async function loadAdminSettings() {
  try {
    const s = await API.getSettings();
    if (s.exchange_rate)   document.getElementById('set-rate').value     = s.exchange_rate;
    if (s.markup_pct)      document.getElementById('set-markup').value   = s.markup_pct;
    if (s.round_to)        document.getElementById('set-round').value    = s.round_to;
    if (s.moq)             document.getElementById('set-moq').value      = s.moq;
    if (s.shipping_accra)  document.getElementById('set-ship-accra').value = s.shipping_accra;
    if (s.shipping_other)  document.getElementById('set-ship-other').value = s.shipping_other;
    if (s.whatsapp_number) document.getElementById('set-whatsapp').value = s.whatsapp_number;
  } catch { /* silently fail */ }
}

async function saveSettings() {
  try {
    await API.updateSettings({
      exchange_rate:   document.getElementById('set-rate').value,
      markup_pct:      document.getElementById('set-markup').value,
      round_to:        document.getElementById('set-round').value,
      moq:             document.getElementById('set-moq').value,
      shipping_accra:  document.getElementById('set-ship-accra').value,
      shipping_other:  document.getElementById('set-ship-other').value,
      whatsapp_number: document.getElementById('set-whatsapp').value
    });
    showToast('Settings saved ✓');
  } catch (err) {
    showToast(err.message, 'err');
  }
}

async function toggleProductStatus(id, currentStatus) {
  const newStatus = currentStatus === 'published' ? 'draft' : 'published';
  try {
    await API.updateProduct(id, { status: newStatus });
    showToast(`Product ${newStatus} ✓`);
    loadAdminProducts();
  } catch (err) {
    showToast(err.message, 'err');
  }
}

async function updateOrderStatus(id, status) {
  if (!status) return;
  try {
    await API.updateOrderStatus(id, { order_status: status });
    showToast(`Order updated to ${status} ✓`);
    loadAdminOrders();
  } catch (err) {
    showToast(err.message, 'err');
  }
}

function showAtab(tab, btn) {
  ['dashboard','products','orders','settings'].forEach(t => {
    const el = document.getElementById('atab-' + t);
    if (el) el.style.display = t === tab ? '' : 'none';
  });
  document.querySelectorAll('.anbtn').forEach(b => b.classList.remove('on'));
  if (btn) btn.classList.add('on');

  if (tab === 'products') loadAdminProducts();
  if (tab === 'orders')   loadAdminOrders();
  if (tab === 'settings') loadAdminSettings();
}

function statusBadge(status) {
  const map = {
    published:   ['b-pub',  'Published'],
    paid:        ['b-paid', 'Paid'],
    pending:     ['b-pend', 'Pending'],
    draft:       ['b-draft','Draft'],
    sold_out:    ['b-out',  'Sold Out'],
    low_stock:   ['b-pend', 'Low Stock'],
    processing:  ['b-pub',  'Processing'],
    shipped:     ['b-paid', 'Shipped'],
    delivered:   ['b-paid', 'Delivered'],
    cancelled:   ['b-out',  'Cancelled']
  };
  const [cls, label] = map[status] || ['b-draft', status];
  return `<span class="badge ${cls}">● ${label}</span>`;
}

// ── Quick Add from WhatsApp ────────────────────────────────
async function qaStep1() {
  const text   = document.getElementById('qa-text').value.trim();
  const rate   = document.getElementById('qa-rate').value;
  const markup = document.getElementById('qa-markup').value;

  if (!text) { showToast('Please paste a supplier message', 'err'); return; }

  const btn = document.querySelector('#qa-step1 .mbtnp');
  btn.textContent = 'Parsing...'; btn.disabled = true;

  try {
    const result = await API.parseWhatsApp(text, rate, markup);
    qaParseResult = result.parsed;

    const p = result.parsed;
    document.getElementById('qa-preview').innerHTML = `
      <div class="qarow"><span class="qakey">Parsed CFA Price</span><span class="qaval">${Number(p.cfa_price).toLocaleString()} CFA</span></div>
      <div class="qarow"><span class="qakey">Rate Used</span><span class="qaval">${p.exchange_rate}</span></div>
      <div class="qarow"><span class="qakey">GHS Cost</span><span class="qaval">GHS ${Number(p.ghs_cost).toLocaleString()}</span></div>
      <div class="qarow"><span class="qakey">Markup</span><span class="qaval">${p.markup_pct}%</span></div>
      <div class="qarow"><span class="qakey">Suggested Retail</span><span class="qaval g">GHS ${Number(p.retail_price).toLocaleString()}</span></div>
      <div class="qarow"><span class="qakey">Wholesale Price</span><span class="qaval">GHS ${Number(p.wholesale_price).toLocaleString()}</span></div>`;

    if (p.guessed_name) document.getElementById('qa-name').value = p.guessed_name;

    // Duplicates
    const dups = result.possible_duplicates || [];
    document.getElementById('qa-dups').innerHTML = dups.length
      ? dups.map(d => `
          <div class="dupitem" onclick="showToast('Opening ${d.name} for update — coming in full build')">
            <div class="dupthumb">👟</div>
            <div><div class="dupname">${d.name}</div><div class="dupprice">GHS ${Number(d.retail_price).toLocaleString()}</div></div>
            <span style="font-size:10px;color:var(--yellow);margin-left:auto;font-family:var(--mono)">Update?</span>
          </div>`).join('')
      : '<p style="color:var(--muted);font-size:12.5px;margin-bottom:10px">✓ No duplicates found — safe to create new.</p>';

    // Size qty inputs
    document.getElementById('qa-sizes').innerHTML = [39,40,41,42,43,44,45].map(s => `
      <div style="text-align:center">
        <div class="mono" style="font-size:10px;color:var(--muted);margin-bottom:4px">${s}</div>
        <input type="number" min="0" value="0" style="width:48px;padding:6px;background:var(--panel2);border:1px solid var(--border);border-radius:6px;color:#fff;text-align:center;font-family:var(--mono);font-size:13px" id="qa-size-${s}">
      </div>`).join('');

    document.getElementById('qa-step1').style.display = 'none';
    document.getElementById('qa-step2').style.display = '';

  } catch (err) {
    showToast(err.message || 'Parse failed', 'err');
  } finally {
    btn.textContent = 'Parse & Preview →'; btn.disabled = false;
  }
}

async function qaPublish() {
  if (!qaParseResult) return;

  const name = document.getElementById('qa-name').value.trim();
  if (!name) { showToast('Product name is required', 'err'); return; }

  const sizes = {};
  [39,40,41,42,43,44,45].forEach(s => {
    sizes[s] = parseInt(document.getElementById(`qa-size-${s}`)?.value || 0);
  });

  const errEl = document.getElementById('qa-err');
  const btn   = document.getElementById('qa-publish-btn');
  errEl.style.display = 'none';
  btn.textContent = 'Publishing...'; btn.disabled = true;

  try {
    await API.createProduct({
      name,
      colorway:       document.getElementById('qa-color').value.trim(),
      brand:          document.getElementById('qa-brand').value.trim(),
      style:          document.getElementById('qa-style').value,
      tag:            document.getElementById('qa-tag').value || null,
      cfa_price:      qaParseResult.cfa_price,
      exchange_rate:  qaParseResult.exchange_rate,
      markup_pct:     qaParseResult.markup_pct,
      moq:            6,
      sizes,
      status:         'published'
    });

    showToast(`${name} published! ✓`);
    closeModal('qamodal');
    qaReset();

    // Refresh products if on admin products tab
    loadAdminProducts();

  } catch (err) {
    errEl.textContent = err.message;
    errEl.style.display = 'block';
    btn.textContent = '✓ Publish Product'; btn.disabled = false;
  }
}

function qaReset() {
  qaParseResult = null;
  document.getElementById('qa-step1').style.display = '';
  document.getElementById('qa-step2').style.display = 'none';
  document.getElementById('qa-text').value = '';
  document.getElementById('qa-name').value = '';
  document.getElementById('qa-color').value = '';
  document.getElementById('qa-brand').value = '';
}

// ── Wholesale ─────────────────────────────────────────────
async function submitWholesale() {
  const data = {
    business_name:   document.getElementById('ws-biz').value.trim(),
    contact_name:    document.getElementById('ws-name').value.trim(),
    email:           document.getElementById('ws-email').value.trim(),
    whatsapp:        document.getElementById('ws-wa').value.trim(),
    expected_volume: parseInt(document.getElementById('ws-vol').value) || null
  };

  if (!data.business_name || !data.contact_name || !data.email || !data.whatsapp) {
    showToast('Please fill all required fields', 'err');
    return;
  }

  try {
    await API.applyWholesale(data);
    showToast('Application submitted! We\'ll contact you within 24h. ✓');
    closeModal('wmodal');
  } catch (err) {
    showToast(err.message || 'Submission failed', 'err');
  }
}

// ── Modals ─────────────────────────────────────────────────
function openModal(id)  { document.getElementById(id).classList.add('open'); }
function closeModal(id) { document.getElementById(id).classList.remove('open'); }

document.addEventListener('click', e => {
  if (e.target.classList.contains('moverlay')) {
    e.target.classList.remove('open');
  }
});

// ── Toast ──────────────────────────────────────────────────
function showToast(msg, type = 'ok') {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className   = 'show' + (type === 'err' ? ' err' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.className = '', 3000);
}
