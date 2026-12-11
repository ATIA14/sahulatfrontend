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
    return 'Server se connection nahi ban pa raha. Check karein ke backend chal raha hai aur VITE_API_URL sahi set hai.';
  }
  return fallback;
}

/**
 * Backend API base URL.
 *
 * - Local/dev (default): "/api" so the Express server proxy/Vite handles it.
 * - Production: set VITE_API_URL to the deployed backend origin, e.g.
 *   "https://sahulat-api.onrender.com". "/api" is appended automatically
 *   unless the value already ends with "/api".
 */
function resolveApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_URL as string | undefined)?.trim();
  if (!configured) return '/api';

  const withoutTrailingSlash = configured.replace(/\/+$/, '');
  return withoutTrailingSlash.endsWith('/api')
    ? withoutTrailingSlash
    : `${withoutTrailingSlash}/api`;
}

const api = axios.create({
  baseURL: resolveApiBaseUrl(),
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  if (inMemoryToken) {
    config.headers.Authorization = `Bearer ${inMemoryToken}`;
  }
  return config;
});

export default api;
