// Needs a migrated + seeded Postgres: TEST_DATABASE_URL=... ADMIN_EMAIL=... ADMIN_PASSWORD=... npm test
const test = require('node:test'), assert = require('node:assert');
const skip = !process.env.TEST_DATABASE_URL && 'Set TEST_DATABASE_URL to run integration tests';
test('admin can change content and prices; new price applies to new orders only', { skip }, async () => {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL; process.env.APP_SECRET = 'y'.repeat(40);
  const request = require('supertest'), { createApp } = require('../src/app'), db = require('../src/db'), pay = require('../src/payments'), settings = require('../src/settings');
  pay.setClientFactory(async () => ({ orders: { create: async o => ({ id: 'order_t' + Date.now() + Math.random().toString(36).slice(2, 6), ...o }) } }));
  await settings.set('razorpay_key_id', 'rzp_test_abc123');
  const app = createApp(), admin = request.agent(app), cust = request.agent(app);
  await admin.post('/login').type('form').send({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD }).expect(302);
  await admin.post('/admin/plans').type('form').send({ name: 'TestPlan', price: '100', period: 'month', benefits: 'A', active: 'on' }).expect(302);
  const plan = (await db.query("select id from plans where name='TestPlan' order by id desc limit 1")).rows[0];
  const email = `t${Date.now()}@example.com`;
  await cust.post('/register').type('form').send({ name: 'Tester', email, password: 'password123' }).expect(302);
  await cust.post(`/checkout/plan/${plan.id}`).expect(200);
  await admin.post(`/admin/plans/${plan.id}`).type('form').send({ name: 'TestPlan', price: '250', period: 'month', active: 'on' }).expect(302);
  await cust.post(`/checkout/plan/${plan.id}`).expect(200);
  const amounts = (await db.query('select amount_paise from orders where item_id=$1 and item_type=$2 order by id', [plan.id, 'plan'])).rows.map(r => r.amount_paise);
  assert.deepStrictEqual(amounts.slice(-2), [10000, 25000]);
  await admin.post('/admin/content').type('form').send({ slot: 'home_top', title: 'Hello Test Block', body: 'Body text' }).expect(302);
  assert.match((await request(app).get('/')).text, /Hello Test Block/);
  await cust.get('/admin/dashboard').expect(403);   // customers are blocked from the admin panel
  await db.query("delete from content_blocks where title='Hello Test Block'"); await db.query('delete from plans where id=$1', [plan.id]);
  await db.pool.end();
});
