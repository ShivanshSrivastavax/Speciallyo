import { create } from 'zustand';
import { api, apiError, AUTH_TOKEN_KEY } from '../services/api';

const signedOut = { user: null, isAuthenticated: false };
const oldSessionKeys = ['speciallyo_user', 'speciallyo_token', 'lovelink_user', 'lovelink_token'];

async function openSession(set, request, fallback) {
  set({ isLoading: true });
  try {
    const { user, token } = await request();
    sessionStorage.setItem(AUTH_TOKEN_KEY, token);
    set({ user, isAuthenticated: true });
    return { success: true };
  } catch (error) {
    return { success: false, error: apiError(error, fallback) };
  } finally {
    set({ isLoading: false });
  }
}

export const useAuthStore = create((set) => ({
  ...signedOut,
  checkingSession: Boolean(sessionStorage.getItem(AUTH_TOKEN_KEY)),
  isLoading: false,
  login: (email, password) => openSession(set, () => api.login(email, password), 'Could not sign in. Try again.'),
  register: (name, email, password) => openSession(set, () => api.register(name, email, password), 'Could not create an account. Try again.'),
  logout: () => {
    sessionStorage.removeItem(AUTH_TOKEN_KEY);
    set({ ...signedOut, checkingSession: false });
  },
  checkAuth: async () => {
    oldSessionKeys.forEach((key) => localStorage.removeItem(key));
    const token = sessionStorage.getItem(AUTH_TOKEN_KEY);
    if (!token) return;
    try {
      const { user } = await api.me();
      if (sessionStorage.getItem(AUTH_TOKEN_KEY) === token) set({ user, isAuthenticated: true });
    } catch {
      if (sessionStorage.getItem(AUTH_TOKEN_KEY) === token) set(signedOut);
    } finally {
      set({ checkingSession: false });
    }
  },
}));
