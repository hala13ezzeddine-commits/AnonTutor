// Temporary: Part 14B renders a different dashboard for each role.
function show(req, res) {
  res.render('dashboard/index', { title: 'Dashboard' });
}

module.exports = { show };