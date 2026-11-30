// Pure functions: no database, no req/res, no hidden clock. "now" is always passed in.

const WEIGHTS = { skill: 0.5, availability: 0.3, price: 0.2 };
const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']; // matches Date.getDay()
const ASYNC_FULL_MINUTES = 120; // 2 hours before the deadline = "full" availability
const LIVE_TOLERANCE_MINUTES = 1; // a slot ending at 23:59 still "covers" a session until midnight

const round3 = (n) => Math.round(n * 1000) / 1000;

// "18:30" → 1110 (minutes since midnight)
function toMinutes(hhmm) {
  const [hours, minutes] = hhmm.split(':').map(Number);
  return hours * 60 + minutes;
}

// The tutor's slots for the weekday of `date`, as { start, end } in minutes.
function slotsForDate(availability, date) {
  const key = DAY_KEYS[date.getDay()];
  return (availability[key] || []).map((slot) => {
    const [start, end] = slot.split('-');
    return { start: toMinutes(start), end: toMinutes(end) };
  });
}

// Total minutes the tutor is available between `from` and `to`.
function availableMinutesBetween(availability, from, to) {
  let total = 0;
  const day = new Date(from.getFullYear(), from.getMonth(), from.getDate()); // midnight of the first day

  while (day < to) {
    for (const slot of slotsForDate(availability, day)) {
      const slotStart = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, slot.start);
      const slotEnd = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, slot.end);

      // Only count the part of the slot that falls inside [from, to]
      const start = Math.max(slotStart, from);
      const end = Math.min(slotEnd, to);
      if (end > start) total += (end - start) / 60000;
    }
    day.setDate(day.getDate() + 1);
  }
  return total;
}

// 1 = full, 0.5 = partial, 0 = not available (not eligible)
// Live: the student scheduled a session (liveStart-liveEnd). Full = the tutor's weekly availability covers
//       the whole session; partial = covers part of it; none = not eligible.
// Async: availability between now and the deadline (full = at least 2 hours).
function availabilityScore(availability, request, now) {
  if (request.helpMode === 'live') {
    const sessionMinutes = (request.liveEnd - request.liveStart) / 60000;
    const covered = availableMinutesBetween(availability, request.liveStart, request.liveEnd);
    if (covered >= sessionMinutes - LIVE_TOLERANCE_MINUTES) return 1;
    if (covered > 0) return 0.5;
    return 0;
  }

  const minutes = availableMinutesBetween(availability, now, request.deadline);
  if (minutes >= ASYNC_FULL_MINUTES) return 1;
  if (minutes > 0) return 0.5;
  return 0;
}

function priceFitScore(hourlyRate, budget) {
  return hourlyRate <= budget ? 1 : budget / hourlyRate;
}

// Returns { score, breakdown } or null if the tutor is not eligible.
function scoreTutor(tutor, request, now) {
  const availability = availabilityScore(tutor.availability, request, now);
  if (availability === 0) return null;

  const skill = tutor.skillLevel / 5;
  const priceFit = priceFitScore(tutor.hourlyRate, request.budget);
  const score =
    WEIGHTS.skill * skill +
    WEIGHTS.availability * availability +
    WEIGHTS.price * priceFit;

  return {
    score: round3(score),
    breakdown: { skill: round3(skill), availability, price_fit: round3(priceFit) },
  };
}

module.exports = { scoreTutor, availabilityScore, availableMinutesBetween, priceFitScore };