// First-run screen: the owner creates their account in the browser. Only works while no owner exists.
const r = require('express').Router(), bcrypt = require('bcryptjs'), rateLimit = require('express-rate-limit');
const db = require('../db'), settings = require('../settings'), v = require('../validators'), { addSample } = require('../sample');
const wrap = f => (q, s, n) => f(q, s, n).catch(n);
r.get('/setup', (q, s) => s.render('setup', { title: 'Welcome', error: null, form: {} }));
r.post('/setup', rateLimit({ windowMs: 6e5, max: 20 }), wrap(async (q, s) => {
  const b = q.body, f = { gym: String(b.gym || '').trim(), name: String(b.name || '').trim(), email: String(b.email || '').toLowerCase().trim() };
  const pw = String(b.password || '');
  const error = !f.gym ? 'Please type your gym name.' : !f.name ? 'Please type your name.' : !v.isEmail(f.email) ? 'That email address does not look right.'
    : pw.length < 8 ? 'Choose a password with at least 8 characters.' : pw !== String(b.confirm || '') ? 'The two passwords do not match.' : null;
  if (error) return s.status(400).render('setup', { title: 'Welcome', error, form: f });
  const u = (await db.query("insert into users(email,name,password_hash,role) values($1,$2,$3,'owner') returning *", [f.email, f.name, await bcrypt.hash(pw, 12)])).rows[0];
  await settings.set('app_name', f.gym);
  if (b.sample === 'on') await addSample();
  q.session.regenerate(() => { q.session.user = { id: u.id, name: u.name, email: u.email, role: 'owner' };
    q.session.save(() => s.redirect('/admin/settings?msg=' + encodeURIComponent('Welcome! Start here: add your logo, contact details and payment keys.'))); });
}));
module.exports = r;
