import { describe, test, expect } from 'vitest';
import { formatTimestamp, formatAbsoluteTimestamp } from '../utils/formatTimestamp';

const NOW = new Date('2026-02-26T14:00:00.000Z');

describe('formatTimestamp', () => {
  test('returns "just now" for a message sent 0 seconds ago', () => {
    expect(formatTimestamp('2026-02-26T14:00:00.000Z', NOW)).toBe('just now');
  });

  test('returns "just now" for a message sent 59 seconds ago', () => {
    const createdAt = new Date(NOW.getTime() - 59 * 1000).toISOString();
    expect(formatTimestamp(createdAt, NOW)).toBe('just now');
  });

  test('returns "1 min ago" for a message sent exactly 60 seconds ago', () => {
    const createdAt = new Date(NOW.getTime() - 60 * 1000).toISOString();
    expect(formatTimestamp(createdAt, NOW)).toBe('1 min ago');
  });

  test('returns "5 min ago" for a message sent 5 minutes ago', () => {
    const createdAt = new Date(NOW.getTime() - 5 * 60 * 1000).toISOString();
    expect(formatTimestamp(createdAt, NOW)).toBe('5 min ago');
  });

  test('returns "59 min ago" for a message sent 59 minutes ago', () => {
    const createdAt = new Date(NOW.getTime() - 59 * 60 * 1000).toISOString();
    expect(formatTimestamp(createdAt, NOW)).toBe('59 min ago');
  });

  test('returns "1 hr ago" for a message sent exactly 60 minutes ago', () => {
    const createdAt = new Date(NOW.getTime() - 60 * 60 * 1000).toISOString();
    expect(formatTimestamp(createdAt, NOW)).toBe('1 hr ago');
  });

  test('returns "3 hr ago" for a message sent 3 hours ago', () => {
    const createdAt = new Date(NOW.getTime() - 3 * 60 * 60 * 1000).toISOString();
    expect(formatTimestamp(createdAt, NOW)).toBe('3 hr ago');
  });

  test('returns "23 hr ago" for a message sent 23 hours ago on the same calendar day', () => {
    // Use 11:30 PM UTC Feb 26 as now, 23 hours ago = 12:30 AM UTC Feb 26 — same UTC calendar day
    const now23 = new Date('2026-02-26T23:30:00.000Z');
    expect(formatTimestamp('2026-02-26T00:30:00.000Z', now23)).toBe('23 hr ago');
  });

  test('returns "Yesterday" for a message sent on the previous calendar day', () => {
    // now = 2026-02-26T02:00:00Z (2 AM UTC on Feb 26)
    // createdAt = 11 PM UTC on Feb 25 — previous calendar day
    const now = new Date('2026-02-26T02:00:00.000Z');
    expect(formatTimestamp('2026-02-25T23:00:00.000Z', now)).toBe('Yesterday');
  });

  test('returns "Yesterday" for a message 25 hours ago that is the previous calendar day', () => {
    // now = 11 PM Feb 26 UTC, createdAt = 10 PM Feb 25 UTC — 25 hours ago, previous calendar day
    const now = new Date('2026-02-26T23:00:00.000Z');
    expect(formatTimestamp('2026-02-25T22:00:00.000Z', now)).toBe('Yesterday');
  });

  test('returns abbreviated weekday and date for a message 3 days old', () => {
    // Feb 23, 2026 is a Monday
    expect(formatTimestamp('2026-02-23T12:00:00.000Z', NOW)).toBe('Mon Feb 23');
  });

  test('returns month, date, and year for a message older than 7 days', () => {
    // Feb 10, 2026 is 16 days before NOW (Feb 26)
    expect(formatTimestamp('2026-02-10T12:00:00.000Z', NOW)).toBe('Feb 10, 2026');
  });

  test('includes year for messages in a different year', () => {
    expect(formatTimestamp('2025-01-15T12:00:00.000Z', NOW)).toBe('Jan 15, 2025');
  });
});

describe('edge cases', () => {
  test('returns "just now" when createdAt is in the future (clock skew)', () => {
    const future = new Date(NOW.getTime() + 30 * 1000).toISOString();
    expect(formatTimestamp(future, NOW)).toBe('just now');
  });

  test('returns an empty string for an unparseable date string', () => {
    expect(formatTimestamp('not-a-date', NOW)).toBe('');
  });
});

describe('formatAbsoluteTimestamp', () => {
  test('formatAbsoluteTimestamp returns full date and time', () => {
    const result = formatAbsoluteTimestamp('2026-02-26T14:34:00.000Z');
    expect(result).toMatch(/2026/);
    expect(result).toMatch(/\d{1,2}:\d{2}/);
  });

  test('formatAbsoluteTimestamp includes AM/PM marker', () => {
    const result = formatAbsoluteTimestamp('2026-02-26T14:34:00.000Z');
    expect(result).toMatch(/AM|PM/i);
  });
});
