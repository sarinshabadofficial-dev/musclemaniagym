exports.isPAN = v => /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(v);
exports.isGSTIN = v => /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(v);
exports.isRazorpayKeyId = v => /^rzp_(test|live)_[A-Za-z0-9]+$/.test(v);
exports.isEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
exports.toPaise = v => { const n = Math.round(parseFloat(v) * 100); return Number.isFinite(n) && n >= 0 ? n : null; };
