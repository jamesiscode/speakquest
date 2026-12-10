import { ESCAPE_ROOMS } from '../data/escapeRooms';
import type {
  EscapeRoomProgress,
  EscapeRoomProgressMap,
  PresentationEvaluationResult,
  QaTurnRecord,
  SentenceStructureIssue,
  SpokenSuperWin,
} from '../types/escapeRoom';
import type { Level } from '../types/readAloud';
import {
  clearStudentProgressStorage,
  loadAttemptHistory,
  loadGamificationState,
  loadSavedDictations,
  loadSavedReadAlouds,
  sanitizeAttemptHistory,
  sanitizeGamificationState,
  sanitizeSavedDictations,
  sanitizeSavedReadAlouds,
  type PracticeAttempt,
  type SavedDictation,
  type SavedReadAloud,
  type StudentGamificationState,
} from './studentProgress';

const KNOWN_ROOM_IDS = new Set(ESCAPE_ROOMS.map((room) => room.id));
const UNSAFE_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export const ESCAPE_STORAGE_KEY = 'harbourread_escape_rooms_v1';
export const LEVEL_STORAGE_KEY = 'harbourread_selected_level';
export const VOICE_STORAGE_KEY = 'harbourread_selected_voice';
export const BACKUP_SCHEMA_V1 = 'harbourread.portable-backup.v1';

export interface HarbourReadPortableBackup {
  schema: typeof BACKUP_SCHEMA_V1;
  appName: 'HarbourRead';
  exportedAt: string;
  storagePolicy: 'browser-only-zero-server-retention';
  settings: {
    selectedLevel: Level;
    selectedVoiceId: string;
  };
  escapeProgress: EscapeRoomProgressMap;
  savedDictations?: SavedDictation[];
  savedReadAlouds?: SavedReadAloud[];
  attemptHistory?: PracticeAttempt[];
  gamification?: StudentGamificationState;
}

export function getDefaultRoomProgress(): EscapeRoomProgress {
  return {
    lock1Passed: false,
    lock1BestScore: null,
    lock1TeacherOverride: false,
    lock2Unlocked: false,
    lock2Passed: false,
    lock2BestScore: null,
    lock2Turns: [],
    lock3Unlocked: false,
    lock3Passed: false,
    lock3BestScore: null,
    lock3TeacherOverride: false,
    lock3LastResult: null,
    lock4Unlocked: false,
    lock4Passed: false,
    lock4BestScore: null,
    lock4Turns: [],
    escaped: false,
    escapedAt: null,
  };
}

function toSafeScore(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.round(Math.min(10, Math.max(0, value)) * 10) / 10
    : fallback;
}

function toSafeText(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function sanitizeSentenceStructureIssues(raw: unknown): SentenceStructureIssue[] {
  if (!Array.isArray(raw)) return [];
  const clean: SentenceStructureIssue[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const heard = typeof rec.heard === 'string' ? rec.heard.trim() : '';
    const better = typeof rec.better === 'string' ? rec.better.trim() : '';
    if (!heard || !better) continue;
    clean.push({
      heard,
      better,
      rule: toSafeText(rec.rule, 'Use a complete, natural English sentence pattern.'),
    });
    if (clean.length >= 6) break;
  }
  return clean;
}

function sanitizeSpokenSuperWins(raw: unknown): SpokenSuperWin[] {
  if (!Array.isArray(raw)) return [];
  const clean: SpokenSuperWin[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const detail = typeof rec.detail === 'string' ? rec.detail.trim() : '';
    if (!detail) continue;
    clean.push({
      label: toSafeText(rec.label, 'Clear Speaking Win'),
      detail,
    });
    if (clean.length >= 4) break;
  }
  return clean;
}

function sanitizeTurns(raw: unknown): QaTurnRecord[] {
  if (!Array.isArray(raw)) return [];
  const cleanTurns: QaTurnRecord[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.questionId !== 'string' || typeof rec.question !== 'string') continue;
    if (!rec.result || typeof rec.result !== 'object' || Array.isArray(rec.result)) continue;
    const res = rec.result as Record<string, unknown>;
    if (typeof res.overallScore !== 'number' || !Number.isFinite(res.overallScore)) continue;

    cleanTurns.push({
      questionId: rec.questionId,
      question: rec.question,
      audioUrl: null,
      result: {
        relevanceScore: toSafeScore(res.relevanceScore, toSafeScore(res.overallScore)),
        relevanceNote: toSafeText(res.relevanceNote, 'Answer stayed connected to the question.'),
        grammarScore: toSafeScore(res.grammarScore, toSafeScore(res.overallScore)),
        grammarNote: toSafeText(res.grammarNote, 'Clear sentence structure.'),
        elaborationScore: toSafeScore(res.elaborationScore, toSafeScore(res.overallScore)),
        elaborationNote: toSafeText(res.elaborationNote, 'Ideas shared clearly.'),
        overallScore: toSafeScore(res.overallScore),
        transcriptSummary: toSafeText(res.transcriptSummary, 'Spoken answer recorded.'),
        feedback: toSafeText(res.feedback, 'Well done completing this question!'),
        tip: toSafeText(res.tip, 'Speak in full sentences and add one reason.'),
        intonationFeedback:
          typeof res.intonationFeedback === 'string' && res.intonationFeedback.trim()
            ? res.intonationFeedback.trim()
            : undefined,
        sentenceStructureIssues: sanitizeSentenceStructureIssues(res.sentenceStructureIssues),
        superWins: sanitizeSpokenSuperWins(res.superWins),
        rubricLabel:
          typeof res.rubricLabel === 'string' && res.rubricLabel.trim()
            ? res.rubricLabel.trim()
            : undefined,
        modelUsed: typeof res.modelUsed === 'string' ? res.modelUsed : undefined,
      },
    });
  }
  return cleanTurns;
}

function sanitizePresentationResult(raw: unknown): PresentationEvaluationResult | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  if (
    typeof rec.overallScore !== 'number' ||
    !Number.isFinite(rec.overallScore) ||
    !Array.isArray(rec.followUpQuestions)
  ) {
    return null;
  }

  const followUpQuestions = rec.followUpQuestions
    .filter((q): q is Record<string, unknown> => Boolean(q) && typeof q === 'object' && !Array.isArray(q))
    .map((q, idx) => ({
      id: typeof q.id === 'string' && q.id.trim() ? q.id : `l4-q${idx + 1}`,
      order: typeof q.order === 'number' && Number.isFinite(q.order) ? q.order : idx + 1,
      question: toSafeText(q.question, 'Can you tell me a little more about your talk?'),
      hint: toSafeText(q.hint, 'Try answering in 1–2 clear sentences.'),
    }));

  if (followUpQuestions.length === 0) return null;

  const bulletChecklist = Array.isArray(rec.bulletChecklist)
    ? rec.bulletChecklist
        .filter((b): b is Record<string, unknown> => Boolean(b) && typeof b === 'object' && !Array.isArray(b))
        .map((b) => ({
          bullet: toSafeText(b.bullet, 'Guiding point'),
          covered: Boolean(b.covered),
          note: toSafeText(b.note, ''),
        }))
    : [];

  const overallScore = toSafeScore(rec.overallScore);
  const overallStars =
    typeof rec.overallStars === 'number' && Number.isFinite(rec.overallStars)
      ? Math.min(5, Math.max(0, rec.overallStars))
      : Math.round((overallScore / 10) * 10) / 2;

  return {
    contentScore: toSafeScore(rec.contentScore, overallScore),
    contentNote: toSafeText(rec.contentNote, 'Good ideas shared in your presentation.'),
    structureScore: toSafeScore(rec.structureScore, overallScore),
    structureNote: toSafeText(rec.structureNote, 'Clear beginning, middle, and ending.'),
    grammarScore: toSafeScore(rec.grammarScore, overallScore),
    grammarNote: toSafeText(rec.grammarNote, 'Good sentence control.'),
    fluencyScore: toSafeScore(rec.fluencyScore, overallScore),
    fluencyNote: toSafeText(rec.fluencyNote, 'Steady pace and clear voice.'),
    overallScore,
    overallStars,
    feedback: toSafeText(rec.feedback, 'Well done completing your presentation!'),
    shortTip: toSafeText(rec.shortTip, 'Remember to cover every guiding question clearly.'),
    intonationFeedback:
      typeof rec.intonationFeedback === 'string' && rec.intonationFeedback.trim()
        ? rec.intonationFeedback.trim()
        : undefined,
    sentenceStructureIssues: sanitizeSentenceStructureIssues(rec.sentenceStructureIssues),
    superWins: sanitizeSpokenSuperWins(rec.superWins),
    rubricLabel:
      typeof rec.rubricLabel === 'string' && rec.rubricLabel.trim()
        ? rec.rubricLabel.trim()
        : undefined,
    bulletChecklist,
    spokenSummary: toSafeText(rec.spokenSummary, 'Presentation response saved.'),
    followUpQuestions,
    modelUsed: typeof rec.modelUsed === 'string' ? rec.modelUsed : undefined,
  };
}

function toSafeOptionalScore(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? toSafeScore(value, 0) : null;
}

export function sanitizeEscapeProgressMap(raw: unknown): EscapeRoomProgressMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const result: EscapeRoomProgressMap = {};
  for (const [roomId, value] of Object.entries(raw as Record<string, unknown>)) {
    if (UNSAFE_OBJECT_KEYS.has(roomId) || !KNOWN_ROOM_IDS.has(roomId)) continue;
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    const rec = value as Record<string, unknown>;

    const lock1Passed = Boolean(rec.lock1Passed);
    const lock1TeacherOverride = Boolean(rec.lock1TeacherOverride);
    const lock2Unlocked = Boolean(rec.lock2Unlocked) || lock1Passed || lock1TeacherOverride;
    const lock2Passed = lock2Unlocked && Boolean(rec.lock2Passed);
    const lock3Unlocked = Boolean(rec.lock3Unlocked) || lock2Passed;
    const lock3Passed = lock3Unlocked && Boolean(rec.lock3Passed);
    const lock3TeacherOverride = lock3Unlocked && Boolean(rec.lock3TeacherOverride);
    const lock4Unlocked = Boolean(rec.lock4Unlocked) || lock3Passed || lock3TeacherOverride;
    const lock4Passed = lock4Unlocked && Boolean(rec.lock4Passed);
    const escaped = Boolean(rec.escaped) && lock4Unlocked && lock4Passed;
    const validEscapedAt =
      typeof rec.escapedAt === 'string' && !Number.isNaN(Date.parse(rec.escapedAt))
        ? rec.escapedAt
        : null;

    result[roomId] = {
      lock1Passed,
      lock1BestScore: toSafeOptionalScore(rec.lock1BestScore),
      lock1TeacherOverride,
      lock2Unlocked,
      lock2Passed,
      lock2BestScore: toSafeOptionalScore(rec.lock2BestScore),
      lock2Turns: sanitizeTurns(rec.lock2Turns),
      lock3Unlocked,
      lock3Passed,
      lock3BestScore: toSafeOptionalScore(rec.lock3BestScore),
      lock3TeacherOverride,
      lock3LastResult: sanitizePresentationResult(rec.lock3LastResult),
      lock4Unlocked,
      lock4Passed,
      lock4BestScore: toSafeOptionalScore(rec.lock4BestScore),
      lock4Turns: sanitizeTurns(rec.lock4Turns),
      escaped,
      escapedAt: escaped ? validEscapedAt : null,
    };
  }
  return result;
}

export function loadEscapeRoomProgress(): EscapeRoomProgressMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(ESCAPE_STORAGE_KEY);
    if (!raw) return {};
    return sanitizeEscapeProgressMap(JSON.parse(raw) as unknown);
  } catch {
    return {};
  }
}

export function saveEscapeRoomProgress(progress: EscapeRoomProgressMap): void {
  if (typeof window === 'undefined') return;
  try {
    const serializable: EscapeRoomProgressMap = {};
    for (const [roomId, item] of Object.entries(progress)) {
      serializable[roomId] = {
        ...item,
        lock2Turns: (item.lock2Turns ?? []).map((t) => ({ ...t, audioUrl: null })),
        lock4Turns: (item.lock4Turns ?? []).map((t) => ({ ...t, audioUrl: null })),
      };
    }
    window.localStorage.setItem(ESCAPE_STORAGE_KEY, JSON.stringify(serializable));
  } catch {
    // Ignore storage quota or private-browsing errors
  }
}

export function loadSavedVoiceId(fallbackVoiceId: string): string {
  if (typeof window === 'undefined') return fallbackVoiceId;
  try {
    const saved = window.localStorage.getItem(VOICE_STORAGE_KEY);
    return saved && saved.trim() ? saved.trim() : fallbackVoiceId;
  } catch {
    return fallbackVoiceId;
  }
}

export function saveSelectedVoiceId(voiceId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VOICE_STORAGE_KEY, voiceId);
  } catch {
    // Ignore storage write errors
  }
}

export function getRoomProgress(
  map: EscapeRoomProgressMap,
  roomId: string,
): EscapeRoomProgress {
  return map[roomId] ?? getDefaultRoomProgress();
}

export function buildPortableBackup(params: {
  selectedLevel: Level;
  selectedVoiceId: string;
  escapeProgress: EscapeRoomProgressMap;
  savedDictations?: SavedDictation[];
  savedReadAlouds?: SavedReadAloud[];
  attemptHistory?: PracticeAttempt[];
  gamification?: StudentGamificationState;
}): HarbourReadPortableBackup {
  const cleanProgress: EscapeRoomProgressMap = {};
  for (const [roomId, item] of Object.entries(params.escapeProgress)) {
    cleanProgress[roomId] = {
      ...item,
      lock2Turns: (item.lock2Turns ?? []).map((t) => ({ ...t, audioUrl: null })),
      lock4Turns: (item.lock4Turns ?? []).map((t) => ({ ...t, audioUrl: null })),
    };
  }
  const savedDictations = sanitizeSavedDictations(
    params.savedDictations ?? loadSavedDictations(),
  );
  const savedReadAlouds = sanitizeSavedReadAlouds(
    params.savedReadAlouds ?? loadSavedReadAlouds(),
  );
  const attemptHistory = sanitizeAttemptHistory(
    params.attemptHistory ?? loadAttemptHistory(),
  );
  const gamification = sanitizeGamificationState(
    params.gamification ?? loadGamificationState(),
  );
  return {
    schema: BACKUP_SCHEMA_V1,
    appName: 'HarbourRead',
    exportedAt: new Date().toISOString(),
    storagePolicy: 'browser-only-zero-server-retention',
    settings: {
      selectedLevel: params.selectedLevel,
      selectedVoiceId: params.selectedVoiceId,
    },
    escapeProgress: cleanProgress,
    savedDictations,
    savedReadAlouds,
    attemptHistory,
    gamification,
  };
}

export function downloadPortableBackup(backup: HarbourReadPortableBackup): string {
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `harbourread-progress-${dateStamp}.json`;
  const json = JSON.stringify(backup, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}

export function parsePortableBackupFile(rawText: string): {
  selectedLevel: Level;
  selectedVoiceId: string | null;
  escapeProgress: EscapeRoomProgressMap;
  savedDictations?: SavedDictation[];
  savedReadAlouds?: SavedReadAloud[];
  attemptHistory?: PracticeAttempt[];
  gamification?: StudentGamificationState;
  exportedAt: string | null;
} {
  if (!rawText || rawText.length > 2_000_000) {
    throw new Error('This backup file is empty or too large (max 2 MB).');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Invalid JSON file. Please select a HarbourRead .json backup file.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Unrecognized backup format.');
  }
  const rec = parsed as Record<string, unknown>;
  if (rec.schema !== BACKUP_SCHEMA_V1) {
    throw new Error('This file is not a valid HarbourRead progress backup (schema mismatch).');
  }

  const settings =
    rec.settings && typeof rec.settings === 'object' && !Array.isArray(rec.settings)
      ? (rec.settings as Record<string, unknown>)
      : {};
  const rawLevel = settings.selectedLevel;
  const selectedLevel: Level =
    rawLevel === 'P1' ||
    rawLevel === 'P2' ||
    rawLevel === 'P3' ||
    rawLevel === 'P4' ||
    rawLevel === 'P5' ||
    rawLevel === 'P6'
      ? rawLevel
      : 'P3';
  const selectedVoiceId =
    typeof settings.selectedVoiceId === 'string' && settings.selectedVoiceId.trim()
      ? settings.selectedVoiceId.trim()
      : null;

  const escapeProgress = sanitizeEscapeProgressMap(rec.escapeProgress);
  const savedDictations =
    rec.savedDictations !== undefined
      ? sanitizeSavedDictations(rec.savedDictations)
      : undefined;
  const savedReadAlouds =
    rec.savedReadAlouds !== undefined
      ? sanitizeSavedReadAlouds(rec.savedReadAlouds)
      : undefined;
  const attemptHistory =
    rec.attemptHistory !== undefined
      ? sanitizeAttemptHistory(rec.attemptHistory)
      : undefined;
  const gamification =
    rec.gamification !== undefined
      ? sanitizeGamificationState(rec.gamification)
      : undefined;
  const exportedAt = typeof rec.exportedAt === 'string' ? rec.exportedAt : null;

  return {
    selectedLevel,
    selectedVoiceId,
    escapeProgress,
    savedDictations,
    savedReadAlouds,
    attemptHistory,
    gamification,
    exportedAt,
  };
}

export function clearEscapeRoomProgressStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(ESCAPE_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
}

export function clearAllBrowserData(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(ESCAPE_STORAGE_KEY);
    window.localStorage.removeItem(LEVEL_STORAGE_KEY);
    window.localStorage.removeItem(VOICE_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
  clearStudentProgressStorage();
}
