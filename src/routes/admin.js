const r = require('express').Router(), bcrypt = require('bcryptjs');
const db = require('../db'), settings = require('../settings'), storage = require('../storage'), pay = require('../payments');
const v = require('../validators'), { requireRole } = require('../auth');
const wrap = f => (q, s, n) => f(q, s, n).catch(n);
const TABS = ['dashboard', 'editor', 'members', 'workouts', 'progress', 'referrals', 'content', 'products', 'plans', 'inquiries', 'orders', 'settings'];
const SLOTS = {
  home_hero: 'Home: big headline (heading = headline, text = intro)', hero_image: 'Home: hero background photo',
  home_top: 'Home: extra section (top)', home_bottom: 'Home: extra section (bottom)',
  about_hero: 'About: headline and intro', about_stats: 'About: stat cards (heading = number, text = label)', about_body: 'About: story text and photos',
  programs_hero: 'Programs: headline and intro', programs: 'Programs: program cards (heading = name, text = description)',
  trainers_hero: 'Trainers: headline and intro', trainers: 'Trainers: trainer cards (upload photo; heading = name, text = role)',
  membership_hero: 'Membership: headline and intro', shop_hero: 'Shop: headline and intro', contact_hero: 'Contact: headline and intro',
  footer: 'Footer: extra text' };
const back = (s, tab, msg) => s.redirect(`/admin/${tab}${msg ? '?msg=' + encodeURIComponent(msg) : ''}`);
const owner = requireRole('owner');
const up = storage.upload;

r.use(requireRole('owner', 'staff'));
r.get('/', (q, s) => s.redirect('/admin/dashboard'));

r.get('/:tab', wrap(async (q, s, n) => {
  const tab = q.params.tab; if (!TABS.includes(tab)) return n();
  if (tab === 'settings' && q.session.user.role !== 'owner') return s.status(403).render('message', { title: 'Owner only', text: 'Only the owner can change settings.' });
  const d = {}, Q = async sql => (await db.query(sql)).rows;
  if (tab === 'editor') {
    d.homeHero = (await db.query("select * from content_blocks where slot='home_hero' and kind='text' order by id limit 1")).rows[0] || { title: '', body: '' };
    d.heroImage = (await db.query("select * from content_blocks where slot='hero_image' and kind='image' order by sort,id limit 1")).rows[0] || null;
  }
  if (tab === 'dashboard') {
    d.stats = (await db.query(`select (select count(*) from inquiries where status='new') new_inq,
      (select count(*) from subscriptions where status='active' and expires_at>now()) active_subs,
      (select coalesce(sum(amount_paise),0) from orders where status='paid') revenue,
      (select count(*) from orders where status='paid') paid_orders,
      (select count(*) from users where role='customer') total_members,
      (select count(*) from subscriptions where status='active' and expires_at>now() and expires_at<=datetime('now','+7 days')) expiring_soon`)).rows[0];
  }
  if (tab === 'members') d.rows = await Q("select u.id,u.name,u.email,u.created_at,(select count(*) from subscriptions s where s.user_id=u.id and s.status='active' and s.expires_at>now()) active_memberships from users u where u.role='customer' order by u.created_at desc");
  if (tab === 'workouts') { d.rows = await Q('select w.*,u.name member_name,u.email member_email from workout_assignments w join users u on u.id=w.user_id order by w.created_at desc'); d.members = await Q("select id,name,email from users where role='customer' order by name"); }
  if (tab === 'progress') d.rows = await Q('select p.*,u.name member_name,u.email member_email from progress_entries p join users u on u.id=p.user_id order by p.recorded_at desc');
  if (tab === 'referrals') d.rows = await Q('select r.*,u.name referrer_name,u.email referrer_email from referrals r join users u on u.id=r.referrer_user_id order by r.created_at desc');
  if (tab === 'content') d.rows = await Q('select * from content_blocks order by slot,sort,id');
  if (tab === 'products') d.rows = await Q('select * from products order by id desc');
  if (tab === 'plans') d.rows = await Q('select * from plans order by price_paise');
  if (tab === 'inquiries') d.rows = await Q('select * from inquiries order by id desc');
  if (tab === 'orders') {
    d.rows = await Q("select o.*,u.name uname,u.email uemail from orders o left join users u on u.id=o.user_id where o.status<>'created' order by o.id desc");
    d.subs = await Q('select s.*,u.name uname,u.email uemail from subscriptions s left join users u on u.id=s.user_id order by s.expires_at desc');
  }
  if (tab === 'settings') {
    d.staff = await Q("select id,name,email,role from users where role in ('owner','staff','trainer') order by id");
    const pan = await settings.secret('pan').catch(() => null); d.panMasked = pan ? '******' + pan.slice(-4) : '';
    d.webhookUrl = `${q.protocol}://${q.get('host')}/webhooks/razorpay`;
  }
  s.render('admin', { title: 'Admin', tab, d, SLOTS, msg: q.query.msg || '', isOwner: q.session.user.role === 'owner' });
}));

// ---- Member management and fitness tools
r.post('/workouts', wrap(async (q, s) => {
  const userId = Number(q.body.user_id), title = String(q.body.title || '').trim();
  if (!Number.isInteger(userId) || userId < 1 || !title) return back(s, 'workouts', 'Choose a member and enter a workout title.');
  const member = (await db.query("select id from users where id=$1 and role='customer'", [userId])).rows[0];
  if (!member) return back(s, 'workouts', 'Member not found.');
  await db.query('insert into workout_assignments(user_id,title,goal,schedule,notes) values($1,$2,$3,$4,$5)',
    [userId, title.slice(0,120), String(q.body.goal || '').slice(0,120), String(q.body.schedule || '').slice(0,5000), String(q.body.notes || '').slice(0,2000)]);
  back(s, 'workouts', 'Workout assigned to member.');
}));
r.post('/workouts/:id/toggle', wrap(async (q, s) => {
  await db.query('update workout_assignments set active=case when active=1 then 0 else 1 end where id=$1', [q.params.id]);
  back(s, 'workouts', 'Workout status updated.');
}));
r.post('/members/:id/notify', wrap(async (q, s) => {
  const title = String(q.body.title || '').trim(), body = String(q.body.body || '').trim();
  if (!title || !body) return back(s, 'members', 'Enter both a notification title and message.');
  const member = (await db.query("select id from users where id=$1 and role='customer'", [q.params.id])).rows[0];
  if (!member) return back(s, 'members', 'Member not found.');
  await db.query('insert into member_notifications(user_id,title,body,kind) values($1,$2,$3,$4)', [q.params.id,title.slice(0,120),body.slice(0,1000),'admin']);
  back(s, 'members', 'Member notification sent to their dashboard.');
}));
r.post('/referrals/:id/status', wrap(async (q, s) => {
  if (!['pending','contacted','joined','rewarded'].includes(q.body.status)) return back(s, 'referrals', 'Invalid referral status.');
  await db.query('update referrals set status=$1 where id=$2', [q.body.status,q.params.id]);
  back(s, 'referrals', 'Referral updated.');
}));


// ---- Visual home-page editor: click a headline or image in the live preview, then save here.
r.post('/editor/home', up.single('hero_image'), wrap(async (q, s) => {
  const title = String(q.body.title || '').trim().slice(0, 240), body = String(q.body.body || '').trim().slice(0, 1200);
  if (!title) return back(s, 'editor', 'The homepage headline cannot be empty.');
  const current = (await db.query("select id from content_blocks where slot='home_hero' and kind='text' order by id limit 1")).rows[0];
  if (current) await db.query('update content_blocks set title=$1,body=$2 where id=$3', [title, body, current.id]);
  else await db.query("insert into content_blocks(slot,kind,title,body) values('home_hero','text',$1,$2)", [title, body]);
  if (q.file) {
    const old = (await db.query("select id,image_url from content_blocks where slot='hero_image' and kind='image' order by sort,id limit 1")).rows[0];
    if (old) { storage.remove(old.image_url); await db.query('update content_blocks set image_url=$1,title=$2 where id=$3', [storage.url(q.file), 'Homepage hero image', old.id]); }
    else await db.query("insert into content_blocks(slot,kind,title,image_url) values('hero_image','image','Homepage hero image',$1)", [storage.url(q.file)]);
  }
  back(s, 'editor', 'Homepage changes saved. Refresh the preview to see them.');
}));

// ---- Visual editor: save safe, text-only homepage overrides by stable DOM selector.
r.post('/editor/override', wrap(async (q, s) => {
  const selector = String(q.body.selector || '').slice(0, 500);
  const kind = String(q.body.kind || 'text');
  if (!selector || !/^[a-zA-Z0-9_#.:>+\[\]="'()\- ]+$/.test(selector)) return s.status(400).json({ ok: false, error: 'Invalid editor target.' });
  const current = await settings.all(); let overrides = {};
  try { overrides = JSON.parse(current.editor_home_overrides || '{}'); } catch (e) {}
  if (kind === 'text') overrides[selector] = Object.assign({}, overrides[selector] || {}, { text: String(q.body.value || '').slice(0, 2000) });
  else if (kind === 'image') {
    const value = String(q.body.value || '').trim();
    if (!(/^(https:\/\/|\/uploads\/|\/static\/)/i.test(value))) return s.status(400).json({ ok: false, error: 'Use an HTTPS image URL or an existing site image path.' });
    overrides[selector] = Object.assign({}, overrides[selector] || {}, { src: value });
  } else if (kind === 'link') {
    const value = String(q.body.value || '').trim();
    if (!/^(https:\/\/|mailto:|tel:|\/)/i.test(value)) return s.status(400).json({ ok: false, error: 'Use a valid website link.' });
    overrides[selector] = Object.assign({}, overrides[selector] || {}, { href: value.slice(0, 1000) });
  } else return s.status(400).json({ ok: false, error: 'Unsupported edit type.' });
  await settings.set('editor_home_overrides', JSON.stringify(overrides));
  s.json({ ok: true });
}));

// ---- Visual editor design controls. Only allow known colour, font and radius values.
r.post('/editor/design', wrap(async (q, s) => {
  const hex = /^#[0-9a-f]{6}$/i;
  const fields = { editor_accent: q.body.accent, editor_bg: q.body.background, editor_text: q.body.text };
  for (const [key, value] of Object.entries(fields)) {
    if (value && !hex.test(String(value))) return back(s, 'editor', 'Choose valid colour values.');
    if (value) await settings.set(key === 'editor_accent' ? 'accent' : key, String(value));
  }
  const fonts = ['Inter','Arial','Georgia','Verdana','Trebuchet MS'];
  const headings = ['Archivo Black','Arial Black','Georgia','Inter'];
  const radii = ['0px','8px','14px','22px','999px'];
  if (fonts.includes(q.body.font)) await settings.set('editor_font', q.body.font);
  if (headings.includes(q.body.heading_font)) await settings.set('editor_heading_font', q.body.heading_font);
  if (radii.includes(q.body.button_radius)) await settings.set('editor_button_radius', q.body.button_radius);
  back(s, 'editor', 'Design settings saved. Reload the preview to see the changes.');
}));

// ---- Content blocks (text or any number of images, placed in any slot)
r.post('/content', up.array('images', 20), wrap(async (q, s) => {
  const { slot, title = '', body = '' } = q.body, sort = parseInt(q.body.sort) || 0;
  if (!SLOTS[slot]) return back(s, 'content', 'Choose where this should appear.');
  if (q.files && q.files.length) for (const f of q.files) await db.query("insert into content_blocks(slot,kind,title,body,image_url,sort) values($1,'image',$2,$3,$4,$5)", [slot, title, body, storage.url(f), sort]);
  else if (title || body) await db.query("insert into content_blocks(slot,kind,title,body,sort) values($1,'text',$2,$3,$4)", [slot, title, body, sort]);
  else return back(s, 'content', 'Add some text or choose at least one image.');
  back(s, 'content', 'Saved.');
}));
r.post('/content/:id', wrap(async (q, s) => {
  if (!SLOTS[q.body.slot]) return back(s, 'content', 'Choose where this should appear.');
  await db.query('update content_blocks set slot=$1,title=$2,body=$3,sort=$4 where id=$5', [q.body.slot, q.body.title || '', q.body.body || '', parseInt(q.body.sort) || 0, q.params.id]);
  back(s, 'content', 'Saved.');
}));
r.post('/content/:id/delete', wrap(async (q, s) => {
  const b = (await db.query('delete from content_blocks where id=$1 returning image_url', [q.params.id])).rows[0]; if (b) storage.remove(b.image_url);
  back(s, 'content', 'Deleted.');
}));

// ---- Products
r.post('/products', up.array('images', 10), wrap(async (q, s) => {
  const price = v.toPaise(q.body.price); if (!q.body.name || price === null) return back(s, 'products', 'Enter a name and a valid price.');
  await db.query('insert into products(name,description,details,images,price_paise,active) values($1,$2,$3,$4,$5,$6)',
    [q.body.name, q.body.description || '', q.body.details || '', (q.files || []).map(storage.url), price, q.body.active === 'on']);
  back(s, 'products', 'Product added.');
}));
r.post('/products/:id', up.array('images', 10), wrap(async (q, s) => {
  const price = v.toPaise(q.body.price); if (!q.body.name || price === null) return back(s, 'products', 'Enter a name and a valid price.');
  const cur = (await db.query('select images from products where id=$1', [q.params.id])).rows[0]; if (!cur) return back(s, 'products', 'Product not found.');
  const drop = [].concat(q.body.remove_images || []), keep = cur.images.filter(i => !drop.includes(i));
  drop.filter(i => cur.images.includes(i)).forEach(storage.remove);
  await db.query('update products set name=$1,description=$2,details=$3,images=$4,price_paise=$5,active=$6 where id=$7',
    [q.body.name, q.body.description || '', q.body.details || '', keep.concat((q.files || []).map(storage.url)), price, q.body.active === 'on', q.params.id]);
  back(s, 'products', 'Product updated.');
}));
r.post('/products/:id/delete', wrap(async (q, s) => {
  const p = (await db.query('delete from products where id=$1 returning images', [q.params.id])).rows[0]; if (p) p.images.forEach(storage.remove);
  back(s, 'products', 'Product deleted.');
}));

// ---- Plans (price edits affect new purchases only: orders store their own price snapshot)
const planArgs = q => [q.body.name, q.body.description || '', v.toPaise(q.body.price), q.body.period, q.body.benefits || '', q.body.active === 'on'];
const planOk = q => q.body.name && v.toPaise(q.body.price) !== null && ['month', 'quarter', 'year'].includes(q.body.period);
r.post('/plans', wrap(async (q, s) => {
  if (!planOk(q)) return back(s, 'plans', 'Enter a name, a valid price and a billing period.');
  await db.query('insert into plans(name,description,price_paise,period,benefits,active) values($1,$2,$3,$4,$5,$6)', planArgs(q)); back(s, 'plans', 'Plan added.');
}));
r.post('/plans/:id', wrap(async (q, s) => {
  if (!planOk(q)) return back(s, 'plans', 'Enter a name, a valid price and a billing period.');
  await db.query('update plans set name=$1,description=$2,price_paise=$3,period=$4,benefits=$5,active=$6 where id=$7', [...planArgs(q), q.params.id]);
  back(s, 'plans', 'Plan updated. The new price applies to new purchases only.');
}));
r.post('/plans/:id/delete', wrap(async (q, s) => { await db.query('delete from plans where id=$1', [q.params.id]); back(s, 'plans', 'Plan deleted. Existing subscribers keep their access.'); }));

// ---- Inquiries
r.post('/inquiries/:id', wrap(async (q, s) => {
  if (!['new', 'contacted', 'closed'].includes(q.body.status)) return back(s, 'inquiries', 'Invalid status.');
  await db.query('update inquiries set status=$1,notes=$2 where id=$3', [q.body.status, q.body.notes || '', q.params.id]); back(s, 'inquiries', 'Inquiry updated.');
}));

// ---- Refund (owner). Status flips to "refunded" when Razorpay's webhook confirms it.
r.post('/orders/:id/refund', owner, wrap(async (q, s) => {
  const o = (await db.query("select * from orders where id=$1 and status='paid'", [q.params.id])).rows[0];
  if (!o) return back(s, 'orders', 'Only paid orders can be refunded.');
  try { await (await pay.getClient()).payments.refund(o.razorpay_payment_id, { amount: o.amount_paise }); }
  catch (e) { throw pay.friendly(e, 'Refund'); }
  back(s, 'orders', 'Refund requested. The order updates once Razorpay confirms it.');
}));

// ---- Remove things (owner)
r.post('/inquiries/:id/delete', wrap(async (q, s) => { await db.query('delete from inquiries where id=$1', [q.params.id]); back(s, 'inquiries', 'Inquiry removed.'); }));
r.post('/orders/:id/delete', owner, wrap(async (q, s) => {
  await db.query('delete from subscriptions where order_id=$1', [q.params.id]); await db.query('delete from orders where id=$1', [q.params.id]);
  back(s, 'orders', 'Order record removed. (No money was refunded.)');
}));
r.post('/subscriptions/:id/delete', owner, wrap(async (q, s) => { await db.query('delete from subscriptions where id=$1', [q.params.id]); back(s, 'orders', 'Subscriber removed.'); }));

// ---- Settings (owner)
const FILES = up.fields([{ name: 'logo', maxCount: 1 }, { name: 'favicon', maxCount: 1 }]);
r.post('/settings', owner, FILES, wrap(async (q, s) => {
  const b = q.body, pan = (b.pan || '').toUpperCase().trim(), gst = (b.gstin || '').toUpperCase().trim(), kid = (b.razorpay_key_id || '').trim();
  if (!(b.app_name || '').trim()) return back(s, 'settings', 'Please type your gym name.');
  if (pan && !v.isPAN(pan)) return back(s, 'settings', 'PAN format is invalid. It should look like ABCDE1234F.');
  if (gst && !v.isGSTIN(gst)) return back(s, 'settings', 'GSTIN format is invalid.');
  if (kid && !v.isRazorpayKeyId(kid)) return back(s, 'settings', 'Razorpay Key ID should start with rzp_test_ or rzp_live_.');
  if (b.currency !== undefined && !/^[A-Za-z]{3}$/.test(b.currency.trim())) return back(s, 'settings', 'Currency should be a 3-letter code such as INR.');
  if (b.currency) b.currency = b.currency.trim().toUpperCase();
  for (const k of ['instagram', 'facebook', 'youtube']) if ((b[k] || '').trim() && !/^https?:\/\/\S+$/i.test(b[k].trim())) return back(s, 'settings', `The ${k} link must start with https://`);
  for (const k of ['app_name', 'tagline', 'accent', 'address', 'phone', 'email', 'hours', 'business_name', 'currency', 'instagram', 'facebook', 'youtube'])
    if (b[k] !== undefined) await settings.set(k, String(b[k]).trim());
  if (b.whatsapp !== undefined) await settings.set('whatsapp', String(b.whatsapp).replace(/\D/g, ''));
  await settings.set('gstin', gst); if (kid) await settings.set('razorpay_key_id', kid);
  for (const k of ['razorpay_key_secret', 'razorpay_webhook_secret']) { const val = (b[k] || '').trim(); if (val) await settings.set(k, val); }   // blank = keep existing
  if (pan) await settings.set('pan', pan);
  for (const f of ['logo', 'favicon']) if (q.files && q.files[f]) { storage.remove((await settings.all())[f + '_url']); await settings.set(f + '_url', storage.url(q.files[f][0])); }
  back(s, 'settings', 'Settings saved.');
}));
r.post('/settings/remove/:what', owner, wrap(async (q, s) => {
  const w = q.params.what, st = await settings.all(), del = keys => db.query(`delete from settings where key in (${keys.map(k => `'${k}'`).join(',')})`);
  if (w === 'logo' || w === 'favicon') { storage.remove(st[w + '_url']); await del([w + '_url']); }
  else if (w === 'razorpay') await del(['razorpay_key_id', 'razorpay_key_secret', 'razorpay_webhook_secret']);
  else if (w === 'pan') await del(['pan', 'gstin', 'business_name']);
  else return back(s, 'settings', 'Nothing to remove.');
  back(s, 'settings', 'Removed.');
}));
r.post('/settings/staff', owner, wrap(async (q, s) => {
  const email = String(q.body.email || '').toLowerCase().trim();
  const role = ['staff', 'trainer'].includes(q.body.role) ? q.body.role : 'staff';
  if (!q.body.name || !v.isEmail(email) || String(q.body.password || '').length < 8) return back(s, 'settings', 'Enter a name, valid email and a password of 8+ characters.');
  if ((await db.query('select 1 from users where email=$1', [email])).rows[0]) return back(s, 'settings', 'That email already has an account.');
  await db.query("insert into users(email,name,password_hash,role) values($1,$2,$3,$4)", [email, q.body.name, await bcrypt.hash(q.body.password, 12), role]);
  back(s, 'settings', (role === 'trainer' ? 'Trainer' : 'Staff') + ' account created.');
}));
r.post('/settings/staff/:id/delete', owner, wrap(async (q, s) => {
  await db.query("delete from users where id=$1 and role in ('staff','trainer')", [q.params.id]);
  back(s, 'settings', 'Account removed.');
}));
module.exports = r;
