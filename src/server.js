const { exec } = require('child_process');
const { createApp } = require('./app');
const { ensureAdmin } = require('./bootstrap');
const { runDailyAutomations } = require('./automation');

const host = process.env.HOST || (process.env.PORT ? '0.0.0.0' : '127.0.0.1');
const openBrowser = url => {
  if (process.env.OPEN_BROWSER !== '1') return;
  exec(process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`, () => {});
};

function listen(app, port, left) {
  const srv = app.listen(port, host);
  srv.on('listening', () => {
    const url = `http://localhost:${port}`;
    console.log(`\n  Your gym website is running at ${url}\n  Admin panel: ${url}/admin\n  Keep this window open. Close it to stop the website.\n`);
    openBrowser(url);
  });
  srv.on('error', e => {
    if (e.code === 'EADDRINUSE' && left > 0) return listen(app, port + 1, left - 1);
    console.error('\n  The website could not start:', e.message, '\n');
    process.exit(1);
  });
}

async function start() {
  // createApp() runs database migrations first. Then ensureAdmin() creates or
  // updates the owner account from ADMIN_EMAIL / ADMIN_PASSWORD before serving.
  const app = createApp();
  await ensureAdmin();

  const port = Number(process.env.PORT) || 3000;
  listen(app, port, 10);

  runDailyAutomations().catch(e => console.error('Daily automation warning:', e.message));
  setInterval(() => runDailyAutomations().catch(e => console.error('Daily automation warning:', e.message)), 6 * 60 * 60 * 1000).unref();
}

start().catch(e => {
  console.error('\n  The website could not start:', e.message, '\n');
  process.exit(1);
});
