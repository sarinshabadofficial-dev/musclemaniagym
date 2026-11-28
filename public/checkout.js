(function () {
  var el = document.getElementById('rzp-data'); if (!el) return;
  var d = el.dataset, msg = document.getElementById('pay-msg');
  var rzp = new Razorpay({
    key: d.key, amount: Number(d.amount), currency: d.currency, name: d.name, description: d.desc, order_id: d.order,
    prefill: { name: d.pname, email: d.pemail },
    handler: function (r) {
      msg.textContent = 'Confirming your payment...';
      fetch('/checkout/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(r) })
        .then(function (x) { return x.json(); }).then(function (j) { location.href = '/account?paid=' + (j.ok ? 1 : 0); });
    }
  });
  rzp.on('payment.failed', function () { msg.textContent = 'Payment failed. You can try again.'; });
  document.getElementById('pay').addEventListener('click', function () { rzp.open(); });
})();
