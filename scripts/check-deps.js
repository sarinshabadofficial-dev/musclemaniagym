const required = ['bcryptjs','ejs','express','express-rate-limit','express-session','helmet','multer','razorpay'];
let missing = [];
for (const name of required) { try { require.resolve(name); } catch { missing.push(name); } }
if (missing.length) { console.error('Missing dependencies:', missing.join(', ')); process.exit(1); }
