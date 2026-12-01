import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateRoomEnquiry, validateVenueEnquiry, formatDate,
  buildMessage, buildWhatsAppUrl, buildMailtoUrl, todayISO,
} from '../assets/js/booking-logic.js';

const TODAY = '2026-12-01';

// ---------- room enquiry validation ----------
test('room: empty form reports each required field', () => {
  const r = validateRoomEnquiry({}, TODAY);
  assert.equal(r.valid, false);
  assert.deepEqual(Object.keys(r.errors).sort(), ['lease', 'moveIn', 'roomType']);
});

test('room: valid input passes with no errors', () => {
  const r = validateRoomEnquiry({ moveIn: '2027-02-01', lease: '10', roomType: 'single' }, TODAY);
  assert.equal(r.valid, true);
  assert.deepEqual(r.errors, {});
});

test('room: move-in date in the past is rejected with a specific message', () => {
  const r = validateRoomEnquiry({ moveIn: '2026-11-30', lease: '10', roomType: 'single' }, TODAY);
  assert.equal(r.valid, false);
  assert.match(r.errors.moveIn, /today or later/i);
});

test('room: move-in today is accepted', () => {
  assert.equal(validateRoomEnquiry({ moveIn: TODAY, lease: '12', roomType: 'sharing' }, TODAY).valid, true);
});

test('room: impossible calendar date is rejected', () => {
  const r = validateRoomEnquiry({ moveIn: '2027-02-31', lease: '10', roomType: 'single' }, TODAY);
  assert.equal(r.valid, false);
  assert.match(r.errors.moveIn, /valid date/i);
});

test('room: unknown lease length and room type are rejected', () => {
  const r = validateRoomEnquiry({ moveIn: '2027-02-01', lease: '3', roomType: 'penthouse' }, TODAY);
  assert.deepEqual(Object.keys(r.errors).sort(), ['lease', 'roomType']);
});

// ---------- venue enquiry validation ----------
test('venue: empty form reports each required field', () => {
  const r = validateVenueEnquiry({}, TODAY);
  assert.deepEqual(Object.keys(r.errors).sort(), ['eventDate', 'eventType', 'guests']);
});

test('venue: valid input passes, guests may arrive as a string', () => {
  const r = validateVenueEnquiry({ eventDate: '2027-06-12', eventType: 'wedding', guests: '120' }, TODAY);
  assert.equal(r.valid, true);
});

test('venue: guest count must be a whole number from 1 to 1000', () => {
  for (const bad of ['0', '1001', '12.5', 'abc', '-4', '']) {
    const r = validateVenueEnquiry({ eventDate: '2027-06-12', eventType: 'wedding', guests: bad }, TODAY);
    assert.ok(r.errors.guests, `expected guests error for "${bad}"`);
  }
  assert.equal(validateVenueEnquiry({ eventDate: '2027-06-12', eventType: 'wedding', guests: '1000' }, TODAY).valid, true);
});

test('venue: past event date is rejected', () => {
  const r = validateVenueEnquiry({ eventDate: '2026-01-01', eventType: 'wedding', guests: '50' }, TODAY);
  assert.match(r.errors.eventDate, /today or later/i);
});

// ---------- formatting + message ----------
test('formatDate renders weekday, day, month name and year without timezone drift', () => {
  assert.equal(formatDate('2027-02-01'), 'Monday, 1 February 2027');
  assert.equal(formatDate('2026-12-31'), 'Thursday, 31 December 2026');
});

test('buildMessage (room) names the room type, date and lease', () => {
  const m = buildMessage('room', { moveIn: '2027-02-01', lease: '10', roomType: 'premium' });
  assert.match(m, /Premium en-suite room/);
  assert.match(m, /Monday, 1 February 2027/);
  assert.match(m, /10 months/);
});

test('buildMessage (venue) names the event type, date and guests', () => {
  const m = buildMessage('venue', { eventDate: '2027-06-12', eventType: 'wedding', guests: '120' });
  assert.match(m, /Wedding/);
  assert.match(m, /Saturday, 12 June 2027/);
  assert.match(m, /120 guests/);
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
  const url = buildMailtoUrl('hello@example.com', 'Room enquiry', 'Line one\nLine two & more');
  assert.equal(url, 'mailto:hello@example.com?subject=Room%20enquiry&body=Line%20one%0ALine%20two%20%26%20more');
});

// ---------- local date helper ----------
test('todayISO uses the local calendar date with zero padding (not UTC)', () => {
  assert.equal(todayISO(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
  assert.equal(todayISO(new Date(2026, 11, 31, 0, 1)), '2026-12-31');
});
