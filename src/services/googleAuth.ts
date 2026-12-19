import { GOOGLE_CLIENT_ID, GOOGLE_SCOPES } from '../config';

const STORAGE_KEY = 'wjm_google_token_v1';

export interface StoredToken {
  accessToken: string;
  expiresAt: number; // epoch ms
}

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface TokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (resp: TokenResponse) => void;
            error_callback?: (err: { type?: string; message?: string }) => void;
          }) => TokenClient;
          revoke: (token: string, done?: () => void) => void;
        };
      };
    };
  }
}

export function loadStoredToken(): StoredToken | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredToken;
    if (!parsed.accessToken || !parsed.expiresAt) return null;
    // Keep 60s buffer before expiry
    if (Date.now() >= parsed.expiresAt - 60_000) {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveStoredToken(accessToken: string, expiresInSec: number): StoredToken {
  const token: StoredToken = {
    accessToken,
    expiresAt: Date.now() + expiresInSec * 1000,
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(token));
  return token;
}

export function clearStoredToken(): void {
  const existing = loadStoredToken();
  localStorage.removeItem(STORAGE_KEY);
  if (existing && window.google?.accounts?.oauth2?.revoke) {
    try {
      window.google.accounts.oauth2.revoke(existing.accessToken);
    } catch {
      // ignore revoke errors
    }
  }
}

export function waitForGoogleGsi(timeoutMs = 8000): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.oauth2) {
      resolve();
      return;
    }
    const start = Date.now();
    const timer = window.setInterval(() => {
      if (window.google?.accounts?.oauth2) {
        window.clearInterval(timer);
        resolve();
      } else if (Date.now() - start > timeoutMs) {
        window.clearInterval(timer);
        reject(new Error('Google 登入元件載入逾時，請檢查網絡連線並重新整理。'));
      }
    }, 150);
  });
}

export async function requestGoogleAccessToken(prompt: '' | 'consent' = ''): Promise<StoredToken> {
  await waitForGoogleGsi();

  return new Promise((resolve, reject) => {
    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2) {
      reject(new Error('Google Identity Services 尚未就緒'));
      return;
    }

    const client = oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: GOOGLE_SCOPES,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(new Error(resp.error_description || resp.error || 'Google 授權失敗'));
          return;
        }
        const saved = saveStoredToken(resp.access_token, resp.expires_in || 3599);
        resolve(saved);
      },
      error_callback: (err) => {
        reject(new Error(err?.message || '登入視窗已取消或被封鎖'));
      },
    });

    client.requestAccessToken({ prompt });
  });
}
