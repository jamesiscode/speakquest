import type { DictationMode } from '../types/dictation';
import type { Level } from '../types/readAloud';

export const SAVED_DICTATIONS_KEY = 'speakquest_saved_dictations_v1';
export const SAVED_READ_ALOUDS_KEY = 'speakquest_saved_read_alouds_v1';
export const ATTEMPT_HISTORY_KEY = 'speakquest_attempt_history_v1';
export const GAMIFICATION_STORAGE_KEY = 'speakquest_gamification_v1';

const MAX_SAVED_DICTATIONS = 20;
const MAX_SAVED_READ_ALOUDS = 20;
const MAX_ATTEMPT_HISTORY = 40;
const UNSAFE_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export interface SavedDictation {
  id: string;
  title: string;
  level: Level;
  mode: DictationMode;
  text: string;
  createdAt: string;
  updatedAt: string;
  attemptCount: number;
  lastAccuracy?: number;
  bestAccuracy?: number;
}

export interface SavedReadAloud {
  id: string;
  level: Level;
  title: string;
  text: string;
  createdAt: string;
  updatedAt: string;
  attemptCount: number;
  lastScore?: number;
}

export interface PracticeAttempt {
  id: string;
  timestamp: string;
  activity: 'dictation' | 'read-aloud' | 'escape-room';
  level: Level;
  title: string;
  scoreOutOf10: number;
  stars?: number;
  accuracyPercent?: number;
  note?: string;
}

export interface UpsertSavedDictationInput {
  id?: string;
  title: string;
  level: Level;
  mode: DictationMode;
  text: string;
}

export interface UpsertSavedReadAloudInput {
  id?: string;
  level: Level;
  title: string;
  text: string;
}

export interface AppendAttemptInput {
  id?: string;
  timestamp?: string;
  activity: 'dictation' | 'read-aloud' | 'escape-room';
  level: Level;
  title: string;
  scoreOutOf10: number;
  stars?: number;
  accuracyPercent?: number;
  note?: string;
}

export type RankTitle =
  | 'Word Explorer'
  | 'Spelling Detective'
  | 'Sentence Star'
  | 'SpeakQuest Champion';

export type BadgeId =
  | 'first-steps'
  | 'fix-it-champion'
  | 'spelling-ace'
  | 'three-day-streak'
  | 'brave-speaker';

export interface BadgeDefinition {
  id: BadgeId;
  title: string;
  description: string;
}

export interface DictationPersonalBest {
  key: string;
  level: Level;
  title: string;
  bestAccuracy: number;
  bestScoreOutOf10: number;
  attemptCount: number;
  updatedAt: string;
}

export interface StudentGamificationState {
  stars: number;
  streakDays: number;
  lastPracticeDate: string | null;
  badges: BadgeId[];
  personalBests: Record<string, DictationPersonalBest>;
}

export const BADGE_DEFINITIONS: BadgeDefinition[] = [
  {
    id: 'first-steps',
    title: 'First Steps',
    description: 'Complete your first dictation, read-aloud, or escape room lock.',
  },
  {
    id: 'fix-it-champion',
    title: 'Fix-It Champion',
    description: 'Complete all 2x corrections on a dictation.',
  },
  {
    id: 'spelling-ace',
    title: 'Spelling Ace',
    description: 'Score 100% accuracy on any dictation.',
  },
  {
    id: 'three-day-streak',
    title: '3-Day Streak',
    description: 'Practise for 3 consecutive days.',
  },
  {
    id: 'brave-speaker',
    title: 'Brave Speaker',
    description: 'Complete a Read Aloud Studio session or Escape Room lock.',
  },
];

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function toSafeLevel(value: unknown): Level | null {
  if (
    value === 'P1' ||
    value === 'P2' ||
    value === 'P3' ||
    value === 'P4' ||
    value === 'P5' ||
    value === 'P6'
  ) {
    return value;
  }
  return null;
}

function toSafeMode(value: unknown): DictationMode | null {
  if (value === 'passage' || value === 'word-list') {
    return value;
  }
  return null;
}

function toSafeActivity(value: unknown): PracticeAttempt['activity'] | null {
  if (value === 'dictation' || value === 'read-aloud' || value === 'escape-room') {
    return value;
  }
  return null;
}

function toSafeIsoDate(value: unknown, fallback: string): string {
  if (typeof value === 'string' && value.trim() && !Number.isNaN(Date.parse(value))) {
    return value;
  }
  return fallback;
}

function toSafePercent(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return Math.round(Math.min(100, Math.max(0, value)));
}

function toSafeScoreOutOf10(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.round(Math.min(10, Math.max(0, value)) * 10) / 10;
}

function toSafeStars(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return Math.round(Math.min(5, Math.max(0, value)) * 2) / 2;
}

function createUniqueId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function normalizeTitleKey(title: string): string {
  return title.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function sanitizeSavedDictations(raw: unknown): SavedDictation[] {
  if (!Array.isArray(raw)) return [];
  const nowIso = new Date().toISOString();
  const seenIds = new Set<string>();
  const clean: SavedDictation[] = [];

  for (const item of raw) {
    if (!isPlainRecord(item)) continue;

    const rawId = typeof item.id === 'string' ? item.id.trim() : '';
    if (!rawId || UNSAFE_OBJECT_KEYS.has(rawId) || seenIds.has(rawId)) continue;

    const level = toSafeLevel(item.level);
    const mode = toSafeMode(item.mode);
    const rawText = typeof item.text === 'string' ? item.text.trim().slice(0, 1500) : '';
    if (!level || !mode || !rawText) continue;

    const title =
      typeof item.title === 'string' && item.title.trim()
        ? item.title.trim().slice(0, 80)
        : `${level} Weekly Dictation`;

    const createdAt = toSafeIsoDate(item.createdAt, nowIso);
    const updatedAt = toSafeIsoDate(item.updatedAt, createdAt);
    const attemptCount =
      typeof item.attemptCount === 'number' && Number.isFinite(item.attemptCount)
        ? Math.max(0, Math.floor(item.attemptCount))
        : 0;
    const lastAccuracy = toSafePercent(item.lastAccuracy);
    const bestAccuracy = toSafePercent(item.bestAccuracy);

    seenIds.add(rawId);
    const entry: SavedDictation = {
      id: rawId,
      title,
      level,
      mode,
      text: rawText,
      createdAt,
      updatedAt,
      attemptCount,
    };
    if (lastAccuracy !== undefined) entry.lastAccuracy = lastAccuracy;
    if (bestAccuracy !== undefined) {
      entry.bestAccuracy =
        lastAccuracy !== undefined ? Math.max(bestAccuracy, lastAccuracy) : bestAccuracy;
    } else if (lastAccuracy !== undefined) {
      entry.bestAccuracy = lastAccuracy;
    }

    clean.push(entry);
  }

  clean.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  return clean.slice(0, MAX_SAVED_DICTATIONS);
}

export function sanitizeAttemptHistory(raw: unknown): PracticeAttempt[] {
  if (!Array.isArray(raw)) return [];
  const nowIso = new Date().toISOString();
  const seenIds = new Set<string>();
  const clean: PracticeAttempt[] = [];

  for (const item of raw) {
    if (!isPlainRecord(item)) continue;

    const rawId = typeof item.id === 'string' ? item.id.trim() : '';
    if (!rawId || UNSAFE_OBJECT_KEYS.has(rawId) || seenIds.has(rawId)) continue;

    const activity = toSafeActivity(item.activity);
    const level = toSafeLevel(item.level);
    if (!activity || !level) continue;

    const title =
      typeof item.title === 'string' && item.title.trim()
        ? item.title.trim().slice(0, 120)
        : `${level} Practice`;

    const timestamp = toSafeIsoDate(item.timestamp, nowIso);
    const scoreOutOf10 = toSafeScoreOutOf10(item.scoreOutOf10);
    const stars = toSafeStars(item.stars);
    const accuracyPercent = toSafePercent(item.accuracyPercent);
    const note =
      typeof item.note === 'string' && item.note.trim()
        ? item.note.trim().slice(0, 140)
        : undefined;

    seenIds.add(rawId);
    const entry: PracticeAttempt = {
      id: rawId,
      timestamp,
      activity,
      level,
      title,
      scoreOutOf10,
    };
    if (stars !== undefined) entry.stars = stars;
    if (accuracyPercent !== undefined) entry.accuracyPercent = accuracyPercent;
    if (note !== undefined) entry.note = note;

    clean.push(entry);
  }

  clean.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
  return clean.slice(0, MAX_ATTEMPT_HISTORY);
}

export function loadSavedDictations(): SavedDictation[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVED_DICTATIONS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return sanitizeSavedDictations(parsed);
  } catch {
    return [];
  }
}

export function saveSavedDictations(items: SavedDictation[]): SavedDictation[] {
  const sanitized = sanitizeSavedDictations(items);
  if (typeof window === 'undefined') return sanitized;
  try {
    window.localStorage.setItem(SAVED_DICTATIONS_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore storage quota or private-browsing errors
  }
  return sanitized;
}

export function upsertSavedDictation(input: UpsertSavedDictationInput): SavedDictation[] {
  const trimmedText = input.text.trim().slice(0, 1500);
  if (!trimmedText) {
    return loadSavedDictations();
  }

  const title = (input.title.trim() || `${input.level} Weekly Dictation`).slice(0, 80);
  const nowIso = new Date().toISOString();
  const current = loadSavedDictations();
  const targetTitleKey = normalizeTitleKey(title);

  const matchIdx = current.findIndex((item) => {
    if (input.id && item.id === input.id) return true;
    return (
      item.level === input.level &&
      item.mode === input.mode &&
      normalizeTitleKey(item.title) === targetTitleKey
    );
  });

  let updatedList: SavedDictation[];
  if (matchIdx >= 0) {
    const existing = current[matchIdx];
    const updatedItem: SavedDictation = {
      ...existing,
      title,
      level: input.level,
      mode: input.mode,
      text: trimmedText,
      updatedAt: nowIso,
    };
    updatedList = [
      updatedItem,
      ...current.filter((_, idx) => idx !== matchIdx),
    ];
  } else {
    const newId =
      input.id && !UNSAFE_OBJECT_KEYS.has(input.id)
        ? input.id
        : createUniqueId('dict');
    const newItem: SavedDictation = {
      id: newId,
      title,
      level: input.level,
      mode: input.mode,
      text: trimmedText,
      createdAt: nowIso,
      updatedAt: nowIso,
      attemptCount: 0,
    };
    updatedList = [newItem, ...current];
  }

  return saveSavedDictations(updatedList.slice(0, MAX_SAVED_DICTATIONS));
}

export function deleteSavedDictation(id: string): SavedDictation[] {
  const current = loadSavedDictations();
  const next = current.filter((item) => item.id !== id);
  return saveSavedDictations(next);
}

export function recordDictationResultOnSaved(
  idOrMatch: string | { id?: string; level: Level; mode: DictationMode; title: string },
  accuracyPercent: number,
): SavedDictation[] {
  const current = loadSavedDictations();
  const safeAccuracy = Math.round(Math.min(100, Math.max(0, accuracyPercent)));
  const nowIso = new Date().toISOString();

  const matchIdx = current.findIndex((item) => {
    if (typeof idOrMatch === 'string') {
      return item.id === idOrMatch;
    }
    if (idOrMatch.id && item.id === idOrMatch.id) return true;
    return (
      item.level === idOrMatch.level &&
      item.mode === idOrMatch.mode &&
      normalizeTitleKey(item.title) === normalizeTitleKey(idOrMatch.title)
    );
  });

  if (matchIdx < 0) return current;

  const target = current[matchIdx];
  const updated: SavedDictation = {
    ...target,
    updatedAt: nowIso,
    attemptCount: target.attemptCount + 1,
    lastAccuracy: safeAccuracy,
    bestAccuracy:
      target.bestAccuracy !== undefined
        ? Math.max(target.bestAccuracy, safeAccuracy)
        : safeAccuracy,
  };

  const next = [updated, ...current.filter((_, idx) => idx !== matchIdx)];
  return saveSavedDictations(next);
}

export function sanitizeSavedReadAlouds(raw: unknown): SavedReadAloud[] {
  if (!Array.isArray(raw)) return [];
  const nowIso = new Date().toISOString();
  const seenIds = new Set<string>();
  const clean: SavedReadAloud[] = [];

  for (const item of raw) {
    if (!isPlainRecord(item)) continue;

    const rawId = typeof item.id === 'string' ? item.id.trim() : '';
    if (!rawId || UNSAFE_OBJECT_KEYS.has(rawId) || seenIds.has(rawId)) continue;

    const level = toSafeLevel(item.level);
    const rawText = typeof item.text === 'string' ? item.text.trim().slice(0, 1500) : '';
    if (!level || !rawText) continue;

    const title =
      typeof item.title === 'string' && item.title.trim()
        ? item.title.trim().slice(0, 80)
        : `${level} Custom Passage`;

    const createdAt = toSafeIsoDate(item.createdAt, nowIso);
    const updatedAt = toSafeIsoDate(item.updatedAt, createdAt);
    const attemptCount =
      typeof item.attemptCount === 'number' && Number.isFinite(item.attemptCount)
        ? Math.max(0, Math.floor(item.attemptCount))
        : 0;
    const lastScore =
      typeof item.lastScore === 'number' && Number.isFinite(item.lastScore)
        ? toSafeScoreOutOf10(item.lastScore)
        : undefined;

    seenIds.add(rawId);
    const entry: SavedReadAloud = {
      id: rawId,
      level,
      title,
      text: rawText,
      createdAt,
      updatedAt,
      attemptCount,
    };
    if (lastScore !== undefined) {
      entry.lastScore = lastScore;
    }

    clean.push(entry);
  }

  clean.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  return clean.slice(0, MAX_SAVED_READ_ALOUDS);
}

export function loadSavedReadAlouds(): SavedReadAloud[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVED_READ_ALOUDS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return sanitizeSavedReadAlouds(parsed);
  } catch {
    return [];
  }
}

export function saveSavedReadAlouds(items: SavedReadAloud[]): SavedReadAloud[] {
  const sanitized = sanitizeSavedReadAlouds(items);
  if (typeof window === 'undefined') return sanitized;
  try {
    window.localStorage.setItem(SAVED_READ_ALOUDS_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore storage quota or private-browsing errors
  }
  return sanitized;
}

export function upsertSavedReadAloud(input: UpsertSavedReadAloudInput): SavedReadAloud[] {
  const trimmedText = input.text.trim().slice(0, 1500);
  if (!trimmedText) {
    return loadSavedReadAlouds();
  }

  const title = (input.title.trim() || `${input.level} Custom Passage`).slice(0, 80);
  const nowIso = new Date().toISOString();
  const current = loadSavedReadAlouds();
  const targetTitleKey = normalizeTitleKey(title);

  const matchIdx = current.findIndex((item) => {
    if (input.id && item.id === input.id) return true;
    return item.level === input.level && normalizeTitleKey(item.title) === targetTitleKey;
  });

  let updatedList: SavedReadAloud[];
  if (matchIdx >= 0) {
    const existing = current[matchIdx];
    const updatedItem: SavedReadAloud = {
      ...existing,
      level: input.level,
      title,
      text: trimmedText,
      updatedAt: nowIso,
    };
    updatedList = [
      updatedItem,
      ...current.filter((_, idx) => idx !== matchIdx),
    ];
  } else {
    const newId =
      input.id && !UNSAFE_OBJECT_KEYS.has(input.id)
        ? input.id
        : createUniqueId('ra');
    const newItem: SavedReadAloud = {
      id: newId,
      level: input.level,
      title,
      text: trimmedText,
      createdAt: nowIso,
      updatedAt: nowIso,
      attemptCount: 0,
    };
    updatedList = [newItem, ...current];
  }

  return saveSavedReadAlouds(updatedList.slice(0, MAX_SAVED_READ_ALOUDS));
}

export function deleteSavedReadAloud(id: string): SavedReadAloud[] {
  const current = loadSavedReadAlouds();
  const next = current.filter((item) => item.id !== id);
  return saveSavedReadAlouds(next);
}

export function recordReadAloudResultOnSaved(
  idOrMatch: string | { id?: string; level: Level; title: string },
  scoreOutOf10: number,
): SavedReadAloud[] {
  const current = loadSavedReadAlouds();
  const safeScore = toSafeScoreOutOf10(scoreOutOf10);
  const nowIso = new Date().toISOString();

  const matchIdx = current.findIndex((item) => {
    if (typeof idOrMatch === 'string') {
      return item.id === idOrMatch;
    }
    if (idOrMatch.id && item.id === idOrMatch.id) return true;
    return (
      item.level === idOrMatch.level &&
      normalizeTitleKey(item.title) === normalizeTitleKey(idOrMatch.title)
    );
  });

  if (matchIdx < 0) return current;

  const target = current[matchIdx];
  const updated: SavedReadAloud = {
    ...target,
    updatedAt: nowIso,
    attemptCount: target.attemptCount + 1,
    lastScore: safeScore,
  };

  const next = [updated, ...current.filter((_, idx) => idx !== matchIdx)];
  return saveSavedReadAlouds(next);
}

export function loadAttemptHistory(): PracticeAttempt[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(ATTEMPT_HISTORY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return sanitizeAttemptHistory(parsed);
  } catch {
    return [];
  }
}

export function saveAttemptHistory(items: PracticeAttempt[]): PracticeAttempt[] {
  const sanitized = sanitizeAttemptHistory(items);
  if (typeof window === 'undefined') return sanitized;
  try {
    window.localStorage.setItem(ATTEMPT_HISTORY_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore storage quota or private-browsing errors
  }
  return sanitized;
}

export function appendAttemptHistory(attempt: AppendAttemptInput): PracticeAttempt[] {
  const nowIso = new Date().toISOString();
  const current = loadAttemptHistory();
  const entry: PracticeAttempt = {
    id:
      attempt.id && !UNSAFE_OBJECT_KEYS.has(attempt.id)
        ? attempt.id
        : createUniqueId('att'),
    timestamp: toSafeIsoDate(attempt.timestamp, nowIso),
    activity: attempt.activity,
    level: attempt.level,
    title: (attempt.title.trim() || `${attempt.level} Practice`).slice(0, 120),
    scoreOutOf10: toSafeScoreOutOf10(attempt.scoreOutOf10),
  };

  const stars = toSafeStars(attempt.stars);
  if (stars !== undefined) entry.stars = stars;

  const accuracy = toSafePercent(attempt.accuracyPercent);
  if (accuracy !== undefined) entry.accuracyPercent = accuracy;

  if (typeof attempt.note === 'string' && attempt.note.trim()) {
    entry.note = attempt.note.trim().slice(0, 140);
  }

  const next = [entry, ...current].slice(0, MAX_ATTEMPT_HISTORY);
  return saveAttemptHistory(next);
}

export function getDefaultGamificationState(): StudentGamificationState {
  return {
    stars: 0,
    streakDays: 0,
    lastPracticeDate: null,
    badges: [],
    personalBests: {},
  };
}

export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getPreviousLocalDateString(dateStr: string): string {
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return '';
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const dt = new Date(year, month, day - 1);
  return getLocalDateString(dt);
}

function isValidLocalDateString(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function toSafeBadgeId(value: unknown): BadgeId | null {
  if (
    value === 'first-steps' ||
    value === 'fix-it-champion' ||
    value === 'spelling-ace' ||
    value === 'three-day-streak' ||
    value === 'brave-speaker'
  ) {
    return value;
  }
  return null;
}

export function makeDictationPersonalBestKey(level: Level, title: string): string {
  const normalized = normalizeTitleKey(title) || 'weekly dictation';
  return `${level}::${normalized}`.slice(0, 140);
}

export function getRankInfo(stars: number): {
  title: RankTitle;
  minStars: number;
  nextTitle: RankTitle | null;
  nextThreshold: number | null;
  progressPercent: number;
} {
  const safeStars = Math.max(0, Math.floor(stars));
  if (safeStars >= 300) {
    return {
      title: 'SpeakQuest Champion',
      minStars: 300,
      nextTitle: null,
      nextThreshold: null,
      progressPercent: 100,
    };
  }
  if (safeStars >= 150) {
    return {
      title: 'Sentence Star',
      minStars: 150,
      nextTitle: 'SpeakQuest Champion',
      nextThreshold: 300,
      progressPercent: Math.round(((safeStars - 150) / 150) * 100),
    };
  }
  if (safeStars >= 50) {
    return {
      title: 'Spelling Detective',
      minStars: 50,
      nextTitle: 'Sentence Star',
      nextThreshold: 150,
      progressPercent: Math.round(((safeStars - 50) / 100) * 100),
    };
  }
  return {
    title: 'Word Explorer',
    minStars: 0,
    nextTitle: 'Spelling Detective',
    nextThreshold: 50,
    progressPercent: Math.round((safeStars / 50) * 100),
  };
}

export function getEffectiveStreak(state: StudentGamificationState): number {
  if (!state.lastPracticeDate || state.streakDays <= 0) return 0;
  const today = getLocalDateString();
  const yesterday = getPreviousLocalDateString(today);
  if (state.lastPracticeDate === today || state.lastPracticeDate === yesterday) {
    return state.streakDays;
  }
  return 0;
}

export function sanitizeGamificationState(raw: unknown): StudentGamificationState {
  const defaults = getDefaultGamificationState();
  if (!isPlainRecord(raw)) return defaults;

  const stars =
    typeof raw.stars === 'number' && Number.isFinite(raw.stars)
      ? Math.max(0, Math.min(1_000_000, Math.floor(raw.stars)))
      : 0;
  const streakDays =
    typeof raw.streakDays === 'number' && Number.isFinite(raw.streakDays)
      ? Math.max(0, Math.min(3650, Math.floor(raw.streakDays)))
      : 0;
  const lastPracticeDate = isValidLocalDateString(raw.lastPracticeDate)
    ? raw.lastPracticeDate
    : null;

  const badgesSet = new Set<BadgeId>();
  if (Array.isArray(raw.badges)) {
    for (const entry of raw.badges) {
      const safe = toSafeBadgeId(entry);
      if (safe) badgesSet.add(safe);
    }
  }

  const personalBests: Record<string, DictationPersonalBest> = {};
  if (isPlainRecord(raw.personalBests)) {
    let count = 0;
    for (const [rawKey, val] of Object.entries(raw.personalBests)) {
      if (count >= 60) break;
      if (!rawKey || UNSAFE_OBJECT_KEYS.has(rawKey) || !isPlainRecord(val)) continue;
      const level = toSafeLevel(val.level);
      const title =
        typeof val.title === 'string' && val.title.trim()
          ? val.title.trim().slice(0, 120)
          : '';
      const bestAccuracy = toSafePercent(val.bestAccuracy);
      if (!level || !title || bestAccuracy === undefined) continue;
      const key = makeDictationPersonalBestKey(level, title);
      personalBests[key] = {
        key,
        level,
        title,
        bestAccuracy,
        bestScoreOutOf10: toSafeScoreOutOf10(val.bestScoreOutOf10),
        attemptCount:
          typeof val.attemptCount === 'number' && Number.isFinite(val.attemptCount)
            ? Math.max(1, Math.floor(val.attemptCount))
            : 1,
        updatedAt: toSafeIsoDate(val.updatedAt, new Date().toISOString()),
      };
      count += 1;
    }
  }

  return {
    stars,
    streakDays: lastPracticeDate ? streakDays : 0,
    lastPracticeDate,
    badges: Array.from(badgesSet),
    personalBests,
  };
}

export function loadGamificationState(): StudentGamificationState {
  if (typeof window === 'undefined') return getDefaultGamificationState();
  try {
    const raw = window.localStorage.getItem(GAMIFICATION_STORAGE_KEY);
    if (!raw) return getDefaultGamificationState();
    return sanitizeGamificationState(JSON.parse(raw) as unknown);
  } catch {
    return getDefaultGamificationState();
  }
}

export function saveGamificationState(
  state: StudentGamificationState,
): StudentGamificationState {
  const sanitized = sanitizeGamificationState(state);
  if (typeof window === 'undefined') return sanitized;
  try {
    window.localStorage.setItem(GAMIFICATION_STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore storage quota or private-browsing errors
  }
  return sanitized;
}

function advancePracticeStreak(state: StudentGamificationState): {
  streakDays: number;
  lastPracticeDate: string;
} {
  const today = getLocalDateString();
  const yesterday = getPreviousLocalDateString(today);
  if (state.lastPracticeDate === today) {
    return {
      streakDays: Math.max(1, state.streakDays),
      lastPracticeDate: today,
    };
  }
  if (state.lastPracticeDate === yesterday) {
    return {
      streakDays: Math.max(1, state.streakDays) + 1,
      lastPracticeDate: today,
    };
  }
  return {
    streakDays: 1,
    lastPracticeDate: today,
  };
}

function mergeBadges(
  existing: BadgeId[],
  candidates: BadgeId[],
): { badges: BadgeId[]; newlyUnlocked: BadgeId[] } {
  const set = new Set<BadgeId>(existing);
  const newlyUnlocked: BadgeId[] = [];
  for (const id of candidates) {
    if (!set.has(id)) {
      set.add(id);
      newlyUnlocked.push(id);
    }
  }
  return { badges: Array.from(set), newlyUnlocked };
}

export function getPersonalBestForDictation(
  state: StudentGamificationState,
  level: Level,
  title: string,
): DictationPersonalBest | undefined {
  const key = makeDictationPersonalBestKey(level, title);
  return state.personalBests[key];
}

export function recordDictationCompletion(params: {
  current: StudentGamificationState;
  level: Level;
  title: string;
  accuracyPercent: number;
  scoreOutOf10: number;
}): {
  state: StudentGamificationState;
  starsEarned: number;
  isPersonalBest: boolean;
  newlyUnlockedBadges: BadgeId[];
} {
  const safeAccuracy = Math.round(Math.min(100, Math.max(0, params.accuracyPercent)));
  const safeScore = toSafeScoreOutOf10(params.scoreOutOf10);
  const resolvedTitle = (params.title.trim() || `${params.level} Weekly Dictation`).slice(0, 120);
  const key = makeDictationPersonalBestKey(params.level, resolvedTitle);
  const existingBest = params.current.personalBests[key];

  const isPersonalBest = existingBest
    ? safeAccuracy > existingBest.bestAccuracy ||
      (safeAccuracy === existingBest.bestAccuracy && safeScore > existingBest.bestScoreOutOf10)
    : safeAccuracy > 0;

  const nextBest: DictationPersonalBest = {
    key,
    level: params.level,
    title: resolvedTitle,
    bestAccuracy: existingBest ? Math.max(existingBest.bestAccuracy, safeAccuracy) : safeAccuracy,
    bestScoreOutOf10: existingBest ? Math.max(existingBest.bestScoreOutOf10, safeScore) : safeScore,
    attemptCount: (existingBest?.attemptCount ?? 0) + 1,
    updatedAt: new Date().toISOString(),
  };

  const isPerfect = safeAccuracy === 100;
  const starsEarned = 10 + (isPerfect ? 5 : 0);
  const streak = advancePracticeStreak(params.current);

  const badgeCandidates: BadgeId[] = ['first-steps'];
  if (isPerfect) badgeCandidates.push('spelling-ace');
  if (streak.streakDays >= 3) badgeCandidates.push('three-day-streak');

  const { badges, newlyUnlocked } = mergeBadges(params.current.badges, badgeCandidates);

  const nextState = saveGamificationState({
    stars: params.current.stars + starsEarned,
    streakDays: streak.streakDays,
    lastPracticeDate: streak.lastPracticeDate,
    badges,
    personalBests: {
      ...params.current.personalBests,
      [key]: nextBest,
    },
  });

  return {
    state: nextState,
    starsEarned,
    isPersonalBest,
    newlyUnlockedBadges: newlyUnlocked,
  };
}

export function recordDictationFixItBonus(
  current: StudentGamificationState,
): {
  state: StudentGamificationState;
  bonusStars: number;
  newlyUnlockedBadges: BadgeId[];
} {
  const bonusStars = 5;
  const streak = advancePracticeStreak(current);
  const badgeCandidates: BadgeId[] = ['first-steps', 'fix-it-champion'];
  if (streak.streakDays >= 3) badgeCandidates.push('three-day-streak');

  const { badges, newlyUnlocked } = mergeBadges(current.badges, badgeCandidates);
  const nextState = saveGamificationState({
    ...current,
    stars: current.stars + bonusStars,
    streakDays: streak.streakDays,
    lastPracticeDate: streak.lastPracticeDate,
    badges,
  });

  return {
    state: nextState,
    bonusStars,
    newlyUnlockedBadges: newlyUnlocked,
  };
}

export function recordReadAloudCompletion(
  current: StudentGamificationState,
): {
  state: StudentGamificationState;
  starsEarned: number;
  newlyUnlockedBadges: BadgeId[];
} {
  const starsEarned = 10;
  const streak = advancePracticeStreak(current);
  const badgeCandidates: BadgeId[] = ['first-steps', 'brave-speaker'];
  if (streak.streakDays >= 3) badgeCandidates.push('three-day-streak');

  const { badges, newlyUnlocked } = mergeBadges(current.badges, badgeCandidates);
  const nextState = saveGamificationState({
    ...current,
    stars: current.stars + starsEarned,
    streakDays: streak.streakDays,
    lastPracticeDate: streak.lastPracticeDate,
    badges,
  });

  return {
    state: nextState,
    starsEarned,
    newlyUnlockedBadges: newlyUnlocked,
  };
}

export function recordEscapeLockUnlock(
  current: StudentGamificationState,
): {
  state: StudentGamificationState;
  starsEarned: number;
  newlyUnlockedBadges: BadgeId[];
} {
  const starsEarned = 15;
  const streak = advancePracticeStreak(current);
  const badgeCandidates: BadgeId[] = ['first-steps', 'brave-speaker'];
  if (streak.streakDays >= 3) badgeCandidates.push('three-day-streak');

  const { badges, newlyUnlocked } = mergeBadges(current.badges, badgeCandidates);
  const nextState = saveGamificationState({
    ...current,
    stars: current.stars + starsEarned,
    streakDays: streak.streakDays,
    lastPracticeDate: streak.lastPracticeDate,
    badges,
  });

  return {
    state: nextState,
    starsEarned,
    newlyUnlockedBadges: newlyUnlocked,
  };
}

export function clearCurrentStudentSessionProgress(options: {
  keepSavedLists: boolean;
}): {
  savedDictations: SavedDictation[];
  savedReadAlouds: SavedReadAloud[];
} {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(ATTEMPT_HISTORY_KEY);
      window.localStorage.removeItem(GAMIFICATION_STORAGE_KEY);
    } catch {
      // Ignore storage removal errors
    }
  }

  if (!options.keepSavedLists) {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(SAVED_DICTATIONS_KEY);
        window.localStorage.removeItem(SAVED_READ_ALOUDS_KEY);
      } catch {
        // Ignore storage removal errors
      }
    }
    return {
      savedDictations: [],
      savedReadAlouds: [],
    };
  }

  const resetDictations = loadSavedDictations().map((item) => ({
    id: item.id,
    title: item.title,
    level: item.level,
    mode: item.mode,
    text: item.text,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
    attemptCount: 0,
  }));

  const resetReadAlouds = loadSavedReadAlouds().map((item) => ({
    id: item.id,
    level: item.level,
    title: item.title,
    text: item.text,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
    attemptCount: 0,
  }));

  return {
    savedDictations: saveSavedDictations(resetDictations),
    savedReadAlouds: saveSavedReadAlouds(resetReadAlouds),
  };
}

export function clearStudentProgressStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(SAVED_DICTATIONS_KEY);
    window.localStorage.removeItem(SAVED_READ_ALOUDS_KEY);
    window.localStorage.removeItem(ATTEMPT_HISTORY_KEY);
    window.localStorage.removeItem(GAMIFICATION_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
}
