import { describe, test, expect, beforeEach } from 'vitest';
import { useAuthStore } from '../store/authStore';

beforeEach(() => {
  useAuthStore.setState({ currentUserId: '', displayName: '' });
});

describe('authStore', () => {
  test('initial state has empty displayName', () => {
    expect(useAuthStore.getState().displayName).toBe('');
  });

  test('setDisplayName updates displayName in the store', () => {
    useAuthStore.getState().setDisplayName('Alice');
    expect(useAuthStore.getState().displayName).toBe('Alice');
  });
});
