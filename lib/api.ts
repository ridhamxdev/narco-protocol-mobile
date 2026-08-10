/**
 * NARCO PROTOCOL — API client, auth storage and data-fetching hook.
 *
 * Thin client over the hosted backend at API_BASE. All requests attach the
 * bearer token from expo-secure-store. A 401 on an *authed* endpoint wipes the
 * stored token and calls the AuthProvider's sign-out path (which routes back to
 * Login via the root layout's Stack.Protected guard). A 401 from the public
 * auth endpoints surfaces the server's own message instead (see PUBLIC_PATHS).
 *
 * See FOUNDATION.md for full usage docs of every export below.
 */
import * as SecureStore from 'expo-secure-store';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

export const API_BASE = 'https://habit.ridhamgoyal.cloud';

const TOKEN_KEY = 'narco_token';
const USER_KEY = 'narco_user';

export type User = { id: string; name: string; email: string };

/** Thrown by apiGet/apiSend/login on any non-2xx response. `status` is the HTTP status code. */
export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

// ---------------------------------------------------------------------------
// Token storage
// ---------------------------------------------------------------------------

/** Reads the persisted bearer token (or null if signed out). Safe to call outside React. */
export async function getToken(): Promise<string | null> {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

async function setToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

async function clearToken(): Promise<void> {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
  await SecureStore.deleteItemAsync(USER_KEY);
}

async function readStoredUser(): Promise<User | null> {
  const raw = await SecureStore.getItemAsync(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Unauthorized callback — set by AuthProvider so the low-level request()
// function (which has no React context) can trigger a sign-out on 401.
// ---------------------------------------------------------------------------

let unauthorizedHandler: (() => void) | null = null;

/** Internal: AuthProvider registers itself here on mount. Not for screen code. */
export function setUnauthorizedHandler(fn: (() => void) | null): void {
  unauthorizedHandler = fn;
}

// ---------------------------------------------------------------------------
// Low-level request
// ---------------------------------------------------------------------------

/**
 * Public endpoints. A 401 from these means "bad credentials", NOT "session
 * expired" — the server answers `POST /api/auth/login` with 401
 * `{error:"Wrong email or password"}`. Treating that as an expired session
 * would hide the real reason the sign-in failed.
 */
const PUBLIC_PATHS = ['/api/auth/login', '/api/auth/register'];

async function request<T>(path: string, init: RequestInit): Promise<T> {
  const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(`${p}?`));
  const token = await getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init.headers as Record<string, string>) || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  } catch (e) {
    throw new ApiError('Network request failed — check your connection.', 0);
  }

  if (res.status === 401 && !isPublic) {
    await clearToken();
    unauthorizedHandler?.();
    throw new ApiError('Session expired. Please sign in again.', 401);
  }

  const text = await res.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }

  if (!res.ok) {
    const message =
      (body && typeof body === 'object' && ((body as any).error || (body as any).message)) ||
      `Request failed (${res.status})`;
    throw new ApiError(String(message), res.status);
  }

  return body as T;
}

/** GET `${API_BASE}${path}`, authed, JSON-parsed. Throws ApiError on failure. */
export function apiGet<T>(path: string): Promise<T> {
  return request<T>(path, { method: 'GET' });
}

/** POST/PUT/PATCH/DELETE `${API_BASE}${path}` with a JSON body, authed. Throws ApiError on failure. */
export function apiSend<T>(
  path: string,
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  body?: unknown
): Promise<T> {
  return request<T>(path, {
    method,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

// ---------------------------------------------------------------------------
// Auth actions
// ---------------------------------------------------------------------------

/** POST /api/auth/login, persists the token + user, returns the user. */
export async function login(email: string, password: string): Promise<User> {
  const res = await request<{ token: string; user: User }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  await setToken(res.token);
  await SecureStore.setItemAsync(USER_KEY, JSON.stringify(res.user));
  return res.user;
}

/** Clears the stored token/user. Does not call the server (no logout endpoint). */
export async function logout(): Promise<void> {
  await clearToken();
}

// ---------------------------------------------------------------------------
// AuthContext / AuthProvider / useAuth
// ---------------------------------------------------------------------------

export type AuthContextValue = {
  /** Current bearer token, or null when signed out. */
  token: string | null;
  /** Cached { id, name, email } from the last successful login. */
  user: User | null;
  /** True once the initial SecureStore read has completed — gate rendering on this. */
  ready: boolean;
  /** Calls POST /api/auth/login, persists token+user, updates context. Throws ApiError on failure. */
  signIn: (email: string, password: string) => Promise<void>;
  /** Clears token+user (locally and in context). */
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

/** Wrap the app root in this once (see app/_layout.tsx). Bootstraps the token on mount. */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setTokenState] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  const signOut = useCallback(async () => {
    await clearToken();
    setTokenState(null);
    setUser(null);
  }, []);

  const signOutRef = useRef(signOut);
  signOutRef.current = signOut;

  useEffect(() => {
    setUnauthorizedHandler(() => {
      signOutRef.current();
    });
    (async () => {
      const t = await getToken();
      if (t) {
        setTokenState(t);
        setUser(await readStoredUser());
      }
      setReady(true);
    })();
    return () => setUnauthorizedHandler(null);
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const u = await login(email, password);
    const t = await getToken();
    setTokenState(t);
    setUser(u);
  }, []);

  return React.createElement(AuthContext.Provider, { value: { token, user, ready, signIn, signOut } }, children);
}

/** Read auth state / actions. Must be called under <AuthProvider>. */
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}

// ---------------------------------------------------------------------------
// useApi — GET + cache + pull-to-refresh, mirrors the web app's useApi.
// ---------------------------------------------------------------------------

export type UseApiResult<T> = {
  data: T | null;
  error: string | null;
  /** True only on the first load (or whenever `path` changes) — drive a full-screen Skeleton off this. */
  loading: boolean;
  /** True while a refresh() triggered by pull-to-refresh is in flight — bind to RefreshControl's `refreshing`. */
  refreshing: boolean;
  /** Re-fetch without clearing existing `data` (used by RefreshControl.onRefresh). */
  refresh: () => Promise<void>;
};

/**
 * GETs `path` and keeps `data`/`error`/`loading` in sync. Pass `null` to skip fetching
 * (e.g. while a required id isn't known yet). Re-fetches whenever `path` changes.
 */
export function useApi<T>(path: string | null): UseApiResult<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(!!path);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    async (isRefresh: boolean) => {
      if (!path) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await apiGet<T>(path);
        setData(res);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Something went wrong');
      } finally {
        if (isRefresh) setRefreshing(false);
        else setLoading(false);
      }
    },
    [path]
  );

  useEffect(() => {
    load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path]);

  const refresh = useCallback(() => load(true), [load]);

  return { data, error, loading, refreshing, refresh };
}
