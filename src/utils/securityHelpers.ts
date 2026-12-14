export interface VerifiedFirebaseClaims {
  uid: string;
  email?: string;
  emailVerified: boolean;
}

export function validateFirebaseTokenClaims(
  payload: unknown,
  projectId: string,
  nowSeconds: number = Math.floor(Date.now() / 1000)
): VerifiedFirebaseClaims | null {
  if (!payload || typeof payload !== 'object') return null;
  const claims = payload as Record<string, unknown>;

  if (claims.aud !== projectId) return null;
  if (claims.iss !== `https://securetoken.google.com/${projectId}`) return null;

  if (typeof claims.sub !== 'string' || claims.sub.trim().length === 0 || claims.sub.length > 128) {
    return null;
  }

  if (typeof claims.exp !== 'number' || claims.exp <= nowSeconds) {
    return null;
  }

  if (typeof claims.iat !== 'number' || claims.iat > nowSeconds + 300) {
    return null;
  }

  if (
    typeof claims.auth_time !== 'number' ||
    !Number.isFinite(claims.auth_time) ||
    claims.auth_time > nowSeconds + 300
  ) {
    return null;
  }

  if (claims.email_verified !== true) {
    return null;
  }

  return {
    uid: claims.sub,
    email: typeof claims.email === 'string' ? claims.email : undefined,
    emailVerified: true,
  };
}

export function decodeJwtSegment(segment: string): Record<string, unknown> | null {
  try {
    const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
    const padLength = (4 - (normalized.length % 4)) % 4;
    const padded = normalized + '='.repeat(padLength);
    const json = Buffer.from(padded, 'base64').toString('utf8');
    const parsed = JSON.parse(json);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function isAllowedMimeType(mimeType: string): boolean {
  return mimeType === 'image/jpeg' || mimeType === 'image/png' || mimeType === 'image/webp';
}

export function isSafeHttpsUrl(rawUrl: string | undefined | null): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}


export interface SanitizedChatTurn {
  role: 'user' | 'model';
  text: string;
}

/**
 * Bound untrusted chat history before it is forwarded to the model.
 * Keeps at most eight turns and 8,000 characters in total.
 */
export function sanitizeChatHistory(raw: unknown): SanitizedChatTurn[] {
  if (!Array.isArray(raw)) return [];

  const turns: SanitizedChatTurn[] = [];
  let remainingChars = 8000;

  for (const entry of raw.slice(-8)) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const turn = entry as Record<string, unknown>;
    if (turn.role !== 'user' && turn.role !== 'model') continue;
    if (typeof turn.text !== 'string') continue;

    const text = turn.text.trim();
    if (!text || remainingChars <= 0) continue;

    const boundedText = text.slice(0, Math.min(2000, remainingChars));
    turns.push({ role: turn.role, text: boundedText });
    remainingChars -= boundedText.length;
  }

  return turns;
}
