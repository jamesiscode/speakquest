/**
 * Local-only Parent Home Mode PIN & dynamic adult confirmation helper.
 *
 * Strictly scoped to local Home Mode UI separation (Parent vs Child) on this
 * device. NEVER grants access to school rosters, teacher tools, or teacher AI
 * server endpoints. Contains zero hardcoded default PINs or master answers.
 */

export const LOCAL_PARENT_HOME_PIN_KEY = 'cp_home_parent_pin_v1';

interface StoredParentPin {
  salt: string;
  digest: string;
}

export interface AdultConfirmationChallenge {
  a: number;
  b: number;
  prompt: string;
  expected: number;
}

function normalizePin(raw: string): string {
  return raw.replace(/\D/g, '').trim();
}

function simpleSaltedDigest(salt: string, pin: string): string {
  const input = `${salt}::cp-home::${pin}`;
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 =
    Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 =
    Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

function generateSalt(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return `${Date.now().toString(16)}${Math.floor(Math.random() * 1e9).toString(16)}`;
}

function readStoredPin(): StoredParentPin | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_PARENT_HOME_PIN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredParentPin>;
    if (
      typeof parsed.salt === 'string' &&
      parsed.salt.length > 0 &&
      typeof parsed.digest === 'string' &&
      parsed.digest.length > 0
    ) {
      return { salt: parsed.salt, digest: parsed.digest };
    }
    return null;
  } catch {
    return null;
  }
}

export function hasLocalParentPin(): boolean {
  return readStoredPin() !== null;
}

export function setLocalParentPin(rawPin: string): { ok: boolean; error?: string } {
  const clean = normalizePin(rawPin);
  if (clean.length < 4 || clean.length > 6) {
    return { ok: false, error: 'Choose a 4–6 digit Parent Home PIN.' };
  }
  const salt = generateSalt();
  const digest = simpleSaltedDigest(salt, clean);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        LOCAL_PARENT_HOME_PIN_KEY,
        JSON.stringify({ salt, digest } satisfies StoredParentPin),
      );
    } catch {
      return { ok: false, error: 'Could not save Parent Home PIN on this device.' };
    }
  }
  return { ok: true };
}

export function verifyLocalParentPin(rawPin: string): boolean {
  const stored = readStoredPin();
  if (!stored) return false;
  const clean = normalizePin(rawPin);
  if (clean.length < 4 || clean.length > 6) return false;
  return simpleSaltedDigest(stored.salt, clean) === stored.digest;
}

export function clearLocalParentPin(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(LOCAL_PARENT_HOME_PIN_KEY);
  } catch {
    // Ignore storage removal errors
  }
}

function randomIntInclusive(min: number, max: number): number {
  const span = max - min + 1;
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return min + (arr[0] % span);
  }
  return min + Math.floor(Math.random() * span);
}

export function generateAdultConfirmationChallenge(): AdultConfirmationChallenge {
  const a = randomIntInclusive(12, 29);
  const b = randomIntInclusive(11, 28);
  return {
    a,
    b,
    prompt: `${a} + ${b} = ?`,
    expected: a + b,
  };
}
