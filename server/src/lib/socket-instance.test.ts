import { describe, it, expect, beforeEach } from 'vitest';

describe('socket-instance singleton', () => {
  beforeEach(async () => {
    // Reset module state between tests
    vi.resetModules();
  });

  it('getIo returns null before setIo is called', async () => {
    const { getIo } = await import('./socket-instance.js');
    expect(getIo()).toBeNull();
  });

  it('getIo returns the io instance after setIo is called', async () => {
    const { getIo, setIo } = await import('./socket-instance.js');
    const fakeIo = { emit: () => {} } as any;
    setIo(fakeIo);
    expect(getIo()).toBe(fakeIo);
  });
});
