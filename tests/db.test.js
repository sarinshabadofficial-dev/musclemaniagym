// Regression tests for PostgreSQL-style placeholders used by this SQLite adapter.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'gym-db-test-'));
const db = require('../src/db');
db.migrate();
test('numbered parameters bind in order', async () => {
  const r = await db.query('select $2 as second, $1 as first', ['one', 'two']);
  assert.deepEqual(r.rows[0], { second: 'two', first: 'one' });
});
test('reused parameter references are supported', async () => {
  await db.query('insert into settings(key,value) values($1,$2)', ['repeat', 'value']);
  const r = await db.query('select value from settings where key=$1 or key=$1', ['repeat']);
  assert.equal(r.rows.length, 1); assert.equal(r.rows[0].value, 'value');
});
test('missing numbered parameters fail with a useful error', async () => {
  await assert.rejects(db.query('select $2', ['only-one']), /Missing SQL parameter \$2/);
});
test('database adapter closes cleanly', () => db.close());
