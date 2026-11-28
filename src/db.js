// Built-in SQLite database (Node's own "node:sqlite"): nothing to install, one file at data/gym.db.
// db.query(sql, params) keeps a Postgres-style API ($1, $2 ...) so the rest of the code stays portable.
const { DatabaseSync } = require('node:sqlite'), fs = require('fs'), path = require('path'), { dataDir } = require('./paths');
const raw = new DatabaseSync(path.join(dataDir, 'gym.db'));
raw.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";
const toParam = v => v instanceof Date ? v.toISOString() : typeof v === 'boolean' ? (v ? 1 : 0) : v === undefined ? null : Array.isArray(v) ? JSON.stringify(v) : v;
const fixRow = r => { const o = Object.assign({}, r); if (typeof o.images === 'string') { try { o.images = JSON.parse(o.images); } catch (e) { o.images = []; } } return o; };
async function query(sql, params = []) {
  // Convert PostgreSQL-style numbered placeholders to SQLite anonymous placeholders.
  // Node's node:sqlite does not accept ?1/?2 with spread positional arguments.
  const ordered = [];
  const text = sql.replace(/\bnow\(\)/gi, NOW).replace(/\$(\d+)/g, (_, n) => {
    const index = Number(n) - 1;
    if (index < 0 || index >= params.length) throw new Error(`Missing SQL parameter $${n}`);
    ordered.push(toParam(params[index]));
    return '?';
  });
  return { rows: raw.prepare(text).all(...ordered).map(fixRow) };
}
const migrate = () => {
  raw.exec(fs.readFileSync(path.join(__dirname, '..', 'schema.sql'), 'utf8'));
  // Forward-only, non-destructive upgrades for databases created by earlier releases.
  const userCols = raw.prepare('pragma table_info(users)').all().map(x => x.name);
  if (!userCols.includes('phone')) raw.exec("alter table users add column phone text default ''");
  if (!userCols.includes('date_of_birth')) raw.exec('alter table users add column date_of_birth text');
  const noticeCols = raw.prepare('pragma table_info(member_notifications)').all().map(x => x.name);
  if (!noticeCols.includes('dedupe_key')) raw.exec('alter table member_notifications add column dedupe_key text');
  raw.exec('create unique index if not exists notification_dedupe on member_notifications(dedupe_key) where dedupe_key is not null');
  // Replace only the untouched demo identity/content from the starter template. Custom gym data is preserved.
  const demoName = raw.prepare("select value from settings where key='app_name'").get();
  const demoAddress = raw.prepare("select value from settings where key='address'").get();
  if (demoName && demoName.value === 'GYM WEBSITE' && demoAddress && demoAddress.value === '42 Foundry Road, Your City') {
    const replace = raw.prepare('insert into settings(key,value) values(?,?) on conflict(key) do update set value=excluded.value');
    replace.run('app_name', 'Musclemania Unisex Gym');
    replace.run('tagline', 'Strength. Discipline. Progress.');
    replace.run('accent', '#e32636');
    replace.run('address', 'W672+MRM, Machhiwara–Rahon Highway, near Dussehra Ground, Machhiwara Sahib, Punjab 141115');
    replace.run('phone', '+91 98767 90126');
    replace.run('whatsapp', '919876790126');
    replace.run('email', '');
    replace.run('hours', '');
    replace.run('logo_url', '/static/images/musclemania-logo.png');
    replace.run('favicon_url', '/static/musclemania-mark.svg');
    raw.exec("delete from content_blocks where slot='about_stats' and ((title='10+' and body='Years coaching') or (title='4.9' and body='Member rating') or (title='80%' and body='Members hit goals'))");
    raw.exec("delete from content_blocks where slot='trainers' and title in ('Head Coach','Strength Coach','Mobility Coach') and body='Add a photo and a short bio in Admin > Content.'");
    raw.exec("update content_blocks set title='BUILT BY\nDISCIPLINE.',body='Train with purpose. Build strength, confidence and consistency at Musclemania Unisex Gym.' where slot='home_hero' and kind='text' and title='Build the\nUnbreakable.'");
    raw.exec("delete from content_blocks where slot='hero_image'");
    raw.exec("delete from products where name in ('Whey Protein 1kg','Gym Towel')");
    raw.exec("delete from plans where (name='Monthly' and price_paise=149900) or (name='Quarterly' and price_paise=399900) or (name='Annual' and price_paise=1299900)");
  }
};
module.exports = { query, raw, migrate, close: () => raw.close() };
