let token = '';

export function getToken(): string | null {
  return token || null;
}

export function setToken(t: string | null) {
  token = t || '';
}
