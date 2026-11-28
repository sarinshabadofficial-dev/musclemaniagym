const db = require('./db'), { enc, dec } = require('./crypto');
const SECRET = new Set(['razorpay_key_secret', 'razorpay_webhook_secret', 'pan']);
exports.all = async () => {
  const { rows } = await db.query('select key,value from settings'); const o = {};
  for (const r of rows) { if (SECRET.has(r.key)) o[r.key + '_set'] = true; else o[r.key] = r.value; }
  return o;
};
exports.set = (k, v) => db.query(
  'insert into settings(key,value) values($1,$2) on conflict(key) do update set value=excluded.value',
  [k, SECRET.has(k) ? enc(v) : v]);
exports.secret = async k => {
  const { rows } = await db.query('select value from settings where key=$1', [k]);
  return rows[0] ? dec(rows[0].value) : null;
};
