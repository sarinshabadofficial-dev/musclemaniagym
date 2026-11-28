// Asks before delete/refund forms are submitted (inline handlers are blocked by the site's security policy).
document.addEventListener('submit', function (e) {
  var m = (e.submitter && e.submitter.getAttribute('data-confirm')) || (e.target.getAttribute && e.target.getAttribute('data-confirm'));
  if (m && !window.confirm(m)) e.preventDefault();
});
