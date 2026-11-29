create table if not exists users(
  id integer primary key autoincrement, email text unique not null, name text not null,
  password_hash text not null, phone text default '', date_of_birth text, role text not null default 'customer' check(role in('owner','staff','trainer','customer')),
  created_at text default (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
create table if not exists settings(key text primary key, value text);
create table if not exists content_blocks(
  id integer primary key autoincrement, slot text not null, kind text not null check(kind in('text','image')),
  title text default '', body text default '', image_url text, sort integer default 0,
  created_at text default (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
create table if not exists products(
  id integer primary key autoincrement, name text not null, description text default '', details text default '',
  images text default '[]', price_paise integer not null check(price_paise>=0), active integer not null default 1,
  created_at text default (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
create table if not exists plans(
  id integer primary key autoincrement, name text not null, description text default '', price_paise integer not null check(price_paise>=0),
  period text not null check(period in('month','quarter','year')), benefits text default '', active integer not null default 1,
  created_at text default (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
create table if not exists inquiries(
  id integer primary key autoincrement, name text not null, email text, phone text, message text not null, interest text,
  status text not null default 'new' check(status in('new','contacted','closed')), notes text default '',
  created_at text default (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
create table if not exists orders(
  id integer primary key autoincrement, user_id integer references users(id), item_type text not null check(item_type in('product','plan')),
  item_id integer not null, item_name text not null, amount_paise integer not null, currency text not null default 'INR', period text,
  status text not null default 'created' check(status in('created','paid','failed','refunded')),
  razorpay_order_id text unique, razorpay_payment_id text,
  created_at text default (strftime('%Y-%m-%dT%H:%M:%fZ','now')), paid_at text);
create table if not exists subscriptions(
  id integer primary key autoincrement, user_id integer references users(id), plan_id integer, order_id integer references orders(id),
  plan_name text not null, status text not null default 'active' check(status in('active','cancelled')),
  starts_at text not null, expires_at text not null);
create table if not exists session(sid text primary key, sess text not null, expire text not null);
create index if not exists session_expire on session(expire);

-- Muscle Mania member features (no attendance or QR tables by design).
create table if not exists workout_assignments(
  id integer primary key autoincrement,
  user_id integer not null references users(id) on delete cascade,
  trainer_id integer references users(id) on delete set null,
  title text not null,
  goal text default '',
  schedule text not null default '',
  notes text default '',
  active integer not null default 1,
  created_at text default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
create index if not exists workout_user_active on workout_assignments(user_id,active,created_at);
create table if not exists progress_entries(
  id integer primary key autoincrement,
  user_id integer not null references users(id) on delete cascade,
  weight_kg real,
  body_fat real,
  chest_cm real,
  waist_cm real,
  arm_cm real,
  notes text default '',
  recorded_at text default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
create index if not exists progress_user_date on progress_entries(user_id,recorded_at desc);
create table if not exists referrals(
  id integer primary key autoincrement,
  referrer_user_id integer not null references users(id) on delete cascade,
  code text not null unique,
  referred_name text default '',
  referred_contact text default '',
  status text not null default 'pending' check(status in('pending','contacted','joined','rewarded')),
  created_at text default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
create index if not exists referrals_user on referrals(referrer_user_id,created_at desc);
create table if not exists member_notifications(
  id integer primary key autoincrement,
  user_id integer not null references users(id) on delete cascade,
  title text not null,
  body text not null,
  kind text not null default 'general',
  dedupe_key text unique,
  read_at text,
  created_at text default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
create index if not exists notifications_user on member_notifications(user_id,created_at desc);
