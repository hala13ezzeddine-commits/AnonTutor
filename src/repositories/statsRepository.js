const { query } = require('../config/db');

// [{ key, count }, ...] → { key: count, ... }
const toObject = (rows, key) => Object.fromEntries(rows.map((r) => [r[key], r.count]));

async function getDashboardStats() {
  const [users, requests, assignments, pendingMaterials, activeSessions, messages24h, openReports] = await Promise.all([
    query('SELECT role, COUNT(*)::int AS count FROM users WHERE is_active = true GROUP BY role'),
    query('SELECT status, COUNT(*)::int AS count FROM help_requests GROUP BY status'),
    query('SELECT status, COUNT(*)::int AS count FROM request_assignments GROUP BY status'),
    query("SELECT COUNT(*)::int AS count FROM study_materials WHERE status = 'pending'"),
    query("SELECT COUNT(*)::int AS count FROM live_sessions WHERE status = 'active'"),
    query("SELECT COUNT(*)::int AS count FROM messages WHERE sent_at > NOW() - INTERVAL '24 hours'"),
    query("SELECT COUNT(*)::int AS count FROM reports WHERE status = 'open'"),
  ]);

  return {
    active_users_by_role: toObject(users.rows, 'role'),
    requests_by_status: toObject(requests.rows, 'status'),
    assignments_by_status: toObject(assignments.rows, 'status'),
    pending_materials: pendingMaterials.rows[0].count,
    active_live_sessions: activeSessions.rows[0].count,
    messages_last_24h: messages24h.rows[0].count,
    open_reports: openReports.rows[0].count,
  };
}

module.exports = { getDashboardStats };