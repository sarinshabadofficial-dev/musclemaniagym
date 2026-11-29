const path = require('path'), fs = require('fs'), express = require('express'), helmet = require('helmet'), session = require('express-session');
const db = require('./db'), settings = require('./settings'), storage = require('./storage'), secret = require('./secret'), translate = require('./i18n');
const SqliteStore = require('./sessionStore')(session);

const assetVersion = () => { try { return Math.floor(fs.statSync(path.join(__dirname, '..', 'public', 'app.css')).mtimeMs / 1000); } catch (e) { return 1; } };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const colours = s => {
  const a = /^#[0-9a-f]{6}$/i.test(s.accent || '') ? s.accent : '#e32636', n = parseInt(a.slice(1), 16);
  const lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  const hex = (value, fallback) => /^#[0-9a-f]{6}$/i.test(value || '') ? value : fallback;
  const font = ['Inter','Arial','Georgia','Verdana','Trebuchet MS'].includes(s.editor_font) ? s.editor_font : 'Inter';
  const heading = ['Archivo Black','Arial Black','Georgia','Inter'].includes(s.editor_heading_font) ? s.editor_heading_font : 'Archivo Black';
  const radius = ['0px','8px','14px','22px','999px'].includes(s.editor_button_radius) ? s.editor_button_radius : '999px';
  return { accent: a, on: lum > 0.55 ? '#0a0a0a' : '#ffffff', bg: hex(s.editor_bg, '#0a0a0a'), text: hex(s.editor_text, '#ffffff'), font, heading, radius };
};

exports.createApp = () => {
  db.migrate();
  const app = express(), prod = process.env.NODE_ENV === 'production';
  app.set('view engine', 'ejs'); app.set('views', path.join(__dirname, '..', 'views')); app.set('trust proxy', 1);
  app.use(helmet({
    referrerPolicy: { policy: 'same-origin' },
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },   // Razorpay may open bank pop-ups
    contentSecurityPolicy: { directives: {
      defaultSrc: ["'self'"], scriptSrc: ["'self'", 'https://checkout.razorpay.com'],
      frameSrc: ["'self'", 'https://api.razorpay.com', 'https://checkout.razorpay.com'],
      connectSrc: ["'self'", 'https://api.razorpay.com', 'https://lumberjack.razorpay.com', 'https://checkout.razorpay.com'],
      imgSrc: ["'self'", 'data:', 'https:'], styleSrc: ["'self'", 'https://fonts.googleapis.com'], fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
      styleSrcAttr: ["'unsafe-inline'"], formAction: ["'self'", 'https://api.razorpay.com'],
      upgradeInsecureRequests: prod ? [] : null,
    } },
  }));
  // Webhook needs the raw body for signature verification, so it is mounted before body parsers.
  app.use('/webhooks/razorpay', express.raw({ type: 'application/json' }), require('./routes/webhook'));
  app.use(express.urlencoded({ extended: false })); app.use(express.json());
  app.use('/static', express.static(path.join(__dirname, '..', 'public'), { maxAge: '1d' }));
  app.use('/uploads', express.static(storage.dir, { maxAge: '30d', immutable: true }));
  app.use(session({
    store: new SqliteStore(), secret: secret(), resave: false, saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax', secure: 'auto', maxAge: 14 * 864e5 },
  }));
  app.use((req, res, next) => {   // CSRF defence: reject cross-site form posts
    if (req.method === 'GET' || req.method === 'HEAD') return next();
    const blocked = () => res.status(403).send('Cross-origin request blocked');
    if (req.get('sec-fetch-site') === 'cross-site') return blocked();
    const o = req.get('origin');   // browsers may send the literal string "null"
    if (o && o !== 'null') { try { if (new URL(o).host !== req.get('host')) return blocked(); } catch (e) { return blocked(); } }
    next();
  });
  const wrap = f => (q, s, n) => f(q, s).catch(n);
  app.get('/theme.css', wrap(async (q, s) => { const c = colours(await settings.all()); s.set('Cache-Control', 'no-cache').type('css').send(`:root{--accent:${c.accent};--on:${c.on};--bg:${c.bg};--text:${c.text};--body:${JSON.stringify(c.font)},system-ui,sans-serif;--display:${JSON.stringify(c.heading)},Arial,sans-serif}button,.btn{border-radius:${c.radius}}`); }));
  app.get('/favicon.svg', wrap(async (q, s) => {   // generated icon (first letter on the accent colour) until a logo/favicon is uploaded
    const st = await settings.all(), c = colours(st), ch = esc((st.app_name || 'G').trim().charAt(0).toUpperCase() || 'G');
    s.set('Cache-Control', 'no-cache').type('image/svg+xml').send(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${c.accent}"/><text x="32" y="47" font-family="Arial Black,Arial,sans-serif" font-size="40" font-weight="900" text-anchor="middle" fill="${c.on}">${ch}</text></svg>`);
  }));
  app.get('/favicon.ico', wrap(async (q, s) => { const st = await settings.all(); s.redirect(302, st.favicon_url || st.logo_url || '/favicon.svg'); }));

  let ready = false;   // first run: send the owner to /setup until an owner account exists
  app.use(async (req, res, next) => {
    try {
      if (!ready) ready = !!(await db.query("select 1 from users where role='owner' limit 1")).rows[0];
      const onSetup = req.path === '/setup';
      if (!ready && !onSetup) return res.redirect('/setup');
      if (ready && onSetup) return res.redirect('/');
      next();
    } catch (e) { next(e); }
  });
  app.use(async (req, res, next) => {
    try {
      const site = await settings.all(), blocks = {};
      site.app_name = site.app_name || 'Musclemania Unisex Gym';
      site.tagline = site.tagline || 'Strength. Discipline. Progress.';
      site.address = site.address || 'W672+MRM, Machhiwara–Rahon Highway, near Dussehra Ground, Machhiwara Sahib, Punjab 141115';
      site.phone = site.phone || '+91 98767 90126';
      site.whatsapp = site.whatsapp || '919876790126';
      (await db.query('select * from content_blocks order by sort,id')).rows.forEach(b => (blocks[b.slot] = blocks[b.slot] || []).push(b));
      const fmt = new Intl.NumberFormat('en-IN', { style: 'currency', currency: site.currency || 'INR' });
      Object.assign(res.locals, { site, blocks, path: req.path, lang: req.session.language === 'pa' ? 'pa' : 'en', t: key => translate(req.session.language === 'pa' ? 'pa' : 'en', key), v: assetVersion(),
        texts: s => (blocks[s] || []).filter(b => b.kind === 'text'), imgs: s => (blocks[s] || []).filter(b => b.kind === 'image'),
        user: req.session.user || null, money: p => fmt.format(p / 100),
        periodLabel: { month: 'month', quarter: '3 months', year: 'year' }, flash: null, title: '' });
      next();
    } catch (e) { next(e); }
  });
  app.use('/', require('./routes/setup'));
  app.use('/', require('./routes/public'));
  app.use('/', require('./routes/checkout'));
  app.use('/admin', require('./routes/admin'));
  app.use('/trainer', require('./routes/trainer'));
  app.use((req, res) => res.status(404).render('message', { title: 'Page not found', text: 'That page does not exist.' }));
  app.use((err, req, res, next) => {
    if (!err.expose) console.error(err);
    res.status(err.status || 500).render('message', {
      site: res.locals.site || {}, blocks: res.locals.blocks || {}, user: res.locals.user || null,
      periodLabel: {}, money: String, path: req.path, lang: 'en', t: key => translate('en', key), v: assetVersion(), title: 'Something went wrong',
      text: err.expose ? err.message : 'Please try again in a moment.' });
  });
  return app;
};
