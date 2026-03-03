import { describe, test, expect } from 'vitest';
import { getInitials, getAvatarColor } from '../utils/avatar';

const PALETTE = ['#3B82F6', '#8B5CF6', '#EC4899', '#F97316', '#22C55E', '#06B6D4', '#EAB308', '#6366F1'];

describe('getInitials', () => {
  test('returns first letter of each word, max 2, uppercased', () => {
    expect(getInitials('Alice')).toBe('A');
    expect(getInitials('Alice Smith')).toBe('AS');
    expect(getInitials('Alice Bob Carol')).toBe('AB');
  });

  test('handles empty and whitespace input', () => {
    expect(getInitials('')).toBe('');
    expect(getInitials('  ')).toBe('');
    expect(getInitials('A')).toBe('A');
  });
});

describe('getAvatarColor', () => {
  test('returns a color from the 8-color palette', () => {
    expect(PALETTE).toContain(getAvatarColor('Alice'));
  });

  test('same display name always returns the same color', () => {
    expect(getAvatarColor('Alice')).toBe(getAvatarColor('Alice'));
  });

  test('different display names can return different colors', () => {
    expect(getAvatarColor('Alice')).not.toBe(getAvatarColor('Bob'));
  });

  test('empty string does not throw and returns a palette color', () => {
    expect(PALETTE).toContain(getAvatarColor(''));
  });
});

describe('getInitials edge cases', () => {
  test('returns uppercased first char for single word with numbers', () => {
    expect(getInitials('alice123')).toBe('A');
  });
});
