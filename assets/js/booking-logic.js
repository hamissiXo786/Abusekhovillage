// Pure booking logic: no DOM, no globals, so it is unit-tested with `npm test`.

export const ROOM_TYPES = Object.freeze({
  single: 'Single room',
  sharing: 'Sharing room',
  premium: 'Premium en-suite room',
});
export const LEASES = Object.freeze({ 6: '6 months', 10: '10 months', 12: '12 months' });
export const EVENT_TYPES = Object.freeze({
  wedding: 'Wedding',
  function: 'Function or celebration',
  corporate: 'Corporate event',
  other: 'Other event',
});

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Parse YYYY-MM-DD into a UTC date, or null if malformed or not a real calendar date. */
function parseDate(value) {
  const m = ISO_DATE.exec(String(value ?? ''));
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  const real = date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
  return real ? date : null;
}

export function formatDate(value) {
  const d = parseDate(value);
  if (!d) return String(value ?? '');
  return `${WEEKDAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

function checkDate(value, today, label) {
  if (!value) return `Choose a ${label}.`;
  const d = parseDate(value);
  if (!d) return `Enter a valid date for the ${label}.`;
  if (d < parseDate(today)) return `The ${label} must be today or later.`;
  return null;
}

const result = (errors) => ({ valid: Object.keys(errors).length === 0, errors });

export function validateRoomEnquiry(values, today) {
  const errors = {};
  const dateError = checkDate(values.moveIn, today, 'move-in date');
  if (dateError) errors.moveIn = dateError;
  if (!values.lease) errors.lease = 'Choose a lease length.';
  else if (!(values.lease in LEASES)) errors.lease = 'Choose one of the lease lengths listed.';
  if (!values.roomType) errors.roomType = 'Choose a room type.';
  else if (!(values.roomType in ROOM_TYPES)) errors.roomType = 'Choose one of the room types listed.';
  return result(errors);
}

export function validateVenueEnquiry(values, today) {
  const errors = {};
  const dateError = checkDate(values.eventDate, today, 'event date');
  if (dateError) errors.eventDate = dateError;
  if (!values.eventType) errors.eventType = 'Choose an event type.';
  else if (!(values.eventType in EVENT_TYPES)) errors.eventType = 'Choose one of the event types listed.';
  const raw = String(values.guests ?? '').trim();
  const guests = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isInteger(guests) || guests < 1 || guests > 1000) {
    errors.guests = 'Enter the number of guests (1 to 1000).';
  }
  return result(errors);
}

export function buildMessage(kind, v) {
  if (kind === 'room') {
    return [
      "Hi Abusekho Village, I'd like to enquire about a student room.",
      `Room type: ${ROOM_TYPES[v.roomType]}`,
      `Move-in date: ${formatDate(v.moveIn)}`,
      `Lease length: ${LEASES[v.lease]}`,
      'Please let me know about availability and the next steps. Thank you!',
    ].join('\n');
  }
  return [
    "Hi Abusekho Village, I'd like a quote for venue hire.",
    `Event type: ${EVENT_TYPES[v.eventType]}`,
    `Event date: ${formatDate(v.eventDate)}`,
    `Guests: ${Number(v.guests)} guests`,
    'Please let me know about availability and pricing. Thank you!',
  ].join('\n');
}

export function buildWhatsAppUrl(number, message) {
  const digits = String(number ?? '').replace(/\D/g, '');
  if (!digits) throw new Error('A WhatsApp number is required');
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function buildMailtoUrl(email, subject, body) {
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** Local calendar date as YYYY-MM-DD (toISOString would shift the day for users ahead of or behind UTC). */
export function todayISO(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
