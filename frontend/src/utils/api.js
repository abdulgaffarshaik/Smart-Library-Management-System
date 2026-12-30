import { auth } from './firebase';

export const API_BASE_URL =
  import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

// Waits for Firebase auth and returns a fresh ID token
export async function getFreshIdToken() {
  await auth.authStateReady();
  const currentUser = auth.currentUser;
  if (currentUser) {
    const token = await currentUser.getIdToken();
    if (token) localStorage.setItem('shelfdesk_token', token);
    return token;
  }
  return localStorage.getItem('shelfdesk_token') || '';
}

// Fetch wrapper attaching Firebase token and session id headers
export async function apiRequest(endpoint, options = {}) {
  const token = await getFreshIdToken();
  const sessionId = localStorage.getItem('shelfdesk_session_id') || '';
  const isFormData = options.body instanceof FormData;

  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(sessionId ? { 'x-session-id': sessionId } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await res.json()
    : await res.text();

  if (!res.ok) {
    const msg =
      (typeof data === 'object' && data?.message) ||
      (typeof data === 'string' && data) ||
      `Request failed (${res.status})`;
    if (res.status === 401 && msg.toLowerCase().includes('revoked')) {
      window.dispatchEvent(new CustomEvent('shelfdesk:session-expired', { detail: msg }));
    }
    throw new Error(msg);
  }

  return data;
}
