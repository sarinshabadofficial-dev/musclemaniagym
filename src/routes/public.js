const r = require('express').Router(), bcrypt = require('bcryptjs'), rateLimit = require('express-rate-limit');
const db = require('../db'), { requireUser } = require('../auth'), v = require('../validators');
const wrap = f => (q, s, n) => f(q, s, n).catch(n);
const safeNext = n => (typeof n === 'string' && n.startsWith('/') && !n.startsWith('//') ? n : '/account');

const PER = { month: 1, quarter: 3, year: 12 };
const decorate = plans => {
  const per = plans.map(p => Math.round(p.price_paise / PER[p.period])), lo = Math.min(...per), hi = Math.max(...per);
  return plans.map((p, i) => ({ ...p, per_month: per[i], best: plans.length > 1 && lo < hi && per[i] === lo }));
};
r.get('/', wrap(async (q, s) => {
  const plans = decorate((await db.query('select * from plans where active order by price_paise limit 3')).rows);
  s.render('home', { title: '', full: true, plans });
}));
r.get('/about', (q, s) => s.render('about', { title: 'About' }));
r.get('/programs', (q, s) => s.render('programs', { title: 'Programs' }));
r.get('/trainers', (q, s) => s.render('trainers', { title: 'Trainers' }));
r.get('/membership', wrap(async (q, s) => {
  const plans = decorate((await db.query('select * from plans where active order by price_paise')).rows);
  s.render('membership', { title: 'Membership', plans });
}));
r.get('/shop', wrap(async (q, s) => {
  const products = (await db.query('select * from products where active order by id desc')).rows;
  s.render('shop', { title: 'Shop', products });
}));

r.get('/inquiry', (q, s) => s.redirect(301, '/contact' + (q.query.sent ? '?sent=1' : '')));
r.get('/contact', (q, s) => s.render('contact', { title: 'Contact', sent: q.query.sent, error: null, form: {} }));
r.post(['/contact', '/inquiry'], rateLimit({ windowMs: 6e5, max: 10 }), wrap(async (q, s) => {
  const f = Object.fromEntries(['name', 'email', 'phone', 'message', 'interest'].map(k => [k, String(q.body[k] || '').trim().slice(0, 2000)]));
  let error = null;
  if (!f.name || !f.message) error = 'Please enter your name and a message.';
  else if (!f.email && !f.phone) error = 'Please give an email or phone number so we can reach you.';
  else if (f.email && !v.isEmail(f.email)) error = 'That email address does not look right.';
  if (error) return s.status(400).render('contact', { title: 'Contact', sent: false, error, form: f });
  await db.query('insert into inquiries(name,email,phone,message,interest) values($1,$2,$3,$4,$5)', [f.name, f.email, f.phone, f.message, f.interest]);
  s.redirect('/contact?sent=1');
}));

r.get('/login', (q, s) => s.render('login', { title: 'Log in', error: null, mode: 'login', next: q.query.next || '' }));
r.get('/register', (q, s) => s.render('login', { title: 'Create account', error: null, mode: 'register', next: q.query.next || '' }));

r.post('/language', (q, s) => {
  q.session.language = q.body.language === 'pa' ? 'pa' : 'en';
  const target = String(q.body.returnTo || '/').trim();
  s.redirect(target.startsWith('/') && !target.startsWith('//') ? target : '/');
});

const authLimit = rateLimit({ windowMs: 9e5, max: 20 });
const start = (q, s, u, next) => q.session.regenerate(() => {
  q.session.user = { id: u.id, name: u.name, email: u.email, role: u.role };
  q.session.save(() => {
    if (next) return s.redirect(safeNext(next));
    if (u.role === 'trainer') return s.redirect('/trainer');
    if (u.role === 'owner' || u.role === 'staff') return s.redirect('/admin');
    return s.redirect('/account');
  });
});
r.post('/login', authLimit, wrap(async (q, s) => {
  const u = (await db.query('select * from users where email=$1', [String(q.body.email || '').toLowerCase().trim()])).rows[0];
  if (!u || !(await bcrypt.compare(String(q.body.password || ''), u.password_hash)))
    return s.status(401).render('login', { title: 'Log in', error: 'Incorrect email or password.', mode: 'login', next: q.body.next || '' });
  start(q, s, u, q.body.next);
}));
r.post('/register', authLimit, wrap(async (q, s) => {
  const email = String(q.body.email || '').toLowerCase().trim(), name = String(q.body.name || '').trim(), pw = String(q.body.password || ''), phone = String(q.body.phone || '').replace(/[^0-9+]/g, '').slice(0,20), dob = String(q.body.date_of_birth || '').trim();
  const err = !name ? 'Please enter your name.' : !v.isEmail(email) ? 'Enter a valid email address.' : pw.length < 8 ? 'Use a password with at least 8 characters.' : null;
  const show = e => s.status(400).render('login', { title: 'Create account', error: e, mode: 'register', next: q.body.next || '' });
  if (err) return show(err);
  if ((await db.query('select 1 from users where email=$1', [email])).rows[0]) return show('An account with this email already exists. Log in instead.');
  const u = (await db.query("insert into users(email,name,password_hash,phone,date_of_birth,role) values($1,$2,$3,$4,$5,'customer') returning *", [email, name, await bcrypt.hash(pw, 12), phone, /^\d{4}-\d{2}-\d{2}$/.test(dob) ? dob : null])).rows[0];
  start(q, s, u, q.body.next);
}));
r.post('/account/profile', requireUser, wrap(async (q, s) => {
  const name = String(q.body.name || '').trim().slice(0,100), phone = String(q.body.phone || '').replace(/[^0-9+]/g,'').slice(0,20), dob = String(q.body.date_of_birth || '').trim();
  if (!name) return s.redirect('/account?profile=invalid');
  if (dob && !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return s.redirect('/account?profile=invalid');
  await db.query('update users set name=$1,phone=$2,date_of_birth=$3 where id=$4',[name,phone,dob || null,q.session.user.id]);
  q.session.user.name = name;
  s.redirect('/account?profile=saved');
}));

r.post('/account/progress', requireUser, wrap(async (q, s) => {
  const num = k => { const x = String(q.body[k] || '').trim(); if (!x) return null; const n = Number(x); return Number.isFinite(n) && n > 0 && n < 1000 ? n : null; };
  const weight = num('weight_kg'), bodyFat = num('body_fat');
  if (!weight && !bodyFat && !num('chest_cm') && !num('waist_cm') && !num('arm_cm')) return s.redirect('/account?progress=missing');
  await db.query('insert into progress_entries(user_id,weight_kg,body_fat,chest_cm,waist_cm,arm_cm,notes) values($1,$2,$3,$4,$5,$6,$7)',
    [q.session.user.id, weight, bodyFat, num('chest_cm'), num('waist_cm'), num('arm_cm'), String(q.body.notes || '').slice(0,1000)]);
  s.redirect('/account?progress=saved');
}));
r.post('/account/referrals', requireUser, wrap(async (q, s) => {
  const crypto = require('crypto');
  const code = 'MM' + crypto.randomBytes(4).toString('hex').toUpperCase();
  await db.query('insert into referrals(referrer_user_id,code,referred_name,referred_contact) values($1,$2,$3,$4)',
    [q.session.user.id, code, String(q.body.referred_name || '').trim().slice(0,100), String(q.body.referred_contact || '').trim().slice(0,120)]);
  s.redirect('/account?referral=created');
}));
r.post('/account/notifications/:id/read', requireUser, wrap(async (q, s) => {
  await db.query('update member_notifications set read_at=now() where id=$1 and user_id=$2', [q.params.id, q.session.user.id]);
  s.redirect('/account');
}));

r.post('/logout', (q, s) => q.session.destroy(() => s.redirect('/')));

r.get('/account', requireUser, wrap(async (q, s) => {
  const id = q.session.user.id;
  const orders = (await db.query('select * from orders where user_id=$1 and status<>$2 order by id desc', [id, 'created'])).rows;
  const subs = (await db.query('select * from subscriptions where user_id=$1 order by expires_at desc', [id])).rows;
  const workouts = (await db.query('select * from workout_assignments where user_id=$1 and active=1 order by created_at desc', [id])).rows;
  const progress = (await db.query('select * from progress_entries where user_id=$1 order by recorded_at desc limit 20', [id])).rows;
  const referrals = (await db.query('select * from referrals where referrer_user_id=$1 order by created_at desc', [id])).rows;
  const notifications = (await db.query('select * from member_notifications where user_id=$1 order by created_at desc limit 20', [id])).rows;
  const profile = (await db.query('select name,email,phone,date_of_birth from users where id=$1', [id])).rows[0];
  s.render('account', { title: 'My account', orders, subs, workouts, progress, referrals, notifications, profile, paid: q.query.paid, queryProgress: q.query.progress || q.query.profile, profileSaved: q.query.profile === 'saved' });
}));
module.exports = r;
