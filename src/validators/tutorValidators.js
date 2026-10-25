const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const SLOT_REGEX = /^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/;
const MONEY_REGEX = /^\d+(\.\d{1,2})?$/;

function checkOptionalText(errors, value, field, maxLength) {
  if (value === undefined || value === null) return;
  if (typeof value !== 'string' || value.length > maxLength) {
    errors.push({ field, message: `${field} must be text of at most ${maxLength} characters.` });
  }
}

function checkAvailability(errors, availability) {
  if (availability === null || typeof availability !== 'object' || Array.isArray(availability)) {
    errors.push({ field: 'availability', message: 'availability must be an object like { "mon": ["18:00-21:00"] }.' });
    return;
  }

  for (const [day, slots] of Object.entries(availability)) {
    if (!DAYS.includes(day)) {
      errors.push({ field: 'availability', message: `Unknown day "${day}". Use: ${DAYS.join(', ')}.` });
      continue;
    }
    if (!Array.isArray(slots) || slots.length > 5) {
      errors.push({ field: 'availability', message: `${day} must be a list of at most 5 time ranges.` });
      continue;
    }
    for (const slot of slots) {
      if (typeof slot !== 'string' || !SLOT_REGEX.test(slot)) {
        errors.push({ field: 'availability', message: `"${slot}" must look like "18:00-21:00".` });
      } else {
        const [start, end] = slot.split('-');
        if (start >= end) {
          errors.push({ field: 'availability', message: `"${slot}": start time must be before end time.` });
        }
      }
    }
  }
}

function validateTutorProfile(req) {
  const errors = [];
  const {
    bio,
    qualification_summary: qualificationSummary,
    hourly_rate: hourlyRate,
    availability,
  } = req.body;

  checkOptionalText(errors, bio, 'bio', 1000);
  checkOptionalText(errors, qualificationSummary, 'qualification_summary', 500);

  if (typeof hourlyRate !== 'number' || !Number.isFinite(hourlyRate) || hourlyRate <= 0 || hourlyRate > 1000) {
    errors.push({ field: 'hourly_rate', message: 'hourly_rate must be a number greater than 0 and at most 1000.' });
  } else if (!MONEY_REGEX.test(String(hourlyRate))) {
    errors.push({ field: 'hourly_rate', message: 'hourly_rate can have at most 2 decimal places.' });
  }

  checkAvailability(errors, availability);

  return errors;
}

function validateSkillLevel(req) {
  const { skill_level: skillLevel } = req.body;
  if (!Number.isInteger(skillLevel) || skillLevel < 1 || skillLevel > 5) {
    return [{ field: 'skill_level', message: 'skill_level must be a whole number from 1 to 5.' }];
  }
  return [];
}

module.exports = { validateTutorProfile, validateSkillLevel };