// Safe Muscle Mania starter content. Real membership prices, staff names and trainer profiles are not invented.
const db = require('./db');
const DEFAULTS = {
  app_name: 'Musclemania Unisex Gym', tagline: 'Strength. Discipline. Progress.', accent: '#e32636', currency: 'INR',
  address: 'W672+MRM, Machhiwara–Rahon Highway, near Dussehra Ground, Machhiwara Sahib, Punjab 141115',
  phone: '+91 98767 90126', whatsapp: '919876790126', hours: ''
};
const BLOCKS = [
  ['home_hero', 'BUILT BY\nDISCIPLINE.', 'Train with purpose. Build strength, confidence and consistency at Musclemania Unisex Gym.'],
  ['about_hero', 'A LOCAL GYM.\nA STRONGER YOU.', 'Musclemania Unisex Gym serves the Machhiwara Sahib community. Visit us to learn about the space and membership options.'],
  ['programs_hero', 'FIND YOUR\nFOCUS.', 'Explore strength training and fitness options. Ask the team which approach best suits your goals.'],
  ['trainers_hero', 'MEET THE\nTEAM.', 'Trainer profiles will be added by the gym owner.'],
  ['membership_hero', 'CHOOSE YOUR\nMEMBERSHIP.', 'Contact the gym for current membership plans, fees and availability.'],
  ['shop_hero', 'GYM\nESSENTIALS.', 'Products will be listed here when the gym adds them.'],
  ['contact_hero', 'COME IN.\nGET STARTED.', 'Ask about memberships, training options and a visit to the gym.']
];
exports.addSample = async () => {
  for (const [k, v] of Object.entries(DEFAULTS)) await db.query('insert into settings(key,value) values($1,$2) on conflict do nothing', [k, v]);
  const have = new Set((await db.query('select distinct slot from content_blocks')).rows.map(r => r.slot));
  for (const [slot, title, body] of BLOCKS) {
    if (have.has(slot)) continue;
    await db.query("insert into content_blocks(slot,kind,title,body,sort) values($1,'text',$2,$3,(select coalesce(max(sort),0)+1 from content_blocks where slot=$1))", [slot, title, body]);
  }
};
