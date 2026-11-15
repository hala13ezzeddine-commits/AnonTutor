function formatDate(value) {
  if (!value) return '-';
  return new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
}
function formatMoney(value) {
  return `$${Number(value).toFixed(2)}`;
}
function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
module.exports = { formatDate, formatMoney, formatSize };
