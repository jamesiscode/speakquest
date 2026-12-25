/**
 * Reusable server-side anti-burst rate limiter, payload guard,
 * daily cap tracker, and global platform circuit breaker for AI/OCR/TTS routes.
 *
 * Structured with named tier profiles (`school_standard`, `consumer_parent`)
 * so standalone SpeakQuest can adopt this exact module without changes.
 */

export type QuotaTierName = 'school_standard' | 'consumer_parent';

export interface QuotaTierProfile {
  name: QuotaTierName;
  ocrBurstUserMax: number;
  ocrBurstWindowMs: number;
  ocrBurstSchoolMax: number;
  ocrDailyUserMax: number;
  ocrDailySchoolMax: number;
  aiBurstUserMax: number;
  aiBurstWindowMs: number;
  ttsDailySchoolCharMax: number;
  maxOcrBase64Length: number;
}

function parseEnvPositiveInt(key: string, fallback: number): number {
  const raw = process.env[key];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/** Max single-image base64 payload (~5 MB base64 length). */
export const MAX_OCR_IMAGE_BASE64_LENGTH = parseEnvPositiveInt(
  'MAX_OCR_IMAGE_BASE64_LENGTH',
  5 * 1024 * 1024,
);

export const QUOTA_TIER_PROFILES: Record<QuotaTierName, QuotaTierProfile> = {
  school_standard: {
    name: 'school_standard',
    ocrBurstUserMax: parseEnvPositiveInt('SCHOOL_OCR_BURST_USER_MAX', 5),
    ocrBurstWindowMs: 10 * 60 * 1000, // 10 minutes
    ocrBurstSchoolMax: parseEnvPositiveInt('SCHOOL_OCR_BURST_SCHOOL_MAX', 20),
    ocrDailyUserMax: parseEnvPositiveInt('SCHOOL_DAILY_OCR_USER_CAP', 30),
    ocrDailySchoolMax: parseEnvPositiveInt('SCHOOL_DAILY_OCR_SCHOOL_CAP', 100),
    aiBurstUserMax: parseEnvPositiveInt('SCHOOL_AI_BURST_USER_MAX', 25),
    aiBurstWindowMs: 5 * 60 * 1000, // 5 minutes
    ttsDailySchoolCharMax: parseEnvPositiveInt('SCHOOL_DAILY_TTS_CHAR_CAP', 100_000),
    maxOcrBase64Length: MAX_OCR_IMAGE_BASE64_LENGTH,
  },
  consumer_parent: {
    name: 'consumer_parent',
    ocrBurstUserMax: parseEnvPositiveInt('PARENT_OCR_BURST_USER_MAX', 4),
    ocrBurstWindowMs: 10 * 60 * 1000, // 10 minutes
    ocrBurstSchoolMax: parseEnvPositiveInt('PARENT_OCR_BURST_FAMILY_MAX', 8),
    ocrDailyUserMax: parseEnvPositiveInt('PARENT_DAILY_OCR_USER_CAP', 15),
    ocrDailySchoolMax: parseEnvPositiveInt('PARENT_DAILY_OCR_FAMILY_CAP', 30),
    aiBurstUserMax: parseEnvPositiveInt('PARENT_AI_BURST_USER_MAX', 20),
    aiBurstWindowMs: 5 * 60 * 1000, // 5 minutes
    ttsDailySchoolCharMax: parseEnvPositiveInt('PARENT_DAILY_TTS_CHAR_CAP', 50_000),
    maxOcrBase64Length: MAX_OCR_IMAGE_BASE64_LENGTH,
  },
};

export const GLOBAL_DAILY_CAPS = {
  ocrScans: parseEnvPositiveInt('GLOBAL_DAILY_OCR_CAP', 500),
  ttsChars: parseEnvPositiveInt('GLOBAL_DAILY_TTS_CHAR_CAP', 500_000),
};

export interface QuotaCheckAllowed {
  ok: true;
}

export interface QuotaCheckDenied {
  ok: false;
  status: 429;
  code: 'RATE_LIMIT_EXCEEDED';
  error: string;
  retryAfterSeconds: number;
  scope:
    | 'user_burst'
    | 'school_burst'
    | 'user_daily'
    | 'school_daily'
    | 'global_daily'
    | 'tts_school_daily'
    | 'tts_global_daily';
}

export type QuotaCheckResult = QuotaCheckAllowed | QuotaCheckDenied;

export interface PayloadCheckResult {
  ok: true;
}
export interface PayloadCheckDenied {
  ok: false;
  status: 413;
  code: 'PAYLOAD_TOO_LARGE';
  error: string;
}

interface CounterBucket {
  count: number;
  resetAt: number;
}

const burstBuckets = new Map<string, CounterBucket>();
const dailyBuckets = new Map<string, CounterBucket>();

function getUtcDayKey(nowMs: number = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

function getMsUntilNextUtcDay(nowMs: number = Date.now()): number {
  const d = new Date(nowMs);
  const nextMidnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0, 0);
  return Math.max(1000, nextMidnight - nowMs);
}

function pruneMapIfLarge(map: Map<string, CounterBucket>, nowMs: number, maxSize = 2000): void {
  if (map.size < maxSize) return;
  for (const [key, bucket] of map.entries()) {
    if (nowMs >= bucket.resetAt) {
      map.delete(key);
    }
  }
  if (map.size >= maxSize) {
    // Drop oldest entries to keep memory strictly bounded
    const excess = map.size - Math.floor(maxSize * 0.75);
    let dropped = 0;
    for (const key of map.keys()) {
      map.delete(key);
      dropped += 1;
      if (dropped >= excess) break;
    }
  }
}

function peekBucket(map: Map<string, CounterBucket>, key: string, windowMs: number, nowMs: number): CounterBucket {
  const existing = map.get(key);
  if (!existing || nowMs >= existing.resetAt) {
    return { count: 0, resetAt: nowMs + windowMs };
  }
  return existing;
}

function incrementBucket(
  map: Map<string, CounterBucket>,
  key: string,
  amount: number,
  windowMs: number,
  nowMs: number,
): CounterBucket {
  pruneMapIfLarge(map, nowMs);
  const existing = map.get(key);
  if (!existing || nowMs >= existing.resetAt) {
    const fresh = { count: amount, resetAt: nowMs + windowMs };
    map.set(key, fresh);
    return fresh;
  }
  existing.count += amount;
  return existing;
}

function sanitizeKeyPart(value: string | null | undefined, fallback: string): string {
  const cleaned = typeof value === 'string' ? value.trim().replace(/[^a-zA-Z0-9_@.-]/g, '_') : '';
  return cleaned ? cleaned.slice(0, 128) : fallback;
}

function secondsUntil(resetAt: number, nowMs: number): number {
  return Math.max(1, Math.ceil((resetAt - nowMs) / 1000));
}

export function getDefaultSchoolId(): string {
  const envVal = (process.env.DEFAULT_SCHOOL_ID || '').trim();
  return envVal || 'default_school';
}

/**
 * Validates that an OCR / scan request contains at most ONE image and does not
 * exceed the ~5 MB base64 payload limit.
 */
export function validateSingleImagePayload(
  body: Record<string, unknown> | undefined | null,
  rawImageField?: string | null,
  maxBase64Length: number = MAX_OCR_IMAGE_BASE64_LENGTH,
): PayloadCheckResult | PayloadCheckDenied {
  if (body && typeof body === 'object') {
    if (
      Array.isArray(body.images) ||
      Array.isArray(body.pages) ||
      Array.isArray(body.files) ||
      Array.isArray(body.attachments)
    ) {
      return {
        ok: false,
        status: 413,
        code: 'PAYLOAD_TOO_LARGE',
        error: 'Only a single page or image can be scanned per request. Please upload one image at a time.',
      };
    }
  }

  const candidate =
    typeof rawImageField === 'string'
      ? rawImageField.trim()
      : body && typeof body.imageBase64 === 'string'
        ? body.imageBase64.trim()
        : '';

  if (candidate.length > maxBase64Length) {
    return {
      ok: false,
      status: 413,
      code: 'PAYLOAD_TOO_LARGE',
      error: `Image payload is too large (max ~${Math.round(maxBase64Length / (1024 * 1024))} MB base64). Please compress or crop to a single page and try again.`,
    };
  }

  return { ok: true };
}

/**
 * Checks and records an OCR / scan request against:
 * - Global daily circuit breaker (default 500/day)
 * - School daily cap (default 100/day)
 * - User daily cap (default 30/day)
 * - School burst limit (default 20 per 10 minutes)
 * - User burst limit (default 5 per 10 minutes)
 */
export function checkAndConsumeOcrQuota(options: {
  userKey: string;
  schoolId?: string | null;
  tier?: QuotaTierName;
  nowMs?: number;
}): QuotaCheckResult {
  const nowMs = options.nowMs ?? Date.now();
  const profile = QUOTA_TIER_PROFILES[options.tier ?? 'school_standard'];
  const dayKey = getUtcDayKey(nowMs);
  const dayWindowMs = getMsUntilNextUtcDay(nowMs);

  const user = sanitizeKeyPart(options.userKey, 'unknown_user');
  const school = sanitizeKeyPart(options.schoolId, getDefaultSchoolId());

  const globalDayKey = `ocr:global:${dayKey}`;
  const schoolDayKey = `ocr:school:${school}:${dayKey}`;
  const userDayKey = `ocr:user:${user}:${dayKey}`;
  const schoolBurstKey = `ocr:burst:school:${school}`;
  const userBurstKey = `ocr:burst:user:${user}`;

  const globalDay = peekBucket(dailyBuckets, globalDayKey, dayWindowMs, nowMs);
  if (globalDay.count + 1 > GLOBAL_DAILY_CAPS.ocrScans) {
    const retryAfterSeconds = secondsUntil(globalDay.resetAt, nowMs);
    return {
      ok: false,
      status: 429,
      code: 'RATE_LIMIT_EXCEEDED',
      scope: 'global_daily',
      retryAfterSeconds,
      error: 'Daily platform scan safety limit reached. Please try again tomorrow or enter items manually.',
    };
  }

  const schoolDay = peekBucket(dailyBuckets, schoolDayKey, dayWindowMs, nowMs);
  if (schoolDay.count + 1 > profile.ocrDailySchoolMax) {
    const retryAfterSeconds = secondsUntil(schoolDay.resetAt, nowMs);
    return {
      ok: false,
      status: 429,
      code: 'RATE_LIMIT_EXCEEDED',
      scope: 'school_daily',
      retryAfterSeconds,
      error: `Your school has reached its daily limit of ${profile.ocrDailySchoolMax} scans. Please try again tomorrow or enter items manually.`,
    };
  }

  const userDay = peekBucket(dailyBuckets, userDayKey, dayWindowMs, nowMs);
  if (userDay.count + 1 > profile.ocrDailyUserMax) {
    const retryAfterSeconds = secondsUntil(userDay.resetAt, nowMs);
    return {
      ok: false,
      status: 429,
      code: 'RATE_LIMIT_EXCEEDED',
      scope: 'user_daily',
      retryAfterSeconds,
      error: `You have reached your daily limit of ${profile.ocrDailyUserMax} scans. Please try again tomorrow or enter items manually.`,
    };
  }

  const schoolBurst = peekBucket(burstBuckets, schoolBurstKey, profile.ocrBurstWindowMs, nowMs);
  if (schoolBurst.count + 1 > profile.ocrBurstSchoolMax) {
    const retryAfterSeconds = secondsUntil(schoolBurst.resetAt, nowMs);
    return {
      ok: false,
      status: 429,
      code: 'RATE_LIMIT_EXCEEDED',
      scope: 'school_burst',
      retryAfterSeconds,
      error: `Your school has reached the short-term scan limit (${profile.ocrBurstSchoolMax} per 10 minutes). Please wait ${retryAfterSeconds}s and try again.`,
    };
  }

  const userBurst = peekBucket(burstBuckets, userBurstKey, profile.ocrBurstWindowMs, nowMs);
  if (userBurst.count + 1 > profile.ocrBurstUserMax) {
    const retryAfterSeconds = secondsUntil(userBurst.resetAt, nowMs);
    return {
      ok: false,
      status: 429,
      code: 'RATE_LIMIT_EXCEEDED',
      scope: 'user_burst',
      retryAfterSeconds,
      error: `Too many scans in a short time (max ${profile.ocrBurstUserMax} per 10 minutes). Please wait ${retryAfterSeconds}s and try again.`,
    };
  }

  // All checks passed — atomically record usage across buckets
  incrementBucket(dailyBuckets, globalDayKey, 1, dayWindowMs, nowMs);
  incrementBucket(dailyBuckets, schoolDayKey, 1, dayWindowMs, nowMs);
  incrementBucket(dailyBuckets, userDayKey, 1, dayWindowMs, nowMs);
  incrementBucket(burstBuckets, schoolBurstKey, 1, profile.ocrBurstWindowMs, nowMs);
  incrementBucket(burstBuckets, userBurstKey, 1, profile.ocrBurstWindowMs, nowMs);

  return { ok: true };
}

/**
 * Checks and records an AI generation or TTS request against the per-user burst limit
 * (default 25 requests per 5 minutes).
 */
export function checkAndConsumeAiBurstQuota(options: {
  userKey: string;
  tier?: QuotaTierName;
  nowMs?: number;
}): QuotaCheckResult {
  const nowMs = options.nowMs ?? Date.now();
  const profile = QUOTA_TIER_PROFILES[options.tier ?? 'school_standard'];
  const user = sanitizeKeyPart(options.userKey, 'unknown_user');
  const key = `ai:burst:user:${user}`;

  const bucket = peekBucket(burstBuckets, key, profile.aiBurstWindowMs, nowMs);
  if (bucket.count + 1 > profile.aiBurstUserMax) {
    const retryAfterSeconds = secondsUntil(bucket.resetAt, nowMs);
    return {
      ok: false,
      status: 429,
      code: 'RATE_LIMIT_EXCEEDED',
      scope: 'user_burst',
      retryAfterSeconds,
      error: `Too many AI requests in a short time (max ${profile.aiBurstUserMax} per 5 minutes). Please wait ${retryAfterSeconds}s and try again.`,
    };
  }

  incrementBucket(burstBuckets, key, 1, profile.aiBurstWindowMs, nowMs);
  return { ok: true };
}

/**
 * Checks daily TTS character quotas (ONLY call on cache misses!).
 * Does not increment counters; call `recordTtsCharUsage` after synthesis succeeds.
 */
export function checkTtsCharQuota(options: {
  schoolId?: string | null;
  charCount: number;
  tier?: QuotaTierName;
  nowMs?: number;
}): QuotaCheckResult {
  const chars = Math.max(0, Math.round(options.charCount));
  if (chars === 0) return { ok: true };

  const nowMs = options.nowMs ?? Date.now();
  const profile = QUOTA_TIER_PROFILES[options.tier ?? 'school_standard'];
  const dayKey = getUtcDayKey(nowMs);
  const dayWindowMs = getMsUntilNextUtcDay(nowMs);
  const school = sanitizeKeyPart(options.schoolId, getDefaultSchoolId());

  const globalDayKey = `tts_chars:global:${dayKey}`;
  const schoolDayKey = `tts_chars:school:${school}:${dayKey}`;

  const globalDay = peekBucket(dailyBuckets, globalDayKey, dayWindowMs, nowMs);
  if (globalDay.count + chars > GLOBAL_DAILY_CAPS.ttsChars) {
    const retryAfterSeconds = secondsUntil(globalDay.resetAt, nowMs);
    return {
      ok: false,
      status: 429,
      code: 'RATE_LIMIT_EXCEEDED',
      scope: 'tts_global_daily',
      retryAfterSeconds,
      error: 'Daily platform voice synthesis limit reached. Falling back to device voice until tomorrow.',
    };
  }

  const schoolDay = peekBucket(dailyBuckets, schoolDayKey, dayWindowMs, nowMs);
  if (schoolDay.count + chars > profile.ttsDailySchoolCharMax) {
    const retryAfterSeconds = secondsUntil(schoolDay.resetAt, nowMs);
    return {
      ok: false,
      status: 429,
      code: 'RATE_LIMIT_EXCEEDED',
      scope: 'tts_school_daily',
      retryAfterSeconds,
      error: `Your school has reached its daily Cloud TTS limit (${profile.ttsDailySchoolCharMax.toLocaleString()} characters). Falling back to device voice until tomorrow.`,
    };
  }

  return { ok: true };
}

/**
 * Records daily TTS character usage after a successful Cloud TTS cache miss.
 */
export function recordTtsCharUsage(options: {
  schoolId?: string | null;
  charCount: number;
  nowMs?: number;
}): void {
  const chars = Math.max(0, Math.round(options.charCount));
  if (chars === 0) return;

  const nowMs = options.nowMs ?? Date.now();
  const dayKey = getUtcDayKey(nowMs);
  const dayWindowMs = getMsUntilNextUtcDay(nowMs);
  const school = sanitizeKeyPart(options.schoolId, getDefaultSchoolId());

  incrementBucket(dailyBuckets, `tts_chars:global:${dayKey}`, chars, dayWindowMs, nowMs);
  incrementBucket(dailyBuckets, `tts_chars:school:${school}:${dayKey}`, chars, dayWindowMs, nowMs);
}

/**
 * Returns a stable rate-limit key for an authenticated request without exposing PII.
 */
export function extractQuotaUserKey(input: {
  uid?: string | null;
  email?: string | null;
  teacherId?: string | null;
  role?: string | null;
  ip?: string | null;
}): string {
  if (input.uid && input.uid.trim()) return `uid:${input.uid.trim()}`;
  if (input.teacherId && input.teacherId.trim()) return `tid:${input.teacherId.trim()}`;
  if (input.email && input.email.trim()) return `em:${input.email.trim().toLowerCase()}`;
  if (input.ip && input.ip.trim()) return `ip:${input.ip.trim()}`;
  return `role:${input.role || 'teacher'}`;
}
