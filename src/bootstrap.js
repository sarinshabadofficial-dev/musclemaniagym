// Owner login comes from environment variables (on Render: Dashboard > your service > Environment):
//   ADMIN_EMAIL, ADMIN_PASSWORD (8+ chars), optional ADMIN_NAME.
// Runs on every start: creates the owner if missing, and keeps the password/role in sync with the variables,
// so changing ADMIN_PASSWORD in Render and redeploying changes the login.
const bcrypt = require('bcryptjs'), db = require('./db'), v = require('./validators'), { addSample } = require('./sample');

exports.ensureAdmin = async (env = process.env) => {
  const email = String(env.ADMIN_EMAIL || '').toLowerCase().trim(), pw = String(env.ADMIN_PASSWORD || '');
  const name = String(env.ADMIN_NAME || '').trim() || 'Owner';
  if (!email && !pw) {
    if (env.NODE_ENV === 'production') throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD must be set (Render > Environment).');
    return 'skipped';   // local use: the browser /setup screen creates the owner instead
  }
  if (!email || !pw) throw new Error('Set BOTH ADMIN_EMAIL and ADMIN_PASSWORD.');
  if (!v.isEmail(email)) throw new Error('ADMIN_EMAIL is not a valid email address.');
  if (pw.length < 8) throw new Error('ADMIN_PASSWORD must be at least 8 characters.');

  const hadOwner = !!(await db.query("select 1 from users where role='owner' limit 1")).rows[0];
  const u = (await db.query('select * from users where email=$1', [email])).rows[0];
  if (!u) {
    await db.query("insert into users(email,name,password_hash,role) values($1,$2,$3,'owner')", [email, name, await bcrypt.hash(pw, 12)]);
    if (!hadOwner) await addSample();   // brand-new site: add the Muscle Mania starter text
    return 'created';
  }
  const same = await bcrypt.compare(pw, u.password_hash);
  if (same && u.role === 'owner') return 'unchanged';
  await db.query("update users set password_hash=$1, role='owner' where id=$2", [same ? u.password_hash : await bcrypt.hash(pw, 12), u.id]);
  return 'updated';
};
