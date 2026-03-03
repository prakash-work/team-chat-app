import { create } from 'zustand';

interface AuthState {
  currentUserId: string;
  displayName: string;
  setCurrentUserId: (id: string) => void;
  setDisplayName: (name: string) => void;
}

export const useAuthStore = create<AuthState>()((set) => ({
  currentUserId: '',
  displayName: '',
  setCurrentUserId: (id) => set({ currentUserId: id }),
  setDisplayName: (name) => set({ displayName: name }),
}));
