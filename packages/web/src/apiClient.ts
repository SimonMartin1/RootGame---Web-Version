import type { CreateGameRequest } from '@root/shared';

const TOKEN_STORAGE_KEY = 'root_auth_token';

export interface OnlineUser {
  id: string;
  username: string;
  hasRecoveryCode: boolean;
}

export interface CreateGameResponse {
  gameId: string;
  code: string;
  role: 'PLAYER';
  playerId: string;
  seatIndex: number;
  isHost: boolean;
}

export interface JoinGameResponse {
  gameId: string;
  code: string;
  role: 'PLAYER' | 'SPECTATOR';
  playerId: string | null;
  seatIndex: number | null;
  isHost: boolean;
}

export function getSavedAuthToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function saveAuthToken(token: string | null): void {
  try {
    if (token) window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getSavedAuthToken();
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(path, {
    ...init,
    credentials: 'include',
    headers,
  });

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error ?? `Error HTTP ${res.status}`);
  }
  return data;
}

export async function createAuthSession(
  username: string,
  recoveryCode?: string,
): Promise<{ token: string; user: OnlineUser }> {
  const res = await apiFetch<{ token: string; user: OnlineUser }>('/api/auth/session', {
    method: 'POST',
    body: JSON.stringify({
      username,
      ...(recoveryCode?.trim() ? { recoveryCode: recoveryCode.trim() } : {}),
    }),
  });
  saveAuthToken(res.token);
  return res;
}

export async function getMe(): Promise<OnlineUser | null> {
  try {
    const res = await apiFetch<{ user: OnlineUser }>('/api/auth/me');
    return res.user;
  } catch {
    return null;
  }
}

export async function createOnlineGame(req: CreateGameRequest): Promise<CreateGameResponse> {
  return apiFetch<CreateGameResponse>('/api/games', {
    method: 'POST',
    body: JSON.stringify(req),
  });
}

export async function joinOnlineGame(
  code: string,
  asSpectator = false,
): Promise<JoinGameResponse> {
  return apiFetch<JoinGameResponse>(`/api/games/${encodeURIComponent(code.trim().toUpperCase())}/join`, {
    method: 'POST',
    body: JSON.stringify({ asSpectator }),
  });
}
