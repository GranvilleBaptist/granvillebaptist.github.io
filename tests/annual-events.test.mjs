import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseEvents, eventsForDate, regularFooterEvents } from '../assets/js/events.mjs';
import { eventsOnDate, upcomingDays } from '../assets/js/upcoming.mjs';

const text = readFileSync(new URL('../church/events.csv', import.meta.url), 'utf8');
const events = parseEvents(text);
const annual = events.filter(event => event.recurrence === 'annual');
const civil = (year, month, day) => new Date(year, month - 1, day, 12);
const names = (year, month, day) => eventsForDate(annual, civil(year, month, day)).map(event => event.title);

test('fixed annual observances recur at the year boundary without duplicate entries', () => {
  assert.equal(annual.length, 14);
  for (const year of [2026, 2027, 2028, 2030, 2100]) {
    assert.deepEqual(names(year, 1, 1), ["New Year's Day"]);
    assert.deepEqual(names(year, 12, 24), ['Christmas Eve']);
    assert.deepEqual(names(year, 12, 25), ['Christmas Day']);
    assert.deepEqual(names(year, 12, 26), []);
  }
});

test('Gregorian Easter matches published dates including early and late Easters', () => {
  for (const [year, month, day] of [[2000, 4, 23], [2008, 3, 23], [2019, 4, 21], [2024, 3, 31], [2025, 4, 20], [2026, 4, 5], [2027, 3, 28], [2028, 4, 16], [2029, 4, 1], [2030, 4, 21], [2038, 4, 25]]) {
    assert.deepEqual(names(year, month, day), ['Easter Sunday'], String(year));
  }
});

test('added federal holidays follow their official dates across years', () => {
  for (const [month, day, title] of [
    [1, 18, 'Martin Luther King Jr. Day'],
    [2, 15, "Washington's Birthday (Presidents' Day)"],
    [5, 31, 'Memorial Day'],
    [7, 4, 'Independence Day'],
    [9, 6, 'Labor Day'],
    [10, 11, 'Columbus Day'],
    [11, 11, 'Veterans Day'],
  ]) assert.ok(names(2027, month, day).includes(title), title);
  assert.deepEqual(names(2027, 7, 5), []);
  assert.ok(!annual.some(event => /juneteenth/i.test(event.title)));
  const rules = [
    [1, 1, 15, 21, 'Martin Luther King Jr. Day'],
    [2, 1, 15, 21, "Washington's Birthday (Presidents' Day)"],
    [5, 1, 25, 31, 'Memorial Day'],
    [9, 1, 1, 7, 'Labor Day'],
    [10, 1, 8, 14, 'Columbus Day'],
  ];
  for (let year = 2026; year <= 2100; year++) {
    for (const [month, weekday, minimum, maximum, title] of rules) {
      const matches = [];
      for (let day = 1; day <= 31; day++) {
        if (civil(year, month, day).getMonth() === month - 1 && names(year, month, day).includes(title)) matches.push(day);
      }
      assert.equal(matches.length, 1, `${year} ${title}`);
      assert.equal(civil(year, month, matches[0]).getDay(), weekday);
      assert.ok(matches[0] >= minimum && matches[0] <= maximum);
    }
    assert.ok(names(year, 7, 4).includes('Independence Day'));
    assert.ok(names(year, 11, 11).includes('Veterans Day'));
  }
});

test('Thanksgiving follows the fourth Thursday, including five-Thursday Novembers', () => {
  assert.deepEqual(names(2028, 11, 23), ['Thanksgiving']);
  assert.deepEqual(names(2028, 11, 30), []);
  for (let year = 2026; year <= 2100; year++) {
    const matches = [];
    for (let day = 1; day <= 30; day++) if (names(year, 11, day).includes('Thanksgiving')) matches.push(day);
    assert.equal(matches.length, 1);
    assert.equal(civil(year, 11, matches[0]).getDay(), 4);
    assert.ok(matches[0] >= 22 && matches[0] <= 28);
  }
});

test('clock changes follow U.S. rules at 2 AM and remain on the right civil date', () => {
  for (const [year, month, day, rule] of [[2026, 3, 8, 'daylight saving begins'], [2026, 11, 1, 'daylight saving ends'], [2027, 3, 14, 'daylight saving begins'], [2027, 11, 7, 'daylight saving ends'], [2028, 3, 12, 'daylight saving begins'], [2028, 11, 5, 'daylight saving ends']]) {
    const matches = eventsOnDate(annual, new Date(Date.UTC(year, month - 1, day)));
    assert.equal(matches.length, 1);
    assert.equal(matches[0].annualRule, rule);
    assert.equal(matches[0].time, '2:00 AM');
  }
});

test('annual events share upcoming data while preserving meetings and regular schedules', () => {
  const days = upcomingDays(events, new Date(Date.UTC(2026, 11, 27)));
  assert.ok(days.some(({date, events}) => date.toISOString().startsWith('2027-01-01') && events.some(event => event.title === "New Year's Day")));
  const easter = eventsForDate(events, civil(2027, 3, 28));
  assert.ok(easter.some(event => event.title === 'Sermon' && event.time === '09:30 AM'));
  assert.ok(easter.some(event => event.title === 'Easter Sunday' && event.time === ''));
  assert.deepEqual(regularFooterEvents(events), regularFooterEvents(events.filter(event => event.recurrence !== 'annual')));
  assert.throws(() => parseEvents('active, Easter, , Easter Sunday, yes'), /weekly or monthly/);
});

test('annual observances support editable labels, removal, and cancellation for one year', () => {
  const changed = parseEvents(text.replace('Easter Sunday, no', 'Resurrection Sunday, no') + '\ncancel, 03/28/27, , Resurrection Sunday, no\n');
  const occurrence = eventsForDate(changed, civil(2027, 3, 28)).find(event => event.title === 'Resurrection Sunday');
  assert.equal(occurrence.active, false);
  assert.equal(eventsForDate(changed, civil(2028, 4, 16)).find(event => event.title === 'Resurrection Sunday').active, true);
  assert.equal(eventsForDate(parseEvents(text.replace(/^active, Easter.*\n/m, '')), civil(2027, 3, 28)).some(event => event.title === 'Easter Sunday'), false);
});

