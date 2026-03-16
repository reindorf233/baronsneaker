require('dotenv').config();

const express    = require('express');
const cors       = require('cors');
const path       = require('path');
const bcrypt     = require('bcryptjs');
const jwt        = require('jsonwebtoken');
const multer     = require('multer');
const { createClient } = require('@supabase/supabase-js');

const app  = express();
const PORT = process.env.PORT || 3000;

// ── Supabase clients ─────────────────────────────────────────
// Public client  — respects RLS (used for customer-facing reads)
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_ANON_KEY
);

// Service client — bypasses RLS (used for admin writes)
const supabaseAdmin = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

// ── Middleware ───────────────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Multer — memory storage (we upload straight to Supabase Storage)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Only image files are allowed'));
  }
});

// ── Helpers ───────────────────────────────────────────────────
const JWT_SECRET = process.env.JWT_SECRET || 'baron-secret-change-me';

// Round price to nearest N (default 10)
function roundPrice(price, roundTo = 10) {
  return Math.round(price / roundTo) * roundTo;
}

// Calculate retail price from CFA
function calcRetailPrice(cfaPrice, rate, markupPct, roundTo = 10) {
  const ghsCost    = cfaPrice * rate;
  const withMarkup = ghsCost * (1 + markupPct / 100);
  return roundPrice(withMarkup, roundTo);
}

// ── Auth middleware ───────────────────────────────────────────
function requireAdmin(req, res, next) {
  const auth  = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'No token provided' });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    if (payload.role !== 'admin') throw new Error('Not admin');
    req.admin = payload;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

function requireUser(req, res, next) {
  const auth  = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'No token provided' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}


// ════════════════════════════════════════════════════════════
//  ADMIN AUTH
// ════════════════════════════════════════════════════════════

// POST /api/admin/login
app.post('/api/admin/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password required' });
  }

  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPass  = process.env.ADMIN_PASSWORD;

  if (
    email.trim().toLowerCase() !== adminEmail.toLowerCase() ||
    password !== adminPass
  ) {
    return res.status(401).json({ error: 'Incorrect email or password' });
  }

  const token = jwt.sign(
    { role: 'admin', email: adminEmail },
    JWT_SECRET,
    { expiresIn: '12h' }
  );

  res.json({ token, email: adminEmail });
});


// ════════════════════════════════════════════════════════════
//  CUSTOMER AUTH  (uses Supabase Auth)
// ════════════════════════════════════════════════════════════

// POST /api/auth/register
app.post('/api/auth/register', async (req, res) => {
  const { name, email, password, phone } = req.body || {};
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Name, email and password required' });
  }

  // 1. Create Supabase auth user
  const { data: authData, error: authError } = await supabase.auth.signUp({
    email,
    password
  });
  if (authError) return res.status(400).json({ error: authError.message });

  // 2. Create profile row
  const { error: profileError } = await supabaseAdmin
    .from('users')
    .insert({ id: authData.user.id, name, email, phone: phone || null });

  if (profileError) return res.status(400).json({ error: profileError.message });

  res.json({ success: true, message: 'Account created. Check email to confirm.' });
});


// POST /api/auth/login
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password required' });
  }

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return res.status(401).json({ error: 'Invalid email or password' });

  // Fetch profile
  const { data: profile } = await supabase
    .from('users')
    .select('*')
    .eq('id', data.user.id)
    .single();

  const token = jwt.sign(
    {
      role: 'customer',
      id:   data.user.id,
      email: data.user.email,
      name:  profile?.name || email.split('@')[0],
      is_wholesale: profile?.is_wholesale || false
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );

  res.json({
    token,
    user: {
      id: data.user.id,
      name: profile?.name,
      email: data.user.email,
      is_wholesale: profile?.is_wholesale || false
    }
  });
});


// ════════════════════════════════════════════════════════════
//  PRODUCTS — Public
// ════════════════════════════════════════════════════════════

// GET /api/products  — published products (public)
app.get('/api/products', async (req, res) => {
  const { brand, tag, sort, limit } = req.query;

  let query = supabase
    .from('products')
    .select('id, sku, name, brand, colorway, style, retail_price, wholesale_price, images, sizes, total_stock, tag, status, moq')
    .eq('status', 'published');

  if (brand) query = query.ilike('brand', brand);
  if (tag)   query = query.eq('tag', tag.toUpperCase());

  if (sort === 'price-asc')  query = query.order('retail_price', { ascending: true });
  else if (sort === 'price-desc') query = query.order('retail_price', { ascending: false });
  else if (sort === 'name-asc')   query = query.order('name', { ascending: true });
  else query = query.order('created_at', { ascending: false });

  if (limit) query = query.limit(parseInt(limit));

  const { data, error } = await query;
  if (error) return res.status(500).json({ error: error.message });

  res.json(data);
});

// GET /api/products/:id  — single product detail (public)
app.get('/api/products/:id', async (req, res) => {
  const { data, error } = await supabase
    .from('products')
    .select('*')
    .eq('id', req.params.id)
    .eq('status', 'published')
    .single();

  if (error || !data) return res.status(404).json({ error: 'Product not found' });
  res.json(data);
});


// ════════════════════════════════════════════════════════════
//  PRODUCTS — Admin CRUD
// ════════════════════════════════════════════════════════════

// GET /api/admin/products  — all products including drafts
app.get('/api/admin/products', requireAdmin, async (req, res) => {
  const { data, error } = await supabaseAdmin
    .from('products')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});


// POST /api/admin/products  — create product
app.post('/api/admin/products', requireAdmin, async (req, res) => {
  const {
    name, brand, model, colorway, style, description, supplier_notes,
    cfa_price, exchange_rate, markup_pct, moq,
    sizes, tag, status
  } = req.body;

  if (!name || !cfa_price) {
    return res.status(400).json({ error: 'Name and CFA price required' });
  }

  // Fetch settings for defaults
  const { data: settingsRows } = await supabaseAdmin.from('settings').select('*');
  const settings = {};
  (settingsRows || []).forEach(r => { settings[r.key] = r.value; });

  const rate      = parseFloat(exchange_rate || settings.exchange_rate || 22.8);
  const markup    = parseFloat(markup_pct    || settings.markup_pct    || 30);
  const roundTo   = parseInt(settings.round_to || 10);
  const moqVal    = parseInt(moq             || settings.moq           || 6);
  const cfa       = parseFloat(cfa_price);

  const retailPrice     = calcRetailPrice(cfa, rate, markup, roundTo);
  const wholesalePrice  = roundPrice(cfa * rate, roundTo);

  // Generate SKU
  const skuBase = (name.substring(0,4) + (colorway || '').substring(0,2)).toUpperCase().replace(/\s/g,'');
  const sku     = `${skuBase}-${Date.now().toString().slice(-4)}`;

  // Check duplicate SKU / similar product
  const { data: existing } = await supabaseAdmin
    .from('products')
    .select('id, name, cfa_price, sku')
    .ilike('name', `%${name.split(' ').slice(0,3).join('%')}%`);

  const { data, error } = await supabaseAdmin
    .from('products')
    .insert({
      sku,
      name,
      brand:           brand || null,
      model:           model || null,
      colorway:        colorway || null,
      style:           style || null,
      description:     description || null,
      supplier_notes:  supplier_notes || null,
      cfa_price:       cfa,
      exchange_rate:   rate,
      markup_pct:      markup,
      retail_price:    retailPrice,
      wholesale_price: wholesalePrice,
      moq:             moqVal,
      sizes:           sizes || {"39":0,"40":0,"41":0,"42":0,"43":0,"44":0,"45":0},
      tag:             tag || null,
      status:          status || 'draft'
    })
    .select()
    .single();

  if (error) return res.status(400).json({ error: error.message });

  res.json({
    product: data,
    possible_duplicates: existing || []
  });
});


// PATCH /api/admin/products/:id  — update product
app.patch('/api/admin/products/:id', requireAdmin, async (req, res) => {
  const updates = { ...req.body };

  // Recalculate retail if pricing fields changed
  if (updates.cfa_price || updates.exchange_rate || updates.markup_pct) {
    const { data: existing } = await supabaseAdmin
      .from('products').select('*').eq('id', req.params.id).single();

    const cfa    = parseFloat(updates.cfa_price    || existing.cfa_price);
    const rate   = parseFloat(updates.exchange_rate || existing.exchange_rate);
    const markup = parseFloat(updates.markup_pct   || existing.markup_pct);

    const { data: settingsRows } = await supabaseAdmin.from('settings').select('*');
    const settings = {};
    (settingsRows || []).forEach(r => { settings[r.key] = r.value; });
    const roundTo = parseInt(settings.round_to || 10);

    updates.retail_price    = calcRetailPrice(cfa, rate, markup, roundTo);
    updates.wholesale_price = roundPrice(cfa * rate, roundTo);
    updates.cfa_price       = cfa;
    updates.exchange_rate   = rate;
    updates.markup_pct      = markup;
  }

  const { data, error } = await supabaseAdmin
    .from('products')
    .update(updates)
    .eq('id', req.params.id)
    .select()
    .single();

  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});


// DELETE /api/admin/products/:id
app.delete('/api/admin/products/:id', requireAdmin, async (req, res) => {
  const { error } = await supabaseAdmin
    .from('products')
    .delete()
    .eq('id', req.params.id);

  if (error) return res.status(400).json({ error: error.message });
  res.json({ success: true });
});


// ── Upload product images ─────────────────────────────────
// POST /api/admin/products/:id/images
app.post('/api/admin/products/:id/images', requireAdmin, upload.array('images', 10), async (req, res) => {
  if (!req.files || req.files.length === 0) {
    return res.status(400).json({ error: 'No images uploaded' });
  }

  const urls = [];

  for (const file of req.files) {
    const fileName  = `${req.params.id}/${Date.now()}-${file.originalname.replace(/\s/g, '_')}`;
    const { error: uploadError } = await supabaseAdmin
      .storage
      .from('product-images')
      .upload(fileName, file.buffer, { contentType: file.mimetype, upsert: true });

    if (uploadError) continue;

    const { data: urlData } = supabaseAdmin
      .storage
      .from('product-images')
      .getPublicUrl(fileName);

    urls.push(urlData.publicUrl);
  }

  if (urls.length === 0) {
    return res.status(500).json({ error: 'Failed to upload images' });
  }

  // Append URLs to product images array
  const { data: product } = await supabaseAdmin
    .from('products').select('images').eq('id', req.params.id).single();

  const existingImages = product?.images || [];
  const allImages = [...existingImages, ...urls];

  const { data, error } = await supabaseAdmin
    .from('products')
    .update({ images: allImages })
    .eq('id', req.params.id)
    .select()
    .single();

  if (error) return res.status(400).json({ error: error.message });
  res.json({ images: data.images });
});


// ── Quick Add: parse + preview (no save yet) ─────────────────
// POST /api/admin/quick-add/parse
app.post('/api/admin/quick-add/parse', requireAdmin, async (req, res) => {
  const { message, exchange_rate, markup_pct } = req.body;
  if (!message) return res.status(400).json({ error: 'Message required' });

  // Fetch settings for defaults
  const { data: settingsRows } = await supabaseAdmin.from('settings').select('*');
  const settings = {};
  (settingsRows || []).forEach(r => { settings[r.key] = r.value; });

  const rate    = parseFloat(exchange_rate || settings.exchange_rate || 22.8);
  const markup  = parseFloat(markup_pct   || settings.markup_pct   || 30);
  const roundTo = parseInt(settings.round_to || 10);

  // ── Parse CFA price ──────────────────────────────────────
  // Handles: "18.000", "18,000", "18000", "45.000 CFA"
  let cfaPrice = 0;
  const priceMatches = message.match(/\b(\d{1,3}(?:[.,]\d{3})+|\d{4,6})\b/g);
  if (priceMatches) {
    const numbers = priceMatches.map(m => parseInt(m.replace(/[.,]/g, '')));
    // Take the largest number that looks like a CFA price (2000–999999)
    const valid = numbers.filter(n => n >= 2000 && n <= 999999);
    if (valid.length > 0) cfaPrice = Math.max(...valid);
  }

  // ── Parse exchange rate override ─────────────────────────
  const rateMatch = message.match(/\b(22\.\d|23\.\d|21\.\d)\b/);
  const parsedRate = rateMatch ? parseFloat(rateMatch[0]) : rate;

  // ── Guess product name ───────────────────────────────────
  const nameMatch = message.match(/(air jordan[\s\w]+|nike[\s\w]+|yeezy[\s\w]+|dunk[\s\w]+|air max[\s\w]+|new balance[\s\w]+|jordan[\s\w]+|adidas[\s\w]+)/i);
  const guessedName = nameMatch
    ? nameMatch[0].trim().replace(/\b\w/g, l => l.toUpperCase()).substring(0, 50)
    : '';

  // ── Calculate prices ─────────────────────────────────────
  const ghsCost      = cfaPrice * parsedRate;
  const retailPrice  = calcRetailPrice(cfaPrice, parsedRate, markup, roundTo);
  const wholesalePrice = roundPrice(ghsCost, roundTo);

  // ── Find duplicates ──────────────────────────────────────
  let duplicates = [];
  if (cfaPrice > 0) {
    const { data: dups } = await supabaseAdmin
      .from('products')
      .select('id, name, colorway, cfa_price, retail_price, images')
      .gte('cfa_price', cfaPrice * 0.85)
      .lte('cfa_price', cfaPrice * 1.15)
      .eq('status', 'published')
      .limit(3);
    duplicates = dups || [];
  }

  res.json({
    parsed: {
      cfa_price:       cfaPrice,
      exchange_rate:   parsedRate,
      markup_pct:      markup,
      ghs_cost:        Math.round(ghsCost),
      retail_price:    retailPrice,
      wholesale_price: wholesalePrice,
      guessed_name:    guessedName
    },
    possible_duplicates: duplicates
  });
});


// ════════════════════════════════════════════════════════════
//  ORDERS — Customer
// ════════════════════════════════════════════════════════════

// POST /api/orders  — place an order
app.post('/api/orders', async (req, res) => {
  const {
    customer_name, customer_email, customer_phone,
    delivery_address, items, payment_method
  } = req.body;

  if (!customer_name || !customer_phone || !items || items.length === 0) {
    return res.status(400).json({ error: 'Name, phone and items are required' });
  }

  // Validate items and calculate total
  let subtotal = 0;
  const validatedItems = [];

  for (const item of items) {
    const { data: product, error } = await supabase
      .from('products')
      .select('id, name, retail_price, sizes, total_stock')
      .eq('id', item.product_id)
      .eq('status', 'published')
      .single();

    if (error || !product) {
      return res.status(400).json({ error: `Product not found: ${item.product_id}` });
    }

    const sizeStock = product.sizes?.[String(item.size)] || 0;
    if (sizeStock < item.qty) {
      return res.status(400).json({
        error: `Not enough stock for ${product.name} size ${item.size}. Only ${sizeStock} left.`
      });
    }

    subtotal += product.retail_price * item.qty;
    validatedItems.push({
      product_id:  product.id,
      name:        product.name,
      size:        item.size,
      qty:         item.qty,
      unit_price:  product.retail_price
    });
  }

  const shippingFee = 30; // Accra flat rate — extend later
  const total       = subtotal + shippingFee;

  // Create order
  const { data: order, error: orderError } = await supabaseAdmin
    .from('orders')
    .insert({
      customer_name,
      customer_email: customer_email || null,
      customer_phone,
      delivery_address: delivery_address || null,
      items:           validatedItems,
      subtotal,
      shipping_fee:    shippingFee,
      total,
      payment_method:  payment_method || 'momo',
      payment_status:  'pending',
      order_status:    'pending'
    })
    .select()
    .single();

  if (orderError) return res.status(500).json({ error: orderError.message });

  // Deduct stock for each item
  for (const item of validatedItems) {
    const { data: product } = await supabaseAdmin
      .from('products')
      .select('sizes')
      .eq('id', item.product_id)
      .single();

    const sizes = { ...product.sizes };
    sizes[String(item.size)] = Math.max(0, (sizes[String(item.size)] || 0) - item.qty);

    await supabaseAdmin
      .from('products')
      .update({ sizes })
      .eq('id', item.product_id);
  }

  res.json({
    success: true,
    order_number: order.order_number,
    total: order.total,
    order_id: order.id
  });
});


// ════════════════════════════════════════════════════════════
//  ORDERS — Admin
// ════════════════════════════════════════════════════════════

// GET /api/admin/orders
app.get('/api/admin/orders', requireAdmin, async (req, res) => {
  const { status, limit = 50 } = req.query;

  let query = supabaseAdmin
    .from('orders')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(parseInt(limit));

  if (status) query = query.eq('order_status', status);

  const { data, error } = await query;
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// PATCH /api/admin/orders/:id  — update order status
app.patch('/api/admin/orders/:id', requireAdmin, async (req, res) => {
  const { order_status, payment_status } = req.body;

  const updates = {};
  if (order_status)   updates.order_status   = order_status;
  if (payment_status) updates.payment_status = payment_status;

  const { data, error } = await supabaseAdmin
    .from('orders')
    .update(updates)
    .eq('id', req.params.id)
    .select()
    .single();

  if (error) return res.status(400).json({ error: error.message });
  res.json(data);
});


// ════════════════════════════════════════════════════════════
//  PAYMENTS — Paystack
// ════════════════════════════════════════════════════════════

// POST /api/payments/initialize
app.post('/api/payments/initialize', async (req, res) => {
  const { email, amount_ghs, order_id } = req.body;
  if (!email || !amount_ghs) {
    return res.status(400).json({ error: 'Email and amount required' });
  }

  const axios = require('axios');
  try {
    const response = await axios.post(
      'https://api.paystack.co/transaction/initialize',
      {
        email,
        amount: Math.round(amount_ghs * 100), // Paystack uses pesewas
        currency: 'GHS',
        reference: `BS-${order_id || Date.now()}`,
        channels: ['card', 'mobile_money', 'ussd', 'bank_transfer'],
        metadata: { order_id }
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
          'Content-Type': 'application/json'
        }
      }
    );

    const { authorization_url, access_code, reference } = response.data.data;
    res.json({ authorization_url, access_code, reference });
  } catch (err) {
    res.status(500).json({ error: err.response?.data?.message || 'Payment init failed' });
  }
});

// POST /api/payments/verify  — called after Paystack redirect
app.post('/api/payments/verify', async (req, res) => {
  const { reference } = req.body;
  if (!reference) return res.status(400).json({ error: 'Reference required' });

  const axios = require('axios');
  try {
    const response = await axios.get(
      `https://api.paystack.co/transaction/verify/${reference}`,
      { headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` } }
    );

    const txn = response.data.data;
    if (txn.status === 'success') {
      // Update order payment status
      const orderId = txn.metadata?.order_id;
      if (orderId) {
        await supabaseAdmin
          .from('orders')
          .update({
            payment_status: 'paid',
            order_status:   'paid',
            paystack_ref:   reference
          })
          .eq('id', orderId);
      }
      return res.json({ success: true, amount: txn.amount / 100 });
    }

    res.json({ success: false, status: txn.status });
  } catch (err) {
    res.status(500).json({ error: 'Verification failed' });
  }
});


// ════════════════════════════════════════════════════════════
//  SETTINGS — Admin
// ════════════════════════════════════════════════════════════

// GET /api/settings  — public read
app.get('/api/settings', async (req, res) => {
  const { data, error } = await supabase.from('settings').select('*');
  if (error) return res.status(500).json({ error: error.message });
  const obj = {};
  (data || []).forEach(r => { obj[r.key] = r.value; });
  res.json(obj);
});

// PATCH /api/admin/settings  — admin write
app.patch('/api/admin/settings', requireAdmin, async (req, res) => {
  const updates = req.body; // { exchange_rate: "23.1", markup_pct: "35", ... }

  const upserts = Object.entries(updates).map(([key, value]) => ({ key, value: String(value) }));

  const { error } = await supabaseAdmin
    .from('settings')
    .upsert(upserts, { onConflict: 'key' });

  if (error) return res.status(400).json({ error: error.message });
  res.json({ success: true });
});


// ════════════════════════════════════════════════════════════
//  WHOLESALE APPLICATIONS
// ════════════════════════════════════════════════════════════

// POST /api/wholesale/apply
app.post('/api/wholesale/apply', async (req, res) => {
  const { business_name, contact_name, email, whatsapp, expected_volume } = req.body;
  if (!business_name || !contact_name || !email || !whatsapp) {
    return res.status(400).json({ error: 'All fields required' });
  }

  const { error } = await supabaseAdmin
    .from('wholesale_applications')
    .insert({ business_name, contact_name, email, whatsapp, expected_volume: expected_volume || null });

  if (error) return res.status(400).json({ error: error.message });
  res.json({ success: true, message: 'Application received. We will contact you within 24 hours.' });
});

// GET /api/admin/wholesale — admin view applications
app.get('/api/admin/wholesale', requireAdmin, async (req, res) => {
  const { data, error } = await supabaseAdmin
    .from('wholesale_applications')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// PATCH /api/admin/wholesale/:id — approve/reject
app.patch('/api/admin/wholesale/:id', requireAdmin, async (req, res) => {
  const { status } = req.body; // 'approved' or 'rejected'
  if (!['approved', 'rejected'].includes(status)) {
    return res.status(400).json({ error: 'Status must be approved or rejected' });
  }

  const { data, error } = await supabaseAdmin
    .from('wholesale_applications')
    .update({ status })
    .eq('id', req.params.id)
    .select()
    .single();

  if (error) return res.status(400).json({ error: error.message });

  // If approved, update user's wholesale flag
  if (status === 'approved' && data.email) {
    await supabaseAdmin
      .from('users')
      .update({ is_wholesale: true, business_name: data.business_name, whatsapp: data.whatsapp })
      .eq('email', data.email);
  }

  res.json(data);
});


// ════════════════════════════════════════════════════════════
//  DASHBOARD STATS  — Admin
// ════════════════════════════════════════════════════════════

// GET /api/admin/stats
app.get('/api/admin/stats', requireAdmin, async (req, res) => {
  const [ordersRes, productsRes, pendingWholesaleRes] = await Promise.all([
    supabaseAdmin.from('orders').select('total, payment_status, created_at'),
    supabaseAdmin.from('products').select('status'),
    supabaseAdmin.from('wholesale_applications').select('id').eq('status', 'pending')
  ]);

  const orders   = ordersRes.data || [];
  const products = productsRes.data || [];

  const paidOrders  = orders.filter(o => o.payment_status === 'paid');
  const totalRevenue = paidOrders.reduce((s, o) => s + parseFloat(o.total || 0), 0);

  const today = new Date().toISOString().slice(0, 10);
  const todayOrders = orders.filter(o => o.created_at?.startsWith(today));

  res.json({
    total_revenue:       Math.round(totalRevenue),
    total_orders:        orders.length,
    today_orders:        todayOrders.length,
    published_products:  products.filter(p => p.status === 'published').length,
    draft_products:      products.filter(p => p.status === 'draft').length,
    total_products:      products.length,
    pending_wholesale:   pendingWholesaleRes.data?.length || 0
  });
});


// ════════════════════════════════════════════════════════════
//  SERVE FRONTEND
// ════════════════════════════════════════════════════════════
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});


// ════════════════════════════════════════════════════════════
//  START SERVER
// ════════════════════════════════════════════════════════════
// Export for Vercel serverless deployment
module.exports = app;

// Only start server locally, not on Vercel
if (process.env.NODE_ENV !== 'production') {
  app.listen(PORT, () => {
    console.log(`\n  Baron Sneakers server running`);
    console.log(`  Local:   http://localhost:${PORT}`);
    console.log(`  Admin:   http://localhost:${PORT} → footer → ADMIN LOGIN\n`);
  });
}
