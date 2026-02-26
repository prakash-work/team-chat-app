import '@testing-library/jest-dom';

// jsdom does not implement scrollIntoView — mock it globally
window.HTMLElement.prototype.scrollIntoView = () => {};

// Node.js 22+ has a built-in localStorage that requires --localstorage-file.
// Replace it with a proper in-memory implementation for tests.
const localStorageMap = new Map<string, string>();
const localStorageMock: Storage = {
  get length() {
    return localStorageMap.size;
  },
  key(index: number) {
    return Array.from(localStorageMap.keys())[index] ?? null;
  },
  getItem(key: string) {
    return localStorageMap.get(key) ?? null;
  },
  setItem(key: string, value: string) {
    localStorageMap.set(key, value);
  },
  removeItem(key: string) {
    localStorageMap.delete(key);
  },
  clear() {
    localStorageMap.clear();
  },
};
Object.defineProperty(globalThis, 'localStorage', {
  value: localStorageMock,
  writable: true,
});
