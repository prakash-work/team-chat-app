import { describe, it, expect } from 'vitest';
import { ZodError } from 'zod';
import { createChannelSchema } from './channel.validation.js';

describe('createChannelSchema', () => {
  it('normalises channel name to lowercase with hyphens replacing spaces', () => {
    const result = createChannelSchema.parse({ name: 'General Chat' });
    expect(result).toEqual({ name: 'general-chat', description: undefined });
  });

  it('trims leading and trailing whitespace before normalising', () => {
    const result = createChannelSchema.parse({ name: '  Hello World  ' });
    expect(result.name).toBe('hello-world');
  });

  it('accepts a description as optional', () => {
    const withDesc = createChannelSchema.parse({ name: 'dev', description: 'Dev channel' });
    expect(withDesc).toEqual({ name: 'dev', description: 'Dev channel' });

    const withoutDesc = createChannelSchema.parse({ name: 'dev' });
    expect(withoutDesc.description).toBeUndefined();
  });

  it('throws ZodError when name is empty after normalisation', () => {
    expect(() => createChannelSchema.parse({ name: '' })).toThrow(ZodError);
  });

  it('throws ZodError when name exceeds 80 characters', () => {
    expect(() => createChannelSchema.parse({ name: 'a'.repeat(81) })).toThrow(ZodError);
  });

  it('accepts a channel name of exactly 80 characters', () => {
    const result = createChannelSchema.parse({ name: 'a'.repeat(80) });
    expect(result.name).toBe('a'.repeat(80));
  });

  it('rejects a channel name of 81 characters', () => {
    expect(() => createChannelSchema.parse({ name: 'a'.repeat(81) })).toThrow(ZodError);
  });

  it('normalises multiple consecutive spaces to multiple hyphens', () => {
    const result = createChannelSchema.parse({ name: 'hello  world' });
    expect(result.name).toBe('hello--world');
  });

  it('normalises mixed-case input correctly', () => {
    const result = createChannelSchema.parse({ name: 'UPPER Case' });
    expect(result.name).toBe('upper-case');
  });
});
