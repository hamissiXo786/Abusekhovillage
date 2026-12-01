// Booking bar controller: tabs, inline validation, summary step, WhatsApp / email hand-off.
import {
  ROOM_TYPES, LEASES, EVENT_TYPES,
  validateRoomEnquiry, validateVenueEnquiry, buildMessage, buildWhatsAppUrl, buildMailtoUrl, formatDate, todayISO,
} from './booking-logic.js';
import { SITE } from './config.js';
import { initTabs } from './tabs.js';

const VALIDATORS = { room: validateRoomEnquiry, venue: validateVenueEnquiry };
const SUBJECTS = { room: 'Student room enquiry', venue: 'Venue hire enquiry' };

const SUMMARY_ROWS = {
  room: (v) => [['Room type', ROOM_TYPES[v.roomType]], ['Move-in date', formatDate(v.moveIn)], ['Lease length', LEASES[v.lease]]],
  venue: (v) => [['Event type', EVENT_TYPES[v.eventType]], ['Event date', formatDate(v.eventDate)], ['Guests', String(Number(v.guests))]],
};

export function initBooking() {
  const root = document.getElementById('booking');
  if (!root) return;
  const flow = root.querySelector('[data-booking-flow]');
  const summary = root.querySelector('[data-booking-summary]');
  const live = root.querySelector('[data-booking-live]');
  const today = todayISO();

  root.querySelectorAll('input[type="date"]').forEach((input) => { input.min = today; });
  initTabs(root.querySelector('[role="tablist"]'));

  const field = (form, name) => form.elements[name];
  const errorEl = (form, name) => document.getElementById(`${form.dataset.kind}-${name}-error`);

  const setError = (form, name, message) => {
    const input = field(form, name), el = errorEl(form, name);
    if (!input || !el) return;
    if (message) {
      el.textContent = message; el.hidden = false;
      input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', el.id);
    } else {
      el.textContent = ''; el.hidden = true;
      input.removeAttribute('aria-invalid'); input.removeAttribute('aria-describedby');
    }
  };

  const showSummary = (form, values) => {
    const kind = form.dataset.kind;
    const message = buildMessage(kind, values);
    const list = summary.querySelector('[data-summary-list]');
    list.replaceChildren(...SUMMARY_ROWS[kind](values).flatMap(([k, v]) => {
      const dt = document.createElement('dt'); dt.textContent = k;
      const dd = document.createElement('dd'); dd.textContent = v;
      return [dt, dd];
    }));
    const wa = summary.querySelector('[data-send-whatsapp]');
    const mail = summary.querySelector('[data-send-email]');
    try { wa.href = buildWhatsAppUrl(SITE.whatsapp, message); wa.hidden = false; } catch { wa.hidden = true; }
    mail.href = buildMailtoUrl(SITE.email, `${SUBJECTS[kind]}: ${SITE.name}`, message);
    flow.hidden = true; summary.hidden = false;
    summary.querySelector('[data-summary-title]').focus();
    live.textContent = 'Your enquiry is ready. Choose WhatsApp or email to send it.';
    summary.dataset.returnTo = kind;
  };

  const editDetails = () => {
    summary.hidden = true; flow.hidden = false; live.textContent = '';
    const form = root.querySelector(`form[data-kind="${summary.dataset.returnTo}"]`);
    form?.querySelector('input, select')?.focus();
  };
  summary.querySelector('[data-edit]').addEventListener('click', editDetails);

  root.querySelectorAll('form[data-kind]').forEach((form) => {
    const kind = form.dataset.kind;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const values = Object.fromEntries(new FormData(form));
      const { valid, errors } = VALIDATORS[kind](values, today);
      [...form.elements].forEach((el) => { if (el.name) setError(form, el.name, errors[el.name]); });
      if (!valid) {
        const names = Object.keys(errors);
        field(form, names[0]).focus();
        live.textContent = `Please fix ${names.length} ${names.length === 1 ? 'field' : 'fields'} to continue.`;
        return;
      }
      showSummary(form, values);
    });
    // Clear a field's error as soon as the user changes it.
    form.addEventListener('input', (e) => { if (e.target.name) setError(form, e.target.name, null); });
    form.addEventListener('change', (e) => { if (e.target.name) setError(form, e.target.name, null); });
  });

  // "Enquire" / "Reserve" buttons elsewhere on the page preselect the booking bar: data-prefill="room:single" or "venue:wedding".
  const PREFILL_FIELD = { room: 'roomType', venue: 'eventType' };
  document.querySelectorAll('[data-prefill]').forEach((el) => {
    el.addEventListener('click', () => {
      const [kind, value] = el.dataset.prefill.split(':');
      if (!PREFILL_FIELD[kind]) return;
      if (!summary.hidden) editDetails();
      document.getElementById(`tab-${kind}`).click();
      const select = document.getElementById(`${kind}-${PREFILL_FIELD[kind]}`);
      select.value = value;
      setError(root.querySelector(`form[data-kind="${kind}"]`), PREFILL_FIELD[kind], null);
      const first = root.querySelector(`form[data-kind="${kind}"] input`);
      setTimeout(() => first.focus({ preventScroll: true }), 450);
    });
  });
}
