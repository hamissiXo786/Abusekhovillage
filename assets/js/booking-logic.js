// Pure booking logic: no DOM, no globals, so it is unit-tested with `npm test`.

export const SERVICES = Object.freeze({
  'ceremony-reception': 'Ceremony and reception',
  ceremony: 'Ceremony only',
  reception: 'Reception only',
  celebration: 'Another celebration',
});
export const ROOM_TYPES = Object.freeze({ suite: 'Bridal Suite', double: 'Double Room', twin: 'Twin Room' });
export const NIGHTS = Object.freeze({ 1: '1 night', 2: '2 nights', 3: '3 nights', 4: '4 nights', 5: '5 nights', 7: '7 nights' });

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

/** Error for a required select whose value must be one of `options`' keys. */
function checkChoice(value, options, missing, unknown) {
  if (!value) return missing;
  return Object.hasOwn(options, value) ? null : unknown;
}

function collect(checks) {
  const errors = {};
  for (const [name, error] of checks) if (error) errors[name] = error;
  return result(errors);
}

export function validateWeddingEnquiry(values, today) {
  const raw = String(values.guests ?? '').trim();
  const guests = Number(raw);
  const guestsOk = /^\d+$/.test(raw) && guests >= 1 && guests <= 1000;
  return collect([
    ['date', checkDate(values.date, today, 'wedding date')],
    ['guests', guestsOk ? null : 'Enter the number of guests (1 to 1000).'],
    ['service', checkChoice(values.service, SERVICES, 'Choose what you are looking for.', 'Choose one of the options listed.')],
  ]);
}

export function validateStayEnquiry(values, today) {
  return collect([
    ['checkIn', checkDate(values.checkIn, today, 'check-in date')],
    ['nights', checkChoice(values.nights, NIGHTS, 'Choose how many nights.', 'Choose one of the stay lengths listed.')],
    ['roomType', checkChoice(values.roomType, ROOM_TYPES, 'Choose a room type.', 'Choose one of the room types listed.')],
  ]);
}

const guestsText = (n) => `${Number(n)} ${Number(n) === 1 ? 'guest' : 'guests'}`;
const isCelebration = (v) => v.service === 'celebration';

/** Email subject for an enquiry; a non-wedding celebration is not called a wedding. */
export function subjectFor(kind, v) {
  if (kind === 'wedding') return isCelebration(v) ? 'Celebration enquiry' : 'Wedding enquiry';
  return 'Guesthouse stay enquiry';
}

/** [label, value] rows for the summary step. */
export function summaryRows(kind, v) {
  if (kind === 'wedding') {
    return [[isCelebration(v) ? 'Date' : 'Wedding date', formatDate(v.date)], ['Guests', String(Number(v.guests))], ['Looking for', SERVICES[v.service]]];
  }
  return [['Room', ROOM_TYPES[v.roomType]], ['Check-in date', formatDate(v.checkIn)], ['Nights', NIGHTS[v.nights]]];
}

export function buildMessage(kind, v) {
  if (kind === 'wedding') {
    const celebration = isCelebration(v);
    return [
      celebration
        ? "Hi Abusekho Village, I'd like to enquire about holding a celebration at the venue."
        : "Hi Abusekho Village, I'd like to enquire about holding our wedding at the venue.",
      `${celebration ? 'Date' : 'Wedding date'}: ${formatDate(v.date)}`,
      `Guests: ${guestsText(v.guests)}`,
      `We're interested in: ${SERVICES[v.service]}`,
      'Please let me know about availability and what you offer. Thank you!',
    ].join('\n');
  }
  return [
    "Hi Abusekho Village, I'd like to book a stay at the guesthouse.",
    `Room: ${ROOM_TYPES[v.roomType]}`,
    `Check-in date: ${formatDate(v.checkIn)}`,
    `Nights: ${NIGHTS[v.nights]}`,
    'Please let me know about availability and rates. Thank you!',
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
