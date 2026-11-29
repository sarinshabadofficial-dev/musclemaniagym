// Owner login from ADMIN_EMAIL / ADMIN_PASSWORD (Render environment variables).
const test = require('node:test'), assert = require('node:assert'), os = require('os'), path = require('path'), fs = require('fs');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'gym-boot-'));
const request = require('supertest'), bcrypt = require('bcryptjs'), { createApp } = require('../src/app'), db = require('../src/db'), { ensureAdmin } = require('../src/bootstrap');
const login = (app, email, password) => request(app).post('/login').type('form').send({ email, password });

test('owner is created from env, kept in sync, and /setup stays closed', async () => {
  const app = createApp();
  await assert.rejects(ensureAdmin({ NODE_ENV: 'production' }), /must be set/);
  await assert.rejects(ensureAdmin({ ADMIN_EMAIL: 'a@x.com' }), /BOTH/);
  await assert.rejects(ensureAdmin({ ADMIN_EMAIL: 'nope', ADMIN_PASSWORD: 'password123' }), /valid email/);
  await assert.rejects(ensureAdmin({ ADMIN_EMAIL: 'a@x.com', ADMIN_PASSWORD: 'short' }), /8 characters/);
  assert.strictEqual(await ensureAdmin({}), 'skipped');

  const env = { ADMIN_EMAIL: ' Boss@Gym.com ', ADMIN_PASSWORD: 'first-pass-1', ADMIN_NAME: 'Boss' };
  assert.strictEqual(await ensureAdmin(env), 'created');
  assert.strictEqual(await ensureAdmin(env), 'unchanged');
  const row = (await db.query("select * from users where email='boss@gym.com'")).rows[0];
  assert.strictEqual(row.role, 'owner'); assert.ok(await bcrypt.compare('first-pass-1', row.password_hash));

  await request(app).get('/setup').expect(302);   // owner exists -> setup closed
  await login(app, 'boss@gym.com', 'first-pass-1').expect(302);
  await login(app, 'boss@gym.com', 'wrong-pass').expect(401);

  env.ADMIN_PASSWORD = 'second-pass-2';   // change the Render variable + redeploy -> password changes
  assert.strictEqual(await ensureAdmin(env), 'updated');
  await login(app, 'boss@gym.com', 'second-pass-2').expect(302);
  await login(app, 'boss@gym.com', 'first-pass-1').expect(401);

  await db.query("update users set role='customer' where email='boss@gym.com'");   // env also restores the owner role
  assert.strictEqual(await ensureAdmin(env), 'updated');
  assert.strictEqual((await db.query("select role from users where email='boss@gym.com'")).rows[0].role, 'owner');
});
