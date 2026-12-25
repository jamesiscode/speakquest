import crypto from 'node:crypto';
import { GoogleAuth } from 'google-auth-library';
import { checkTtsCharQuota, recordTtsCharUsage, type QuotaTierName } from './aiQuotaGuard.ts';

export interface CloudTtsVoiceOption {
  id: string;
  label: string;
  shortLabel: string;
  accent: string;
  languageCode: string;
  gender: 'FEMALE' | 'MALE' | 'NEUTRAL';
  tier: 'chirp3-hd' | 'neural2' | 'wavenet';
  fallbackVoiceId: string;
  voiceKind: 'prebuilt';
}

export const CLOUD_TTS_VOICE_CATALOG: CloudTtsVoiceOption[] = [
  {
    id: 'en-GB-Chirp3-HD-Aoede',
    label: '🇬🇧 British Female (Chirp 3 HD · Aoede)',
    shortLabel: '🇬🇧 British Female',
    accent: 'British',
    languageCode: 'en-GB',
    gender: 'FEMALE',
    tier: 'chirp3-hd',
    fallbackVoiceId: 'en-GB-Neural2-A',
    voiceKind: 'prebuilt',
  },
  {
    id: 'en-GB-Chirp3-HD-Charon',
    label: '🇬🇧 British Male (Chirp 3 HD · Charon)',
    shortLabel: '🇬🇧 British Male',
    accent: 'British',
    languageCode: 'en-GB',
    gender: 'MALE',
    tier: 'chirp3-hd',
    fallbackVoiceId: 'en-GB-Neural2-B',
    voiceKind: 'prebuilt',
  },
  {
    id: 'en-US-Chirp3-HD-Kore',
    label: '🇺🇸 American Female (Chirp 3 HD · Kore)',
    shortLabel: '🇺🇸 American Female',
    accent: 'American',
    languageCode: 'en-US',
    gender: 'FEMALE',
    tier: 'chirp3-hd',
    fallbackVoiceId: 'en-US-Neural2-F',
    voiceKind: 'prebuilt',
  },
  {
    id: 'en-US-Chirp3-HD-Puck',
    label: '🇺🇸 American Male (Chirp 3 HD · Puck)',
    shortLabel: '🇺🇸 American Male',
    accent: 'American',
    languageCode: 'en-US',
    gender: 'MALE',
    tier: 'chirp3-hd',
    fallbackVoiceId: 'en-US-Wavenet-D',
    voiceKind: 'prebuilt',
  },
  {
    id: 'en-AU-Chirp3-HD-Leda',
    label: '🇦🇺 Australian Female (Chirp 3 HD · Leda)',
    shortLabel: '🇦🇺 Australian Female',
    accent: 'Australian',
    languageCode: 'en-AU',
    gender: 'FEMALE',
    tier: 'chirp3-hd',
    fallbackVoiceId: 'en-AU-Neural2-A',
    voiceKind: 'prebuilt',
  },
];

const EXTRA_CLOUD_VOICES: Record<string, { languageCode: string; tier: 'chirp3-hd' | 'neural2' | 'wavenet'; fallbackVoiceId: string }> = {
  'en-US-Chirp3-HD-Zephyr': { languageCode: 'en-US', tier: 'chirp3-hd', fallbackVoiceId: 'en-US-Neural2-F' },
  'en-US-Chirp3-HD-Fenrir': { languageCode: 'en-US', tier: 'chirp3-hd', fallbackVoiceId: 'en-US-Wavenet-D' },
  'en-AU-Chirp3-HD-Orus': { languageCode: 'en-AU', tier: 'chirp3-hd', fallbackVoiceId: 'en-AU-Neural2-B' },
  'en-GB-Neural2-A': { languageCode: 'en-GB', tier: 'neural2', fallbackVoiceId: 'en-GB-Neural2-A' },
  'en-GB-Neural2-B': { languageCode: 'en-GB', tier: 'neural2', fallbackVoiceId: 'en-GB-Neural2-B' },
  'en-US-Neural2-F': { languageCode: 'en-US', tier: 'neural2', fallbackVoiceId: 'en-US-Neural2-F' },
  'en-US-Wavenet-D': { languageCode: 'en-US', tier: 'wavenet', fallbackVoiceId: 'en-US-Wavenet-D' },
  'en-AU-Neural2-A': { languageCode: 'en-AU', tier: 'neural2', fallbackVoiceId: 'en-AU-Neural2-A' },
  'en-AU-Neural2-B': { languageCode: 'en-AU', tier: 'neural2', fallbackVoiceId: 'en-AU-Neural2-B' },
};

const LEGACY_VOICE_ALIASES: Record<string, string> = {
  Aoede: 'en-GB-Chirp3-HD-Aoede',
  Charon: 'en-GB-Chirp3-HD-Charon',
  Kore: 'en-US-Chirp3-HD-Kore',
  Puck: 'en-US-Chirp3-HD-Puck',
  Zephyr: 'en-US-Chirp3-HD-Zephyr',
  Fenrir: 'en-US-Chirp3-HD-Fenrir',
  Orus: 'en-AU-Chirp3-HD-Orus',
  Leda: 'en-AU-Chirp3-HD-Leda',
  Sulafat: 'en-US-Chirp3-HD-Zephyr',
  Achird: 'en-US-Chirp3-HD-Puck',
};

const ALLOWED_VOICE_IDS = new Set<string>([
  ...CLOUD_TTS_VOICE_CATALOG.map((v) => v.id),
  ...Object.keys(EXTRA_CLOUD_VOICES),
]);

export const DEFAULT_CLOUD_TTS_VOICE = 'en-GB-Chirp3-HD-Aoede';

export function resolveCloudTtsVoice(
  rawVoice: unknown,
  fallbackVoice: string = DEFAULT_CLOUD_TTS_VOICE,
): { voiceName: string; languageCode: string; fallbackVoiceId: string; tier: 'chirp3-hd' | 'neural2' | 'wavenet' } {
  const cleaned = typeof rawVoice === 'string' ? rawVoice.trim().replace(/^gemini:/i, '') : '';
  const mapped = LEGACY_VOICE_ALIASES[cleaned] || cleaned;
  const candidate = ALLOWED_VOICE_IDS.has(mapped)
    ? mapped
    : ALLOWED_VOICE_IDS.has(fallbackVoice)
      ? fallbackVoice
      : DEFAULT_CLOUD_TTS_VOICE;

  const catalogMatch = CLOUD_TTS_VOICE_CATALOG.find((v) => v.id === candidate);
  if (catalogMatch) {
    return {
      voiceName: catalogMatch.id,
      languageCode: catalogMatch.languageCode,
      fallbackVoiceId: catalogMatch.fallbackVoiceId,
      tier: catalogMatch.tier,
    };
  }

  const extraMatch = EXTRA_CLOUD_VOICES[candidate];
  if (extraMatch) {
    return {
      voiceName: candidate,
      languageCode: extraMatch.languageCode,
      fallbackVoiceId: extraMatch.fallbackVoiceId,
      tier: extraMatch.tier,
    };
  }

  return {
    voiceName: DEFAULT_CLOUD_TTS_VOICE,
    languageCode: 'en-GB',
    fallbackVoiceId: 'en-GB-Neural2-A',
    tier: 'chirp3-hd',
  };
}

export type CloudTtsOutputFormat = 'wav' | 'mp3';

export interface CloudTtsSuccess {
  ok: true;
  audioBase64: string;
  audioBuffer: Buffer;
  audioDataUrl: string;
  mimeType: 'audio/wav' | 'audio/mpeg';
  voiceName: string;
  languageCode: string;
  modelUsed: string;
  cached: boolean;
}

export interface CloudTtsFailure {
  ok: false;
  status: number;
  error: string;
  code?: 'RATE_LIMIT_EXCEEDED';
  retryAfterSeconds?: number;
  credentialsMissing: boolean;
  fallbackToBrowser: true;
}

export type CloudTtsResult = CloudTtsSuccess | CloudTtsFailure;

interface CachedCloudTtsEntry {
  audioBase64: string;
  mimeType: 'audio/wav' | 'audio/mpeg';
  voiceName: string;
  languageCode: string;
  modelUsed: string;
}

const MAX_CACHE_ENTRIES = 160;
const cloudTtsCache = new Map<string, CachedCloudTtsEntry>();

function buildCacheKey(
  text: string,
  voiceName: string,
  speakingRate: number,
  outputFormat: CloudTtsOutputFormat,
): string {
  const normalizedRate = Number(speakingRate.toFixed(2));
  return crypto
    .createHash('sha256')
    .update(`${outputFormat}::${voiceName}::${normalizedRate}::${text}`, 'utf8')
    .digest('hex');
}

function getCachedEntry(key: string): CachedCloudTtsEntry | null {
  const entry = cloudTtsCache.get(key);
  if (!entry) return null;
  // Refresh LRU recency
  cloudTtsCache.delete(key);
  cloudTtsCache.set(key, entry);
  return entry;
}

function setCachedEntry(key: string, entry: CachedCloudTtsEntry): void {
  if (cloudTtsCache.has(key)) {
    cloudTtsCache.delete(key);
  } else if (cloudTtsCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cloudTtsCache.keys().next().value;
    if (oldestKey) cloudTtsCache.delete(oldestKey);
  }
  cloudTtsCache.set(key, entry);
}

let cachedAuthClient: GoogleAuth | null = null;

function getGoogleAuth(): GoogleAuth {
  if (!cachedAuthClient) {
    cachedAuthClient = new GoogleAuth({
      scopes: ['https://www.googleapis.com/auth/cloud-platform'],
    });
  }
  return cachedAuthClient;
}

function isCredentialError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('could not load the default credentials') ||
    msg.includes('default credentials') ||
    msg.includes('unable to detect a project id') ||
    msg.includes('enotfound metadata') ||
    msg.includes('econnrefused') ||
    msg.includes('invalid_grant') ||
    msg.includes('unauthenticated')
  );
}

async function getAccessToken(): Promise<{ ok: true; token: string } | { ok: false; error: string }> {
  try {
    const auth = getGoogleAuth();
    const client = await auth.getClient();
    const tokenRes = await client.getAccessToken();
    const token = typeof tokenRes === 'string' ? tokenRes : tokenRes?.token;
    if (!token) {
      return {
        ok: false,
        error: 'Google Cloud Text-to-Speech credentials are not configured on this server.',
      };
    }
    return { ok: true, token };
  } catch (err) {
    if (isCredentialError(err)) {
      return {
        ok: false,
        error: 'Google Cloud Text-to-Speech credentials are not configured (Application Default Credentials missing).',
      };
    }
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      error: `Unable to obtain Google Cloud credentials: ${message}`,
    };
  }
}

async function callCloudTtsRest(
  token: string,
  text: string,
  voiceName: string,
  languageCode: string,
  speakingRate: number,
  timeoutMs: number,
  outputFormat: CloudTtsOutputFormat = 'wav',
): Promise<{ ok: true; audioBase64: string } | { ok: false; status: number; message: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const audioConfig =
    outputFormat === 'mp3'
      ? {
          audioEncoding: 'MP3',
          speakingRate,
        }
      : {
          audioEncoding: 'LINEAR16',
          sampleRateHertz: 24000,
          speakingRate,
        };
  try {
    const res = await fetch('https://texttospeech.googleapis.com/v1/text:synthesize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        input: { text },
        voice: {
          languageCode,
          name: voiceName,
        },
        audioConfig,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      return {
        ok: false,
        status: res.status,
        message: errBody.slice(0, 300) || `HTTP ${res.status}`,
      };
    }

    const json = (await res.json()) as { audioContent?: string };
    const audioBase64 = typeof json.audioContent === 'string' ? json.audioContent.trim() : '';
    if (!audioBase64) {
      return {
        ok: false,
        status: 502,
        message: 'Google Cloud Text-to-Speech returned empty audio content.',
      };
    }
    return { ok: true, audioBase64 };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, status: 502, message };
  } finally {
    clearTimeout(timer);
  }
}

export async function synthesizeCloudTts(options: {
  text: string;
  voice?: string;
  speakingRate?: number;
  outputFormat?: CloudTtsOutputFormat;
  timeoutMs?: number;
  schoolId?: string | null;
  tier?: QuotaTierName;
}): Promise<CloudTtsResult> {
  const cleanText = options.text.replace(/\s+/g, ' ').trim();
  if (!cleanText) {
    return {
      ok: false,
      status: 400,
      error: 'Text is required for speech synthesis.',
      credentialsMissing: false,
      fallbackToBrowser: true,
    };
  }

  const outputFormat: CloudTtsOutputFormat = options.outputFormat === 'mp3' ? 'mp3' : 'wav';
  const mimeType: 'audio/wav' | 'audio/mpeg' =
    outputFormat === 'mp3' ? 'audio/mpeg' : 'audio/wav';
  const speakingRate = Math.min(
    2.0,
    Math.max(0.25, Number.isFinite(options.speakingRate) ? Number(options.speakingRate) : 1.0),
  );
  const resolved = resolveCloudTtsVoice(options.voice);
  const cacheKey = buildCacheKey(cleanText, resolved.voiceName, speakingRate, outputFormat);

  const cached = getCachedEntry(cacheKey);
  if (cached) {
    // Cached replays cost 0 characters against the daily TTS quota.
    const audioBuffer = Buffer.from(cached.audioBase64, 'base64');
    return {
      ok: true,
      audioBase64: cached.audioBase64,
      audioBuffer,
      audioDataUrl: `data:${cached.mimeType};base64,${cached.audioBase64}`,
      mimeType: cached.mimeType,
      voiceName: cached.voiceName,
      languageCode: cached.languageCode,
      modelUsed: cached.modelUsed,
      cached: true,
    };
  }

  const ttsQuota = checkTtsCharQuota({
    schoolId: options.schoolId,
    charCount: cleanText.length,
    tier: options.tier,
  });
  if (!ttsQuota.ok) {
    return {
      ok: false,
      status: ttsQuota.status,
      error: ttsQuota.error,
      code: ttsQuota.code,
      retryAfterSeconds: ttsQuota.retryAfterSeconds,
      credentialsMissing: false,
      fallbackToBrowser: true,
    };
  }

  const authResult = await getAccessToken();
  if (!authResult.ok) {
    return {
      ok: false,
      status: 503,
      error: authResult.error,
      credentialsMissing: true,
      fallbackToBrowser: true,
    };
  }

  const timeoutMs = options.timeoutMs ?? 16_000;
  let attempt = await callCloudTtsRest(
    authResult.token,
    cleanText,
    resolved.voiceName,
    resolved.languageCode,
    speakingRate,
    timeoutMs,
    outputFormat,
  );
  let usedVoiceName = resolved.voiceName;
  let usedTier = resolved.tier;

  // If Chirp 3 HD voice is unavailable for the project/region, fall back to Neural2/WaveNet (never Gemini TTS).
  if (
    !attempt.ok &&
    (attempt.status === 400 || attempt.status === 404) &&
    resolved.fallbackVoiceId !== resolved.voiceName
  ) {
    const fallbackMeta = resolveCloudTtsVoice(resolved.fallbackVoiceId);
    attempt = await callCloudTtsRest(
      authResult.token,
      cleanText,
      fallbackMeta.voiceName,
      fallbackMeta.languageCode,
      speakingRate,
      timeoutMs,
      outputFormat,
    );
    usedVoiceName = fallbackMeta.voiceName;
    usedTier = fallbackMeta.tier;
  }

  if (!attempt.ok) {
    const credsProblem = attempt.status === 401 || attempt.status === 403;
    return {
      ok: false,
      status: credsProblem ? 503 : attempt.status === 429 ? 429 : 502,
      error: credsProblem
        ? 'Google Cloud Text-to-Speech access is not enabled or unauthorized on this server.'
        : `Google Cloud Text-to-Speech failed: ${attempt.message}`,
      credentialsMissing: credsProblem,
      fallbackToBrowser: true,
    };
  }

  const modelUsed = `cloud-tts:${usedTier}:${usedVoiceName}`;
  const entry: CachedCloudTtsEntry = {
    audioBase64: attempt.audioBase64,
    mimeType,
    voiceName: usedVoiceName,
    languageCode: resolved.languageCode,
    modelUsed,
  };
  setCachedEntry(cacheKey, entry);
  recordTtsCharUsage({
    schoolId: options.schoolId,
    charCount: cleanText.length,
  });

  const audioBuffer = Buffer.from(attempt.audioBase64, 'base64');
  return {
    ok: true,
    audioBase64: attempt.audioBase64,
    audioBuffer,
    audioDataUrl: `data:${mimeType};base64,${attempt.audioBase64}`,
    mimeType,
    voiceName: usedVoiceName,
    languageCode: resolved.languageCode,
    modelUsed,
    cached: false,
  };
}
