// Client-side form validation for every <form data-validate>.
// It gives instant feedback in the browser; the SERVER still validates everything
// (someone can switch JavaScript off or send requests with Postman).
//
// Rules come from standard HTML attributes (required, minlength, maxlength, min, max, step,
// type="email", pattern) plus a few custom ones:
//   data-rule="password | slots | course-code"   extra format checks (see RULES below)
//   data-max-files="5"  data-max-size-mb="10"     file inputs (allowed types come from "accept")
//   data-msg-required / -minlength / -min / -max / -step / -pattern   custom error messages
(() => {
  const TIME_RANGE = /^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/;

  // Custom rules: return an error message, or '' when the value is fine.
  const RULES = {
    password: (value) =>
      (/[A-Za-z]/.test(value) && /\d/.test(value) ? '' : 'Password must contain at least one letter and one number.'),

    // "09:00-11:00, 18:00-21:00": at most 5 ranges, each HH:MM-HH:MM with start before end
    slots: (value) => {
      const slots = value.split(',').map((s) => s.trim()).filter(Boolean);
      if (slots.length > 5) return 'At most 5 time ranges per day.';
      for (const slot of slots) {
        if (!TIME_RANGE.test(slot)) return `"${slot}" must look like 18:00-21:00.`;
        const [start, end] = slot.split('-');
        if (start >= end) return `"${slot}": the start time must be before the end time.`;
      }
      return '';
    },

    // <input data-rule="after" data-after="live_from">: this time must be later than the other field's
    after: (value, field) => {
      const other = field.form.elements[field.dataset.after];
      return other && other.value && value <= other.value ? 'The end time must be after the start time.' : '';
    },

    // The server saves "csis 228" as "CSIS228", so we check the same normalized form
    'course-code': (value) =>
      (/^[A-Z0-9]{2,20}$/.test(value.toUpperCase().replace(/\s+/g, '')) ? '' : 'Use 2-20 letters or digits, e.g. "CSIS 228".'),
  };

  // "Password (8+ characters…)" → "Password"
  function labelFor(field) {
    const label = field.id && document.querySelector(`label[for="${field.id}"]`);
    const text = label && label.childNodes[0] && label.childNodes[0].textContent.trim();
    return text || 'This field';
  }

  function checkFiles(field) {
    const files = Array.from(field.files);
    if (field.required && files.length === 0) return field.dataset.msgRequired || 'Choose a file.';

    const maxFiles = Number(field.dataset.maxFiles || Infinity);
    if (files.length > maxFiles) return `You can upload at most ${maxFiles} files at once.`;

    const maxMb = Number(field.dataset.maxSizeMb || Infinity);
    const tooBig = files.find((f) => f.size > maxMb * 1024 * 1024);
    if (tooBig) return `"${tooBig.name}" is larger than ${maxMb} MB.`;

    const allowed = (field.accept || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    const wrongType = allowed.length && files.find((f) => !allowed.some((ext) => f.name.toLowerCase().endsWith(ext)));
    if (wrongType) return `"${wrongType.name}" is not allowed. Use: ${allowed.join(', ')}.`;
    return '';
  }

  // Checks the browser cannot do by itself (spaces-only text, trimmed length, custom rules, files)
  function customMessage(field) {
    if (field.type === 'file') return checkFiles(field);

    const value = field.value.trim();
    if (field.required && value === '') return field.dataset.msgRequired || `${labelFor(field)} is required.`;
    if (value !== '' && field.minLength > 0 && value.length < field.minLength) {
      return field.dataset.msgMinlength || `${labelFor(field)} must be at least ${field.minLength} characters.`;
    }
    const rule = RULES[field.dataset.rule];
    return rule && value !== '' ? rule(value, field) : '';
  }

  // The browser's own checks (Constraint Validation API), with friendly messages
  function builtInMessage(field) {
    const v = field.validity;
    if (v.valid) return '';
    const label = labelFor(field);
    if (v.valueMissing) return field.dataset.msgRequired || `${label} is required.`;
    if (v.typeMismatch) return field.type === 'email' ? 'Enter a valid email address.' : `${label} has the wrong format.`;
    if (v.badInput) return field.type === 'number' ? 'Enter a valid number.' : `${label} is not valid.`;
    if (v.tooShort) return field.dataset.msgMinlength || `${label} must be at least ${field.minLength} characters.`;
    if (v.tooLong) return `${label} must be at most ${field.maxLength} characters.`;
    if (v.rangeUnderflow) return field.dataset.msgMin || `${label} must be at least ${field.min}.`;
    if (v.rangeOverflow) return field.dataset.msgMax || `${label} must be at most ${field.max}.`;
    if (v.stepMismatch) return field.dataset.msgStep || `${label} can have at most 2 decimal places.`;
    if (v.patternMismatch) return field.dataset.msgPattern || `${label} has the wrong format.`;
    return field.validationMessage;
  }

  // The red message right after the field (the same element the server's fieldError partial renders)
  function errorElementFor(field) {
    const next = field.nextElementSibling;
    return next && next.classList.contains('field-error') ? next : null;
  }

  function showError(field, message) {
    field.classList.add('is-invalid');
    field.setAttribute('aria-invalid', 'true');
    let el = errorElementFor(field);
    if (!el) {
      el = document.createElement('div');
      el.className = 'field-error invalid-feedback d-block'; // Bootstrap's red message style
      field.insertAdjacentElement('afterend', el);
    }
    el.textContent = message;
  }

  function clearError(field) {
    field.classList.remove('is-invalid');
    field.removeAttribute('aria-invalid');
    const el = errorElementFor(field);
    if (el) el.remove();
  }

  function validateField(field) {
    const message = customMessage(field) || builtInMessage(field);
    if (message) showError(field, message);
    else clearError(field);
    return !message;
  }

  function fieldsOf(form) {
    return Array.from(form.elements).filter(
      (el) => el.name && !el.disabled && !['hidden', 'submit', 'button'].includes(el.type)
    );
  }

  document.querySelectorAll('form[data-validate]').forEach((form) => {
    form.noValidate = true; // we show our own messages instead of the browser's bubbles

    form.addEventListener('submit', (event) => {
      if (event.defaultPrevented) return; // e.g. the user cancelled a confirm() dialog
      form.dataset.submitted = 'true';
      const invalid = fieldsOf(form).filter((field) => !validateField(field));
      if (invalid.length > 0) {
        event.preventDefault(); // nothing is sent to the server
        invalid[0].focus();
        return;
      }
      // Valid: prevent double submission while the page loads
      const button = form.querySelector('button[type="submit"], button:not([type])');
      if (button) {
        button.dataset.label = button.textContent;
        button.disabled = true;
        button.textContent = 'Sending…';
      }
    });

    // Re-check a field as the user fixes it (after a first submit, or when it already shows an error)
    const recheck = (event) => {
      const field = event.target;
      if (!fieldsOf(form).includes(field)) return;
      if (form.dataset.submitted || field.classList.contains('is-invalid')) validateField(field);
    };
    form.addEventListener('input', recheck);
    form.addEventListener('change', recheck);
    // Note: we do NOT validate when a field loses focus. A message appearing then would push the
    // Submit button down in the middle of the user's click, and the click would be lost.
  });

  // Coming back with the browser's Back button: re-enable buttons we disabled
  window.addEventListener('pageshow', () => {
    document.querySelectorAll('button[data-label]').forEach((button) => {
      button.disabled = false;
      button.textContent = button.dataset.label;
    });
  });
})();
