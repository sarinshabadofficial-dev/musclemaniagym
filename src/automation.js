// Daily member dashboard automations. WhatsApp delivery is intentionally not
// attempted until the owner connects and verifies a WhatsApp Business API account.
const db = require('./db');
const dateInIndia = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
}).format(new Date());
const dayDistance = (a, b) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86400000);
async function runDailyAutomations() {
  const today = dateInIndia();
  const subs = (await db.query("select id,user_id,plan_name,expires_at from subscriptions where status='active'")).rows;
  for (const sub of subs) {
    const expiry = String(sub.expires_at || '').slice(0, 10);
    const days = dayDistance(expiry, today);
    if ([7, 3, 1, 0].includes(days)) {
      const label = days === 0 ? 'today' : `in ${days} day${days === 1 ? '' : 's'}`;
      await db.query(`insert or ignore into member_notifications(user_id,title,body,kind,dedupe_key)
        values($1,$2,$3,'membership_expiry',$4)`, [sub.user_id, days === 0 ? 'Membership expires today' : 'Membership renewal reminder',
        `Your ${sub.plan_name} membership expires ${label}. Please contact the gym or renew your plan to continue.`, `expiry:${sub.id}:${days}`]);
    }
  }
  const members = (await db.query("select id,name,date_of_birth from users where role='customer' and date_of_birth is not null")).rows;
  const monthDay = today.slice(5);
  for (const member of members) {
    if (String(member.date_of_birth).slice(5, 10) === monthDay) {
      await db.query(`insert or ignore into member_notifications(user_id,title,body,kind,dedupe_key)
        values($1,'Happy birthday!', $2,'birthday',$3)`, [member.id, `Happy birthday, ${member.name}! The Muscle Mania team wishes you a strong, healthy and successful year ahead.`, `birthday:${member.id}:${today.slice(0,4)}`]);
    }
  }
}
module.exports = { runDailyAutomations };
