exports.requireUser = (req, res, next) =>
  req.session.user ? next() : res.redirect('/login?next=' + encodeURIComponent(req.originalUrl));
exports.requireRole = (...roles) => (req, res, next) => {
  const u = req.session.user;
  if (!u) return res.redirect('/login?next=' + encodeURIComponent(req.originalUrl));
  if (!roles.includes(u.role)) return res.status(403).render('message', { title: 'Access denied', text: 'You do not have permission to view this page.' });
  next();
};
