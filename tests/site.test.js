// End-to-end: first-run setup, admin edits content and prices, customers are kept out of /admin. Uses a throw-away database.
const test = require('node:test'), assert = require('node:assert'), os = require('os'), path = require('path'), fs = require('fs');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'gym-site-'));
const request = require('supertest'), { createApp } = require('../src/app'), db = require('../src/db');
const form = (agent, url, body) => agent.post(url).type('form').send(body);
test('setup, admin edits, and customer access rules', async () => {
  const app = createApp(), admin = request.agent(app), cust = request.agent(app);
  assert.strictEqual((await request(app).get('/')).headers.location, '/setup');
  await form(admin, '/setup', { gym: 'Test Gym', name: 'Owner', email: 'o@x.com', password: 'password123', confirm: 'password123', sample: 'on' }).expect(302);
  assert.match((await request(app).get('/')).text, /TEST GYM/);
  await form(admin, '/admin/content', { slot: 'about_body', title: 'Hello Test Block', body: 'Body text' }).expect(302);
  assert.match((await request(app).get('/about')).text, /Hello Test Block/);
  await form(admin, '/admin/plans', { name: 'TestPlan', price: '100', period: 'month', benefits: 'A', active: 'on' }).expect(302);
  const plan = (await db.query("select id from plans where name='TestPlan'")).rows[0];
  await form(admin, `/admin/plans/${plan.id}`, { name: 'TestPlan', price: '250', period: 'month', active: 'on' }).expect(302);
  assert.strictEqual((await db.query('select price_paise from plans where id=$1', [plan.id])).rows[0].price_paise, 25000);
  assert.match((await request(app).get('/membership')).text, /2,?500/);
  await form(admin, '/admin/settings', { app_name: 'Renamed Gym', accent: '#ff0000', currency: 'inr' }).expect(302);
  const home = (await request(app).get('/')).text; assert.match(home, /RENAMED GYM/); assert.match(home, /rel="icon" href="\/favicon.svg"/);
  assert.match((await request(app).get('/favicon.svg')).text, /<text[^>]*>R<\/text>/);
  assert.match((await request(app).get('/theme.css')).text, /#ff0000/);
  await form(admin, '/admin/settings', { app_name: 'X', pan: 'bad' }).expect(302);   // invalid PAN is rejected, name unchanged
  assert.match((await request(app).get('/')).text, /RENAMED GYM/);
  await form(cust, '/register', { name: 'Cust', email: 'c@x.com', password: 'password123' }).expect(302);
  await cust.get('/admin/dashboard').expect(403);
  await form(cust, '/contact', { name: 'Pat', email: 'p@x.com', message: 'Hi' }).expect(302);
  assert.strictEqual((await db.query('select count(*) n from inquiries')).rows[0].n, 1);
  const inq = (await db.query('select id from inquiries')).rows[0];
  await form(admin, `/admin/inquiries/${inq.id}/delete`, {}).expect(302);
  assert.strictEqual((await db.query('select count(*) n from inquiries')).rows[0].n, 0);
  await form(request(app), '/setup', { gym: 'Hack', name: 'H', email: 'h@x.com', password: 'password123', confirm: 'password123' }).expect(302);   // setup is locked after first use
  assert.strictEqual((await db.query("select count(*) n from users where role='owner'")).rows[0].n, 1);
});
