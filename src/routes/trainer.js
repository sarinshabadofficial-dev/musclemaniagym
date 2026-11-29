// Trainer portal — limited dashboard for users with role = 'trainer'
const r = require('express').Router();
const db = require('../db');
const { requireRole } = require('../auth');
const wrap = f => (q, s, n) => f(q, s, n).catch(n);

r.use(requireRole('trainer'));

// Trainer home
r.get('/', wrap(async (q, s) => {
  const trainerId = q.session.user.id;

  // Members who have an active workout assigned by this trainer, or any workout (simple approach)
  const members = (await db.query(`
    select distinct u.id, u.name, u.email, u.phone,
      (select count(*) from workout_assignments w where w.user_id = u.id and w.active = 1) as active_workouts,
      (select max(p.recorded_at) from progress_entries p where p.user_id = u.id) as last_progress
    from users u
    join workout_assignments w on w.user_id = u.id
    where u.role = 'customer' and (w.trainer_id = $1 or w.trainer_id is null)
    order by u.name
  `, [trainerId])).rows;

  // Recent workouts created/assigned by this trainer
  const workouts = (await db.query(`
    select w.*, u.name as member_name
    from workout_assignments w
    join users u on u.id = w.user_id
    where w.trainer_id = $1 or w.trainer_id is null
    order by w.created_at desc
    limit 20
  `, [trainerId])).rows;

  // All customers for the assign form
  const allMembers = (await db.query(`
    select id, name, email from users where role = 'customer' order by name
  `)).rows;

  s.render('trainer', {
    title: 'Trainer Dashboard',
    members,
    workouts,
    allMembers,
    msg: q.query.msg || '',
    tab: 'dashboard'
  });
}));

// Assign / create workout
r.post('/workouts', wrap(async (q, s) => {
  const trainerId = q.session.user.id;
  const userId = Number(q.body.user_id);
  const title = String(q.body.title || '').trim().slice(0, 120);
  const goal = String(q.body.goal || '').trim().slice(0, 200);
  const schedule = String(q.body.schedule || '').trim().slice(0, 4000);
  const notes = String(q.body.notes || '').trim().slice(0, 1000);

  if (!userId || !title || !schedule) {
    return s.redirect('/trainer?msg=' + encodeURIComponent('Member, title and schedule are required.'));
  }

  const member = (await db.query("select id from users where id = $1 and role = 'customer'", [userId])).rows[0];
  if (!member) return s.redirect('/trainer?msg=' + encodeURIComponent('Invalid member.'));

  await db.query(
    `insert into workout_assignments (user_id, trainer_id, title, goal, schedule, notes, active)
     values ($1, $2, $3, $4, $5, $6, 1)`,
    [userId, trainerId, title, goal, schedule, notes]
  );

  s.redirect('/trainer?msg=' + encodeURIComponent('Workout assigned successfully.'));
}));

// Deactivate a workout
r.post('/workouts/:id/deactivate', wrap(async (q, s) => {
  const trainerId = q.session.user.id;
  await db.query(
    `update workout_assignments set active = 0 where id = $1 and (trainer_id = $2 or trainer_id is null)`,
    [q.params.id, trainerId]
  );
  s.redirect('/trainer?msg=' + encodeURIComponent('Workout deactivated.'));
}));

// Add progress entry for a member
r.post('/progress', wrap(async (q, s) => {
  const userId = Number(q.body.user_id);
  if (!userId) return s.redirect('/trainer?msg=' + encodeURIComponent('Select a member.'));

  const member = (await db.query("select id from users where id = $1 and role = 'customer'", [userId])).rows[0];
  if (!member) return s.redirect('/trainer?msg=' + encodeURIComponent('Invalid member.'));

  const num = v => {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : null;
  };

  const weight = num(q.body.weight_kg);
  const bodyFat = num(q.body.body_fat);
  const chest = num(q.body.chest_cm);
  const waist = num(q.body.waist_cm);
  const arm = num(q.body.arm_cm);
  const notes = String(q.body.notes || '').trim().slice(0, 1000);

  if (weight == null && bodyFat == null && chest == null && waist == null && arm == null) {
    return s.redirect('/trainer?msg=' + encodeURIComponent('Enter at least one measurement.'));
  }

  await db.query(
    `insert into progress_entries (user_id, weight_kg, body_fat, chest_cm, waist_cm, arm_cm, notes)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [userId, weight, bodyFat, chest, waist, arm, notes]
  );

  s.redirect('/trainer?msg=' + encodeURIComponent('Progress recorded.'));
}));

module.exports = r;
