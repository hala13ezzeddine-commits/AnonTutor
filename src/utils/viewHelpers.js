// Small formatting helpers, available in every EJS template through app.locals.

/**
 * @param {Date|string|null} value
 * @returns {string} e.g. "6 Nov 2026, 18:00", or "-" when empty
 */
function formatDate(value) {
  if (!value) return '-';
  return new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
}

/**
 * @param {number|string} value - a NUMERIC from PostgreSQL arrives as a string, e.g. "20.00"
 * @returns {string} e.g. "$20.00"
 */
function formatMoney(value) {
  return `$${Number(value).toFixed(2)}`;
}

/**
 * @param {number} bytes
 * @returns {string} e.g. "245 KB"
 */
function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Short relative time for lists and chat.
 * @param {Date|string|null} value
 * @returns {string} "just now", "5 min ago", "3 h ago", "2 d ago", or a date for older items
 */
function timeAgo(value) {
  if (!value) return '';
  const seconds = Math.round((Date.now() - new Date(value).getTime()) / 1000);
  if (seconds < 0) return formatDate(value); // in the future (e.g. a deadline)
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} h ago`;
  if (seconds < 7 * 86400) return `${Math.floor(seconds / 86400)} d ago`;
  return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/**
 * Initials for avatars: "SwiftFox" → "SF", "quiet_owl" → "QO", "Bob" → "BO".
 * @param {string} name - a pseudonym
 * @returns {string} two uppercase letters
 */
function initials(name = '') {
  const parts = String(name).replace(/([a-z])([A-Z])/g, '$1 $2').split(/[\s_]+/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0][0] + parts[1][0] : String(name).slice(0, 2);
  return letters.toUpperCase() || '?';
}

/**
 * A stable color (hue 0-359) per pseudonym, so the same person always has the same avatar color.
 * @param {string} name
 * @returns {number} hue for hsl()
 */
function avatarHue(name = '') {
  let hash = 0;
  for (const ch of String(name)) hash = (hash * 31 + ch.charCodeAt(0)) % 360;
  return hash;
}

/**
 * A live session slot: "Mon 30 Nov, 12:30–14:00".
 * @param {Date|string} start
 * @param {Date|string} end
 * @returns {string}
 */
function formatSlot(start, end) {
  if (!start || !end) return '';
  const s = new Date(start);
  const day = s.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const time = (d) => new Date(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return `${day}, ${time(start)}–${time(end)}`;
}

const STATUS_ICONS = {
  open: 'bi-circle', pending: 'bi-hourglass-split', offered: 'bi-send',
  assigned: 'bi-person-check', accepted: 'bi-check2-circle', in_progress: 'bi-lightning',
  completed: 'bi-patch-check', approved: 'bi-patch-check',
  cancelled: 'bi-x-circle', declined: 'bi-x-circle', rejected: 'bi-x-circle', expired: 'bi-clock-history',
};

/**
 * @param {string} status - e.g. "in_progress"
 * @returns {string} a Bootstrap Icons class, e.g. "bi-lightning"
 */
function statusIcon(status) {
  return STATUS_ICONS[status] || 'bi-dot';
}

/**
 * @param {string} status - e.g. "in_progress"
 * @returns {string} human text, e.g. "In progress"
 */
function statusLabel(status = '') {
  const text = String(status).replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

module.exports = { formatDate, formatMoney, formatSize, formatSlot, timeAgo, initials, avatarHue, statusIcon, statusLabel };
