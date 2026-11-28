// AES-256-GCM for secrets stored in the database (Razorpay secret, webhook secret, PAN).
const c = require('crypto'), secret = require('./secret');
const key = () => c.createHash('sha256').update(secret()).digest();
exports.enc = text => {
  const iv = c.randomBytes(12), ci = c.createCipheriv('aes-256-gcm', key(), iv);
  const ct = Buffer.concat([ci.update(String(text), 'utf8'), ci.final()]);
  return [iv, ci.getAuthTag(), ct].map(b => b.toString('base64')).join('.');
};
exports.dec = blob => {
  const [iv, tag, ct] = blob.split('.').map(s => Buffer.from(s, 'base64'));
  const d = c.createDecipheriv('aes-256-gcm', key(), iv); d.setAuthTag(tag);
  return Buffer.concat([d.update(ct), d.final()]).toString('utf8');
};
