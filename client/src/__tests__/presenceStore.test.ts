import { describe, test, expect, beforeEach } from 'vitest';
import { usePresenceStore } from '../store/presenceStore';

beforeEach(() => {
  usePresenceStore.setState({ onlineUserIds: new Set() });
});

describe('presenceStore', () => {
  test('initial state has an empty onlineUserIds set', () => {
    expect(usePresenceStore.getState().onlineUserIds.size).toBe(0);
  });

  test('setOnline adds a userId to onlineUserIds', () => {
    usePresenceStore.getState().setOnline('u1');
    expect(usePresenceStore.getState().onlineUserIds.has('u1')).toBe(true);
  });

  test('setOffline removes a userId from onlineUserIds', () => {
    usePresenceStore.getState().setOnline('u1');
    usePresenceStore.getState().setOffline('u1');
    expect(usePresenceStore.getState().onlineUserIds.has('u1')).toBe(false);
  });

  test('setOnline is idempotent — calling twice does not duplicate userId', () => {
    usePresenceStore.getState().setOnline('u1');
    usePresenceStore.getState().setOnline('u1');
    expect(usePresenceStore.getState().onlineUserIds.size).toBe(1);
  });

  test('setOffline is a no-op when userId is not in the set', () => {
    usePresenceStore.getState().setOffline('u-not-in-set');
    expect(usePresenceStore.getState().onlineUserIds.size).toBe(0);
  });
});
