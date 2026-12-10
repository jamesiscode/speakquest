import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

process.on('uncaughtException', (err) => {
  console.error('Uncaught exception in SpeakQuest HK server, exiting:', err);
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled rejection in SpeakQuest HK server:', reason);
});

dotenv.config();
dotenv.config({ path: '.env.local', override: false });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolvePort(): number {
  const portFlagIdx = process.argv.indexOf('--port');
  if (portFlagIdx !== -1 && process.argv[portFlagIdx + 1]) {
    const parsed = Number(process.argv[portFlagIdx + 1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  const portEqArg = process.argv.find((arg) => arg.startsWith('--port='));
  if (portEqArg) {
    const parsed = Number(portEqArg.slice('--port='.length));
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  const envPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT);
  if (Number.isFinite(envPort) && envPort > 0 && envPort !== nginxPort) {
    return envPort;
  }
  return 3000;
}

const PORT = resolvePort();
const MODEL_ID = 'gemini-4-hydrogen';
const FALLBACK_TEXT_MODEL_ID = 'gemini-3.1-flash-lite';
const EVALUATE_MODEL_CHAIN = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'] as const;
const TTS_MODEL_CHAIN = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'] as const;
const TTS_DEFAULT_VOICE = 'Aoede';
const MAX_TTS_CACHE_ITEMS = 120;
const ALLOWED_LEVELS = new Set(['P1', 'P2', 'P3', 'P4', 'P5', 'P6']);

interface CachedTtsClip {
  audioBase64: string;
  mimeType: string;
  modelUsed: string;
}

interface ServerVoiceOption {
  id: string;
  label: string;
  shortLabel: string;
  accent: string;
  gender: string;
  voiceKind: 'prebuilt' | 'library';
}

interface RawCatalogVoice {
  id?: string;
  display_name?: string;
  displayName?: string;
  accent?: string;
  gender?: string;
  language_code?: string;
  languageCode?: string;
  region_code?: string;
  regionCode?: string;
  persona?: string;
  context?: string;
  type?: string;
}

const FALLBACK_VOICES: ServerVoiceOption[] = [
  {
    id: 'Aoede',
    label: '🇬🇧 British Female (Aoede)',
    shortLabel: '🇬🇧 British Female',
    accent: 'British',
    gender: 'female',
    voiceKind: 'prebuilt',
  },
  {
    id: 'Charon',
    label: '🇬🇧 British Male (Charon)',
    shortLabel: '🇬🇧 British Male',
    accent: 'British',
    gender: 'male',
    voiceKind: 'prebuilt',
  },
  {
    id: 'Kore',
    label: '🇺🇸 American Female (Kore)',
    shortLabel: '🇺🇸 American Female',
    accent: 'American',
    gender: 'female',
    voiceKind: 'prebuilt',
  },
  {
    id: 'Puck',
    label: '🇺🇸 American Male (Puck)',
    shortLabel: '🇺🇸 American Male',
    accent: 'American',
    gender: 'male',
    voiceKind: 'prebuilt',
  },
  {
    id: 'Orus',
    label: '🇦🇺 Australian (Orus)',
    shortLabel: '🇦🇺 Australian',
    accent: 'Australian',
    gender: 'male',
    voiceKind: 'prebuilt',
  },
];

let cachedVoicesCatalog: { source: 'gemini-voices-api' | 'prebuilt-fallback'; voices: ServerVoiceOption[] } | null = null;
let cachedFallbackUntil = 0;
let voicesCatalogPromise: Promise<{ source: 'gemini-voices-api' | 'prebuilt-fallback'; voices: ServerVoiceOption[] }> | null = null;

function isEnglishVoice(v: RawCatalogVoice): boolean {
  const lang = (v.language_code ?? v.languageCode ?? '').toLowerCase();
  const accent = (v.accent ?? '').toLowerCase();
  const region = (v.region_code ?? v.regionCode ?? '').toLowerCase();
  if (lang) return lang.startsWith('en');
  if (['gb', 'uk', 'us', 'au', 'ca', 'nz', 'ie'].includes(region)) return true;
  if (/(british|american|australian|english|uk|us|scottish|irish)/i.test(accent)) return true;
  return false;
}

function selectFiveDistinctVoices(rawList: RawCatalogVoice[]): {
  source: 'gemini-voices-api' | 'prebuilt-fallback';
  voices: ServerVoiceOption[];
} {
  const valid = rawList.filter((v) => typeof v.id === 'string' && v.id.trim().length > 0 && isEnglishVoice(v));
  if (valid.length === 0) {
    return { source: 'prebuilt-fallback', voices: FALLBACK_VOICES };
  }

  const norm = (s?: string) => (s ?? '').toLowerCase();
  const scoreTutorFit = (v: RawCatalogVoice, preferredAccents: RegExp): number => {
    let score = 0;
    const id = norm(v.id);
    const persona = norm(v.persona);
    const context = norm(v.context);
    const accent = norm(v.accent);
    if (preferredAccents.test(accent)) score += 40;
    if (/tutor|teacher/i.test(id) || /educational tutor|teacher/i.test(persona)) score += 30;
    else if (/storyteller|narrator|assistant/i.test(id + ' ' + persona)) score += 15;
    if (/conversational \/ edu|content & media/i.test(context)) score += 10;
    return score;
  };

  const usedIds = new Set<string>();
  const pickBestVoice = (
    predicate: (v: RawCatalogVoice) => boolean,
    preferredAccents: RegExp,
    slotLabel: string,
    slotAccent: string,
    slotGender: string,
    fallback: ServerVoiceOption,
  ): { option: ServerVoiceOption; fromApi: boolean } => {
    const candidates = valid
      .filter((v) => !usedIds.has(v.id!.trim()) && predicate(v))
      .sort((a, b) => scoreTutorFit(b, preferredAccents) - scoreTutorFit(a, preferredAccents));

    const match = candidates[0];
    if (!match) {
      return { option: fallback, fromApi: false };
    }
    const id = match.id!.trim();
    usedIds.add(id);
    const displayName = (match.display_name ?? match.displayName ?? id).trim();
    const rawType = (match.type ?? '').toLowerCase();
    const isPrebuilt = rawType.includes('prebuilt') || !id.startsWith('voice_');
    const accentDesc = match.accent?.trim();
    const prettyName = accentDesc ? `${displayName} · ${accentDesc}` : displayName;
    return {
      fromApi: true,
      option: {
        id,
        label: `${slotLabel} (${prettyName})`,
        shortLabel: slotLabel,
        accent: accentDesc || slotAccent,
        gender: match.gender?.trim().toLowerCase() || slotGender,
        voiceKind: isPrebuilt ? 'prebuilt' : 'library',
      },
    };
  };

  const hasBritish = (v: RawCatalogVoice) =>
    norm(v.language_code ?? v.languageCode) === 'en-gb' ||
    norm(v.region_code ?? v.regionCode) === 'gb' ||
    /british|uk|england|winchester|london|manchester|bristol|glasgow|newcastle/i.test(norm(v.accent));
  const hasAmerican = (v: RawCatalogVoice) =>
    norm(v.language_code ?? v.languageCode) === 'en-us' ||
    norm(v.region_code ?? v.regionCode) === 'us' ||
    /general american|american/i.test(norm(v.accent));
  const hasAustralian = (v: RawCatalogVoice) =>
    norm(v.language_code ?? v.languageCode) === 'en-au' ||
    norm(v.region_code ?? v.regionCode) === 'au' ||
    /australian|sydney|melbourne/i.test(norm(v.accent));
  const isFemale = (v: RawCatalogVoice) => norm(v.gender) === 'female';
  const isMale = (v: RawCatalogVoice) => norm(v.gender) === 'male';

  const slots = [
    pickBestVoice(
      (v) => hasBritish(v) && isFemale(v),
      /winchester|london|received|british/i,
      '🇬🇧 British Female',
      'British English',
      'female',
      FALLBACK_VOICES[0],
    ),
    pickBestVoice(
      (v) => hasBritish(v) && isMale(v),
      /winchester|london|received|british/i,
      '🇬🇧 British Male',
      'British English',
      'male',
      FALLBACK_VOICES[1],
    ),
    pickBestVoice(
      (v) => hasAmerican(v) && isFemale(v),
      /general american/i,
      '🇺🇸 American Female',
      'General American English',
      'female',
      FALLBACK_VOICES[2],
    ),
    pickBestVoice(
      (v) => hasAmerican(v) && isMale(v),
      /general american/i,
      '🇺🇸 American Male',
      'General American English',
      'male',
      FALLBACK_VOICES[3],
    ),
    pickBestVoice(
      (v) => hasAustralian(v),
      /sydney|australian/i,
      '🇦🇺 Australian',
      'Australian English',
      'female',
      FALLBACK_VOICES[4],
    ),
  ];

  // Guarantee all 5 IDs stay unique even if some slots fell back
  const finalVoices: ServerVoiceOption[] = [];
  const finalSeen = new Set<string>();
  for (let i = 0; i < slots.length; i++) {
    let opt = slots[i].option;
    if (finalSeen.has(opt.id)) {
      opt = FALLBACK_VOICES.find((f) => !finalSeen.has(f.id)) ?? opt;
    }
    finalSeen.add(opt.id);
    finalVoices.push(opt);
  }

  const anyFromApi = slots.some((s) => s.fromApi);
  return {
    source: anyFromApi ? 'gemini-voices-api' : 'prebuilt-fallback',
    voices: finalVoices,
  };
}

async function getVoicesCatalog(): Promise<{
  source: 'gemini-voices-api' | 'prebuilt-fallback';
  voices: ServerVoiceOption[];
}> {
  if (cachedVoicesCatalog && cachedVoicesCatalog.source === 'gemini-voices-api') {
    return cachedVoicesCatalog;
  }
  if (cachedVoicesCatalog && Date.now() < cachedFallbackUntil) {
    return cachedVoicesCatalog;
  }
  if (voicesCatalogPromise) return voicesCatalogPromise;

  voicesCatalogPromise = (async () => {
    const { client: ai } = getGeminiClient();
    const apiKey = process.env.GEMINI_API_KEY?.trim();

    if (ai && apiKey && apiKey !== 'MY_GEMINI_API_KEY') {
      try {
        const sdkVoicesApi = (ai as unknown as {
          voices?: {
            list?: (params?: Record<string, unknown>) => Promise<{
              voices?: RawCatalogVoice[];
              next_page_token?: string;
            }>;
          };
        }).voices;
        if (sdkVoicesApi?.list) {
          const collected: RawCatalogVoice[] = [];
          let pageToken: string | undefined;
          for (let page = 0; page < 4; page++) {
            const listRes = await withTimeout(
              () =>
                sdkVoicesApi.list!({
                  language_code: ['en-GB', 'en-AU', 'en-US'],
                  page_size: 1000,
                  ...(pageToken ? { page_token: pageToken } : {}),
                }),
              6_000,
              'Gemini Voices list',
            );
            if (Array.isArray(listRes?.voices)) {
              collected.push(...listRes.voices);
            }
            pageToken = listRes?.next_page_token;
            if (!pageToken) break;
          }
          if (collected.length > 0) {
            const selected = selectFiveDistinctVoices(collected);
            if (selected.source === 'gemini-voices-api') {
              cachedVoicesCatalog = selected;
              cachedFallbackUntil = 0;
              return cachedVoicesCatalog;
            }
          }
        }
      } catch (sdkErr) {
        console.warn('SDK ai.voices.list() unavailable, trying REST /v1beta/voices:', extractErrorDetails(sdkErr));
      }

      try {
        const restRes = await withTimeout(
          (signal) =>
            fetch(
              'https://generativelanguage.googleapis.com/v1beta/voices?pageSize=1000&languageCode=en-GB&languageCode=en-AU&languageCode=en-US',
              { headers: { 'x-goog-api-key': apiKey }, signal },
            ),
          6_000,
          'Gemini REST Voices list',
        );
        if (restRes.ok) {
          const json = (await restRes.json()) as { voices?: RawCatalogVoice[] };
          if (Array.isArray(json?.voices) && json.voices.length > 0) {
            const selected = selectFiveDistinctVoices(json.voices);
            if (selected.source === 'gemini-voices-api') {
              cachedVoicesCatalog = selected;
              cachedFallbackUntil = 0;
              return cachedVoicesCatalog;
            }
          }
        }
      } catch (restErr) {
        console.warn('REST /v1beta/voices unavailable, using 5 prebuilt fallback voices:', extractErrorDetails(restErr));
      }
    }

    cachedVoicesCatalog = { source: 'prebuilt-fallback', voices: FALLBACK_VOICES };
    cachedFallbackUntil = Date.now() + 60_000;
    return cachedVoicesCatalog;
  })();

  try {
    return await voicesCatalogPromise;
  } finally {
    voicesCatalogPromise = null;
  }
}

const ttsCache = new Map<string, CachedTtsClip>();
const ttsModelCooldownUntil = new Map<string, number>();

let cachedAiInstance: { apiKey: string; client: GoogleGenAI } | null = null;
let cachedTtsAiInstance: { apiKey: string; client: GoogleGenAI } | null = null;

function getGeminiClient(): { client: GoogleGenAI | null; error?: string } {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return {
      client: null,
      error: 'process.env.GEMINI_API_KEY is missing or still set to the placeholder value.',
    };
  }
  try {
    if (!cachedAiInstance || cachedAiInstance.apiKey !== apiKey) {
      cachedAiInstance = {
        apiKey,
        client: new GoogleGenAI({
          apiKey,
          httpOptions: {
            headers: {
              'User-Agent': 'aistudio-build',
            },
          },
        }),
      };
    }
    return { client: cachedAiInstance.client };
  } catch (err) {
    return {
      client: null,
      error: extractErrorDetails(err),
    };
  }
}

function getGeminiTtsClient(): { client: GoogleGenAI | null; error?: string } {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return {
      client: null,
      error: 'process.env.GEMINI_API_KEY is missing or still set to the placeholder value.',
    };
  }
  try {
    if (!cachedTtsAiInstance || cachedTtsAiInstance.apiKey !== apiKey) {
      cachedTtsAiInstance = {
        apiKey,
        client: new GoogleGenAI({
          apiKey,
          apiVersion: 'v1beta',
          httpOptions: {
            headers: {
              'User-Agent': 'aistudio-build',
            },
          },
        }),
      };
    }
    return { client: cachedTtsAiInstance.client };
  } catch (err) {
    return {
      client: null,
      error: extractErrorDetails(err),
    };
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getErrorStatus(err: unknown): number | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const record = err as Record<string, unknown>;
  if (typeof record.status === 'number') return record.status;
  if (typeof record.code === 'number') return record.code;
  if (record.error && typeof record.error === 'object') {
    const inner = record.error as Record<string, unknown>;
    if (typeof inner.code === 'number') return inner.code;
    if (typeof inner.status === 'number') return inner.status;
  }
  return undefined;
}

function isRateLimitError(err: unknown): boolean {
  const status = getErrorStatus(err);
  if (status === 429) return true;
  const message = err instanceof Error ? err.message : String(err);
  return (
    message.includes('429') ||
    message.includes('RESOURCE_EXHAUSTED') ||
    message.toLowerCase().includes('rate limit')
  );
}

function extractErrorDetails(err: unknown): string {
  let raw = '';
  if (err instanceof Error) {
    raw = err.message || err.name;
  } else if (err && typeof err === 'object') {
    try {
      raw = JSON.stringify(err);
    } catch {
      raw = String(err);
    }
  } else {
    raw = String(err);
  }
  return raw.replace(/AIza[0-9A-Za-z_-]{10,}/g, '[redacted]');
}

function parseModelJsonObject(rawText: string): Record<string, unknown> | null {
  const cleaned = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const candidates: string[] = [cleaned];
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    const sliced = cleaned.slice(firstBrace, lastBrace + 1);
    if (sliced !== cleaned) candidates.push(sliced);
  }
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // Try next extraction candidate
    }
  }
  return null;
}

async function generateWithRetry<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (err) {
    if (isRateLimitError(err)) {
      console.warn('Gemini 429 rate-limit encountered. Retrying once in 2000ms.');
      await sleep(2000);
      return await operation();
    }
    throw err;
  }
}

async function withTimeout<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  ms: number,
  label: string,
): Promise<T> {
  const controller = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      operation(controller.signal),
      new Promise<T>((_resolve, reject) => {
        timer = setTimeout(() => {
          const timeoutErr = new Error(`${label} timed out after ${Math.round(ms / 1000)} seconds.`);
          controller.abort(timeoutErr);
          reject(timeoutErr);
        }, ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function clampScore(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

function clampStars(value: unknown, fallback: number, min = 0.5): number {
  const num = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  const clamped = Math.min(5, Math.max(min, num));
  return Math.round(clamped * 2) / 2;
}

function normalizeWordToken(raw: string): string {
  return raw.trim().replace(/^[^A-Za-z0-9'’‘]+|[^A-Za-z0-9'’‘]+$/g, '');
}

const SUPPORTED_AUDIO_MIME_TYPES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/wav',
  'audio/ogg',
  'audio/mpeg',
  'audio/aac',
  'audio/flac',
]);

function normalizeAudioMimeType(rawMimeType: string): string {
  const base = rawMimeType.split(';')[0].trim().toLowerCase();
  if (base === 'audio/wave' || base === 'audio/x-wav') return 'audio/wav';
  if (base === 'audio/mp3') return 'audio/mpeg';
  if (base === 'audio/x-m4a' || base === 'audio/m4a') return 'audio/mp4';
  if (SUPPORTED_AUDIO_MIME_TYPES.has(base)) return base;
  return 'audio/webm';
}

interface LevelGradingProfile {
  rubricBadgeLabel: string;
  bandLabel: string;
  readAloudExpectation: string;
  edPhoneticRule: string;
  qaExpectation: string;
  qaIncompleteRule: string;
  structureAuditRule: string;
  presentationTaskName: string;
  presentationExpectation: string;
  defaultTargetTime: string;
  minFollowUps: number;
  maxFollowUps: number;
  followUpStyleRule: string;
  followUpHintDefault: string;
}

type PrimaryLevelKey = 'P1' | 'P2' | 'P3' | 'P4' | 'P5' | 'P6';

export const LEVEL_RUBRICS: Record<PrimaryLevelKey, LevelGradingProfile> = {
  P1: {
    rubricBadgeLabel: 'P1 Encouragement Mode',
    bandLabel: 'Primary 1 (age 6-7, KS1 beginner)',
    readAloudExpectation:
      'P1 KS1 ENCOURAGEMENT MODE: Be extra warm, cheerful, and encouraging. Focus on clear basic words, short vowels, and plural -s endings. Do NOT overly penalize gentle Hong Kong accent features, subtle stress, or minor tense slips; keep tips tiny and joyful for a 6-7 year old.',
    edPhoneticRule:
      'P1 CALIBRATION: Scan basic words and plural -s gently. Only flag obvious skipped words or completely unclear core words; forgive subtle consonant clusters or gentle beginner rhythm.',
    qaExpectation:
      'P1 KS1 FOUNDATION Q&A: Very warm & encouraging! Accept simple 1-sentence answers (e.g., "It is brown." or "Yes, I like apples.") generously. No bare "Yes/No" alone, and do NOT penalize minor tense or article slips when meaning is clear.',
    qaIncompleteRule:
      '- If the student says ONLY a single bare word ("Yes", "No", "Blue", "Cat") without a simple phrase/sentence, gently guide them to say 1 short full sentence (score elaborationScore <= 4, grammarScore <= 5, overallScore <= 4.5, and give a cheerful 1-sentence model in "tip").',
    structureAuditRule:
      'P1 STRUCTURE CHECK: Keep grammar feedback super gentle. Only add a "sentenceStructureIssues" entry if the student gave a bare Yes/No fragment or dropped a key verb ("I happy" -> "I am happy"); forgive tiny beginner slips.',
    presentationTaskName: 'P1 Show-and-Tell Picture Talk',
    presentationExpectation:
      'P1 SHOW-AND-TELL GRADING: Be super warm and encouraging! Expect 30-45 seconds of simple clear sentences describing the picture (e.g., "I can see...", colours, feelings) plus a friendly greeting and closing. Forgive small tense/article slips.',
    defaultTargetTime: '0:30–0:45',
    minFollowUps: 2,
    maxFollowUps: 2,
    followUpStyleRule:
      'Generate EXACTLY 2 very gentle, easy 1-sentence follow-up questions in simple P1 English (e.g., "What colour is...?", "Do you like...?") reacting warmly to what the student said in their Show-and-Tell.',
    followUpHintDefault: 'Answer in 1–2 short, clear sentences!',
  },
  P2: {
    rubricBadgeLabel: 'P2 Storyteller Encouragement',
    bandLabel: 'Primary 2 (age 7-8, KS1 early storyteller)',
    readAloudExpectation:
      'P2 KS1 ENCOURAGEMENT MODE: Be very warm and encouraging. Focus on clear basic words, plural -s/-es endings, simple pauses at full stops, and cheerful expression. Do NOT overly penalize minor tense slips or gentle accent features.',
    edPhoneticRule:
      'P2 CALIBRATION: Check plural -s and clear core words gently; notice obvious dropped -ed/-s only when clearly missing, without harsh deductions on subtle rhythm.',
    qaExpectation:
      'P2 EARLY STORYTELLER Q&A: Very warm & encouraging! Expect simple full sentences (1-2 short linked sentences; no bare "Yes/No"). Forgive minor tense slips when the story or personal idea is clear.',
    qaIncompleteRule:
      '- If the student gives ONLY a bare "Yes", "No", or a 1-3 word fragment with no sentence or detail, gently flag it as incomplete (elaborationScore <= 3, grammarScore <= 5, overallScore <= 4.5) and invite them to say 1-2 simple full sentences.',
    structureAuditRule:
      'P2 STRUCTURE CHECK: Gentle focus on speaking in simple complete sentences ("There is/are...", basic "am/is/are") and avoiding bare Yes/No fragments; do not nitpick advanced tenses.',
    presentationTaskName: 'P2 4-Panel Picture Story Talk',
    presentationExpectation:
      'P2 4-PANEL STORY GRADING: Be very encouraging! Expect 45-60 seconds telling the 4-panel picture story in order ("First...", "Next...", "Then...", "Finally...") in simple full sentences, plus greeting and closing.',
    defaultTargetTime: '0:45–1:00',
    minFollowUps: 2,
    maxFollowUps: 2,
    followUpStyleRule:
      'Generate EXACTLY 2 friendly, connected 1-sentence follow-up questions reacting directly to what the student said about the 4-panel story.',
    followUpHintDefault: 'Answer in 1–2 clear sentences and add a simple detail.',
  },
  P3: {
    rubricBadgeLabel: 'P3 Lower KS2 TSA Standard',
    bandLabel: 'Primary 3 (age 8-9, Lower KS2 TSA)',
    readAloudExpectation:
      'P3 LOWER KS2 MODERATE STRICTNESS: Enforce clear punctuation pauses (commas & full stops), -ed and -ing endings, "th" clarity (avoiding f/d swaps), and rising pitch on questions (?).',
    edPhoneticRule:
      'P3 CALIBRATION: Actively scan every -ed, -ing, and plural -s token (catching dropped -ed or extra "-id" syllables), "th" clarity, dropped final -t/-d/-k/-l, and rising question intonation.',
    qaExpectation:
      'P3 LOWER KS2 Q&A: Moderate strictness. Expect clear complete sentences, accurate basic tenses, and at least 1 supporting reason ("because...") or example.',
    qaIncompleteRule:
      '- If the student gives ONLY a bare "Yes", "No", "Yes, I do", "No, I don\'t", or a short answer WITHOUT at least 1 reason ("because..."), flag it as INCOMPLETE: score elaborationScore <= 3, grammarScore <= 5, overallScore <= 4.5, and tell them to add a reason.',
    structureAuditRule:
      'P3 STRUCTURE CHECK: Flag HK ESL errors such as "There have..." vs "There are...", missing "am/is/are", missing articles (a/an/the), tense slips, or overused "and then" without clear reasons.',
    presentationTaskName: 'Official P3 TSA 1-Minute Presentation',
    presentationExpectation:
      'P3 TSA PRESENTATION GRADING: Moderate strictness on Greeting/Body/Closing structure, covering guiding points, -ed/-ing/plural clarity, punctuation pauses, and adding at least 1 reason ("because...").',
    defaultTargetTime: '0:45–1:00',
    minFollowUps: 2,
    maxFollowUps: 3,
    followUpStyleRule:
      'Write 2–3 personalized Teacher-Student Interaction questions reacting directly to what the student said.',
    followUpHintDefault: 'Answer in 2–3 complete sentences and give at least one reason using "because".',
  },
  P4: {
    rubricBadgeLabel: 'P4 Lower KS2 TSA Standard',
    bandLabel: 'Primary 4 (age 9-10, Lower KS2 TSA)',
    readAloudExpectation:
      'P4 LOWER KS2 MODERATE STRICTNESS: Enforce steady punctuation pauses, crisp -ed / -ing / -s endings, clear "th" and l/r/v/w contrasts, and natural rising question intonation (?).',
    edPhoneticRule:
      'P4 CALIBRATION: Audit every -ed, -ing, and -s token (both dropped endings and extra "-id" syllables like walk-id), "th"→f/d, dropped final -t/-d/-k/-l, vowel length (ship/sheep), and question pitch.',
    qaExpectation:
      'P4 LOWER KS2 Q&A: Moderate strictness. Expect 2–3 complete sentences with consistent tenses and at least 1 clear reason ("because...") or personal example.',
    qaIncompleteRule:
      '- If the student gives ONLY a bare "Yes", "No", "Yes, I do", "No, I don\'t", or lacks at least 1 reason/example, flag it as INCOMPLETE: score elaborationScore <= 3, grammarScore <= 5, overallScore <= 4.5, and prompt them to elaborate with "because...".',
    structureAuditRule:
      'P4 STRUCTURE CHECK: Flag "There have..." vs "There are...", missing "am/is/are", missing articles, past/present tense slips, Chinglish word order, bare fragments, or repetitive "and then".',
    presentationTaskName: 'Official P4 TSA 1.5-Minute Presentation',
    presentationExpectation:
      'P4 TSA PRESENTATION GRADING: Moderate strictness on Greeting/Body/Closing structure, -ed/-ing clarity, expressive intonation, linking words, and giving clear reasons.',
    defaultTargetTime: '1:00–1:30',
    minFollowUps: 2,
    maxFollowUps: 3,
    followUpStyleRule:
      'Write 2–3 personalized Teacher-Student Interaction questions reacting directly to what the student said.',
    followUpHintDefault: 'Answer in 2–3 complete sentences with a clear reason ("because...") and detail.',
  },
  P5: {
    rubricBadgeLabel: 'P5 Upper KS2 TSA Standard',
    bandLabel: 'Primary 5 (age 10-11, Upper KS2 TSA)',
    readAloudExpectation:
      'P5 UPPER KS2 HIGH PRECISION: Strictly audit final -ed, -s, and consonant clusters, natural stress-timed rhythm (flagging monotone syllable-by-syllable reading), expressive dialogue vs. narration tone, and clean punctuation pauses.',
    edPhoneticRule:
      'P5 HIGH-PRECISION SCAN: Strictly audit EVERY -ed and -s token (dropped endings AND extra "-id" syllables), consonant clusters, dropped final -t/-d/-k/-l, th→f/d, l/r & v/w swaps, vowel merges (ship/sheep), AND syllable-timed monotone rhythm.',
    qaExpectation:
      'P5 UPPER KS2 Q&A: High precision. Expect fluent, multi-sentence elaboration with consistent tenses, natural linking words ("First", "Besides", "Therefore"), and clear reasons/examples.',
    qaIncompleteRule:
      '- If the student gives ONLY a bare "Yes", "No", or a brief 1-sentence answer without multi-sentence elaboration or linking words, score elaborationScore <= 3, grammarScore <= 5, overallScore <= 4.5, and instruct them to expand with reasons and connectors.',
    structureAuditRule:
      'P5 STRICT STRUCTURE CHECK: Audit tense consistency, linking words, "There have..." vs "There are...", missing "am/is/are", missing articles, Chinglish word order, and overused "and then".',
    presentationTaskName: 'Official P5 TSA 1.5–2 Minute Presentation',
    presentationExpectation:
      'P5 TSA HIGH-PRECISION GRADING: Strictly assess Greeting/Body/Closing organization, tense consistency, varied linking words, crisp -ed/-s/clusters, natural stress-timed rhythm, and developed examples.',
    defaultTargetTime: '1:30–2:00',
    minFollowUps: 2,
    maxFollowUps: 3,
    followUpStyleRule:
      'Write 2–3 thoughtful TSA follow-up questions reacting directly to specific details or ideas the student shared.',
    followUpHintDefault: 'Answer in 2–3 well-structured sentences with linking words, a clear reason, and an example.',
  },
  P6: {
    rubricBadgeLabel: 'P6 TSA & S1 Interview Standard',
    bandLabel: 'Primary 6 (age 11-12, Upper KS2 TSA & S1 Secondary Interview)',
    readAloudExpectation:
      'P6 TSA & S1 INTERVIEW HIGH PRECISION: Strictly audit final -ed, -s, and consonant clusters, natural stress-timed English rhythm (flagging monotone syllable-by-syllable reading), expressive character/narrative intonation, and crisp pausing.',
    edPhoneticRule:
      'P6 HIGH-PRECISION SCAN: Strictly audit EVERY -ed and -s token (dropped endings AND extra "-id" syllables), tricky consonant clusters, dropped final -t/-d/-k/-l, th→f/d, l/r & v/w swaps, vowel length (ship/sheep), AND syllable-timed monotone rhythm or flat question pitch.',
    qaExpectation:
      'P6 TSA & S1 INTERVIEW Q&A: High precision. Expect mature 2–4 sentence elaboration with accurate tense consistency, sophisticated linking words ("In my opinion", "Furthermore", "As a result"), and thoughtful real-life examples.',
    qaIncompleteRule:
      '- If the student gives ONLY a bare "Yes", "No", or a brief 1-sentence fragment without multi-sentence elaboration, score elaborationScore <= 3, grammarScore <= 5, overallScore <= 4.5, and remind them that P6/S1 interviews expect multi-sentence reasoning and examples.',
    structureAuditRule:
      'P6 STRICT STRUCTURE CHECK: Rigorously catch tense inconsistency, weak/missing linking words, "There have..." vs "There are...", missing "am/is/are" or articles, Chinglish word order, and repetitive "and then".',
    presentationTaskName: 'Official P6 TSA & S1 Interview Presentation (2 Minutes)',
    presentationExpectation:
      'P6 TSA & S1 INTERVIEW HIGH PRECISION: Strictly assess polished Greeting/Signposted Body/Thoughtful Closing, tense consistency, strong linking words, crisp consonant clusters/-ed/-s, natural stress-timed fluency, and expressive intonation.',
    defaultTargetTime: '1:30–2:00',
    minFollowUps: 3,
    maxFollowUps: 3,
    followUpStyleRule:
      'Generate EXACTLY 3 S1-interview-style critical-thinking follow-up questions reacting directly to what the student said in their presentation (asking "why", trade-offs, empathy/perspective, real-world impact, or how they would handle challenges).',
    followUpHintDefault:
      'Give a thoughtful 2–4 sentence S1-interview answer with linking words, a clear reason, and a real-life example.',
  },
};

function getLevelGradingProfile(level: string): LevelGradingProfile {
  if (level in LEVEL_RUBRICS) {
    return LEVEL_RUBRICS[level as PrimaryLevelKey];
  }
  return LEVEL_RUBRICS.P3;
}

function sanitizeSentenceStructureIssues(raw: unknown): Array<{ heard: string; better: string; rule: string }> {
  if (!Array.isArray(raw)) return [];
  const clean: Array<{ heard: string; better: string; rule: string }> = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const heard = typeof rec.heard === 'string' ? rec.heard.trim() : '';
    const better = typeof rec.better === 'string' ? rec.better.trim() : '';
    if (!heard || !better) continue;
    clean.push({
      heard,
      better,
      rule:
        typeof rec.rule === 'string' && rec.rule.trim()
          ? rec.rule.trim()
          : 'Use a complete, natural English sentence structure.',
    });
    if (clean.length >= 6) break;
  }
  return clean;
}

function sanitizeSpokenSuperWins(raw: unknown): Array<{ label: string; detail: string }> {
  if (!Array.isArray(raw)) return [];
  const clean: Array<{ label: string; detail: string }> = [];
  for (const item of raw) {
    if (typeof item === 'string' && item.trim()) {
      clean.push({ label: 'Super Win', detail: item.trim() });
    } else if (item && typeof item === 'object' && !Array.isArray(item)) {
      const rec = item as Record<string, unknown>;
      const detail = typeof rec.detail === 'string' ? rec.detail.trim() : '';
      if (!detail) continue;
      clean.push({
        label:
          typeof rec.label === 'string' && rec.label.trim()
            ? rec.label.trim()
            : 'Clear Speaking Win',
        detail,
      });
    }
    if (clean.length >= 3) break;
  }
  return clean;
}

function getConfiguredClassAccessCode(): string {
  return process.env.CLASS_ACCESS_CODE?.trim() ?? '';
}

function isValidClassAccessCode(providedRaw: unknown): boolean {
  const expected = getConfiguredClassAccessCode();
  const provided = typeof providedRaw === 'string' ? providedRaw.trim() : '';
  if (!expected || !provided) return false;
  const providedDigest = crypto.createHash('sha256').update(provided).digest();
  const expectedDigest = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(providedDigest, expectedDigest);
}

function requireClassAccessCode(req: Request, res: Response, next: NextFunction) {
  if (!getConfiguredClassAccessCode()) {
    return res.status(503).json({
      error: 'Class access code is not configured on the server. Please set CLASS_ACCESS_CODE in Secrets.',
    });
  }
  const provided = req.header('x-access-code');
  if (!isValidClassAccessCode(provided)) {
    return res.status(401).json({
      error: 'Invalid class access code',
    });
  }
  return next();
}

async function createServer() {
  const app = express();

  app.use((_req, res, next) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    next();
  });

  app.get('/robots.txt', (_req, res) => {
    res.type('text/plain; charset=utf-8');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.send('User-agent: *\nDisallow: /\n');
  });

  app.use(
    [
      '/api/voices',
      '/api/tts',
      '/api/evaluate',
      '/api/evaluate-qa',
      '/api/evaluate-presentation',
      '/api/dictation/extract',
      '/api/dictation/grade',
      '/api/read-aloud/proofread',
      '/api/test-ai',
    ],
    requireClassAccessCode,
  );

  app.use(express.json({ limit: '35mb' }));

  app.get('/api/health', (_req, res) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    const hasApiKey = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
    const hasAccessCode = Boolean(getConfiguredClassAccessCode());
    res.json({
      ok: true,
      hasApiKey,
      hasAccessCode,
      model: MODEL_ID,
    });
  });

  app.get('/api/test-ai', async (_req, res) => {
    try {
      const { client: ai, error: clientError } = getGeminiClient();
      if (!ai) {
        return res.status(500).json({
          ok: false,
          error: clientError || 'GEMINI_API_KEY is not configured on the server.',
        });
      }

      const callTestModel = async (model: string, timeoutMs: number) => {
        const response = await withTimeout(
          (signal) =>
            ai.models.generateContent({
              model,
              contents: 'Say OK',
              config: {
                abortSignal: signal,
                thinkingConfig: {
                  thinkingLevel: ThinkingLevel.LOW,
                },
              },
            }),
          timeoutMs,
          `Test AI (${model})`,
        );
        return (response.text ?? '').trim();
      };

      try {
        const reply = await callTestModel(MODEL_ID, 8_000);
        return res.json({ ok: true, model: MODEL_ID, reply: reply || 'OK' });
      } catch (primaryErr) {
        const status = getErrorStatus(primaryErr);
        const msg = extractErrorDetails(primaryErr).toLowerCase();
        const shouldFallback =
          status === 503 ||
          status === 404 ||
          msg.includes('503') ||
          msg.includes('unavailable') ||
          msg.includes('timed out');
        if (shouldFallback) {
          const fallbackReply = await callTestModel(FALLBACK_TEXT_MODEL_ID, 8_000);
          return res.json({
            ok: true,
            model: FALLBACK_TEXT_MODEL_ID,
            reply: fallbackReply || 'OK',
          });
        }
        throw primaryErr;
      }
    } catch (err) {
      console.error('Test AI error:', err);
      return res.status(500).json({
        ok: false,
        error: extractErrorDetails(err),
      });
    }
  });

  app.post('/api/evaluate', async (req, res) => {
    try {
      const contentLength = req.headers['content-length'] ?? 'unknown';
      const body = req.body as Record<string, unknown> | undefined;
      const rawAudioInput = typeof body?.audioBase64 === 'string' ? body.audioBase64 : '';
      console.log(
        `POST /api/evaluate payload: content-length=${contentLength}, audioBase64Length=${rawAudioInput.length}`,
      );

      const { client: ai, error: clientError } = getGeminiClient();
      if (!ai) {
        return res.status(500).json({
          error: 'The Gemini API key is not configured on the server yet.',
          details: clientError || 'process.env.GEMINI_API_KEY is missing or still set to the placeholder value.',
        });
      }

      if (!body || typeof body !== 'object') {
        return res.status(400).json({
          error: 'Invalid request payload.',
          details: 'Request body must be a JSON object.',
        });
      }

      const trimmedAudio = rawAudioInput.trim();
      const audioBase64 = (trimmedAudio.includes(',') ? trimmedAudio.split(',')[1] : trimmedAudio).trim();
      const rawMimeType = typeof body.mimeType === 'string' ? body.mimeType.trim() : 'audio/webm';
      const targetText = typeof body.targetText === 'string' ? body.targetText.trim() : '';
      const level = typeof body.level === 'string' ? body.level.trim() : 'P3';
      const passageTitle = typeof body.passageTitle === 'string' ? body.passageTitle.trim() : 'Reading Passage';

      if (!audioBase64 || audioBase64.length < 64) {
        return res.status(400).json({
          error: 'No audio recording was received. Please record your voice first.',
          details: `audioBase64 was empty or too short (${audioBase64.length} chars).`,
        });
      }
      if (audioBase64.length > 32_000_000) {
        return res.status(400).json({
          error: 'Audio recording is too large.',
          details: `audioBase64 length ${audioBase64.length} exceeds 25MB limit.`,
        });
      }
      if (!targetText || targetText.length > 1500) {
        return res.status(400).json({
          error: 'Target passage text is missing or invalid.',
          details: 'targetText is empty or exceeds 1500 characters.',
        });
      }
      if (!ALLOWED_LEVELS.has(level)) {
        return res.status(400).json({
          error: 'Invalid primary level selected.',
          details: `Unsupported level "${level}". Expected P1, P2, P3, P4, P5, or P6.`,
        });
      }

      const mimeType = normalizeAudioMimeType(rawMimeType);

      const indexedTokens = targetText.split(/\s+/).filter((t) => t.length > 0);
      const numberedPassage = indexedTokens.map((tok, idx) => `[${idx}] ${tok}`).join(' ');
      const targetWordTokens = indexedTokens
        .map((w) => normalizeWordToken(w))
        .filter((w) => w.length > 0);
      const totalTargetWords = Math.max(1, targetWordTokens.length);
      const targetWordSet = new Set(targetWordTokens.map((w) => w.toLowerCase()));

      const levelProfile = getLevelGradingProfile(level);

      const prompt = [
        `Grade this Hong Kong ${levelProfile.bandLabel} student's Read Aloud recording for "${passageTitle}" (${levelProfile.rubricBadgeLabel}).`,
        levelProfile.readAloudExpectation,
        levelProfile.edPhoneticRule,
        '',
        `Indexed target passage (${indexedTokens.length} tokens total, indices 0 to ${indexedTokens.length - 1}):`,
        numberedPassage,
        '',
        'MANDATORY WORD-BY-WORD HK ESL PHONETIC & PROSODY AUDIT:',
        '1. Listen to the raw audio from start to finish WITHOUT auto-correcting unclear, slurred, dropped, or substituted sounds.',
        `2. DEDICATED -ED & FINAL-CONSONANT SCAN across tokens [0] through [${indexedTokens.length - 1}]:`,
        '   - Check EVERY past-tense "-ed" and plural/3rd-person "-s" token in the numbered list. Flag BOTH dropped endings (e.g., "walked" sounding like "walk") AND extra "-ed" syllables (e.g., "walked" sounding like "walk-id" or "played" like "play-id")!',
        '   - Also audit dropped final -t/-d/-k/-l, "th" pronounced as /f/ or /d/, l/r or v/w swaps, short/long vowel merges (e.g. ship/sheep), and syllable-timed monotone reading vs. natural stress-timed rhythm (calibrated by level).',
        '3. Flag EVERY issue you hear in "wordIssues":',
        '   - "pronunciation": mispronounced vowel/consonant, dropped ending (-ed, -s, -t, -d, -k, -l), extra "-ed" syllable, th→f/d, l/r/v/w swap, or unclear syllable.',
        '   - "punctuation": rushed or skipped pause at a comma (,), full stop (.), question mark (?), or exclamation mark (!). Attach to the token index that carries that punctuation mark.',
        '   - "intonation": syllable-timed monotone rhythm, flat question pitch (failing to rise on ?), missing energy on (!), or unnatural word stress.',
        '   - "skipped": token left out, omitted, or not reached in the recording.',
        '4. Also find 2–3 concrete "superWins" in the actual audio—specific tokens where the student nailed a crisp -ed/-s ending, clear "th", natural pause, or lively pitch/stress (choose tokens that do NOT have a wordIssue).',
        `5. STRICT COMPLETENESS CHECK: Calculate "completionPercent" (integer 0-100) = percentage of the ${totalTargetWords} words actually spoken aloud. If completionPercent < 90%, proportionally cap overallScore and ALL THREE skill scores (e.g., ~20% read -> max 2 or 3 out of 10).`,
        '6. "overallFeedback": MUST explicitly name the specific flagged words and punctuation marks so the summary matches "wordIssues".',
        '',
        'Return ONLY valid JSON with these exact keys:',
        '{',
        '  "completionPercent": integer 0-100,',
        '  "overallScore": number 0-10 (one decimal max, proportionally capped if completionPercent < 90),',
        '  "overallFeedback": "2 concise sentences naming the flagged words and punctuation marks clearly plus 1 encouraging closing remark",',
        '  "pronunciationScore": integer 0-10,',
        '  "pronunciationFeedback": "one short kid-friendly sentence",',
        '  "intonationScore": integer 0-10,',
        '  "intonationFeedback": "one short kid-friendly sentence noting pitch/rhythm",',
        '  "punctuationScore": integer 0-10,',
        '  "punctuationFeedback": "one short kid-friendly sentence",',
        '  "overallStars": number 0.5-5.0 in 0.5 steps,',
        '  "summaryPraise": "one warm cheerful summary sentence (mention clearly if part of the passage was skipped)",',
        '  "wordIssues": [',
        '    {',
        `      "wordIndex": integer 0-${Math.max(0, indexedTokens.length - 1)},`,
        '      "word": "exact token text from numbered list",',
        '      "category": "pronunciation" | "punctuation" | "intonation" | "skipped",',
        '      "whatWasHeard": "concrete description of what the audio sounded like",',
        '      "howToFix": "1 simple tip for a Hong Kong primary student"',
        '    }',
        '  ],',
        '  "superWins": [',
        '    {',
        `      "wordIndex": integer 0-${Math.max(0, indexedTokens.length - 1)},`,
        '      "word": "exact token text from numbered list",',
        '      "skill": "Crisp -ed Ending | Clear Final -s | Clear th Sound | Natural Pause | Expressive Pitch | Smooth Rhythm",',
        '      "praise": "1 short concrete compliment on what sounded great on this word"',
        '    }',
        '  ],',
        '  "wordsToPractice": [{ "word": "exact single word attempted but mispronounced", "reason": "short pronunciation tip" }],',
        '  "skippedWords": ["exact single word from passage that was skipped or unread"],',
        '  "rushedPunctuation": [{ "mark": "Comma|Full stop|Question mark|Exclamation mark", "context": "short phrase from passage", "tip": "short pacing tip" }],',
        '  "encouragingTips": ["short tip 1", "short tip 2"]',
        '}',
      ].join('\n');

      const systemInstructionText = `Act as a Hong Kong primary English phonetic examiner grading a ${levelProfile.bandLabel} student under ${levelProfile.rubricBadgeLabel}. Do NOT mentally auto-correct unclear speech. Audit EVERY -ed, -s, consonant ending, vowel, punctuation pause, and rhythm sequentially against the raw audio while calibrating scores and tone strictly to ${level}: ${levelProfile.readAloudExpectation}`;

      const callEvaluateModel = async (
        model: string,
        timeoutMs: number,
        thinkingLevel: ThinkingLevel = ThinkingLevel.MEDIUM,
      ) => {
        const response = await withTimeout(
          (signal) =>
            ai.models.generateContent({
              model,
              contents: {
                parts: [
                  {
                    inlineData: {
                      mimeType,
                      data: audioBase64,
                    },
                  },
                  { text: prompt },
                ],
              },
              config: {
                abortSignal: signal,
                systemInstruction: systemInstructionText,
                thinkingConfig: {
                  thinkingLevel,
                },
                responseMimeType: 'application/json',
              },
            }),
          timeoutMs,
          `Gemini audio grading (${model})`,
        );
        return (response.text ?? '').trim();
      };

      let responseText = '';
      let modelUsed = '';
      let lastModelErr: unknown = null;

      for (let i = 0; i < EVALUATE_MODEL_CHAIN.length; i++) {
        const candidateModel = EVALUATE_MODEL_CHAIN[i];
        try {
          try {
            responseText = await callEvaluateModel(candidateModel, 22_000, ThinkingLevel.MEDIUM);
          } catch (thinkingErr) {
            const errStatus = getErrorStatus(thinkingErr);
            const errMsg = extractErrorDetails(thinkingErr).toLowerCase();
            if (errStatus === 400 && errMsg.includes('thinking')) {
              responseText = await callEvaluateModel(candidateModel, 20_000, ThinkingLevel.LOW);
            } else {
              throw thinkingErr;
            }
          }
          modelUsed = candidateModel;
          break;
        } catch (modelErr) {
          lastModelErr = modelErr;
          const status = getErrorStatus(modelErr);
          const msg = extractErrorDetails(modelErr).toLowerCase();
          const shouldSwitch =
            status === 503 ||
            status === 429 ||
            status === 500 ||
            status === 404 ||
            msg.includes('503') ||
            msg.includes('429') ||
            msg.includes('500') ||
            msg.includes('unavailable') ||
            msg.includes('resource_exhausted') ||
            msg.includes('rate limit') ||
            msg.includes('timed out');

          const hasNext = i < EVALUATE_MODEL_CHAIN.length - 1;
          if (!shouldSwitch || !hasNext) {
            throw modelErr;
          }

          console.warn(
            `Model ${candidateModel} failed (status=${status ?? 'unknown'}, msg=${msg}). Waiting 1s before switching to ${EVALUATE_MODEL_CHAIN[i + 1]}...`,
          );
          await sleep(1000);
        }
      }

      if (!responseText) {
        if (lastModelErr) throw lastModelErr;
        return res.status(502).json({
          error: 'The grading service returned an empty response. Please try again.',
          details: 'Model returned empty response.text.',
        });
      }

      const parsed = parseModelJsonObject(responseText);
      if (!parsed) {
        return res.status(502).json({
          error: 'The grading service returned invalid JSON.',
          details: 'Model JSON output could not be parsed as an object.',
        });
      }

      type ValidCategory = 'pronunciation' | 'punctuation' | 'intonation' | 'skipped';
      const VALID_CATEGORIES = new Set<ValidCategory>([
        'pronunciation',
        'punctuation',
        'intonation',
        'skipped',
      ]);

      const normalizedTokenCores = indexedTokens.map((t) => normalizeWordToken(t).toLowerCase());
      const findBestTokenIndex = (rawIndex: unknown, rawWord: string): number | null => {
        const cleanTarget = normalizeWordToken(rawWord).toLowerCase();
        if (typeof rawIndex === 'number' && Number.isFinite(rawIndex)) {
          const idx = Math.round(rawIndex);
          if (idx >= 0 && idx < indexedTokens.length) {
            if (!cleanTarget || normalizedTokenCores[idx] === cleanTarget) {
              return idx;
            }
            // Check small +/-2 window in case model shifted by 1 token
            for (let offset = -2; offset <= 2; offset++) {
              const probe = idx + offset;
              if (probe >= 0 && probe < indexedTokens.length && normalizedTokenCores[probe] === cleanTarget) {
                return probe;
              }
            }
            return idx;
          }
        }
        if (cleanTarget) {
          const found = normalizedTokenCores.findIndex((core) => core === cleanTarget);
          if (found !== -1) return found;
        }
        return null;
      };

      const wordIssuesSeen = new Set<string>();
      const wordIssues: Array<{
        wordIndex: number;
        word: string;
        category: ValidCategory;
        whatWasHeard: string;
        howToFix: string;
      }> = [];

      if (Array.isArray(parsed.wordIssues)) {
        for (const item of parsed.wordIssues) {
          if (!item || typeof item !== 'object') continue;
          const rec = item as Record<string, unknown>;
          const rawCategory =
            typeof rec.category === 'string' ? rec.category.trim().toLowerCase() : '';
          if (!VALID_CATEGORIES.has(rawCategory as ValidCategory)) continue;
          const category = rawCategory as ValidCategory;

          const rawWord = typeof rec.word === 'string' ? rec.word.trim() : '';
          const resolvedIdx = findBestTokenIndex(rec.wordIndex, rawWord);
          if (resolvedIdx === null) continue;

          const dedupeKey = `${resolvedIdx}:${category}`;
          if (wordIssuesSeen.has(dedupeKey)) continue;
          wordIssuesSeen.add(dedupeKey);

          const whatWasHeard =
            typeof rec.whatWasHeard === 'string' && rec.whatWasHeard.trim()
              ? rec.whatWasHeard.trim()
              : category === 'skipped'
                ? 'This word was skipped or not heard in the recording.'
                : category === 'punctuation'
                  ? 'Rushed past this punctuation mark without a clear pause.'
                  : category === 'intonation'
                    ? 'Voice tone sounded flat or stressed the wrong syllable.'
                    : 'Pronunciation or word ending sounded unclear.';

          const howToFix =
            typeof rec.howToFix === 'string' && rec.howToFix.trim()
              ? rec.howToFix.trim()
              : category === 'skipped'
                ? 'Track each line with your finger and read every word.'
                : category === 'punctuation'
                  ? 'Count 1 silent beat for a comma or 2 beats for a full stop.'
                  : category === 'intonation'
                    ? 'Lift your pitch on questions (?) and show lively energy on (!).'
                    : 'Slow down slightly and pronounce every ending sound clearly.';

          wordIssues.push({
            wordIndex: resolvedIdx,
            word: indexedTokens[resolvedIdx],
            category,
            whatWasHeard,
            howToFix,
          });
          if (wordIssues.length >= 60) break;
        }
      }

      // Build/sync wordsToPractice from both parsed.wordsToPractice and pronunciation wordIssues
      const wordsToPracticeMap = new Map<string, { word: string; reason: string }>();
      if (Array.isArray(parsed.wordsToPractice)) {
        for (const item of parsed.wordsToPractice) {
          if (!item || typeof item !== 'object') continue;
          const rec = item as Record<string, unknown>;
          if (typeof rec.word !== 'string' || typeof rec.reason !== 'string') continue;
          const clean = normalizeWordToken(rec.word);
          if (!clean) continue;
          const lower = clean.toLowerCase();
          if (!wordsToPracticeMap.has(lower)) {
            wordsToPracticeMap.set(lower, { word: clean, reason: rec.reason.trim() });
          }
        }
      }
      for (const issue of wordIssues) {
        if (issue.category !== 'pronunciation') continue;
        const clean = normalizeWordToken(issue.word);
        if (!clean) continue;
        const lower = clean.toLowerCase();
        if (!wordsToPracticeMap.has(lower)) {
          wordsToPracticeMap.set(lower, { word: clean, reason: issue.whatWasHeard });
        }
      }
      const wordsToPractice = Array.from(wordsToPracticeMap.values()).slice(0, 12);
      const mispronouncedSet = new Set(wordsToPractice.map((item) => item.word.toLowerCase()));

      const skippedWordsSeen = new Set<string>();
      const skippedWords: string[] = [];
      for (const issue of wordIssues) {
        if (issue.category !== 'skipped') continue;
        const clean = normalizeWordToken(issue.word);
        if (!clean) continue;
        const lower = clean.toLowerCase();
        if (mispronouncedSet.has(lower) || skippedWordsSeen.has(lower)) continue;
        skippedWordsSeen.add(lower);
        skippedWords.push(clean);
      }
      if (Array.isArray(parsed.skippedWords)) {
        for (const entry of parsed.skippedWords) {
          if (typeof entry !== 'string') continue;
          const pieces = entry.split(/\s+/);
          for (const piece of pieces) {
            const clean = normalizeWordToken(piece);
            if (!clean) continue;
            const lower = clean.toLowerCase();
            if (!targetWordSet.has(lower)) continue;
            if (mispronouncedSet.has(lower) || skippedWordsSeen.has(lower)) continue;
            skippedWordsSeen.add(lower);
            skippedWords.push(clean);
            if (skippedWords.length >= 60) break;
          }
          if (skippedWords.length >= 60) break;
        }
      }

      const fallbackCompletion =
        skippedWords.length > 0
          ? Math.max(0, Math.round(((totalTargetWords - skippedWords.length) / totalTargetWords) * 100))
          : 100;
      const completionPercent = clampScore(parsed.completionPercent, 0, 100, fallbackCompletion);

      let pronunciationScore = clampScore(parsed.pronunciationScore, 0, 10, 7);
      let intonationScore = clampScore(parsed.intonationScore, 0, 10, 7);
      let punctuationScore = clampScore(parsed.punctuationScore, 0, 10, 7);

      // Server-side proportional completeness cap when less than 90% of passage was read
      const maxAllowedScore =
        completionPercent >= 90
          ? 10
          : completionPercent <= 0
            ? 0
            : completionPercent <= 10
              ? 1
              : Math.min(9, Math.max(1, Math.ceil((completionPercent / 100) * 10)));

      if (completionPercent < 90) {
        pronunciationScore = Math.min(pronunciationScore, maxAllowedScore);
        intonationScore = Math.min(intonationScore, maxAllowedScore);
        punctuationScore = Math.min(punctuationScore, maxAllowedScore);
      }

      const skillAvg =
        Math.round(((pronunciationScore + intonationScore + punctuationScore) / 3) * 10) / 10;
      const rawOverall =
        typeof parsed.overallScore === 'number' && Number.isFinite(parsed.overallScore)
          ? Math.round(Math.min(10, Math.max(0, parsed.overallScore)) * 10) / 10
          : skillAvg;
      const overallScore =
        completionPercent < 90
          ? Math.min(rawOverall, skillAvg, maxAllowedScore)
          : Math.min(10, Math.max(0, rawOverall));

      const minStars = completionPercent === 0 ? 0 : 0.5;
      const avgStars = (overallScore / 10) * 5;
      let overallStars = clampStars(parsed.overallStars, avgStars, minStars);
      if (completionPercent < 90) {
        const maxStars =
          completionPercent === 0
            ? 0
            : Math.round(Math.min(5, Math.max(0.5, (maxAllowedScore / 10) * 5)) * 2) / 2;
        overallStars = Math.min(overallStars, maxStars);
      }

      const rushedPunctuation = Array.isArray(parsed.rushedPunctuation)
        ? parsed.rushedPunctuation
            .filter(
              (item): item is { mark: string; context: string; tip: string } =>
                Boolean(item) &&
                typeof item === 'object' &&
                typeof (item as Record<string, unknown>).mark === 'string' &&
                typeof (item as Record<string, unknown>).context === 'string' &&
                typeof (item as Record<string, unknown>).tip === 'string',
            )
            .slice(0, 6)
            .map((item) => ({
              mark: item.mark.trim(),
              context: item.context.trim(),
              tip: item.tip.trim(),
            }))
        : [];

      const rawTips = Array.isArray(parsed.encouragingTips)
        ? parsed.encouragingTips
            .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
            .map((t) => t.trim())
        : [];

      const rawSummary =
        typeof parsed.summaryPraise === 'string' && parsed.summaryPraise.trim()
          ? parsed.summaryPraise.trim()
          : 'Well done completing your Read Aloud practice!';
      const mentionsIncomplete =
        /skip|finish|incomplete|part of|only read|rest of the passage|stopped early|left out/i.test(
          rawSummary,
        );
      const summaryPraise =
        completionPercent < 90 && !mentionsIncomplete
          ? `You read about ${completionPercent}% of the passage and skipped the rest—read all the way to the final sentence next time!`
          : rawSummary;

      let overallFeedback =
        typeof parsed.overallFeedback === 'string' && parsed.overallFeedback.trim()
          ? parsed.overallFeedback.trim()
          : summaryPraise;

      // Guarantee overallFeedback explicitly names flagged tokens when issues exist
      if (wordIssues.length > 0) {
        const flaggedNames = Array.from(
          new Set(wordIssues.slice(0, 8).map((i) => normalizeWordToken(i.word) || i.word)),
        );
        const alreadyNamesAny = flaggedNames.some((w) =>
          overallFeedback.toLowerCase().includes(w.toLowerCase()),
        );
        if (!alreadyNamesAny && flaggedNames.length > 0) {
          overallFeedback = `${overallFeedback} Key spots to review: ${flaggedNames.join(', ')}.`;
        }
      }

      const encouragingTips =
        completionPercent < 90
          ? [
              `You covered ${completionPercent}% of the passage—keep going calmly until the very last full stop!`,
              rawTips[0] ?? 'Take a steady breath at each comma and finish every line on the page.',
            ]
          : [
              rawTips[0] ?? 'Keep practicing your ending sounds clearly at the end of every word.',
              rawTips[1] ?? 'Take a calm short breath at each comma and full stop so your voice shines.',
            ];

      const issueIndexSet = new Set(wordIssues.map((i) => i.wordIndex));
      const superWinIndexSeen = new Set<number>();
      const superWins: Array<{
        wordIndex: number;
        word: string;
        skill: string;
        praise: string;
      }> = [];

      if (Array.isArray(parsed.superWins) && completionPercent >= 25) {
        for (const item of parsed.superWins) {
          if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
          const rec = item as Record<string, unknown>;
          const rawWord = typeof rec.word === 'string' ? rec.word.trim() : '';
          const resolvedIdx = findBestTokenIndex(rec.wordIndex, rawWord);
          if (resolvedIdx === null) continue;
          if (issueIndexSet.has(resolvedIdx) || superWinIndexSeen.has(resolvedIdx)) continue;
          superWinIndexSeen.add(resolvedIdx);

          superWins.push({
            wordIndex: resolvedIdx,
            word: indexedTokens[resolvedIdx],
            skill:
              typeof rec.skill === 'string' && rec.skill.trim()
                ? rec.skill.trim()
                : 'Clear Speaking',
            praise:
              typeof rec.praise === 'string' && rec.praise.trim()
                ? rec.praise.trim()
                : 'Sounded crisp and natural here!',
          });
          if (superWins.length >= 3) break;
        }
      }

      return res.status(200).json({
        completionPercent,
        overallScore,
        overallFeedback,
        pronunciationScore,
        pronunciationFeedback:
          typeof parsed.pronunciationFeedback === 'string' && parsed.pronunciationFeedback.trim()
            ? parsed.pronunciationFeedback.trim()
            : 'Good effort sounding out each word clearly.',
        intonationScore,
        intonationFeedback:
          typeof parsed.intonationFeedback === 'string' && parsed.intonationFeedback.trim()
            ? parsed.intonationFeedback.trim()
            : 'Nice expressive energy while reading the story.',
        punctuationScore,
        punctuationFeedback:
          typeof parsed.punctuationFeedback === 'string' && parsed.punctuationFeedback.trim()
            ? parsed.punctuationFeedback.trim()
            : 'Remember to pause calmly at every comma and full stop.',
        overallStars,
        summaryPraise,
        indexedTokens,
        wordIssues,
        superWins,
        rubricLabel: levelProfile.rubricBadgeLabel,
        wordsToPractice,
        skippedWords,
        rushedPunctuation,
        encouragingTips,
        modelUsed,
      });
    } catch (err) {
      console.error('Evaluation error:', err);
      const details = extractErrorDetails(err);
      if (isRateLimitError(err)) {
        return res.status(429).json({
          error: 'Our reading coach is busy right now (rate limit). Please wait a few seconds and try again.',
          details,
        });
      }
      const status = getErrorStatus(err);
      if (status === 400 || status === 403) {
        return res.status(status).json({
          error: 'Gemini rejected the grading request or API key.',
          details,
        });
      }
      return res.status(500).json({
        error: 'Something went wrong while grading your recording. Please try submitting again.',
        details,
      });
    }
  });

  app.post('/api/evaluate-qa', async (req, res) => {
    try {
      const contentLength = req.headers['content-length'] ?? 'unknown';
      const body = req.body as Record<string, unknown> | undefined;
      const rawAudioInput = typeof body?.audioBase64 === 'string' ? body.audioBase64 : '';
      console.log(
        `POST /api/evaluate-qa payload: content-length=${contentLength}, audioBase64Length=${rawAudioInput.length}`,
      );

      const { client: ai, error: clientError } = getGeminiClient();
      if (!ai) {
        return res.status(500).json({
          error: 'The Gemini API key is not configured on the server yet.',
          details: clientError || 'process.env.GEMINI_API_KEY is missing or still set to the placeholder value.',
        });
      }

      if (!body || typeof body !== 'object') {
        return res.status(400).json({
          error: 'Invalid request payload.',
          details: 'Request body must be a JSON object.',
        });
      }

      const trimmedAudio = rawAudioInput.trim();
      const audioBase64 = (trimmedAudio.includes(',') ? trimmedAudio.split(',')[1] : trimmedAudio).trim();
      const rawMimeType = typeof body.mimeType === 'string' ? body.mimeType.trim() : 'audio/webm';
      const question = typeof body.question === 'string' ? body.question.trim() : '';
      const passageText = typeof body.passageText === 'string' ? body.passageText.trim() : '';
      const presentationTopic =
        typeof body.presentationTopic === 'string'
          ? body.presentationTopic.trim()
          : body.presentationTopic && typeof body.presentationTopic === 'object'
            ? String((body.presentationTopic as Record<string, unknown>).title ?? '').trim()
            : '';
      const spokenSummary = typeof body.spokenSummary === 'string' ? body.spokenSummary.trim() : '';
      const isPresentationFollowUp = Boolean(presentationTopic || spokenSummary);
      const level = typeof body.level === 'string' ? body.level.trim() : 'P3';
      const roomTitle = typeof body.roomTitle === 'string' ? body.roomTitle.trim() : 'Escape Room';
      const totalQuestions =
        typeof body.totalQuestions === 'number' && Number.isFinite(body.totalQuestions)
          ? Math.min(3, Math.max(2, Math.round(body.totalQuestions)))
          : 3;
      const questionNumber =
        typeof body.questionNumber === 'number' && Number.isFinite(body.questionNumber)
          ? Math.min(totalQuestions, Math.max(1, Math.round(body.questionNumber)))
          : 1;

      if (!audioBase64 || audioBase64.length < 64) {
        return res.status(400).json({
          error: 'No spoken answer was received. Please record your answer first.',
          details: `audioBase64 was empty or too short (${audioBase64.length} chars).`,
        });
      }
      if (audioBase64.length > 32_000_000) {
        return res.status(400).json({
          error: 'Audio recording is too large.',
          details: `audioBase64 length ${audioBase64.length} exceeds limit.`,
        });
      }
      if (!question || question.length > 500) {
        return res.status(400).json({
          error: 'Examiner question is missing or invalid.',
          details: 'question is empty or exceeds 500 characters.',
        });
      }
      if (!isPresentationFollowUp && (!passageText || passageText.length > 1500)) {
        return res.status(400).json({
          error: 'Reference passage text is missing or invalid.',
          details: 'passageText is empty or exceeds 1500 characters.',
        });
      }
      if (passageText.length > 1500 || presentationTopic.length > 500 || spokenSummary.length > 1200) {
        return res.status(400).json({
          error: 'Context text exceeds maximum allowed length.',
          details: 'Provided passageText, presentationTopic, or spokenSummary is too long.',
        });
      }
      if (!ALLOWED_LEVELS.has(level)) {
        return res.status(400).json({
          error: 'Invalid primary level selected.',
          details: `Unsupported level "${level}".`,
        });
      }

      const mimeType = normalizeAudioMimeType(rawMimeType);

      const contextBlock = isPresentationFollowUp
        ? [
            `Presentation topic: "${presentationTopic || roomTitle}"`,
            spokenSummary
              ? `Summary of what the student said in their Lock 3 presentation:\n"${spokenSummary}"`
              : '',
          ]
            .filter(Boolean)
            .join('\n\n')
        : `Reading passage context:\n"${passageText}"`;

      const levelProfile = getLevelGradingProfile(level);

      const qaPrompt = [
        isPresentationFollowUp
          ? `You are a warm, attentive Hong Kong ${levelProfile.bandLabel} oral examiner evaluating Lock 4 Follow-Up (Question ${questionNumber} of ${totalQuestions}) in "${roomTitle}" (${levelProfile.rubricBadgeLabel}).`
          : `You are a warm, attentive Hong Kong ${levelProfile.bandLabel} oral examiner evaluating Lock 2 (Question ${questionNumber} of ${totalQuestions}) in "${roomTitle}" (${levelProfile.rubricBadgeLabel}).`,
        levelProfile.qaExpectation,
        levelProfile.structureAuditRule,
        '',
        contextBlock,
        '',
        `Examiner question asked to the student:\n"${question}"`,
        '',
        'STEP 1 — LISTEN & TRANSCRIBE:',
        'Listen carefully to the attached audio from start to finish and write down in "transcriptSummary" what the student actually said (preserving their real wording so grammar & word-ending checks stay accurate).',
        'Only report silence if there is genuinely zero speech in the entire audio clip.',
        '',
        `STEP 2 — APPLY AGE-APPROPRIATE ${level} TEACHER-STUDENT INTERACTION RUBRIC (each 0-10):`,
        isPresentationFollowUp
          ? '1. Relevance (0-10): Did the student directly answer the follow-up question in connection with their presentation, story, picture talk, or ideas?'
          : '1. Relevance (0-10): Did the student directly answer the question using accurate ideas from the passage or relevant personal experience?',
        level === 'P1' || level === 'P2'
          ? '2. Communication & Simple Sentences (0-10): Did the student speak in an understandable simple full sentence (no bare "Yes/No")? Do NOT overly penalize minor tense slips or gentle accent features!'
          : level === 'P5' || level === 'P6'
            ? '2. Grammar, Tenses & Sentence Control (0-10): Strictly audit tense consistency, linking words, articles, and HK ESL structures ("There have..." vs "There are...", missing "am/is/are", Chinglish word order, overused "and then").'
            : '2. Communication & Sentence Completeness (0-10): Check full sentences, basic tenses, "There are..." vs "There have...", articles, and clear linking words without bare fragments.',
        level === 'P1' || level === 'P2'
          ? '3. Details & Effort (0-10): Generously REWARD any helpful extra detail, colour/number/feeling word, or simple reason ("because...", "and..."). For P1, even one clear, complete, on-topic sentence deserves a warm 7-9/10!'
          : level === 'P5' || level === 'P6'
            ? '3. Elaboration, Reasoning & Examples (0-10): Require multi-sentence elaboration with linking words, clear reasons, and concrete examples. Single short sentences without reasoning should score lower here.'
            : '3. Elaboration & Reasons (0-10): Require at least 1 clear reason ("because...", "for example...") or supporting detail beyond Yes/No.',
        '',
        `AGE-APPROPRIATE ${level} INCOMPLETE-ANSWER RULE:`,
        levelProfile.qaIncompleteRule,
        '',
        'STEP 3 — SENTENCE STRUCTURE, INTONATION & SUPER WINS AUDIT:',
        '- "sentenceStructureIssues": List up to 4 real spoken grammar/sentence fixes from the audio (e.g., "There have many books" -> "There are many books", missing "am/is/are", missing articles, tense slips, Chinglish word order, bare Yes/No fragment, or overused "and then"). Return [] if their sentences were accurate for their grade!',
        '- "intonationFeedback": 1 concise sentence about their vocal expression, pace, and rhythm (note monotone syllable-by-syllable reading if heard, or praise lively natural tone).',
        '- "superWins": List 2–3 concrete things the student did WELL in this actual audio (e.g., crisp -ed/-s ending on a specific word, great connector like "because", clear full sentence, expressive tone).',
        '',
        'Return ONLY valid JSON with these exact keys:',
        '{',
        '  "transcriptSummary": "accurate quote or close summary of what the student spoke in the audio",',
        '  "relevanceScore": integer 0-10,',
        '  "relevanceNote": "short 1-sentence comment on relevance",',
        '  "grammarScore": integer 0-10,',
        '  "grammarNote": "short 1-sentence comment tailored to age expectations",',
        '  "elaborationScore": integer 0-10,',
        '  "elaborationNote": "short 1-sentence comment on details/reasons/completeness",',
        '  "overallScore": number 0-10 (one decimal max),',
        '  "feedback": "2 warm, encouraging teacher sentences responding directly to what the student said",',
        '  "tip": "1 simple age-appropriate tip to make the next spoken answer even stronger",',
        '  "intonationFeedback": "1 concise sentence on tone, expression, and rhythm",',
        '  "sentenceStructureIssues": [',
        '    { "heard": "exact spoken phrase", "better": "natural corrected English phrase", "rule": "short kid-friendly rule" }',
        '  ],',
        '  "superWins": [',
        '    { "label": "Short Win Title", "detail": "Concrete compliment from their spoken audio" }',
        '  ]',
        '}',
      ].join('\n');

      const systemInstructionText = `Act as a supportive Hong Kong ${levelProfile.bandLabel} English oral examiner conducting Teacher-Student Interaction under ${levelProfile.rubricBadgeLabel}. Listen directly to the raw audio, transcribe honestly what was spoken, audit HK ESL sentence structures and prosody, highlight 2-3 concrete Super Wins, and calibrate grading strictly to ${level}: ${levelProfile.qaExpectation}`;

      const callQaModel = async (
        model: string,
        timeoutMs: number,
        thinkingLevel: ThinkingLevel = ThinkingLevel.MEDIUM,
      ) => {
        const response = await withTimeout(
          (signal) =>
            ai.models.generateContent({
              model,
              contents: {
                parts: [
                  {
                    inlineData: {
                      mimeType,
                      data: audioBase64,
                    },
                  },
                  { text: qaPrompt },
                ],
              },
              config: {
                abortSignal: signal,
                systemInstruction: systemInstructionText,
                thinkingConfig: {
                  thinkingLevel,
                },
                responseMimeType: 'application/json',
              },
            }),
          timeoutMs,
          `Gemini Q&A grading (${model})`,
        );
        return (response.text ?? '').trim();
      };

      let responseText = '';
      let modelUsed = '';
      let lastModelErr: unknown = null;

      for (let i = 0; i < EVALUATE_MODEL_CHAIN.length; i++) {
        const candidateModel = EVALUATE_MODEL_CHAIN[i];
        try {
          try {
            responseText = await callQaModel(candidateModel, 22_000, ThinkingLevel.MEDIUM);
          } catch (thinkingErr) {
            const errStatus = getErrorStatus(thinkingErr);
            const errMsg = extractErrorDetails(thinkingErr).toLowerCase();
            if (errStatus === 400 && errMsg.includes('thinking')) {
              responseText = await callQaModel(candidateModel, 20_000, ThinkingLevel.LOW);
            } else {
              throw thinkingErr;
            }
          }
          modelUsed = candidateModel;
          break;
        } catch (modelErr) {
          lastModelErr = modelErr;
          const status = getErrorStatus(modelErr);
          const msg = extractErrorDetails(modelErr).toLowerCase();
          const shouldSwitch =
            status === 503 ||
            status === 429 ||
            status === 500 ||
            status === 404 ||
            msg.includes('503') ||
            msg.includes('429') ||
            msg.includes('500') ||
            msg.includes('unavailable') ||
            msg.includes('resource_exhausted') ||
            msg.includes('rate limit') ||
            msg.includes('timed out');

          const hasNext = i < EVALUATE_MODEL_CHAIN.length - 1;
          if (!shouldSwitch || !hasNext) {
            throw modelErr;
          }
          console.warn(
            `Q&A model ${candidateModel} failed (status=${status ?? 'unknown'}, msg=${msg}). Waiting 1s before switching to ${EVALUATE_MODEL_CHAIN[i + 1]}...`,
          );
          await sleep(1000);
        }
      }

      if (!responseText) {
        if (lastModelErr) throw lastModelErr;
        return res.status(502).json({
          error: 'The Q&A examiner returned an empty response. Please try again.',
          details: 'Model returned empty response.text.',
        });
      }

      const parsed = parseModelJsonObject(responseText);
      if (!parsed) {
        return res.status(502).json({
          error: 'The Q&A examiner returned invalid JSON.',
          details: 'Model JSON output could not be parsed as an object.',
        });
      }

      const relevanceScore = clampScore(parsed.relevanceScore, 0, 10, 7);
      const grammarScore = clampScore(parsed.grammarScore, 0, 10, 7);
      const elaborationScore = clampScore(parsed.elaborationScore, 0, 10, 7);
      const avgScore = Math.round(((relevanceScore + grammarScore + elaborationScore) / 3) * 10) / 10;
      const overallScore =
        typeof parsed.overallScore === 'number' && Number.isFinite(parsed.overallScore)
          ? Math.round(Math.min(10, Math.max(0, parsed.overallScore)) * 10) / 10
          : avgScore;

      return res.status(200).json({
        relevanceScore,
        relevanceNote:
          typeof parsed.relevanceNote === 'string' && parsed.relevanceNote.trim()
            ? parsed.relevanceNote.trim()
            : 'Your answer stayed connected to the question.',
        grammarScore,
        grammarNote:
          typeof parsed.grammarNote === 'string' && parsed.grammarNote.trim()
            ? parsed.grammarNote.trim()
            : 'Nice effort speaking in full sentences.',
        elaborationScore,
        elaborationNote:
          typeof parsed.elaborationNote === 'string' && parsed.elaborationNote.trim()
            ? parsed.elaborationNote.trim()
            : 'Try adding one extra reason with "because" to make your answer shine.',
        overallScore,
        transcriptSummary:
          typeof parsed.transcriptSummary === 'string' && parsed.transcriptSummary.trim()
            ? parsed.transcriptSummary.trim()
            : 'Spoken response recorded and reviewed.',
        feedback:
          typeof parsed.feedback === 'string' && parsed.feedback.trim()
            ? parsed.feedback.trim()
            : 'Good try answering the question clearly! Keep speaking in full sentences.',
        tip:
          typeof parsed.tip === 'string' && parsed.tip.trim()
            ? parsed.tip.trim()
            : 'Start your answer by repeating part of the question in a complete sentence.',
        intonationFeedback:
          typeof parsed.intonationFeedback === 'string' && parsed.intonationFeedback.trim()
            ? parsed.intonationFeedback.trim()
            : 'Keep your voice steady, clear, and expressive when sharing your ideas.',
        sentenceStructureIssues: sanitizeSentenceStructureIssues(parsed.sentenceStructureIssues),
        superWins: sanitizeSpokenSuperWins(parsed.superWins),
        rubricLabel: levelProfile.rubricBadgeLabel,
        modelUsed,
      });
    } catch (err) {
      console.error('Q&A evaluation error:', err);
      const details = extractErrorDetails(err);
      if (isRateLimitError(err)) {
        return res.status(429).json({
          error: 'Our examiner is busy right now (rate limit). Please wait a few seconds and try again.',
          details,
        });
      }
      const status = getErrorStatus(err);
      if (status === 400 || status === 403) {
        return res.status(status).json({
          error: 'Gemini rejected the Q&A grading request or API key.',
          details,
        });
      }
      return res.status(500).json({
        error: 'Something went wrong while grading your answer. Please try submitting again.',
        details,
      });
    }
  });

  app.post('/api/evaluate-presentation', async (req, res) => {
    try {
      const contentLength = req.headers['content-length'] ?? 'unknown';
      const body = req.body as Record<string, unknown> | undefined;
      const rawAudioInput = typeof body?.audioBase64 === 'string' ? body.audioBase64 : '';
      console.log(
        `POST /api/evaluate-presentation payload: content-length=${contentLength}, audioBase64Length=${rawAudioInput.length}`,
      );

      const { client: ai, error: clientError } = getGeminiClient();
      if (!ai) {
        return res.status(500).json({
          error: 'The Gemini API key is not configured on the server yet.',
          details: clientError || 'process.env.GEMINI_API_KEY is missing or still set to the placeholder value.',
        });
      }

      if (!body || typeof body !== 'object') {
        return res.status(400).json({
          error: 'Invalid request payload.',
          details: 'Request body must be a JSON object.',
        });
      }

      const trimmedAudio = rawAudioInput.trim();
      const audioBase64 = (trimmedAudio.includes(',') ? trimmedAudio.split(',')[1] : trimmedAudio).trim();
      const rawMimeType = typeof body.mimeType === 'string' ? body.mimeType.trim() : 'audio/webm';
      const level = typeof body.level === 'string' ? body.level.trim() : 'P3';
      const roomTitle = typeof body.roomTitle === 'string' ? body.roomTitle.trim() : 'Escape Room';
      const topicTitle = typeof body.topicTitle === 'string' ? body.topicTitle.trim() : '';
      const topicPrompt = typeof body.topicPrompt === 'string' ? body.topicPrompt.trim() : '';
      const rawBullets = Array.isArray(body.bullets)
        ? body.bullets
            .filter((b): b is string => typeof b === 'string' && b.trim().length > 0)
            .map((b) => b.trim())
            .slice(0, 8)
        : [];
      const tsaFormat =
        body.tsaFormat === 'mind-map' ||
        body.tsaFormat === 'story-sequence' ||
        body.tsaFormat === 'picture-card'
          ? body.tsaFormat
          : '';
      const visualSummary =
        typeof body.visualSummary === 'string' ? body.visualSummary.trim().slice(0, 1200) : '';

      if (!ALLOWED_LEVELS.has(level)) {
        return res.status(400).json({
          error: 'Invalid primary level selected.',
          details: `Unsupported level "${level}".`,
        });
      }

      const levelProfile = getLevelGradingProfile(level);
      const targetTimeLabel =
        typeof body.targetTimeLabel === 'string' && body.targetTimeLabel.trim()
          ? body.targetTimeLabel.trim()
          : levelProfile.defaultTargetTime;

      const requestedFollowUpCount =
        typeof body.followUpCount === 'number' && Number.isFinite(body.followUpCount)
          ? Math.min(3, Math.max(2, Math.round(body.followUpCount)))
          : undefined;
      const minFollowUps = requestedFollowUpCount ?? levelProfile.minFollowUps;
      const maxFollowUps = requestedFollowUpCount ?? levelProfile.maxFollowUps;

      if (!audioBase64 || audioBase64.length < 64) {
        return res.status(400).json({
          error: 'No presentation recording was received. Please record your talk first.',
          details: `audioBase64 was empty or too short (${audioBase64.length} chars).`,
        });
      }
      if (audioBase64.length > 32_000_000) {
        return res.status(400).json({
          error: 'Audio recording is too large.',
          details: `audioBase64 length ${audioBase64.length} exceeds limit.`,
        });
      }
      if (!topicTitle || rawBullets.length === 0) {
        return res.status(400).json({
          error: 'Presentation topic and guiding points are missing.',
          details: 'topicTitle or bullets array was empty.',
        });
      }

      const mimeType = normalizeAudioMimeType(rawMimeType);

      const numberedBullets = rawBullets.map((b, idx) => `${idx + 1}. ${b}`).join('\n');

      const visualFollowUpInstruction =
        tsaFormat === 'picture-card'
          ? `- For "followUpQuestions", ${levelProfile.followUpStyleRule} React warmly to what the P1 student described from the Show-and-Tell Picture Card. Keep each question short, friendly, and 1 simple sentence.`
          : tsaFormat === 'story-sequence'
            ? level === 'P2'
              ? `- For "followUpQuestions", ${levelProfile.followUpStyleRule} React to the 4 picture panels or feelings/actions the P2 student mentioned.`
              : `- For "followUpQuestions", ${levelProfile.followUpStyleRule} Specifically include 1–2 questions reacting to the ending they invented for the "?" picture (Box 5) or specific story details they added! If they said very little or skipped the ending, warmly ask how they think the story should end.`
            : tsaFormat === 'mind-map'
              ? `- For "followUpQuestions", ${levelProfile.followUpStyleRule} Specifically react to the Mind-Map branches or ideas they chose to emphasize!`
              : `- For "followUpQuestions", ${levelProfile.followUpStyleRule} React directly to specific details the student mentioned in their audio.`;

      const presentationPrompt = [
        `You are a warm, attentive Hong Kong ${levelProfile.bandLabel} oral examiner evaluating Lock 3 (${levelProfile.presentationTaskName}) in "${roomTitle}" (${levelProfile.rubricBadgeLabel}).`,
        levelProfile.presentationExpectation,
        levelProfile.structureAuditRule,
        '',
        `Topic: "${topicTitle}"`,
        topicPrompt ? `Prompt: "${topicPrompt}"` : '',
        visualSummary ? `Visual Stimulus:\n${visualSummary}` : '',
        `Target speaking length for ${level}: ${targetTimeLabel}`,
        'The following guiding questions help the student (they may use the visual stimulus OR their own ideas):',
        numberedBullets,
        '',
        'STEP 1 — LISTEN CAREFULLY:',
        'Listen to the entire audio recording from start to finish without inventing words the student did not say.',
        'Summarize in "spokenSummary" (2 brief sentences) what the student actually talked about (including any story ending, picture details, or mind-map ideas they shared). Only say they were silent if there is genuinely zero speech.',
        '',
        `STEP 2 — GRADE 4 PILLARS CALIBRATED FOR ${level} (each integer 0-10):`,
        '1. Content & Guiding Points Covered ("contentScore"): How well did the student address the topic, guiding questions, and visual ideas (or their own creative ideas/ending) for their grade level?',
        level === 'P1'
          ? '2. Structure ("structureScore"): Did the student try a friendly greeting (e.g. "Hello teacher!"), share a few clear picture sentences, and say a simple closing ("Thank you")? Be very encouraging!'
          : '2. Structure ("structureScore"): Did the talk include a polite Greeting (e.g. "Good morning..."), organized Body points with linking words, and a clear Closing (e.g. "Thank you for listening")?',
        level === 'P1' || level === 'P2'
          ? '3. Grammar & Vocabulary ("grammarScore"): Did the student use simple, clear English words and full sentences (plural -s, basic verbs)? Forgive minor tense slips warmly!'
          : level === 'P5' || level === 'P6'
            ? '3. Grammar & Vocabulary ("grammarScore"): Strictly audit tense consistency, linking words, articles, and HK ESL structures ("There have..." vs "There are...", missing "am/is/are", Chinglish word order, overused "and then").'
            : '3. Grammar & Vocabulary ("grammarScore"): Check complete sentences, basic tenses, "There are..." vs "There have...", articles, and linking words ("because...", "then").',
        level === 'P5' || level === 'P6'
          ? '4. Fluency & Expression ("fluencyScore"): Strictly audit crisp final -ed/-s/consonant clusters, natural stress-timed rhythm (flagging monotone syllable-by-syllable reading), and expressive intonation.'
          : '4. Fluency & Expression ("fluencyScore"): Did the student speak clearly, steadily, and with natural expression for their age level?',
        '',
        'STEP 3 — SENTENCE STRUCTURE, INTONATION, SUPER WINS & LOCK 4 BRIDGE:',
        '- "sentenceStructureIssues": List up to 4 exact spoken grammar/sentence improvements heard in the audio (e.g., "There have many books" -> "There are many books", missing "am/is/are", missing articles, tense slips, Chinglish word order, bare fragments, or overused "and then"). Return [] if their grammar was solid for their grade.',
        '- "intonationFeedback": 1 concise sentence on their vocal tone, rhythm, pauses, and expression.',
        '- "superWins": List 2–3 concrete things the student did WELL in the actual audio (e.g., crisp -ed/-s ending, great greeting/closing, clear connector, expressive voice).',
        '- For "bulletChecklist", evaluate each of the guiding questions in order with covered (boolean) and a short 1-sentence note.',
        visualFollowUpInstruction,
        '',
        'Return ONLY valid JSON with these exact keys:',
        '{',
        '  "contentScore": integer 0-10,',
        '  "contentNote": "1 concise sentence",',
        '  "structureScore": integer 0-10,',
        '  "structureNote": "1 concise sentence about greeting, body, and closing",',
        '  "grammarScore": integer 0-10,',
        '  "grammarNote": "1 concise sentence",',
        '  "fluencyScore": integer 0-10,',
        '  "fluencyNote": "1 concise sentence",',
        '  "overallScore": number 0-10 (one decimal max),',
        '  "overallStars": number 0-5 in 0.5 steps,',
        '  "feedback": "1-2 warm encouraging sentences tailored to their grade level",',
        '  "shortTip": "1 short actionable tip to improve next time",',
        '  "intonationFeedback": "1 concise sentence on tone, rhythm, and expression",',
        '  "sentenceStructureIssues": [',
        '    { "heard": "exact spoken phrase", "better": "natural corrected English phrase", "rule": "short kid-friendly rule" }',
        '  ],',
        '  "superWins": [',
        '    { "label": "Short Win Title", "detail": "Concrete compliment from their spoken audio" }',
        '  ],',
        '  "bulletChecklist": [',
        '    { "bullet": "exact bullet text", "covered": true, "note": "short 1-sentence note" }',
        '  ],',
        '  "spokenSummary": "Exactly 2 brief sentences summarizing what the student actually said.",',
        '  "followUpQuestions": [',
        `    { "question": "Personalized examiner follow-up question?", "hint": "Short ${level}-appropriate speaking hint" }`,
        '  ]',
        '}',
      ]
        .filter(Boolean)
        .join('\n');

      const systemInstructionText = `Act as a supportive, observant Hong Kong ${levelProfile.bandLabel} English oral examiner grading ${levelProfile.presentationTaskName} under ${levelProfile.rubricBadgeLabel}. Listen directly to the raw audio, calibrate expectations strictly for ${level}, audit HK ESL sentence structures and prosody, highlight 2-3 Super Wins, score Content, Structure, Grammar & Vocabulary, and Fluency & Expression out of 10, summarize what was spoken in 2 sentences, and craft ${minFollowUps === maxFollowUps ? `exactly ${maxFollowUps}` : `${minFollowUps}-${maxFollowUps}`} natural follow-up questions reacting to the student's specific points.`;

      const callPresentationModel = async (
        model: string,
        timeoutMs: number,
        useLowThinking: boolean,
      ) => {
        const response = await withTimeout(
          (signal) => {
            const config: Record<string, unknown> = {
              abortSignal: signal,
              systemInstruction: systemInstructionText,
              responseMimeType: 'application/json',
            };
            if (useLowThinking) {
              config.thinkingConfig = {
                thinkingLevel: ThinkingLevel.LOW,
              };
            }
            return ai.models.generateContent({
              model,
              contents: {
                parts: [
                  {
                    inlineData: {
                      mimeType,
                      data: audioBase64,
                    },
                  },
                  { text: presentationPrompt },
                ],
              },
              config,
            });
          },
          timeoutMs,
          `Gemini presentation grading (${model})`,
        );
        return (response.text ?? '').trim();
      };

      let responseText = '';
      let modelUsed = '';
      let lastModelErr: unknown = null;

      for (let i = 0; i < EVALUATE_MODEL_CHAIN.length; i++) {
        const candidateModel = EVALUATE_MODEL_CHAIN[i];
        try {
          try {
            responseText = await callPresentationModel(candidateModel, 25_000, true);
          } catch (thinkingErr) {
            const errStatus = getErrorStatus(thinkingErr);
            const errMsg = extractErrorDetails(thinkingErr).toLowerCase();
            if (errStatus === 400 && errMsg.includes('thinking')) {
              responseText = await callPresentationModel(candidateModel, 22_000, false);
            } else {
              throw thinkingErr;
            }
          }
          modelUsed = candidateModel;
          break;
        } catch (modelErr) {
          lastModelErr = modelErr;
          const status = getErrorStatus(modelErr);
          const msg = extractErrorDetails(modelErr).toLowerCase();
          const shouldSwitch =
            status === 503 ||
            status === 429 ||
            status === 500 ||
            status === 404 ||
            msg.includes('503') ||
            msg.includes('429') ||
            msg.includes('500') ||
            msg.includes('unavailable') ||
            msg.includes('resource_exhausted') ||
            msg.includes('rate limit') ||
            msg.includes('timed out');

          const hasNext = i < EVALUATE_MODEL_CHAIN.length - 1;
          if (!shouldSwitch || !hasNext) {
            throw modelErr;
          }
          console.warn(
            `Presentation model ${candidateModel} failed (status=${status ?? 'unknown'}, msg=${msg}). Waiting 1s before switching to ${EVALUATE_MODEL_CHAIN[i + 1]}...`,
          );
          await sleep(1000);
        }
      }

      if (!responseText) {
        if (lastModelErr) throw lastModelErr;
        return res.status(502).json({
          error: 'The presentation examiner returned an empty response. Please try again.',
          details: 'Model returned empty response.text.',
        });
      }

      const parsed = parseModelJsonObject(responseText);
      if (!parsed) {
        return res.status(502).json({
          error: 'The presentation examiner returned invalid JSON.',
          details: 'Model JSON output could not be parsed as an object.',
        });
      }

      const contentScore = clampScore(parsed.contentScore, 0, 10, 7);
      const structureScore = clampScore(parsed.structureScore, 0, 10, 7);
      const grammarScore = clampScore(parsed.grammarScore, 0, 10, 7);
      const fluencyScore = clampScore(parsed.fluencyScore, 0, 10, 7);
      const avgScore =
        Math.round(((contentScore + structureScore + grammarScore + fluencyScore) / 4) * 10) / 10;
      const overallScore =
        typeof parsed.overallScore === 'number' && Number.isFinite(parsed.overallScore)
          ? Math.round(Math.min(10, Math.max(0, parsed.overallScore)) * 10) / 10
          : avgScore;
      const minStars = overallScore === 0 ? 0 : 0.5;
      const overallStars = clampStars(parsed.overallStars, (overallScore / 10) * 5, minStars);

      const rawChecklist = Array.isArray(parsed.bulletChecklist) ? parsed.bulletChecklist : [];
      const bulletChecklist = rawBullets.map((bullet, idx) => {
        const match = rawChecklist[idx];
        if (match && typeof match === 'object') {
          const rec = match as Record<string, unknown>;
          return {
            bullet,
            covered: Boolean(rec.covered),
            note:
              typeof rec.note === 'string' && rec.note.trim()
                ? rec.note.trim()
                : rec.covered
                  ? 'You shared clear ideas about this point.'
                  : 'Try adding a sentence about this guiding point next time.',
          };
        }
        return {
          bullet,
          covered: contentScore >= 6,
          note: contentScore >= 6 ? 'Point addressed during your talk.' : 'Try covering this point more clearly.',
        };
      });

      const spokenSummary =
        typeof parsed.spokenSummary === 'string' && parsed.spokenSummary.trim()
          ? parsed.spokenSummary.trim()
          : `You spoke about ${topicTitle}. Thank you for sharing your ideas clearly with the examiner.`;

      const rawFollowUps = Array.isArray(parsed.followUpQuestions) ? parsed.followUpQuestions : [];
      const parsedQuestions: Array<{ id: string; order: number; question: string; hint: string }> = [];
      for (let i = 0; i < rawFollowUps.length; i++) {
        const item = rawFollowUps[i];
        if (typeof item === 'string' && item.trim()) {
          parsedQuestions.push({
            id: `l4-q${parsedQuestions.length + 1}`,
            order: parsedQuestions.length + 1,
            question: item.trim(),
            hint: levelProfile.followUpHintDefault,
          });
        } else if (item && typeof item === 'object') {
          const rec = item as Record<string, unknown>;
          if (typeof rec.question === 'string' && rec.question.trim()) {
            parsedQuestions.push({
              id: `l4-q${parsedQuestions.length + 1}`,
              order: parsedQuestions.length + 1,
              question: rec.question.trim(),
              hint:
                typeof rec.hint === 'string' && rec.hint.trim()
                  ? rec.hint.trim()
                  : levelProfile.followUpHintDefault,
            });
          }
        }
        if (parsedQuestions.length >= maxFollowUps) break;
      }

      if (parsedQuestions.length < minFollowUps) {
        const fallbackPool = rawBullets.slice(0, 4).map((b, idx) => ({
          id: `l4-q${idx + 1}`,
          order: idx + 1,
          question:
            level === 'P1' || level === 'P2'
              ? `Thank you for sharing "${topicTitle}"! Can you tell me more about this: ${b.replace(/\?$/, '')}?`
              : level === 'P6'
                ? `In your talk on "${topicTitle}", why do you think this point matters in real life: ${b.replace(/\?$/, '')}?`
                : `In your talk on "${topicTitle}", could you tell me a little more about: ${b.replace(/\?$/, '')}?`,
          hint: levelProfile.followUpHintDefault,
        }));
        while (parsedQuestions.length < minFollowUps && fallbackPool.length > 0) {
          const next = fallbackPool.shift();
          if (next) {
            parsedQuestions.push({
              ...next,
              id: `l4-q${parsedQuestions.length + 1}`,
              order: parsedQuestions.length + 1,
            });
          }
        }
      }

      return res.status(200).json({
        contentScore,
        contentNote:
          typeof parsed.contentNote === 'string' && parsed.contentNote.trim()
            ? parsed.contentNote.trim()
            : 'Good ideas connected to the presentation topic.',
        structureScore,
        structureNote:
          typeof parsed.structureNote === 'string' && parsed.structureNote.trim()
            ? parsed.structureNote.trim()
            : 'Remember to include a warm greeting, clear body points, and a polite closing.',
        grammarScore,
        grammarNote:
          typeof parsed.grammarNote === 'string' && parsed.grammarNote.trim()
            ? parsed.grammarNote.trim()
            : 'Nice effort speaking in complete English sentences.',
        fluencyScore,
        fluencyNote:
          typeof parsed.fluencyNote === 'string' && parsed.fluencyNote.trim()
            ? parsed.fluencyNote.trim()
            : 'Steady voice and clear pacing throughout your presentation.',
        overallScore,
        overallStars,
        feedback:
          typeof parsed.feedback === 'string' && parsed.feedback.trim()
            ? parsed.feedback.trim()
            : 'Well done sharing your presentation!',
        shortTip:
          typeof parsed.shortTip === 'string' && parsed.shortTip.trim()
            ? parsed.shortTip.trim()
            : 'Start with a friendly greeting and end with "Thank you for listening."',
        intonationFeedback:
          typeof parsed.intonationFeedback === 'string' && parsed.intonationFeedback.trim()
            ? parsed.intonationFeedback.trim()
            : 'Keep your tone lively and pause briefly between main ideas.',
        sentenceStructureIssues: sanitizeSentenceStructureIssues(parsed.sentenceStructureIssues),
        superWins: sanitizeSpokenSuperWins(parsed.superWins),
        rubricLabel: levelProfile.rubricBadgeLabel,
        bulletChecklist,
        spokenSummary,
        followUpQuestions: parsedQuestions,
        modelUsed,
      });
    } catch (err) {
      console.error('Presentation evaluation error:', err);
      const details = extractErrorDetails(err);
      if (isRateLimitError(err)) {
        return res.status(429).json({
          error: 'Our presentation examiner is busy right now (rate limit). Please wait a few seconds and try again.',
          details,
        });
      }
      const status = getErrorStatus(err);
      if (status === 400 || status === 403) {
        return res.status(status).json({
          error: 'Gemini rejected the presentation grading request or API key.',
          details,
        });
      }
      return res.status(500).json({
        error: 'Something went wrong while grading your presentation. Please try submitting again.',
        details,
      });
    }
  });

  app.get('/api/voices', async (_req, res) => {
    try {
      const catalog = await getVoicesCatalog();
      return res.status(200).json({
        ok: true,
        source: catalog.source,
        voices: catalog.voices,
      });
    } catch (err) {
      console.error('Voices endpoint error:', err);
      return res.status(200).json({
        ok: true,
        source: 'prebuilt-fallback',
        voices: FALLBACK_VOICES,
      });
    }
  });

  app.post('/api/tts', async (req, res) => {
    try {
      const { client: ttsAi, error: clientError } = getGeminiTtsClient();
      if (!ttsAi) {
        return res.status(500).json({
          ok: false,
          error: clientError || 'GEMINI_API_KEY is not configured on the server.',
        });
      }

      const body = req.body as Record<string, unknown> | undefined;
      const rawText = typeof body?.text === 'string' ? body.text.trim() : '';

      if (!rawText || rawText.length > 1500) {
        return res.status(400).json({
          ok: false,
          error: 'Text for speech playback is missing or too long (max 1500 characters).',
        });
      }

      const catalog = await getVoicesCatalog();
      const requestedVoiceId =
        typeof body?.voiceId === 'string' && body.voiceId.trim()
          ? body.voiceId.trim()
          : typeof body?.voiceName === 'string' && body.voiceName.trim()
            ? body.voiceName.trim()
            : (catalog.voices[0]?.id ?? TTS_DEFAULT_VOICE);

      const matchedVoice = catalog.voices.find((v) => v.id === requestedVoiceId);
      const voiceId = matchedVoice?.id ?? requestedVoiceId;
      const voiceKind: 'prebuilt' | 'library' =
        matchedVoice?.voiceKind ??
        (body?.voiceKind === 'library' || voiceId.startsWith('voice_') || voiceId.startsWith('voices/')
          ? 'library'
          : 'prebuilt');

      const pace: 'normal' | 'slow' = body?.pace === 'slow' ? 'slow' : 'normal';
      const cacheKey = `${voiceKind}:${voiceId}:${pace}:${rawText}`;
      const cached = ttsCache.get(cacheKey);
      if (cached) {
        // Refresh LRU recency
        ttsCache.delete(cacheKey);
        ttsCache.set(cacheKey, cached);
        return res.status(200).json({
          ok: true,
          audioBase64: cached.audioBase64,
          mimeType: cached.mimeType,
          modelUsed: cached.modelUsed,
          voiceId,
          cached: true,
        });
      }

      const wordCount = rawText.split(/\s+/).filter(Boolean).length;
      const accentCue = matchedVoice?.accent
        ? `Natural ${matchedVoice.accent} accent`
        : 'Natural English accent';
      const deliveryStyle =
        pace === 'slow'
          ? `${accentCue}, warm, slow, extra-clear primary school dictation teacher voice, enunciating every word ending and pausing clearly between words and punctuation.`
          : wordCount <= 2
            ? `${accentCue}, warm, slow, clear pronunciation of a single English word.`
            : `${accentCue}, warm, clear, encouraging primary teacher speaking style at a steady pace with natural pauses at punctuation.`;

      const voiceConfig =
        voiceKind === 'library'
          ? { voice: voiceId.replace(/^voices\//, '') }
          : { prebuiltVoiceConfig: { voiceName: voiceId } };

      const callTtsModel = async (model: string, timeoutMs: number): Promise<CachedTtsClip> => {
        const response = await withTimeout(
          (signal) =>
            ttsAi.models.generateContent({
              model,
              contents: [
                {
                  role: 'user',
                  parts: [
                    {
                      text: rawText,
                      speechMetadata: {
                        style: deliveryStyle,
                      },
                    },
                  ],
                },
              ],
              config: {
                abortSignal: signal,
                responseModalities: ['AUDIO'],
                speechConfig: {
                  voiceConfig,
                },
              },
            }),
          timeoutMs,
          `Gemini TTS (${model})`,
        );

        const parts = response.candidates?.[0]?.content?.parts ?? [];
        const audioPart = parts.find(
          (p) => Boolean(p.inlineData?.data && typeof p.inlineData.data === 'string'),
        );
        const audioBase64 = audioPart?.inlineData?.data?.trim() ?? '';
        if (!audioBase64) {
          throw new Error(`TTS model ${model} returned no inline audio data.`);
        }
        const mimeType = audioPart?.inlineData?.mimeType || 'audio/wav';
        return { audioBase64, mimeType, modelUsed: model };
      };

      const now = Date.now();
      const activeTtsCandidates = TTS_MODEL_CHAIN.filter(
        (candidate) => (ttsModelCooldownUntil.get(candidate) ?? 0) <= now,
      );
      const modelsToTry =
        activeTtsCandidates.length > 0 ? activeTtsCandidates : [...TTS_MODEL_CHAIN];

      let generated: CachedTtsClip | null = null;
      let lastErr: unknown = null;

      for (let i = 0; i < modelsToTry.length; i++) {
        const candidate = modelsToTry[i];
        try {
          generated = await callTtsModel(candidate, 16_000);
          break;
        } catch (err) {
          lastErr = err;
          const status = getErrorStatus(err);
          const msg = extractErrorDetails(err).toLowerCase();
          if (status === 429 || msg.includes('429') || msg.includes('resource_exhausted')) {
            ttsModelCooldownUntil.set(candidate, Date.now() + 5 * 60_000);
          }
          const shouldFallback =
            status === 503 ||
            status === 429 ||
            status === 500 ||
            status === 404 ||
            msg.includes('503') ||
            msg.includes('429') ||
            msg.includes('unavailable') ||
            msg.includes('resource_exhausted') ||
            msg.includes('rate limit') ||
            msg.includes('timed out');

          if (!shouldFallback || i >= modelsToTry.length - 1) {
            throw err;
          }
          console.warn(
            `TTS model ${candidate} failed (${msg}). Switching to ${modelsToTry[i + 1]}...`,
          );
          await sleep(600);
        }
      }

      if (!generated) {
        throw lastErr ?? new Error('Unable to generate teacher audio.');
      }

      if (ttsCache.size >= MAX_TTS_CACHE_ITEMS) {
        const oldestKey = ttsCache.keys().next().value;
        if (oldestKey) ttsCache.delete(oldestKey);
      }
      ttsCache.set(cacheKey, generated);

      return res.status(200).json({
        ok: true,
        audioBase64: generated.audioBase64,
        mimeType: generated.mimeType,
        modelUsed: generated.modelUsed,
        voiceId,
        cached: false,
      });
    } catch (err) {
      console.error('TTS generation error:', err);
      const details = extractErrorDetails(err);
      const status = getErrorStatus(err);
      return res.status(status === 429 ? 429 : 500).json({
        ok: false,
        error: 'Could not generate AI teacher voice right now.',
        details,
      });
    }
  });

  const SUPPORTED_DICTATION_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
  const MAX_DICTATION_IMAGE_BASE64_LENGTH = 16_000_000;

  const parseDictationImageInput = (
    rawImageInput: unknown,
    rawMimeType: unknown,
  ): { imageBase64: string; mimeType: string } | { error: string; details: string } => {
    const trimmed = typeof rawImageInput === 'string' ? rawImageInput.trim() : '';
    let detectedDataUrlMime = '';
    let imageBase64 = trimmed;

    if (trimmed.startsWith('data:')) {
      const commaIdx = trimmed.indexOf(',');
      if (commaIdx !== -1) {
        const header = trimmed.slice(5, commaIdx);
        detectedDataUrlMime = header.split(';')[0].trim().toLowerCase();
        imageBase64 = trimmed.slice(commaIdx + 1);
      }
    }
    imageBase64 = imageBase64.replace(/\s+/g, '');

    const candidateMime =
      typeof rawMimeType === 'string' && rawMimeType.trim()
        ? rawMimeType.split(';')[0].trim().toLowerCase()
        : detectedDataUrlMime;
    const normalizedMime = candidateMime === 'image/jpg' ? 'image/jpeg' : candidateMime;

    if (!SUPPORTED_DICTATION_IMAGE_MIME_TYPES.has(normalizedMime)) {
      return {
        error: 'Unsupported image format. Please upload a JPEG, PNG, or WebP photo.',
        details: `Unsupported mimeType "${candidateMime || 'missing'}". Allowed: image/jpeg, image/png, image/webp.`,
      };
    }
    if (!imageBase64 || imageBase64.length < 64) {
      return {
        error: 'No readable image was received. Please upload or snap a photo first.',
        details: `imageBase64 was empty or too short (${imageBase64.length} chars).`,
      };
    }
    if (imageBase64.length > MAX_DICTATION_IMAGE_BASE64_LENGTH) {
      return {
        error: 'The uploaded photo is too large (max ~15MB base64). Please use a smaller photo.',
        details: `imageBase64 length ${imageBase64.length} exceeds ${MAX_DICTATION_IMAGE_BASE64_LENGTH} chars.`,
      };
    }
    return { imageBase64, mimeType: normalizedMime };
  };

  type ValidDictationErrorTag =
    | 'missing-ed-s'
    | 'silent-letter'
    | 'vowel-swap'
    | 'consonant-swap'
    | 'capital-punctuation'
    | 'missing-or-extra-word'
    | 'spelling';

  const DICTATION_ERROR_TAG_LABELS: Record<ValidDictationErrorTag, string> = {
    'missing-ed-s': 'Missing -ed / -s Ending',
    'silent-letter': 'Silent Letter',
    'vowel-swap': 'Vowel Swap',
    'consonant-swap': 'Consonant Swap',
    'capital-punctuation': 'Capital & Punctuation',
    'missing-or-extra-word': 'Missing or Extra Word',
    spelling: 'Spelling Slip',
  };

  const buildFallbackWordDiffs = (
    targetText: string,
    studentText: string,
  ): Array<{ target: string; heardOrTyped: string; status: 'correct' | 'wrong' | 'missing' | 'extra' }> => {
    const targetTokens = targetText.split(/\s+/).filter(Boolean);
    const studentTokens = studentText.split(/\s+/).filter(Boolean);
    const m = targetTokens.length;
    const n = studentTokens.length;
    if (m === 0 && n === 0) return [];
    if (m > 350 || n > 350) {
      return targetTokens.map((tok, i) => {
        const sTok = studentTokens[i] ?? '';
        return {
          target: tok,
          heardOrTyped: sTok,
          status: sTok === tok ? 'correct' : sTok ? 'wrong' : 'missing',
        };
      });
    }

    const dp: number[][] = Array.from({ length: m + 1 }, () => Array<number>(n + 1).fill(0));
    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        if (targetTokens[i] === studentTokens[j]) {
          dp[i][j] = 1 + dp[i + 1][j + 1];
        } else {
          dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
        }
      }
    }

    const diffs: Array<{ target: string; heardOrTyped: string; status: 'correct' | 'wrong' | 'missing' | 'extra' }> = [];
    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (targetTokens[i] === studentTokens[j]) {
        diffs.push({ target: targetTokens[i], heardOrTyped: studentTokens[j], status: 'correct' });
        i++;
        j++;
      } else if (dp[i + 1][j] === dp[i][j + 1]) {
        diffs.push({ target: targetTokens[i], heardOrTyped: studentTokens[j], status: 'wrong' });
        i++;
        j++;
      } else if (dp[i + 1][j] > dp[i][j + 1]) {
        diffs.push({ target: targetTokens[i], heardOrTyped: '', status: 'missing' });
        i++;
      } else {
        diffs.push({ target: '', heardOrTyped: studentTokens[j], status: 'extra' });
        j++;
      }
    }
    while (i < m) {
      diffs.push({ target: targetTokens[i], heardOrTyped: '', status: 'missing' });
      i++;
    }
    while (j < n) {
      diffs.push({ target: '', heardOrTyped: studentTokens[j], status: 'extra' });
      j++;
    }
    return diffs;
  };

  app.post('/api/dictation/extract', async (req, res) => {
    try {
      const { client: ai, error: clientError } = getGeminiClient();
      if (!ai) {
        return res.status(500).json({
          error: 'The Gemini API key is not configured on the server yet.',
          details: clientError || 'process.env.GEMINI_API_KEY is missing or still set to the placeholder value.',
        });
      }

      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object') {
        return res.status(400).json({
          error: 'Invalid request payload.',
          details: 'Request body must be a JSON object.',
        });
      }

      const parsedImage = parseDictationImageInput(body.imageBase64, body.mimeType);
      if ('error' in parsedImage) {
        return res.status(400).json(parsedImage);
      }

      const requestedMode = body.mode === 'passage' ? 'passage' : null;

      const extractPrompt =
        requestedMode === 'passage'
          ? [
              'Extract ONLY the English reading passage from this Hong Kong primary school book page or reading worksheet photo.',
              '',
              'STRICT EXTRACTION RULES:',
              '1. Ignore Chinese headers, instructions, school names, dates, page numbers, teacher ticks/stamps, score boxes, comprehension questions, or student name/class lines.',
              '2. Preserve the exact English reading passage wording, paragraph flow, capitals, and punctuation in "extractedText".',
              '3. Keep "detectedMode" as "passage".',
              '4. Suggest a short, kid-friendly English title in "suggestedTitle" (3-6 words, e.g. "A Sunny Picnic" or "My Trip to Tai O").',
              '5. If there is no readable English reading passage in the photo, return "" for "extractedText".',
              '',
              'Return ONLY valid JSON with these exact keys:',
              '{',
              '  "extractedText": "clean English reading passage",',
              '  "detectedMode": "passage",',
              '  "suggestedTitle": "short English title"',
              '}',
            ].join('\n')
          : [
              'Extract ONLY the English dictation words, phrases, or passage from this Hong Kong primary school worksheet photo.',
              '',
              'STRICT EXTRACTION RULES:',
              '1. Ignore Chinese headers, instructions, school names, dates, page numbers, teacher ticks/stamps, score boxes, or student name/class lines.',
              '2. Decide whether the worksheet shows:',
              '   - "word-list": a list of vocabulary words or short phrases (put each item on its own newline in "extractedText", stripping leading item numbers like "1.", "(1)", or bullet dots).',
              '   - "passage": connected sentences or a paragraph (preserve exact English wording, capitals, and punctuation in "extractedText").',
              '3. Keep the English spelling and punctuation faithful to the printed worksheet.',
              '4. Suggest a short, kid-friendly English title in "suggestedTitle" (3-6 words, e.g. "Unit 4 Weather Vocabulary" or "Trip to Ocean Park").',
              '5. If there is no readable English dictation text in the photo, return "" for "extractedText".',
              '',
              'Return ONLY valid JSON with these exact keys:',
              '{',
              '  "extractedText": "clean English words separated by \\n or clean English passage",',
              '  "detectedMode": "passage" | "word-list",',
              '  "suggestedTitle": "short English title"',
              '}',
            ].join('\n');

      const systemInstructionText =
        requestedMode === 'passage'
          ? 'You are an accurate OCR assistant for Hong Kong primary school English reading passages and storybooks. Extract only the clean English reading passage text and ignore Chinese headers, dates, page numbers, comprehension exercises, teacher marks, and student name lines.'
          : 'You are an accurate OCR assistant for Hong Kong primary school English dictation handouts (默書紙). Extract only the clean English dictation target text and ignore Chinese headers, dates, page numbers, teacher marks, and student name lines.';

      const callExtractModel = async (
        model: string,
        timeoutMs: number,
        useLowThinking: boolean,
      ) => {
        const config: Record<string, unknown> = {
          systemInstruction: systemInstructionText,
          responseMimeType: 'application/json',
        };
        if (useLowThinking) {
          config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
        }
        const response = await withTimeout(
          (signal) =>
            ai.models.generateContent({
              model,
              contents: {
                parts: [
                  {
                    inlineData: {
                      mimeType: parsedImage.mimeType,
                      data: parsedImage.imageBase64,
                    },
                  },
                  { text: extractPrompt },
                ],
              },
              config: {
                ...config,
                abortSignal: signal,
              },
            }),
          timeoutMs,
          `Gemini dictation OCR (${model})`,
        );
        return (response.text ?? '').trim();
      };

      let responseText = '';
      let modelUsed = '';
      let lastModelErr: unknown = null;

      for (let i = 0; i < EVALUATE_MODEL_CHAIN.length; i++) {
        const candidateModel = EVALUATE_MODEL_CHAIN[i];
        try {
          try {
            responseText = await callExtractModel(candidateModel, 20_000, true);
          } catch (thinkingErr) {
            const errStatus = getErrorStatus(thinkingErr);
            const errMsg = extractErrorDetails(thinkingErr).toLowerCase();
            if (errStatus === 400 && errMsg.includes('thinking')) {
              responseText = await callExtractModel(candidateModel, 18_000, false);
            } else {
              throw thinkingErr;
            }
          }
          modelUsed = candidateModel;
          break;
        } catch (modelErr) {
          lastModelErr = modelErr;
          const status = getErrorStatus(modelErr);
          const msg = extractErrorDetails(modelErr).toLowerCase();
          const shouldSwitch =
            status === 503 ||
            status === 429 ||
            status === 500 ||
            status === 404 ||
            msg.includes('503') ||
            msg.includes('429') ||
            msg.includes('500') ||
            msg.includes('unavailable') ||
            msg.includes('resource_exhausted') ||
            msg.includes('rate limit') ||
            msg.includes('timed out');

          const hasNext = i < EVALUATE_MODEL_CHAIN.length - 1;
          if (!shouldSwitch || !hasNext) {
            throw modelErr;
          }
          console.warn(
            `Dictation extract model ${candidateModel} failed (status=${status ?? 'unknown'}, msg=${msg}). Switching to ${EVALUATE_MODEL_CHAIN[i + 1]}...`,
          );
          await sleep(1000);
        }
      }

      if (!responseText) {
        if (lastModelErr) throw lastModelErr;
        return res.status(502).json({
          error: 'Could not read the dictation handout right now. Please try again.',
          details: 'Model returned empty response.text.',
        });
      }

      const parsed = parseModelJsonObject(responseText);
      if (!parsed) {
        return res.status(502).json({
          error: 'The handout reader returned invalid JSON. Please try again.',
          details: 'Model JSON output could not be parsed as an object.',
        });
      }

      const extractedText =
        typeof parsed.extractedText === 'string' ? parsed.extractedText.trim().slice(0, 1500) : '';
      if (!extractedText) {
        return res.status(422).json({
          error: 'No clear English dictation text was found in that photo. Please take a sharper, closer picture of the English section.',
          details: 'extractedText was empty after OCR.',
        });
      }

      const detectedMode: 'passage' | 'word-list' =
        parsed.detectedMode === 'word-list'
          ? 'word-list'
          : parsed.detectedMode === 'passage'
            ? 'passage'
            : extractedText.includes('\n') && !/[.!?]/.test(extractedText)
              ? 'word-list'
              : 'passage';

      const suggestedTitle =
        typeof parsed.suggestedTitle === 'string' && parsed.suggestedTitle.trim()
          ? parsed.suggestedTitle.trim().slice(0, 80)
          : detectedMode === 'word-list'
            ? 'My Dictation Word List'
            : 'My Dictation Passage';

      return res.status(200).json({
        ok: true,
        extractedText,
        detectedMode,
        suggestedTitle,
        modelUsed,
      });
    } catch (err) {
      console.error('Dictation extract error:', err);
      const details = extractErrorDetails(err);
      if (isRateLimitError(err)) {
        return res.status(429).json({
          error: 'Our handout reader is busy right now (rate limit). Please wait a few seconds and try again.',
          details,
        });
      }
      const status = getErrorStatus(err);
      if (status === 400 || status === 403) {
        return res.status(status).json({
          error: 'Gemini rejected the handout OCR request or API key.',
          details,
        });
      }
      return res.status(500).json({
        error: 'Something went wrong while reading the handout photo. Please try again.',
        details,
      });
    }
  });

  app.post('/api/dictation/grade', async (req, res) => {
    try {
      const { client: ai, error: clientError } = getGeminiClient();
      if (!ai) {
        return res.status(500).json({
          error: 'The Gemini API key is not configured on the server yet.',
          details: clientError || 'process.env.GEMINI_API_KEY is missing or still set to the placeholder value.',
        });
      }

      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object') {
        return res.status(400).json({
          error: 'Invalid request payload.',
          details: 'Request body must be a JSON object.',
        });
      }

      const level = typeof body.level === 'string' ? body.level.trim() : '';
      const mode = typeof body.mode === 'string' ? body.mode.trim() : '';
      const targetText = typeof body.targetText === 'string' ? body.targetText.trim() : '';
      const submissionType = typeof body.submissionType === 'string' ? body.submissionType.trim() : '';
      const typedText = typeof body.typedText === 'string' ? body.typedText.trim() : '';

      if (!ALLOWED_LEVELS.has(level)) {
        return res.status(400).json({
          error: 'Invalid primary level selected.',
          details: `Unsupported level "${level}". Expected P1, P2, P3, P4, P5, or P6.`,
        });
      }
      if (mode !== 'passage' && mode !== 'word-list') {
        return res.status(400).json({
          error: 'Invalid dictation mode.',
          details: `Unsupported mode "${mode}". Expected "passage" or "word-list".`,
        });
      }
      if (!targetText || targetText.length > 1500) {
        return res.status(400).json({
          error: 'Target dictation text is missing or too long.',
          details: 'targetText is empty or exceeds 1500 characters.',
        });
      }
      if (submissionType !== 'typed' && submissionType !== 'photo') {
        return res.status(400).json({
          error: 'Invalid submission type.',
          details: `Unsupported submissionType "${submissionType}". Expected "typed" or "photo".`,
        });
      }

      let parsedPhoto: { imageBase64: string; mimeType: string } | null = null;
      if (submissionType === 'typed') {
        if (!typedText || typedText.length > 2500) {
          return res.status(400).json({
            error: 'Please type your dictation answer before submitting.',
            details: 'typedText is empty or exceeds 2500 characters.',
          });
        }
      } else {
        const photoCheck = parseDictationImageInput(body.imageBase64, body.mimeType);
        if ('error' in photoCheck) {
          return res.status(400).json(photoCheck);
        }
        parsedPhoto = photoCheck;
      }

      const levelProfile = getLevelGradingProfile(level);
      const isLowerPrimary = level === 'P1' || level === 'P2';

      const gradePrompt = [
        `Grade this Hong Kong ${levelProfile.bandLabel} student's English Dictation (${mode}) under ${levelProfile.rubricBadgeLabel}.`,
        `Age-calibrated encouragement tone: ${levelProfile.readAloudExpectation}`,
        '',
        `TARGET DICTATION TEXT (${mode}):`,
        '"""',
        targetText,
        '"""',
        '',
        submissionType === 'photo'
          ? [
              'SUBMISSION TYPE: HANDWRITTEN PAPER PHOTO.',
              'CRITICAL HANDWRITING TRANSCRIPTION RULE:',
              '- First, carefully read the student\'s handwritten English on the paper photo and record it in "transcribedStudentText" EXACTLY as written.',
              '- DO NOT silently auto-correct spelling mistakes, missing "-ed" or "-s" endings, swapped vowels/consonants, wrong capital letters, or missing/wrong punctuation!',
              '- Ignore any Chinese headers, date lines, student name/class, or grid numbers; transcribe only the English dictation lines the student wrote.',
            ].join('\n')
          : [
              'SUBMISSION TYPE: TYPED TEXT.',
              'STUDENT TYPED TEXT (use this exact text verbatim as "transcribedStudentText"):',
              '"""',
              typedText,
              '"""',
            ].join('\n'),
        '',
        'GRADING & DIAGNOSTIC TAGGING RULES:',
        '1. Compare "transcribedStudentText" word-by-word against the TARGET DICTATION TEXT.',
        mode === 'word-list'
          ? '2. For a word-list, match each dictated word/phrase in order (ignoring harmless extra blank lines or item numbering if present).'
          : '2. For a passage, check spelling, endings, capitalization, punctuation (.,?!\'"\'), and missing/extra words.',
        '3. Tag EVERY mistake with ONE of these exact "tag" values:',
        '   - "missing-ed-s": dropped or wrong -ed / -s / -es / -ing verb/plural ending (e.g. "walk" for "walked", "book" for "books").',
        '   - "silent-letter": dropped or misplaced silent letter (e.g. "lisen" for "listen", "nite" for "night", "iland" for "island", "clim" for "climb").',
        '   - "vowel-swap": confused vowel sound/letter (e.g. "ship" for "sheep", "man" for "men", "botle" or "frend").',
        '   - "consonant-swap": confused consonant/cluster (e.g. b/d, l/r, v/w, f/th, c/s, missing final -t/-d/-k).',
        '   - "capital-punctuation": missing or wrong capital letter, full stop, comma, question mark, exclamation mark, or apostrophe.',
        '   - "missing-or-extra-word": omitted a target word or inserted an extra word.',
        '   - "spelling": any other spelling error (e.g. double letters, letter order swap).',
        '4. For each mistake, write:',
        '   - "tagLabel": short friendly badge label (e.g. "Missing -ed Ending", "Silent Letter", "Vowel Swap", "Consonant Swap", "Capital & Punctuation", "Missing Word", "Spelling Slip").',
        `   - "explanation": 1 clear, encouraging ${isLowerPrimary ? 'extra-gentle P1-P2 ' : ''}kid-friendly sentence showing what changed.`,
        '   - "tip": 1 tiny phonics, chunking, or memory trick so the student remembers it next time.',
        '5. Populate "wordDiffs" sequentially aligning target tokens and student tokens with status "correct" | "wrong" | "missing" | "extra".',
        '6. Highlight 1–3 concrete "superWins" (specific tricky words, endings, or punctuation the student spelled or wrote accurately).',
        '7. Compute "accuracyPercent" (integer 0-100), "overallScore" (number 0-10 with 1 decimal max, matching accuracy), and "overallStars" (0.5-5.0 in 0.5 steps, or 0 if blank).',
        '',
        'Return ONLY valid JSON with these exact keys:',
        '{',
        '  "accuracyPercent": integer 0-100,',
        '  "overallScore": number 0-10,',
        '  "overallStars": number 0-5 in 0.5 steps,',
        '  "transcribedStudentText": "exact verbatim text written or typed by the student",',
        '  "summaryPraise": "1 warm, encouraging sentence tailored to the student\'s grade level",',
        '  "shortTip": "1 concise, actionable study tip for their next dictation",',
        '  "mistakes": [',
        '    {',
        '      "targetWord": "exact target word or punctuation context",',
        '      "studentAttempt": "what the student wrote or (missing)",',
        '      "tag": "missing-ed-s" | "silent-letter" | "vowel-swap" | "consonant-swap" | "capital-punctuation" | "missing-or-extra-word" | "spelling",',
        '      "tagLabel": "friendly badge label",',
        '      "explanation": "1 short kid-friendly explanation",',
        '      "tip": "1 short phonics or spelling memory tip"',
        '    }',
        '  ],',
        '  "wordDiffs": [',
        '    {',
        '      "target": "target token or empty string if extra",',
        '      "heardOrTyped": "student token or empty string if missing",',
        '      "status": "correct" | "wrong" | "missing" | "extra"',
        '    }',
        '  ],',
        '  "superWins": [',
        '    { "label": "Short Win Title", "detail": "Concrete praise on a word or skill nailed" }',
        '  ]',
        '}',
      ].join('\n');

      const systemInstructionText = `Act as a kind, sharp-eyed Hong Kong ${levelProfile.bandLabel} English teacher grading a weekly dictation (默書) under ${levelProfile.rubricBadgeLabel}. When reading handwriting from a photo, transcribe EVERY character and punctuation mark literally as written without auto-correcting errors. Provide accurate word-by-word diffs, clear HK ESL diagnostic tags, and joyful, age-calibrated encouragement.`;

      const parts =
        submissionType === 'photo' && parsedPhoto
          ? [
              {
                inlineData: {
                  mimeType: parsedPhoto.mimeType,
                  data: parsedPhoto.imageBase64,
                },
              },
              { text: gradePrompt },
            ]
          : [{ text: gradePrompt }];

      const callGradeModel = async (
        model: string,
        timeoutMs: number,
        useLowThinking: boolean,
      ) => {
        const config: Record<string, unknown> = {
          systemInstruction: systemInstructionText,
          responseMimeType: 'application/json',
        };
        if (useLowThinking) {
          config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
        }
        const response = await withTimeout(
          (signal) =>
            ai.models.generateContent({
              model,
              contents: { parts },
              config: {
                ...config,
                abortSignal: signal,
              },
            }),
          timeoutMs,
          `Gemini dictation grading (${model})`,
        );
        return (response.text ?? '').trim();
      };

      let responseText = '';
      let modelUsed = '';
      let lastModelErr: unknown = null;

      for (let i = 0; i < EVALUATE_MODEL_CHAIN.length; i++) {
        const candidateModel = EVALUATE_MODEL_CHAIN[i];
        try {
          try {
            responseText = await callGradeModel(candidateModel, 25_000, true);
          } catch (thinkingErr) {
            const errStatus = getErrorStatus(thinkingErr);
            const errMsg = extractErrorDetails(thinkingErr).toLowerCase();
            if (errStatus === 400 && errMsg.includes('thinking')) {
              responseText = await callGradeModel(candidateModel, 22_000, false);
            } else {
              throw thinkingErr;
            }
          }
          modelUsed = candidateModel;
          break;
        } catch (modelErr) {
          lastModelErr = modelErr;
          const status = getErrorStatus(modelErr);
          const msg = extractErrorDetails(modelErr).toLowerCase();
          const shouldSwitch =
            status === 503 ||
            status === 429 ||
            status === 500 ||
            status === 404 ||
            msg.includes('503') ||
            msg.includes('429') ||
            msg.includes('500') ||
            msg.includes('unavailable') ||
            msg.includes('resource_exhausted') ||
            msg.includes('rate limit') ||
            msg.includes('timed out');

          const hasNext = i < EVALUATE_MODEL_CHAIN.length - 1;
          if (!shouldSwitch || !hasNext) {
            throw modelErr;
          }
          console.warn(
            `Dictation grade model ${candidateModel} failed (status=${status ?? 'unknown'}, msg=${msg}). Switching to ${EVALUATE_MODEL_CHAIN[i + 1]}...`,
          );
          await sleep(1000);
        }
      }

      if (!responseText) {
        if (lastModelErr) throw lastModelErr;
        return res.status(502).json({
          error: 'The dictation grader returned an empty response. Please try again.',
          details: 'Model returned empty response.text.',
        });
      }

      const parsed = parseModelJsonObject(responseText);
      if (!parsed) {
        return res.status(502).json({
          error: 'The dictation grader returned invalid JSON. Please try again.',
          details: 'Model JSON output could not be parsed as an object.',
        });
      }

      const transcribedStudentText =
        submissionType === 'typed'
          ? typedText
          : typeof parsed.transcribedStudentText === 'string'
            ? parsed.transcribedStudentText.trim().slice(0, 2500)
            : '';

      const validTags = new Set<ValidDictationErrorTag>([
        'missing-ed-s',
        'silent-letter',
        'vowel-swap',
        'consonant-swap',
        'capital-punctuation',
        'missing-or-extra-word',
        'spelling',
      ]);

      const mistakes: Array<{
        id: string;
        targetWord: string;
        studentAttempt: string;
        tag: ValidDictationErrorTag;
        tagLabel: string;
        explanation: string;
        tip: string;
      }> = [];

      if (Array.isArray(parsed.mistakes)) {
        for (const item of parsed.mistakes) {
          if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
          const rec = item as Record<string, unknown>;
          const targetWord = typeof rec.targetWord === 'string' ? rec.targetWord.trim() : '';
          if (!targetWord) continue;
          const rawTag = typeof rec.tag === 'string' ? rec.tag.trim().toLowerCase() : '';
          const tag: ValidDictationErrorTag = validTags.has(rawTag as ValidDictationErrorTag)
            ? (rawTag as ValidDictationErrorTag)
            : 'spelling';
          const studentAttempt =
            typeof rec.studentAttempt === 'string' && rec.studentAttempt.trim()
              ? rec.studentAttempt.trim()
              : '(missing)';
          mistakes.push({
            id: `mistake-${mistakes.length + 1}`,
            targetWord,
            studentAttempt,
            tag,
            tagLabel:
              typeof rec.tagLabel === 'string' && rec.tagLabel.trim()
                ? rec.tagLabel.trim()
                : DICTATION_ERROR_TAG_LABELS[tag],
            explanation:
              typeof rec.explanation === 'string' && rec.explanation.trim()
                ? rec.explanation.trim()
                : `Check the letters in "${targetWord}" carefully.`,
            tip:
              typeof rec.tip === 'string' && rec.tip.trim()
                ? rec.tip.trim()
                : `Break "${targetWord}" into smaller sound chunks when practicing.`,
          });
          if (mistakes.length >= 60) break;
        }
      }

      const validStatuses = new Set(['correct', 'wrong', 'missing', 'extra']);
      const parsedWordDiffs: Array<{
        target: string;
        heardOrTyped: string;
        status: 'correct' | 'wrong' | 'missing' | 'extra';
      }> = [];

      if (Array.isArray(parsed.wordDiffs)) {
        for (const item of parsed.wordDiffs) {
          if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
          const rec = item as Record<string, unknown>;
          const rawStatus = typeof rec.status === 'string' ? rec.status.trim().toLowerCase() : '';
          if (!validStatuses.has(rawStatus)) continue;
          const status = rawStatus as 'correct' | 'wrong' | 'missing' | 'extra';
          const target = typeof rec.target === 'string' ? rec.target.trim() : '';
          const heardOrTyped = typeof rec.heardOrTyped === 'string' ? rec.heardOrTyped.trim() : '';
          if (!target && !heardOrTyped) continue;
          parsedWordDiffs.push({ target, heardOrTyped, status });
          if (parsedWordDiffs.length >= 250) break;
        }
      }

      const wordDiffs =
        parsedWordDiffs.length > 0
          ? parsedWordDiffs
          : buildFallbackWordDiffs(targetText, transcribedStudentText);

      const fallbackAccuracy =
        wordDiffs.length > 0
          ? Math.round(
              (wordDiffs.filter((d) => d.status === 'correct').length / wordDiffs.length) * 100,
            )
          : transcribedStudentText
            ? 80
            : 0;
      const accuracyPercent = clampScore(parsed.accuracyPercent, 0, 100, fallbackAccuracy);
      const fallbackScore = Math.round((accuracyPercent / 10) * 10) / 10;
      const overallScore =
        typeof parsed.overallScore === 'number' && Number.isFinite(parsed.overallScore)
          ? Math.round(Math.min(10, Math.max(0, parsed.overallScore)) * 10) / 10
          : fallbackScore;
      const minStars = accuracyPercent === 0 ? 0 : 0.5;
      const overallStars = clampStars(parsed.overallStars, (overallScore / 10) * 5, minStars);

      const superWins = sanitizeSpokenSuperWins(parsed.superWins);
      if (superWins.length === 0 && accuracyPercent >= 50) {
        superWins.push({
          label: 'Dictation Effort',
          detail:
            accuracyPercent >= 90
              ? 'Strong spelling accuracy across your dictation!'
              : 'Great focus tackling tricky dictation words!',
        });
      }

      const summaryPraise =
        typeof parsed.summaryPraise === 'string' && parsed.summaryPraise.trim()
          ? parsed.summaryPraise.trim()
          : accuracyPercent >= 90
            ? 'Fantastic dictation work—your spelling and endings look super sharp!'
            : 'Nice effort on your weekly dictation! Review the tricky spots below and try once more.';

      const shortTip =
        typeof parsed.shortTip === 'string' && parsed.shortTip.trim()
          ? parsed.shortTip.trim()
          : 'Sound out each word slowly and double-check word endings (-ed, -s) and punctuation.';

      return res.status(200).json({
        accuracyPercent,
        overallScore,
        overallStars,
        rubricLabel: levelProfile.rubricBadgeLabel,
        transcribedStudentText,
        summaryPraise,
        shortTip,
        mistakes,
        wordDiffs,
        superWins,
        modelUsed,
      });
    } catch (err) {
      console.error('Dictation grade error:', err);
      const details = extractErrorDetails(err);
      if (isRateLimitError(err)) {
        return res.status(429).json({
          error: 'Our dictation coach is busy right now (rate limit). Please wait a few seconds and try again.',
          details,
        });
      }
      const status = getErrorStatus(err);
      if (status === 400 || status === 403) {
        return res.status(status).json({
          error: 'Gemini rejected the dictation grading request or API key.',
          details,
        });
      }
      return res.status(500).json({
        error: 'Something went wrong while grading your dictation. Please try again.',
        details,
      });
    }
  });

  app.post('/api/read-aloud/proofread', async (req, res) => {
    try {
      const { client: ai, error: clientError } = getGeminiClient();
      if (!ai) {
        return res.status(500).json({
          error: 'The Gemini API key is not configured on the server yet.',
          details: clientError || 'process.env.GEMINI_API_KEY is missing or still set to the placeholder value.',
        });
      }

      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object') {
        return res.status(400).json({
          error: 'Invalid request payload.',
          details: 'Request body must be a JSON object.',
        });
      }

      const text = typeof body.text === 'string' ? body.text.trim() : '';
      const rawLevel = typeof body.level === 'string' && body.level.trim() ? body.level.trim() : 'P3';

      if (!text) {
        return res.status(400).json({
          error: 'Please type or paste a reading passage before running Quick Check.',
          details: 'text is empty.',
        });
      }
      if (text.length > 1500) {
        return res.status(400).json({
          error: 'Your passage is over 1500 characters. Please shorten it slightly for Quick Check.',
          details: `text length ${text.length} exceeds 1500 characters.`,
        });
      }
      if (!ALLOWED_LEVELS.has(rawLevel)) {
        return res.status(400).json({
          error: 'Invalid primary level selected.',
          details: `Unsupported level "${rawLevel}". Expected P1, P2, P3, P4, P5, or P6.`,
        });
      }

      const levelProfile = getLevelGradingProfile(rawLevel);
      const isLowerPrimary = rawLevel === 'P1' || rawLevel === 'P2';

      const proofreadPrompt = [
        `Do a gentle, highlight-only Quick Check on this Hong Kong ${levelProfile.bandLabel} student's English reading passage before they read it aloud.`,
        '',
        'STUDENT PASSAGE:',
        '"""',
        text,
        '"""',
        '',
        'STRICT HIGHLIGHT-ONLY RULES:',
        '1. NEVER rewrite the student\'s passage, change their voice, or suggest stylistic rewrites.',
        '2. Return UP TO 6 gentle highlights focusing ONLY on:',
        '   - "spelling": clear spelling slips (e.g., "freind" -> "friend", "becuase" -> "because")',
        '   - "ending": missing -ed, -s, or -es endings (e.g., "walk yesterday" -> "walked yesterday", "two apple" -> "two apples")',
        '   - "punctuation": missing punctuation pauses that help when reading aloud (missing full stop, comma, or question mark)',
        '   - "grammar": common HK primary ESL grammar slips (e.g., "There have" -> "There are", "I very like" -> "I really like", "He go" -> "He goes")',
        '3. Every "original" MUST be copied verbatim (exact character-for-character substring from STUDENT PASSAGE, ideally 1 to 6 words) so it can be highlighted in-place.',
        '4. Every "suggestion" MUST replace ONLY that "original" snippet (never rewrite the whole sentence).',
        `5. Write each "reason" in 1 short, warm ${isLowerPrimary ? 'extra-gentle P1-P2 ' : ''}English sentence for a primary student (no Chinese characters).`,
        '6. Write "encouragement" as 1 warm, specific positive sentence praising their writing or readiness to read aloud.',
        '7. If the text already looks clear and accurate, return "highlights": [].',
        '',
        'Return ONLY valid JSON with these exact keys:',
        '{',
        '  "encouragement": "short 1-sentence positive comment",',
        '  "highlights": [',
        '    {',
        '      "id": "hl-1",',
        '      "original": "exact verbatim snippet from the passage",',
        '      "suggestion": "gentle replacement for only that snippet",',
        '      "reason": "1 short kid-friendly teacher note",',
        '      "category": "spelling" | "grammar" | "punctuation" | "ending"',
        '    }',
        '  ]',
        '}',
      ].join('\n');

      const systemInstructionText = `Act as a gentle, encouraging Hong Kong ${levelProfile.bandLabel} English teacher doing a highlight-only Quick Check before a student reads aloud. Never rewrite the student's text or change their voice and ideas. Return only JSON matching the requested schema, using 100% English.`;

      const callProofreadModel = async (
        model: string,
        timeoutMs: number,
        useLowThinking: boolean,
      ) => {
        const config: Record<string, unknown> = {
          systemInstruction: systemInstructionText,
          responseMimeType: 'application/json',
        };
        if (useLowThinking) {
          config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
        }
        const response = await withTimeout(
          (signal) =>
            ai.models.generateContent({
              model,
              contents: { parts: [{ text: proofreadPrompt }] },
              config: {
                ...config,
                abortSignal: signal,
              },
            }),
          timeoutMs,
          `Gemini Read Aloud quick check (${model})`,
        );
        return (response.text ?? '').trim();
      };

      let responseText = '';
      let modelUsed = '';
      let lastModelErr: unknown = null;

      for (let i = 0; i < EVALUATE_MODEL_CHAIN.length; i++) {
        const candidateModel = EVALUATE_MODEL_CHAIN[i];
        try {
          try {
            responseText = await callProofreadModel(candidateModel, 18_000, true);
          } catch (thinkingErr) {
            const errStatus = getErrorStatus(thinkingErr);
            const errMsg = extractErrorDetails(thinkingErr).toLowerCase();
            if (errStatus === 400 && errMsg.includes('thinking')) {
              responseText = await callProofreadModel(candidateModel, 16_000, false);
            } else {
              throw thinkingErr;
            }
          }
          modelUsed = candidateModel;
          break;
        } catch (modelErr) {
          lastModelErr = modelErr;
          const status = getErrorStatus(modelErr);
          const msg = extractErrorDetails(modelErr).toLowerCase();
          const shouldSwitch =
            status === 503 ||
            status === 429 ||
            status === 500 ||
            status === 404 ||
            msg.includes('503') ||
            msg.includes('429') ||
            msg.includes('500') ||
            msg.includes('unavailable') ||
            msg.includes('resource_exhausted') ||
            msg.includes('rate limit') ||
            msg.includes('timed out');

          const hasNext = i < EVALUATE_MODEL_CHAIN.length - 1;
          if (!shouldSwitch || !hasNext) {
            throw modelErr;
          }
          console.warn(
            `Read Aloud proofread model ${candidateModel} failed (status=${status ?? 'unknown'}, msg=${msg}). Switching to ${EVALUATE_MODEL_CHAIN[i + 1]}...`,
          );
          await sleep(1000);
        }
      }

      if (!responseText) {
        if (lastModelErr) throw lastModelErr;
        return res.status(502).json({
          error: 'Quick Check could not respond right now. Please try again.',
          details: 'Model returned empty response.text.',
        });
      }

      const parsed = parseModelJsonObject(responseText);
      if (!parsed) {
        return res.status(502).json({
          error: 'Quick Check returned invalid JSON. Please try again.',
          details: 'Model JSON output could not be parsed as an object.',
        });
      }

      const validCategories = new Set(['spelling', 'grammar', 'punctuation', 'ending']);
      const seenOriginals = new Set<string>();
      const highlights: Array<{
        id: string;
        original: string;
        suggestion: string;
        reason: string;
        category: 'spelling' | 'grammar' | 'punctuation' | 'ending';
      }> = [];

      if (Array.isArray(parsed.highlights)) {
        const lowerText = text.toLowerCase();
        for (const item of parsed.highlights) {
          if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
          const rec = item as Record<string, unknown>;
          const rawOriginal = typeof rec.original === 'string' ? rec.original.trim() : '';
          const suggestion = typeof rec.suggestion === 'string' ? rec.suggestion.trim() : '';
          if (!rawOriginal || !suggestion || rawOriginal === suggestion) continue;

          // Ensure original matches an exact substring in the student's text
          let matchedOriginal = '';
          if (text.includes(rawOriginal)) {
            matchedOriginal = rawOriginal;
          } else {
            const idx = lowerText.indexOf(rawOriginal.toLowerCase());
            if (idx !== -1) {
              matchedOriginal = text.slice(idx, idx + rawOriginal.length);
            }
          }
          if (!matchedOriginal || matchedOriginal === suggestion) continue;

          const dedupKey = matchedOriginal.toLowerCase();
          if (seenOriginals.has(dedupKey)) continue;
          seenOriginals.add(dedupKey);

          const rawCategory = typeof rec.category === 'string' ? rec.category.trim().toLowerCase() : '';
          const category = (
            validCategories.has(rawCategory) ? rawCategory : 'grammar'
          ) as 'spelling' | 'grammar' | 'punctuation' | 'ending';

          const reason =
            typeof rec.reason === 'string' && rec.reason.trim()
              ? rec.reason.trim().slice(0, 220)
              : `Try "${suggestion}" here for clearer reading.`;

          highlights.push({
            id: `hl-${highlights.length + 1}`,
            original: matchedOriginal,
            suggestion: suggestion.slice(0, 160),
            reason,
            category,
          });
          if (highlights.length >= 6) break;
        }
      }

      const encouragement =
        typeof parsed.encouragement === 'string' && parsed.encouragement.trim()
          ? parsed.encouragement.trim().slice(0, 220)
          : highlights.length === 0
            ? 'Your passage looks clear and ready to read aloud!'
            : 'Nice writing! Take a quick peek at the highlighted spots or read it aloud as-is.';

      return res.status(200).json({
        ok: true,
        encouragement,
        highlights,
        modelUsed,
      });
    } catch (err) {
      console.error('Read Aloud proofread error:', err);
      const details = extractErrorDetails(err);
      if (isRateLimitError(err)) {
        return res.status(429).json({
          error: 'Quick Check is busy right now (rate limit). Please wait a few seconds and try again.',
          details,
        });
      }
      const status = getErrorStatus(err);
      if (status === 400 || status === 403) {
        return res.status(status).json({
          error: 'Gemini rejected the Quick Check request or API key.',
          details,
        });
      }
      return res.status(500).json({
        error: 'Something went wrong during Quick Check. You can still save or read your passage right away!',
        details,
      });
    }
  });

  app.all('/api/*', (_req, res) => {
    res.status(404).json({
      error: 'API route not found.',
      details: 'The requested /api endpoint does not exist.',
    });
  });

  const httpServer = http.createServer(app);
  let viteServer: { middlewares: express.RequestHandler; close: () => Promise<void> } | null = null;

  if (process.env.NODE_ENV !== 'production') {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const viteReadyPromise: Promise<express.RequestHandler> = (async () => {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          hmr: disableHmr ? false : { server: httpServer },
          watch: disableHmr ? null : {},
        },
        appType: 'spa',
      });
      viteServer = vite;
      return vite.middlewares;
    })();

    viteReadyPromise.catch((err) => {
      console.error('Failed to initialize Vite dev middleware:', err);
    });

    app.use((req, res, next) => {
      viteReadyPromise
        .then((middlewares) => middlewares(req, res, next))
        .catch(next);
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api/')) {
      const details = extractErrorDetails(err);
      const errRec = err && typeof err === 'object' ? (err as Record<string, unknown>) : {};
      const status = getErrorStatus(err) ?? 400;
      const isPayloadTooLarge = status === 413 || errRec.type === 'entity.too.large';
      const isJsonSyntaxError =
        err instanceof SyntaxError || errRec.type === 'entity.parse.failed';

      if (isPayloadTooLarge) {
        return res.status(413).json({
          error: 'The uploaded audio recording is too large. Please try recording a shorter clip.',
          details,
        });
      }
      if (isJsonSyntaxError) {
        return res.status(400).json({
          error: 'Invalid JSON request payload.',
          details,
        });
      }
      return res.status(status >= 400 ? status : 500).json({
        error: 'The server could not process your request right now. Please try again.',
        details,
      });
    }
    next(err);
  });

  httpServer.on('error', (err) => {
    console.error('HTTP server error:', err);
    process.exit(1);
  });

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`Received ${signal}, shutting down SpeakQuest HK server...`);
    const forceExitTimer = setTimeout(() => process.exit(0), 2000);
    forceExitTimer.unref();
    httpServer.close(() => {
      if (viteServer) {
        void viteServer.close().finally(() => process.exit(0));
      } else {
        process.exit(0);
      }
    });
  };
  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`SpeakQuest HK unified server listening on http://0.0.0.0:${PORT}`);
    void getVoicesCatalog().then((catalog) => {
      console.log(`Loaded ${catalog.voices.length} TTS voices (source=${catalog.source})`);
    });
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
