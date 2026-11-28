// The private key used to sign logins and encrypt saved payment keys. Created automatically, stored in data/app.secret.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { dataDir } = require('./paths');
let cached;
module.exports = () => {
  if (cached) return cached;
  if (process.env.APP_SECRET && process.env.APP_SECRET.length >= 32) return (cached = process.env.APP_SECRET);
  const f = path.join(dataDir, 'app.secret');
  if (!fs.existsSync(f)) fs.writeFileSync(f, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
  return (cached = fs.readFileSync(f, 'utf8').trim());
};
