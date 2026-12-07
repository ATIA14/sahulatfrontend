import axios from 'axios';

const TOKEN_STORAGE_KEY = 'sahulat_auth_token';

function readStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

let inMemoryToken: string | null = readStoredToken();

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
  if (typeof window === 'undefined') return;
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage failures (private mode / blocked storage).
  }
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export function getApiErrorMessage(err: unknown, fallback: string): string {
  const axiosError = err as {
    response?: { data?: { message?: string } };
    request?: unknown;
    message?: string;
  };
  const serverMessage = axiosError.response?.data?.message;
  if (serverMessage) return serverMessage;
  if (axiosError.request) {
    return 'Server se connection nahi ban pa raha. Check karein ke npm run dev chal raha hai aur app http://localhost:3001 par khula hai.';
  }
  return fallback;
}

const api = axios.create({
  baseURL: '/api',
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  if (inMemoryToken) {
    config.headers.Authorization = `Bearer ${inMemoryToken}`;
  }
  return config;
});

export default api;
