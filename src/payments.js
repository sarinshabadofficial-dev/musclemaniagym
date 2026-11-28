// Razorpay integration. Pure helpers are exported for unit tests; DB access goes through the `db` argument.
const crypto = require('crypto'), Razorpay = require('razorpay'), settings = require('./settings');

const hmac = (secret, data) => crypto.createHmac('sha256', secret).update(data).digest('hex');
const safeEq = (a, b) => { const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || '')); return x.length === y.length && crypto.timingSafeEqual(x, y); };

exports.verifyCheckoutSignature = (orderId, paymentId, sig, secret) => !!secret && safeEq(hmac(secret, `${orderId}|${paymentId}`), sig);
exports.verifyWebhook = (rawBody, sig, secret) => !!secret && safeEq(hmac(secret, rawBody), sig);

exports.computeExpiry = (start, period) => {
  const d = new Date(start), day = d.getDate(), n = { month: 1, quarter: 3, year: 12 }[period] || 1;
  d.setMonth(d.getMonth() + n); if (d.getDate() !== day) d.setDate(0);   // Jan 31 + 1 month = Feb 28/29
  return d;
};

// Razorpay SDK errors are plain objects; turn them into messages the owner can act on.
exports.friendly = (e, what) => {
  if (e && e.expose) return e;
  const d = e && e.error && e.error.description, err = new Error(d ? `${what}: ${d}` : `${what} failed. Please check the Razorpay keys in Admin > Settings.`);
  err.status = 502; err.expose = true; return err;
};

// Swappable client factory (tests inject a fake; swap provider by replacing this module).
let factory = async () => {
  const s = await settings.all(), secret = await settings.secret('razorpay_key_secret');
  if (!s.razorpay_key_id || !secret) { const e = new Error('Payments are not set up yet. The owner can add Razorpay keys in Admin > Settings.'); e.status = 503; e.expose = true; throw e; }
  return new Razorpay({ key_id: s.razorpay_key_id, key_secret: secret });
};
exports.setClientFactory = f => { factory = f; };
exports.getClient = () => factory();

// Creates a local order with the price read from the DB *now* (price edits never touch past orders), then a Razorpay order.
exports.startCheckout = async (db, user, type, id) => {
  const table = type === 'plan' ? 'plans' : type === 'product' ? 'products' : null;
  if (!table) { const e = new Error('Unknown item'); e.status = 404; e.expose = true; throw e; }
  const item = (await db.query(`select * from ${table} where id=$1 and active`, [id])).rows[0];
  if (!item) { const e = new Error('This item is no longer available.'); e.status = 404; e.expose = true; throw e; }
  const s = await settings.all(), currency = s.currency || 'INR';
  if (item.price_paise < 100) { const e = new Error('Razorpay needs a price of at least 1.00. Ask the gym to update the price.'); e.status = 400; e.expose = true; throw e; }
  const client = await exports.getClient();
  const order = (await db.query(
    `insert into orders(user_id,item_type,item_id,item_name,amount_paise,currency,period) values($1,$2,$3,$4,$5,$6,$7) returning *`,
    [user.id, type, item.id, item.name, item.price_paise, currency, item.period || null])).rows[0];
  let rp;
  try { rp = await client.orders.create({ amount: order.amount_paise, currency, receipt: 'ord_' + order.id, notes: { order_id: String(order.id) } }); }
  catch (e) { await db.query("update orders set status='failed' where id=$1", [order.id]); throw exports.friendly(e, 'Could not start the payment'); }
  await db.query('update orders set razorpay_order_id=$1 where id=$2', [rp.id, order.id]);
  return { order: { ...order, razorpay_order_id: rp.id }, keyId: s.razorpay_key_id };
};

// Idempotent: safe if both the browser callback and the webhook report the same payment.
exports.markPaid = async (db, razorpayOrderId, paymentId) => {
  const o = (await db.query(
    "update orders set status='paid',razorpay_payment_id=$2,paid_at=now() where razorpay_order_id=$1 and status in ('created','failed') returning *",
    [razorpayOrderId, paymentId])).rows[0];
  if (!o) return null;
  if (o.item_type === 'plan') {
    const cur = (await db.query("select max(expires_at) as e from subscriptions where user_id=$1 and plan_id=$2 and status='active'", [o.user_id, o.item_id])).rows[0];
    const now = new Date(), e = cur && cur.e ? new Date(cur.e) : null, start = e && e > now ? e : now;
    await db.query("insert into subscriptions(user_id,plan_id,order_id,plan_name,status,starts_at,expires_at) values($1,$2,$3,$4,'active',$5,$6)",
      [o.user_id, o.item_id, o.id, o.item_name, start, exports.computeExpiry(start, o.period)]);
  }
  return o;
};

exports.applyEvent = async (db, event) => {
  const p = event.payload || {}, pay = (p.payment || {}).entity || {}, ref = (p.refund || {}).entity || {}, ord = (p.order || {}).entity || {};
  switch (event.event) {
    case 'payment.captured': case 'order.paid':
      return exports.markPaid(db, pay.order_id || ord.id, pay.id);
    case 'payment.failed':
      return db.query("update orders set status='failed',razorpay_payment_id=$2 where razorpay_order_id=$1 and status='created'", [pay.order_id, pay.id]);
    case 'refund.processed': {
      const r = (await db.query("update orders set status='refunded' where razorpay_payment_id=$1 and status='paid' and $2>=amount_paise returning id", [ref.payment_id, ref.amount])).rows[0];
      if (r) await db.query("update subscriptions set status='cancelled' where order_id=$1", [r.id]);
      return r;
    }
  }
};
