import { create } from 'zustand';

interface AuthState {
  currentUserId: string;
  setCurrentUserId: (id: string) => void;
}

export const useAuthStore = create<AuthState>()((set) => ({
  currentUserId: '',
  setCurrentUserId: (id) => set({ currentUserId: id }),
}));
