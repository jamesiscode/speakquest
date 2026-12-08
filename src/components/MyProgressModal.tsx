import { useEffect, useMemo } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Download,
  FileText,
  Flame,
  ListChecks,
  Lock,
  LockOpen,
  Mic,
  Pencil,
  Play,
  Sparkles,
  Star,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { ESCAPE_ROOMS } from '../data/escapeRooms';
import type { EscapeRoomProgressMap } from '../types/escapeRoom';
import { getRoomProgress } from '../utils/escapeProgress';
import {
  BADGE_DEFINITIONS,
  getEffectiveStreak,
  getRankInfo,
  type PracticeAttempt,
  type SavedDictation,
  type SavedReadAloud,
  type StudentGamificationState,
} from '../utils/studentProgress';
import { StarRating } from './StarRating';

interface MyProgressModalProps {
  open: boolean;
  onClose: () => void;
  escapeProgress: EscapeRoomProgressMap;
  savedDictations: SavedDictation[];
  savedReadAlouds: SavedReadAloud[];
  attemptHistory: PracticeAttempt[];
  gamification: StudentGamificationState;
  onPracticeSavedDictation: (item: SavedDictation) => void;
  onEditSavedDictation: (item: SavedDictation) => void;
  onDeleteSavedDictation: (id: string) => void;
  onPracticeSavedReadAloud: (item: SavedReadAloud) => void;
  onDeleteSavedReadAloud: (id: string) => void;
  onOpenBackup: () => void;
  onRequestWipeData: () => void;
}

function formatAttemptDate(iso: string): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return '';
  try {
    return new Intl.DateTimeFormat('en-HK', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(parsed));
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

function getPreviewSnippet(text: string): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (normalized.length <= 110) return normalized;
  return `${normalized.slice(0, 107).trimEnd()}...`;
}

export function MyProgressModal({
  open,
  onClose,
  escapeProgress,
  savedDictations,
  savedReadAlouds,
  attemptHistory,
  gamification,
  onPracticeSavedDictation,
  onEditSavedDictation,
  onDeleteSavedDictation,
  onPracticeSavedReadAloud,
  onDeleteSavedReadAloud,
  onOpenBackup,
  onRequestWipeData,
}: MyProgressModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const stats = useMemo(() => {
    const dictationAttempts = attemptHistory.filter((a) => a.activity === 'dictation');
    const accuracyValues = dictationAttempts
      .map((a) => a.accuracyPercent)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    const avgAccuracy =
      accuracyValues.length > 0
        ? Math.round(accuracyValues.reduce((sum, val) => sum + val, 0) / accuracyValues.length)
        : null;

    const readAloudAttempts = attemptHistory.filter((a) => a.activity === 'read-aloud');
    const bestReadAloudScore =
      readAloudAttempts.length > 0
        ? Math.max(...readAloudAttempts.map((a) => a.scoreOutOf10))
        : null;

    const escapedRoomsCount = ESCAPE_ROOMS.filter(
      (room) => getRoomProgress(escapeProgress, room.id).escaped,
    ).length;

    return {
      dictationsCompleted: dictationAttempts.length,
      avgAccuracy,
      readAloudSessions: readAloudAttempts.length,
      bestReadAloudScore,
      escapedRoomsCount,
      totalRoomsCount: ESCAPE_ROOMS.length,
    };
  }, [attemptHistory, escapeProgress]);

  const rankInfo = useMemo(() => getRankInfo(gamification.stars), [gamification.stars]);
  const effectiveStreak = useMemo(() => getEffectiveStreak(gamification), [gamification]);
  const unlockedBadgeSet = useMemo(() => new Set(gamification.badges), [gamification.badges]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="my-progress-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 bg-gradient-to-r from-sky-50/80 via-white to-teal-50/70 px-6 py-4 sm:px-7">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-200 bg-sky-100 text-sky-700 shrink-0">
              <Award className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="my-progress-modal-title"
                className="font-display text-xl font-bold text-slate-900"
              >
                My Progress &amp; Saved Practice Lists
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Stored locally in this browser · Export a backup anytime to carry progress to another device
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close My Progress dialog"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 sm:px-7 space-y-6">
          {/* Gamification Header Summary: Rank, Total Stars, Streak & Badges */}
          <section
            aria-label="Rank, Stars, Streak, and Badges"
            className="rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/65 via-white to-amber-50/55 p-4 sm:p-5 space-y-4 shadow-2xs"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {/* Rank Title */}
              <div className="rounded-xl border border-indigo-200/80 bg-white/95 p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-indigo-800">
                  <span>Current Rank</span>
                  <Trophy className="h-4 w-4 text-indigo-600 shrink-0" aria-hidden="true" />
                </div>
                <p className="font-display text-lg font-bold text-slate-900 leading-tight">
                  {rankInfo.title}
                </p>
                <div className="space-y-1">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-indigo-100">
                    <div
                      className="h-full bg-indigo-600 transition-all duration-300"
                      style={{ width: `${rankInfo.progressPercent}%` }}
                    />
                  </div>
                  <p className="text-[11px] font-medium text-slate-500 tabular-nums">
                    {rankInfo.nextTitle && rankInfo.nextThreshold !== null
                      ? `${rankInfo.nextThreshold - gamification.stars} Stars to ${rankInfo.nextTitle}`
                      : 'Top rank unlocked!'}
                  </p>
                </div>
              </div>

              {/* Total Stars */}
              <div className="rounded-xl border border-amber-200/80 bg-white/95 p-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-amber-800">
                  <span>Total Stars</span>
                  <Star className="h-4 w-4 text-amber-500 fill-amber-400 shrink-0" aria-hidden="true" />
                </div>
                <p className="font-display text-2xl font-bold text-slate-900 tabular-nums">
                  {gamification.stars}
                </p>
                <p className="text-[11px] text-slate-500">
                  +10 Dictation · +5 Fix-It/100% · +10 Read Aloud · +15 Lock
                </p>
              </div>

              {/* Current Streak */}
              <div className="rounded-xl border border-orange-200/80 bg-white/95 p-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-orange-800">
                  <span>Practice Streak</span>
                  <Flame className="h-4 w-4 text-orange-500 shrink-0" aria-hidden="true" />
                </div>
                <p className="font-display text-2xl font-bold text-slate-900 tabular-nums">
                  {effectiveStreak} {effectiveStreak === 1 ? 'Day' : 'Days'}
                </p>
                <p className="text-[11px] text-slate-500">
                  {effectiveStreak >= 3
                    ? 'On fire! Keep your daily streak going!'
                    : 'Practise daily to build a 3-Day Streak badge'}
                </p>
              </div>
            </div>

            {/* Achievement Badges */}
            <div className="border-t border-indigo-100/90 pt-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <Sparkles className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                  <span>Achievement Badges</span>
                </div>
                <span className="text-xs font-semibold text-indigo-700 tabular-nums">
                  {gamification.badges.length} / {BADGE_DEFINITIONS.length} Unlocked
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
                {BADGE_DEFINITIONS.map((badge) => {
                  const unlocked = unlockedBadgeSet.has(badge.id);
                  return (
                    <div
                      key={badge.id}
                      title={badge.description}
                      className={`rounded-xl border p-2.5 transition-colors flex flex-col justify-between gap-1 ${
                        unlocked
                          ? 'border-amber-300 bg-gradient-to-br from-amber-50/90 via-white to-yellow-50/60 shadow-2xs'
                          : 'border-slate-200 bg-slate-50/70 opacity-75'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span
                          className={`text-xs font-bold leading-tight ${
                            unlocked ? 'text-slate-900' : 'text-slate-500'
                          }`}
                        >
                          {badge.title}
                        </span>
                        {unlocked ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                        ) : (
                          <Lock className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                        )}
                      </div>
                      <p className="text-[11px] leading-snug text-slate-500">
                        {badge.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* 3 Summary Cards */}
          <section aria-label="Progress summary" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-teal-200/80 bg-teal-50/45 p-4 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-teal-800">
                <span>Dictations Completed</span>
                <BookOpen className="h-4 w-4 text-teal-700 shrink-0" aria-hidden="true" />
              </div>
              <p className="font-display text-2xl font-bold text-slate-900 tabular-nums">
                {stats.dictationsCompleted}
              </p>
              <p className="text-xs text-slate-600 tabular-nums">
                Average Accuracy:{' '}
                <strong className="font-bold text-teal-900">
                  {stats.avgAccuracy !== null ? `${stats.avgAccuracy}%` : '—'}
                </strong>
              </p>
            </div>

            <div className="rounded-2xl border border-sky-200/80 bg-sky-50/45 p-4 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-sky-800">
                <span>Read Aloud Sessions</span>
                <Mic className="h-4 w-4 text-sky-700 shrink-0" aria-hidden="true" />
              </div>
              <p className="font-display text-2xl font-bold text-slate-900 tabular-nums">
                {stats.readAloudSessions}
              </p>
              <p className="text-xs text-slate-600 tabular-nums">
                Best Score:{' '}
                <strong className="font-bold text-sky-900">
                  {stats.bestReadAloudScore !== null ? `${stats.bestReadAloudScore} / 10` : '—'}
                </strong>
              </p>
            </div>

            <div className="rounded-2xl border border-amber-200/80 bg-amber-50/50 p-4 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-amber-800">
                <span>Escape Rooms Escaped</span>
                <LockOpen className="h-4 w-4 text-amber-700 shrink-0" aria-hidden="true" />
              </div>
              <p className="font-display text-2xl font-bold text-slate-900 tabular-nums">
                {stats.escapedRoomsCount} / {stats.totalRoomsCount}
              </p>
              <p className="text-xs text-slate-600">
                P1–P6 TSA Speaking Missions
              </p>
            </div>
          </section>

          {/* My Saved Dictation Lists (X / 20) */}
          <section aria-labelledby="saved-lists-heading" className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-2">
              <h3
                id="saved-lists-heading"
                className="font-display text-base sm:text-lg font-bold text-slate-900 tabular-nums"
              >
                My Saved Dictation Lists ({savedDictations.length} / 20)
              </h3>
              <span className="text-xs text-slate-500">
                Reload, add more words, or jump straight into 3-pass practice
              </span>
            </div>

            {savedDictations.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-5 text-center space-y-1">
                <p className="text-sm font-semibold text-slate-700">
                  No custom dictation lists saved yet
                </p>
                <p className="text-xs text-slate-500">
                  Paste your weekly spelling words or snap a handout in Dictation Coach, then click &ldquo;Save to My Lists&rdquo; or &ldquo;Start Dictation&rdquo;.
                </p>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {savedDictations.map((item) => {
                  const isWordList = item.mode === 'word-list';
                  return (
                    <li
                      key={item.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/55 p-3.5 sm:p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-bold text-slate-800">
                            {item.level}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                              isWordList
                                ? 'border-indigo-200 bg-indigo-50 text-indigo-800'
                                : 'border-teal-200 bg-teal-50 text-teal-800'
                            }`}
                          >
                            {isWordList ? (
                              <ListChecks className="h-3 w-3" aria-hidden="true" />
                            ) : (
                              <FileText className="h-3 w-3" aria-hidden="true" />
                            )}
                            {isWordList ? 'Word List' : 'Passage'}
                          </span>
                          {item.bestAccuracy !== undefined && (
                            <span className="text-xs font-semibold text-emerald-700 tabular-nums">
                              Best: {item.bestAccuracy}%
                              {item.lastAccuracy !== undefined && item.attemptCount > 1
                                ? ` · Last: ${item.lastAccuracy}%`
                                : ''}
                            </span>
                          )}
                        </div>
                        <p className="font-display text-sm sm:text-base font-bold text-slate-900 truncate">
                          {item.title}
                        </p>
                        <p className="text-xs text-slate-600 line-clamp-1">
                          {getPreviewSnippet(item.text)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onPracticeSavedDictation(item)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-700 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          Practice
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditSavedDictation(item)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSavedDictation(item.id)}
                          aria-label={`Delete saved dictation ${item.title}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Delete
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* My Saved Read Aloud Passages (X / 20) */}
          <section aria-labelledby="saved-read-alouds-heading" className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-2">
              <h3
                id="saved-read-alouds-heading"
                className="font-display text-base sm:text-lg font-bold text-slate-900 tabular-nums"
              >
                My Saved Read Aloud Passages ({savedReadAlouds.length} / 20)
              </h3>
              <span className="text-xs text-slate-500">
                Custom book pages &amp; reading passages saved in this browser
              </span>
            </div>

            {savedReadAlouds.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-5 text-center space-y-1">
                <p className="text-sm font-semibold text-slate-700">
                  No custom Read Aloud passages saved yet
                </p>
                <p className="text-xs text-slate-500">
                  In Read Aloud Studio, click &ldquo;+ Custom Passage&rdquo; to paste text or snap a book page and save it here.
                </p>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {savedReadAlouds.map((item) => {
                  const wordCount = item.text.trim().split(/\s+/).filter(Boolean).length;
                  return (
                    <li
                      key={item.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/55 p-3.5 sm:p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-bold text-slate-800">
                            {item.level}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-800">
                            <Mic className="h-3 w-3" aria-hidden="true" />
                            Read Aloud
                          </span>
                          <span className="text-xs text-slate-500 tabular-nums">
                            {wordCount} words
                          </span>
                          {item.lastScore !== undefined && (
                            <span className="text-xs font-semibold text-sky-700 tabular-nums">
                              Last: {item.lastScore} / 10
                            </span>
                          )}
                        </div>
                        <p className="font-display text-sm sm:text-base font-bold text-slate-900 truncate">
                          {item.title}
                        </p>
                        <p className="text-xs text-slate-600 line-clamp-1">
                          {getPreviewSnippet(item.text)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onPracticeSavedReadAloud(item)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-700 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          Practice
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSavedReadAloud(item.id)}
                          aria-label={`Delete custom passage ${item.title}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Delete
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Recent Grade & Practice History (latest 40) */}
          <section aria-labelledby="attempt-history-heading" className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-2">
              <h3
                id="attempt-history-heading"
                className="font-display text-base sm:text-lg font-bold text-slate-900 tabular-nums"
              >
                Recent Grade &amp; Practice History ({attemptHistory.length} / 40)
              </h3>
              <span className="text-xs text-slate-500">
                Latest graded dictations, read-aloud scores &amp; escaped rooms
              </span>
            </div>

            {attemptHistory.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-5 text-center space-y-1">
                <p className="text-sm font-semibold text-slate-700">
                  No graded sessions recorded yet
                </p>
                <p className="text-xs text-slate-500">
                  Complete a Weekly Dictation, Read Aloud practice, or Escape Room to see your scores and stars here.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                {attemptHistory.map((attempt) => {
                  const activityMeta =
                    attempt.activity === 'dictation'
                      ? {
                          label: 'Dictation',
                          badgeClass: 'border-teal-200 bg-teal-50 text-teal-800',
                        }
                      : attempt.activity === 'read-aloud'
                        ? {
                            label: 'Read Aloud',
                            badgeClass: 'border-sky-200 bg-sky-50 text-sky-800',
                          }
                        : {
                            label: 'Escape Room',
                            badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
                          };

                  return (
                    <li
                      key={attempt.id}
                      className="px-4 py-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${activityMeta.badgeClass}`}
                          >
                            {activityMeta.label}
                          </span>
                          <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-bold text-slate-700">
                            {attempt.level}
                          </span>
                          <span className="font-display text-sm font-bold text-slate-900 truncate">
                            {attempt.title}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {formatAttemptDate(attempt.timestamp)}
                          {attempt.note ? ` · ${attempt.note}` : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 shrink-0">
                        {attempt.stars !== undefined && (
                          <StarRating stars={attempt.stars} size="sm" />
                        )}
                        {attempt.accuracyPercent !== undefined && (
                          <span className="text-xs font-bold text-teal-800 tabular-nums">
                            {attempt.accuracyPercent}% accuracy
                          </span>
                        )}
                        <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-900 tabular-nums">
                          {attempt.scoreOutOf10} / 10
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        {/* Footer Actions */}
        <div className="border-t border-slate-100 bg-slate-50/75 px-6 py-4 sm:px-7 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenBackup}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-4 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export / Import Backup</span>
            </button>
            <button
              type="button"
              onClick={onRequestWipeData}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Wipe Device Data (Next Student)</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-900 px-5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer self-end sm:self-auto"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
