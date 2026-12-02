import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateWeddingEnquiry, validateStayEnquiry, formatDate,
  buildMessage, buildWhatsAppUrl, buildMailtoUrl, todayISO,
  SERVICES, ROOM_TYPES, NIGHTS, subjectFor, summaryRows,
} from '../assets/js/booking-logic.js';

const TODAY = '2026-12-01';
const goodWedding = { date: '2027-06-12', guests: '120', service: 'ceremony-reception' };
const goodStay = { checkIn: '2027-02-01', nights: '2', roomType: 'suite' };

// ---------- vocabulary ----------
test('the wedding services, room types and stay lengths are the agreed lists', () => {
  assert.deepEqual(Object.keys(SERVICES), ['ceremony-reception', 'ceremony', 'reception', 'celebration']);
  assert.equal(SERVICES['ceremony-reception'], 'Ceremony and reception');
  assert.deepEqual(Object.keys(ROOM_TYPES), ['suite', 'double', 'twin']);
  assert.equal(ROOM_TYPES.suite, 'Bridal Suite');
  assert.deepEqual(Object.keys(NIGHTS), ['1', '2', '3', '4', '5', '7']);
});

// ---------- wedding enquiry validation ----------
test('wedding: empty form reports each required field', () => {
  const r = validateWeddingEnquiry({}, TODAY);
  assert.equal(r.valid, false);
  assert.deepEqual(Object.keys(r.errors).sort(), ['date', 'guests', 'service']);
});

test('wedding: valid input passes, guests may arrive as a string', () => {
  const r = validateWeddingEnquiry(goodWedding, TODAY);
  assert.equal(r.valid, true);
  assert.deepEqual(r.errors, {});
});

test('wedding: a past wedding date is rejected with a specific message', () => {
  const r = validateWeddingEnquiry({ ...goodWedding, date: '2026-11-30' }, TODAY);
  assert.equal(r.valid, false);
  assert.match(r.errors.date, /wedding date/i);
  assert.match(r.errors.date, /today or later/i);
});

test('wedding: a wedding today is accepted', () => {
  assert.equal(validateWeddingEnquiry({ ...goodWedding, date: TODAY }, TODAY).valid, true);
});

test('wedding: an impossible calendar date is rejected', () => {
  const r = validateWeddingEnquiry({ ...goodWedding, date: '2027-02-31' }, TODAY);
  assert.equal(r.valid, false);
  assert.match(r.errors.date, /valid date/i);
});

test('wedding: an unknown service is rejected', () => {
  const r = validateWeddingEnquiry({ ...goodWedding, service: 'helicopter' }, TODAY);
  assert.deepEqual(Object.keys(r.errors), ['service']);
});

test('wedding: guest count must be a whole number from 1 to 1000', () => {
  for (const bad of ['0', '1001', '12.5', 'abc', '-4', '', '1e3']) {
    const r = validateWeddingEnquiry({ ...goodWedding, guests: bad }, TODAY);
    assert.ok(r.errors.guests, `expected guests error for "${bad}"`);
  }
  assert.match(validateWeddingEnquiry({ ...goodWedding, guests: '0' }, TODAY).errors.guests, /1 to 1000/);
  assert.equal(validateWeddingEnquiry({ ...goodWedding, guests: '1000' }, TODAY).valid, true);
  assert.equal(validateWeddingEnquiry({ ...goodWedding, guests: '1' }, TODAY).valid, true);
});

// ---------- guesthouse stay validation ----------
test('stay: empty form reports each required field', () => {
  const r = validateStayEnquiry({}, TODAY);
  assert.equal(r.valid, false);
  assert.deepEqual(Object.keys(r.errors).sort(), ['checkIn', 'nights', 'roomType']);
});

test('stay: valid input passes', () => {
  const r = validateStayEnquiry(goodStay, TODAY);
  assert.equal(r.valid, true);
  assert.deepEqual(r.errors, {});
});

test('stay: a past check-in date is rejected, today is accepted', () => {
  const r = validateStayEnquiry({ ...goodStay, checkIn: '2026-11-30' }, TODAY);
  assert.match(r.errors.checkIn, /check-in date/i);
  assert.match(r.errors.checkIn, /today or later/i);
  assert.equal(validateStayEnquiry({ ...goodStay, checkIn: TODAY }, TODAY).valid, true);
});

test('stay: an impossible check-in date is rejected', () => {
  assert.match(validateStayEnquiry({ ...goodStay, checkIn: '2027-02-31' }, TODAY).errors.checkIn, /valid date/i);
});

test('stay: unknown nights and room type are rejected', () => {
  const r = validateStayEnquiry({ ...goodStay, nights: '6', roomType: 'penthouse' }, TODAY);
  assert.deepEqual(Object.keys(r.errors).sort(), ['nights', 'roomType']);
});

// ---------- formatting + messages ----------
test('formatDate renders weekday, day, month name and year without timezone drift', () => {
  assert.equal(formatDate('2027-02-01'), 'Monday, 1 February 2027');
  assert.equal(formatDate('2026-12-31'), 'Thursday, 31 December 2026');
});

test('buildMessage (wedding) names the service, date and guests, and talks about a wedding', () => {
  const m = buildMessage('wedding', goodWedding);
  assert.match(m, /wedding/i);
  assert.match(m, /Ceremony and reception/);
  assert.match(m, /Saturday, 12 June 2027/);
  assert.match(m, /120 guests/);
});

test('buildMessage (stay) names the room, check-in date and nights, and talks about the guesthouse', () => {
  const m = buildMessage('stay', goodStay);
  assert.match(m, /guesthouse/i);
  assert.match(m, /Bridal Suite/);
  assert.match(m, /Monday, 1 February 2027/);
  assert.match(m, /2 nights/);
});

test('buildMessage (stay) says "1 night", not "1 nights"', () => {
  const m = buildMessage('stay', { ...goodStay, nights: '1' });
  assert.match(m, /1 night\b/);
  assert.doesNotMatch(m, /1 nights/);
});

test('messages never use the old student wording', () => {
  for (const m of [buildMessage('wedding', goodWedding), buildMessage('stay', goodStay)]) assert.doesNotMatch(m, /student|\blease\b|academic|move-in|study/i);
});

test('buildMessage (wedding) says "1 guest", not "1 guests"', () => {
  const m = buildMessage('wedding', { ...goodWedding, guests: '1' });
  assert.match(m, /Guests: 1 guest\b/);
  assert.doesNotMatch(m, /1 guests/);
});

const goodCelebration = { ...goodWedding, service: 'celebration' };

test('a celebration enquiry is not worded as a wedding (first line, date label)', () => {
  const m = buildMessage('wedding', goodCelebration);
  assert.doesNotMatch(m, /wedding/i);
  assert.match(m, /celebration/i);
  assert.match(m, /^Date: Saturday, 12 June 2027$/m);
  assert.match(m, /Another celebration/);
});

test('wedding services keep the wedding wording', () => {
  for (const service of ['ceremony-reception', 'ceremony', 'reception']) {
    const m = buildMessage('wedding', { ...goodWedding, service });
    assert.match(m, /holding our wedding/);
    assert.match(m, /^Wedding date: /m);
  }
});

test('subjectFor picks Wedding / Celebration / Guesthouse stay enquiry', () => {
  assert.equal(subjectFor('wedding', goodWedding), 'Wedding enquiry');
  assert.equal(subjectFor('wedding', goodCelebration), 'Celebration enquiry');
  assert.equal(subjectFor('stay', goodStay), 'Guesthouse stay enquiry');
});

test('summaryRows labels the first row "Wedding date" or "Date" and singularises one guest', () => {
  assert.deepEqual(summaryRows('wedding', goodWedding), [['Wedding date', 'Saturday, 12 June 2027'], ['Guests', '120'], ['Looking for', 'Ceremony and reception']]);
  assert.equal(summaryRows('wedding', goodCelebration)[0][0], 'Date');
  assert.deepEqual(summaryRows('stay', goodStay), [['Room', 'Bridal Suite'], ['Check-in date', 'Monday, 1 February 2027'], ['Nights', '2 nights']]);
});

// ---------- URL builders ----------
test('buildWhatsAppUrl strips number formatting and encodes the text', () => {
  const url = buildWhatsAppUrl('+27 (00) 123-4567', 'Hi & hello?\nSecond line');
  assert.equal(url, 'https://wa.me/27001234567?text=Hi%20%26%20hello%3F%0ASecond%20line');
});

test('buildWhatsAppUrl refuses an empty number rather than building a broken link', () => {
  assert.throws(() => buildWhatsAppUrl('', 'hi'), /number/i);
  assert.throws(() => buildWhatsAppUrl('abc', 'hi'), /number/i);
});

test('buildMailtoUrl encodes subject and body with %20 and %0A', () => {
  const url = buildMailtoUrl('hello@example.com', 'Wedding enquiry', 'Line one\nLine two & more');
  assert.equal(url, 'mailto:hello@example.com?subject=Wedding%20enquiry&body=Line%20one%0ALine%20two%20%26%20more');
});

// ---------- local date helper ----------
test('todayISO uses the local calendar date with zero padding (not UTC)', () => {
  assert.equal(todayISO(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
  assert.equal(todayISO(new Date(2026, 11, 31, 0, 1)), '2026-12-31');
});
