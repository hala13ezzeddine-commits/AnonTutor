// Small behaviors shared by every page.
(() => {
  // Flash toasts fade out by themselves after 5 seconds.
  document.querySelectorAll('.toast[data-autohide]').forEach((el) => {
    bootstrap.Toast.getOrCreateInstance(el, { delay: 5000 }).show();
  });

  // <form data-confirm="Are you sure?">: ask before submitting (replaces inline onsubmit="return confirm(...)").
  // Capture phase, so it runs before the validation script and can cancel the submit first.
  document.addEventListener('submit', (event) => {
    const message = event.target.dataset && event.target.dataset.confirm;
    if (message && !window.confirm(message)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);

  // <div data-show-when="help_mode=live">: only shown (and its fields only sent/validated) when that form value is chosen.
  document.querySelectorAll('[data-show-when]').forEach((block) => {
    const [name, value] = block.dataset.showWhen.split('=');
    const form = block.closest('form');
    const update = () => {
      const field = form.elements[name];
      const show = Boolean(field) && field.value === value;
      block.hidden = !show;
      block.querySelectorAll('input, select, textarea').forEach((input) => { input.disabled = !show; });
    };
    form.addEventListener('change', update);
    update();
  });

  // Library filters: <select data-autosubmit> submits its form when changed.
  document.querySelectorAll('select[data-autosubmit]').forEach((select) => {
    select.addEventListener('change', () => {
      if (select.dataset.reset) {
        const other = select.form.elements[select.dataset.reset];
        if (other) other.value = '';
      }
      select.form.submit();
    });
  });
})();

// ---------- Toasts created from JavaScript (same look as the flash toast) ----------
// ---------- and the "Report" dialog (views/partials/reportModal.ejs) ----------
(() => {
  function toast(message, type = 'success') {
    const area = document.querySelector('.toast-area');
    if (!area) return;
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.setAttribute('role', 'status');
    const body = document.createElement('div');
    body.className = 'toast-body';
    const icon = document.createElement('i');
    icon.className = `bi ${type === 'success' ? 'bi-check-circle-fill' : 'bi-exclamation-circle-fill'} fs-5`;
    const text = document.createElement('span');
    text.className = 'flex-grow-1';
    text.textContent = message;
    body.append(icon, text);
    el.append(body);
    area.append(el);
    const instance = bootstrap.Toast.getOrCreateInstance(el, { delay: 5000 });
    el.addEventListener('hidden.bs.toast', () => el.remove());
    instance.show();
  }

  const modalEl = document.getElementById('reportModal');
  let target = null; // { type, id, assignmentId }

  function openReport({ type, id, assignmentId, label }) {
    if (!modalEl) return;
    target = { type, id, assignmentId };
    const form = document.getElementById('reportForm');
    form.reset();
    document.getElementById('reportError').textContent = '';
    document.getElementById('reportWhat').textContent = label || 'this';
    bootstrap.Modal.getOrCreateInstance(modalEl).show();
  }

  // Any element with data-report-type opens the dialog (works for content added later, e.g. new chat messages)
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-report-type]');
    if (!button) return;
    event.preventDefault();
    openReport({
      type: button.dataset.reportType,
      id: button.dataset.reportId,
      assignmentId: button.dataset.reportAssignment,
      label: button.dataset.reportLabel,
    });
  });

  if (modalEl) {
    document.getElementById('reportForm').addEventListener('submit', async (event) => {
      event.preventDefault();
      const form = event.target;
      const errorEl = document.getElementById('reportError');
      const reason = form.elements.reason_code.value;
      if (!reason) { errorEl.textContent = 'Choose a reason.'; return; } // client-side check

      const body = { target_type: target.type, reason_code: reason, details: form.elements.details.value };
      if (target.type === 'user') body.assignment_id = Number(target.assignmentId);
      else body.target_id = Number(target.id);

      const submit = document.getElementById('reportSubmit');
      submit.disabled = true;
      try {
        const res = await fetch('/api/reports', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ? json.error.message : `HTTP ${res.status}`);
        bootstrap.Modal.getOrCreateInstance(modalEl).hide();
        toast('Thanks. Your report was sent to the moderators.');
      } catch (err) {
        errorEl.textContent = err.message === 'Failed to fetch' ? 'You seem to be offline. Try again.' : err.message;
      } finally {
        submit.disabled = false;
      }
    });
  }

  window.AnonTutorUI = { toast, openReport };
})();
