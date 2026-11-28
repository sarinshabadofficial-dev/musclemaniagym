const r = require('express').Router(), db = require('../db'), pay = require('../payments'), settings = require('../settings');
const { requireUser } = require('../auth');
const wrap = f => (q, s, n) => f(q, s, n).catch(n);

r.get('/buy/:type/:id', requireUser, wrap(async (q, s) => {
  const t = q.params.type === 'plan' ? 'plans' : 'products';
  const item = (await db.query(`select * from ${t} where id=$1 and active`, [q.params.id])).rows[0];
  if (!item) return s.status(404).render('message', { title: 'Not available', text: 'This item is no longer available.' });
  s.render('buy', { title: 'Checkout', item, type: q.params.type, order: null });
}));
r.post('/checkout/verify', requireUser, wrap(async (q, s) => {
  const { razorpay_order_id: oid, razorpay_payment_id: pid, razorpay_signature: sig } = q.body || {};
  const own = (await db.query('select 1 from orders where razorpay_order_id=$1 and user_id=$2', [oid, q.session.user.id])).rows[0];
  const ok = own && pay.verifyCheckoutSignature(oid, pid, sig, await settings.secret('razorpay_key_secret'));
  if (ok) await pay.markPaid(db, oid, pid);
  s.json({ ok: !!ok });
}));
r.post('/checkout/:type/:id', requireUser, wrap(async (q, s) => {
  const { order, keyId } = await pay.startCheckout(db, q.session.user, q.params.type, q.params.id);
  s.render('buy', { title: 'Checkout', item: { name: order.item_name, price_paise: order.amount_paise }, type: q.params.type, order, keyId });
}));
module.exports = r;
