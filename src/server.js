const { exec } = require('child_process'), { createApp } = require('./app');
const { runDailyAutomations } = require('./automation'), { ensureAdmin } = require('./bootstrap');
const host = process.env.HOST || (process.env.PORT ? '0.0.0.0' : '127.0.0.1');   // local-only on a normal PC; open on hosting
const openBrowser = url => { if (process.env.OPEN_BROWSER !== '1') return;
  exec(process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`, () => {}); };
function listen(app, port, left) {
  const srv = app.listen(port, host);
  srv.on('listening', () => {
    const url = `http://localhost:${port}`;
    console.log(`\n  Your gym website is running at ${url}\n  Admin panel: ${url}/admin\n  Keep this window open. Close it to stop the website.\n`);
    openBrowser(url);
  });
  srv.on('error', e => {
    if (e.code === 'EADDRINUSE' && left > 0) return listen(app, port + 1, left - 1);   // port busy -> try the next one
    console.error('\n  The website could not start:', e.message, '\n'); process.exit(1);
  });
}
(async () => {
  const app = createApp();   // runs database migrations
  const status = await ensureAdmin();
  if (status !== 'skipped') console.log(`  Admin login (${process.env.ADMIN_EMAIL.toLowerCase().trim()}): ${status}`);
  listen(app, Number(process.env.PORT) || 3000, 10);
  runDailyAutomations().catch(e => console.error('Daily automation warning:', e.message));
  setInterval(() => runDailyAutomations().catch(e => console.error('Daily automation warning:', e.message)), 6 * 60 * 60 * 1000).unref();
})().catch(e => { console.error('\n  The website could not start:', e.message, '\n'); process.exit(1); });
