const test = require('node:test'), assert = require('node:assert'), crypto = require('crypto'), os = require('os'), path = require('path'), fs = require('fs');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'gym-test-'));   // throw-away database
const db = require('../src/db'), pay = require('../src/payments'), v = require('../src/validators'), settings = require('../src/settings');
db.migrate();
const sign = (s, d) => crypto.createHmac('sha256', s).update(d).digest('hex');
const mk = async (type, period, amount = 149900) => {   // creates a customer + order the way checkout does
  const email = `u${Math.random()}@x.com`;
  const u = (await db.query("insert into users(email,name,password_hash,role) values($1,'T','h','customer') returning *", [email])).rows[0];
  const rid = 'order_' + Math.random().toString(36).slice(2);
  const o = (await db.query("insert into orders(user_id,item_type,item_id,item_name,amount_paise,period,razorpay_order_id) values($1,$2,1,'Monthly',$3,$4,$5) returning *", [u.id, type, amount, period, rid])).rows[0];
  return { u, o, rid };
};
const paidEvent = (rid, pid) => ({ event: 'payment.captured', payload: { payment: { entity: { id: pid, order_id: rid } } } });

test('checkout and webhook signatures', () => {
  assert.ok(pay.verifyCheckoutSignature('o1', 'p1', sign('sec', 'o1|p1'), 'sec'));
  assert.ok(!pay.verifyCheckoutSignature('o1', 'p1', 'bad', 'sec')); assert.ok(!pay.verifyCheckoutSignature('o1', 'p1', sign('sec', 'o1|p1'), ''));
  const body = Buffer.from('{"event":"payment.captured"}');
  assert.ok(pay.verifyWebhook(body, sign('wh', body), 'wh')); assert.ok(!pay.verifyWebhook(body, sign('other', body), 'wh'));
});
test('PAN / key / price validation', () => {
  assert.ok(v.isPAN('ABCDE1234F')); assert.ok(!v.isPAN('abcde1234f')); assert.ok(!v.isPAN('ABCD12345F'));
  assert.ok(v.isRazorpayKeyId('rzp_test_abc123')); assert.ok(!v.isRazorpayKeyId('key_abc'));
  assert.strictEqual(v.toPaise('1499.50'), 149950); assert.strictEqual(v.toPaise('abc'), null);
});
test('secrets are stored encrypted and read back', async () => {
  await settings.set('razorpay_key_secret', 'topsecret'); await settings.set('pan', 'ABCDE1234F');
  const raw = (await db.query("select value from settings where key='razorpay_key_secret'")).rows[0].value;
  assert.ok(!raw.includes('topsecret')); assert.strictEqual(await settings.secret('razorpay_key_secret'), 'topsecret');
  assert.strictEqual((await settings.all()).razorpay_key_secret_set, true); assert.strictEqual((await settings.all()).razorpay_key_secret, undefined);
});
test('successful payment marks order paid and activates a subscription (once)', async () => {
  const { u, rid } = await mk('plan', 'month');
  await pay.applyEvent(db, paidEvent(rid, 'pay_1')); await pay.applyEvent(db, paidEvent(rid, 'pay_1'));   // duplicate delivery
  assert.strictEqual((await db.query('select status from orders where razorpay_order_id=$1', [rid])).rows[0].status, 'paid');
  const subs = (await db.query('select * from subscriptions where user_id=$1', [u.id])).rows;
  assert.strictEqual(subs.length, 1); assert.ok(new Date(subs[0].expires_at) > new Date(subs[0].starts_at));
});
test('renewing extends from the current expiry', async () => {
  const a = await mk('plan', 'month'); await pay.applyEvent(db, paidEvent(a.rid, 'pay_a'));
  const first = (await db.query('select expires_at from subscriptions where user_id=$1', [a.u.id])).rows[0].expires_at;
  const rid2 = 'order_r' + Math.random();
  await db.query("insert into orders(user_id,item_type,item_id,item_name,amount_paise,period,razorpay_order_id) values($1,'plan',1,'Monthly',100,'month',$2)", [a.u.id, rid2]);
  await pay.applyEvent(db, paidEvent(rid2, 'pay_b'));
  const subs = (await db.query('select expires_at from subscriptions where user_id=$1 order by id', [a.u.id])).rows;
  assert.strictEqual(subs.length, 2); assert.ok(new Date(subs[1].expires_at) > new Date(first));
});
test('failed payment, then full refund cancels the subscription', async () => {
  const f = await mk('plan', 'year');
  await pay.applyEvent(db, { event: 'payment.failed', payload: { payment: { entity: { id: 'pay_f', order_id: f.rid } } } });
  assert.strictEqual((await db.query('select status from orders where id=$1', [f.o.id])).rows[0].status, 'failed');
  await pay.applyEvent(db, paidEvent(f.rid, 'pay_f2'));   // customer retries and pays
  await pay.applyEvent(db, { event: 'refund.processed', payload: { refund: { entity: { payment_id: 'pay_f2', amount: 149900 } } } });
  assert.strictEqual((await db.query('select status from orders where id=$1', [f.o.id])).rows[0].status, 'refunded');
  assert.strictEqual((await db.query("select status from subscriptions where order_id=$1", [f.o.id])).rows[0].status, 'cancelled');
});
test('partial refund does not cancel the order', async () => {
  const p = await mk('product', null, 10000); await pay.applyEvent(db, paidEvent(p.rid, 'pay_p'));
  await pay.applyEvent(db, { event: 'refund.processed', payload: { refund: { entity: { payment_id: 'pay_p', amount: 2500 } } } });
  assert.strictEqual((await db.query('select status from orders where id=$1', [p.o.id])).rows[0].status, 'paid');
});
test('plan expiry math clamps month ends', () => {
  assert.strictEqual(pay.computeExpiry(new Date('2026-01-31T12:00:00'), 'month').getMonth(), 1);
  assert.strictEqual(pay.computeExpiry(new Date('2026-01-15T12:00:00'), 'year').getFullYear(), 2027);
});
test('price edits apply to new orders only (order keeps its own price)', async () => {
  const pl = (await db.query("insert into plans(name,price_paise,period) values('P',10000,'month') returning *")).rows[0];
  pay.setClientFactory(async () => ({ orders: { create: async o => ({ id: 'order_t' + Math.random(), ...o }) } }));
  await settings.set('razorpay_key_id', 'rzp_test_abc');
  const u = (await db.query("insert into users(email,name,password_hash) values('c@x.com','C','h') returning *")).rows[0];
  const first = await pay.startCheckout(db, u, 'plan', pl.id);
  await db.query('update plans set price_paise=25000 where id=$1', [pl.id]);
  const second = await pay.startCheckout(db, u, 'plan', pl.id);
  assert.strictEqual(first.order.amount_paise, 10000); assert.strictEqual(second.order.amount_paise, 25000);
  assert.strictEqual((await db.query('select amount_paise from orders where id=$1', [first.order.id])).rows[0].amount_paise, 10000);
});
