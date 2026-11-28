const test = require('node:test');
const assert = require('node:assert/strict');
const t = require('../src/i18n');

test('English and Punjabi homepage strings are available', () => {
  assert.match(t('en', 'hero_title'), /BUILT BY/);
  assert.match(t('pa', 'hero_title'), /ਅਨੁਸ਼ਾਸਨ/);
  assert.equal(t('pa', 'nav_membership'), 'ਮੈਂਬਰਸ਼ਿਪ');
});

test('unknown language falls back to English', () => {
  assert.equal(t('fr', 'nav_about'), 'About');
});
