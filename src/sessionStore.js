// Keeps login sessions in the same SQLite database (no extra package needed).
const db = require('./db');
module.exports = session => class SqliteStore extends session.Store {
  constructor() { super(); setInterval(() => { try { db.raw.prepare('delete from session where expire<?').run(new Date().toISOString()); } catch (e) {} }, 36e5).unref(); }
  get(sid, cb) {
    try { const r = db.raw.prepare('select sess,expire from session where sid=?').get(sid);
      if (!r || r.expire < new Date().toISOString()) return cb(null, null); cb(null, JSON.parse(r.sess)); } catch (e) { cb(e); }
  }
  set(sid, sess, cb) {
    try { const exp = sess.cookie && sess.cookie.expires ? new Date(sess.cookie.expires) : new Date(Date.now() + 14 * 864e5);
      db.raw.prepare('insert into session(sid,sess,expire) values(?,?,?) on conflict(sid) do update set sess=excluded.sess,expire=excluded.expire').run(sid, JSON.stringify(sess), exp.toISOString());
      cb && cb(null); } catch (e) { cb && cb(e); }
  }
  touch(sid, sess, cb) { this.set(sid, sess, cb); }
  destroy(sid, cb) { try { db.raw.prepare('delete from session where sid=?').run(sid); cb && cb(null); } catch (e) { cb && cb(e); } }
};
