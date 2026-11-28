const db = require('../db'), settings = require('../settings'), pay = require('../payments');
module.exports = async (req, res) => {
  try {
    const secret = await settings.secret('razorpay_webhook_secret');
    if (!pay.verifyWebhook(req.body, req.get('x-razorpay-signature'), secret)) return res.status(400).json({ ok: false });
    await pay.applyEvent(db, JSON.parse(req.body.toString('utf8')));
    res.json({ ok: true });
  } catch (e) { console.error('webhook error', e); res.status(500).json({ ok: false }); }
};
