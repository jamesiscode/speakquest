import { type ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Bookmark,
  Camera,
  Check,
  CheckCircle2,
  Flame,
  Home,
  Loader2,
  Lock,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Star,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { DictationCoach, type DictationDraftLaunch } from './components/DictationCoach';
import { EscapeRoomHub } from './components/EscapeRoomHub';
import { EscapeRoomMission } from './components/EscapeRoomMission';
import { LandingHome } from './components/LandingHome';
import { MyProgressModal } from './components/MyProgressModal';
import { NextStudentModal } from './components/NextStudentModal';
import { ParentGateModal } from './components/ParentGateModal';
import { PracticeGuideModal } from './components/PracticeGuideModal';
import { ReadAloudStudio, type SpeakingStudioTab } from './components/ReadAloudStudio';
import { DataPrivacyModal } from './components/DataPrivacyModal';
import { ResetDataModal } from './components/ResetDataModal';
import { ESCAPE_ROOMS } from './data/escapeRooms';
import { LEVEL_INFO, PASSAGES, countWords } from './data/passages';
import type { DictationMode } from './types/dictation';
import type {
  AppView,
  EscapeRoom,
  EscapeRoomProgressMap,
  PresentationEvaluationResult,
  QaTurnRecord,
} from './types/escapeRoom';
import type { EvaluationResult, Level, Passage, PracticePhase, VoiceOption } from './types/readAloud';
import {
  apiFetch,
  clearAccessCode,
  clearAdultSessionToken,
  getAdultSessionToken,
  onUnauthorizedAccess,
  setAdultSessionToken,
  setSpeakQuestZeroAiActive,
} from './utils/accessCode';
import {
  LEVEL_STORAGE_KEY,
  clearAllBrowserData,
  clearEscapeRoomProgressStorage,
  getDefaultRoomProgress,
  getRoomProgress,
  loadEscapeRoomProgress,
  loadSavedVoiceId,
  saveEscapeRoomProgress,
  saveSelectedVoiceId,
} from './utils/escapeProgress';
import { compressImageToJpeg } from './utils/imageCompress';
import {
  appendAttemptHistory,
  clearCurrentStudentSessionProgress,
  deleteSavedDictation,
  deleteSavedReadAloud,
  getDefaultGamificationState,
  getEffectiveStreak,
  loadAttemptHistory,
  loadGamificationState,
  loadSavedDictations,
  loadSavedReadAlouds,
  recordDictationCompletion,
  recordDictationFixItBonus,
  recordDictationResultOnSaved,
  recordEscapeLockUnlock,
  recordReadAloudCompletion,
  recordReadAloudResultOnSaved,
  saveAttemptHistory,
  saveGamificationState,
  saveSavedDictations,
  saveSavedReadAlouds,
  upsertSavedDictation,
  upsertSavedReadAloud,
  type AppendAttemptInput,
  type PracticeAttempt,
  type SavedDictation,
  type SavedReadAloud,
  type StudentGamificationState,
  type UpsertSavedDictationInput,
} from './utils/studentProgress';
import { DEFAULT_VOICE_OPTIONS, stopSpeaking } from './utils/speech';

function loadInitialLevel(): Level {
  if (typeof window === 'undefined') return 'P3';
  try {
    const saved = window.localStorage.getItem(LEVEL_STORAGE_KEY);
    if (
      saved === 'P1' ||
      saved === 'P2' ||
      saved === 'P3' ||
      saved === 'P4' ||
      saved === 'P5' ||
      saved === 'P6'
    ) {
      return saved;
    }
  } catch {
    // Ignore storage read errors
  }
  return 'P3';
}

type ProofreadCategory = 'spelling' | 'grammar' | 'punctuation' | 'ending';

interface ProofreadHighlight {
  id: string;
  original: string;
  suggestion: string;
  reason: string;
  category: ProofreadCategory;
}

interface ProofreadResult {
  encouragement: string;
  highlights: ProofreadHighlight[];
}

const PROOFREAD_CATEGORY_META: Record<
  ProofreadCategory,
  { label: string; badgeClass: string; markClass: string }
> = {
  spelling: {
    label: 'Spelling',
    badgeClass: 'border-rose-200 bg-rose-50 text-rose-800',
    markClass: 'bg-rose-100/90 text-rose-950 underline decoration-rose-400 decoration-2 underline-offset-2 rounded px-0.5',
  },
  ending: {
    label: 'Ending (-ed/-s)',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-900',
    markClass: 'bg-amber-100/90 text-amber-950 underline decoration-amber-400 decoration-2 underline-offset-2 rounded px-0.5',
  },
  punctuation: {
    label: 'Punctuation Pause',
    badgeClass: 'border-sky-200 bg-sky-50 text-sky-900',
    markClass: 'bg-sky-100/90 text-sky-950 underline decoration-sky-400 decoration-2 underline-offset-2 rounded px-0.5',
  },
  grammar: {
    label: 'Grammar Tip',
    badgeClass: 'border-indigo-200 bg-indigo-50 text-indigo-900',
    markClass: 'bg-indigo-100/90 text-indigo-950 underline decoration-indigo-400 decoration-2 underline-offset-2 rounded px-0.5',
  },
};

export default function App() {
  const [appView, setAppView] = useState<AppView>('home');

  // Shared level state across Home, Practice Studio, and Escape Rooms
  const [selectedLevel, setSelectedLevel] = useState<Level>(() => loadInitialLevel());

  // Practice Studio state
  const [selectedPassageId, setSelectedPassageId] = useState<string>(() => {
    const lvl = loadInitialLevel();
    return PASSAGES.find((p) => p.level === lvl)?.id ?? 'p3-1';
  });
  const [practicePhase, setPracticePhase] = useState<PracticePhase>('idle');
  const [studioTab, setStudioTab] = useState<SpeakingStudioTab>('passages');
  const [practiceResetSignal, setPracticeResetSignal] = useState<number>(0);
  const [sessionResetKey, setSessionResetKey] = useState<number>(0);

  // Escape Rooms state
  const [activeEscapeRoomId, setActiveEscapeRoomId] = useState<string | null>(null);
  const [escapeProgress, setEscapeProgress] = useState<EscapeRoomProgressMap>(() =>
    loadEscapeRoomProgress(),
  );

  // Child Safe Mode (Zero AI) by default unless unlocked via verified Parent / Adult Gate session
  const [adultUnlocked, setAdultUnlocked] = useState<boolean>(false);
  const zeroAiMode = !adultUnlocked;
  const [parentGateOpen, setParentGateOpen] = useState<boolean>(false);
  const [gateNotice, setGateNotice] = useState<string | null>(null);

  // Shared server, voices, and modal state
  const [serverStatus, setServerStatus] = useState<'warming' | 'ready' | 'error'>('warming');
  const [serverStatusNote, setServerStatusNote] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState<boolean>(false);
  const [myProgressOpen, setMyProgressOpen] = useState<boolean>(false);
  const [privacyModalOpen, setPrivacyModalOpen] = useState<boolean>(false);
  const [resetModalOpen, setResetModalOpen] = useState<boolean>(false);
  const [nextStudentModalOpen, setNextStudentModalOpen] = useState<boolean>(false);
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [savedDictations, setSavedDictations] = useState<SavedDictation[]>(() =>
    loadSavedDictations(),
  );
  const [savedReadAlouds, setSavedReadAlouds] = useState<SavedReadAloud[]>(() =>
    loadSavedReadAlouds(),
  );
  const [attemptHistory, setAttemptHistory] = useState<PracticeAttempt[]>(() =>
    loadAttemptHistory(),
  );
  const [gamification, setGamification] = useState<StudentGamificationState>(() =>
    loadGamificationState(),
  );
  const [dictationDraft, setDictationDraft] = useState<DictationDraftLaunch | null>(null);

  // Custom Read Aloud passage composer state
  const [customComposerOpen, setCustomComposerOpen] = useState<boolean>(false);
  const [editingCustomId, setEditingCustomId] = useState<string | null>(null);
  const [customTitle, setCustomTitle] = useState<string>('');
  const [customText, setCustomText] = useState<string>('');
  const [customExtractLoading, setCustomExtractLoading] = useState<boolean>(false);
  const [customExtractError, setCustomExtractError] = useState<string | null>(null);
  const [customExtractNotice, setCustomExtractNotice] = useState<string | null>(null);
  const [transientCustomPassage, setTransientCustomPassage] = useState<Passage | null>(null);
  const [proofreadLoading, setProofreadLoading] = useState<boolean>(false);
  const [proofreadError, setProofreadError] = useState<string | null>(null);
  const [proofreadResult, setProofreadResult] = useState<ProofreadResult | null>(null);
  const [appliedHighlightIds, setAppliedHighlightIds] = useState<string[]>([]);
  const [ignoredHighlightIds, setIgnoredHighlightIds] = useState<string[]>([]);

  const [voices, setVoices] = useState<VoiceOption[]>(DEFAULT_VOICE_OPTIONS);
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>(() =>
    loadSavedVoiceId(DEFAULT_VOICE_OPTIONS[0].id),
  );

  const gamificationRef = useRef<StudentGamificationState>(gamification);
  const escapeProgressRef = useRef<EscapeRoomProgressMap>(escapeProgress);
  const customFileInputRef = useRef<HTMLInputElement | null>(null);
  const customExtractControllerRef = useRef<AbortController | null>(null);
  const proofreadControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    gamificationRef.current = gamification;
  }, [gamification]);

  useEffect(() => {
    escapeProgressRef.current = escapeProgress;
  }, [escapeProgress]);

  useEffect(() => {
    return () => {
      if (customExtractControllerRef.current) {
        customExtractControllerRef.current.abort();
      }
      if (proofreadControllerRef.current) {
        proofreadControllerRef.current.abort();
      }
    };
  }, []);

  const levelPassages = useMemo(
    () => PASSAGES.filter((p) => p.level === selectedLevel),
    [selectedLevel],
  );

  const levelSavedReadAlouds = useMemo(
    () => savedReadAlouds.filter((item) => item.level === selectedLevel),
    [savedReadAlouds, selectedLevel],
  );

  const levelCustomPassages = useMemo<Passage[]>(
    () =>
      levelSavedReadAlouds.map((item, idx) => ({
        id: item.id,
        level: item.level,
        number: idx + 1,
        title: item.title,
        topic: 'My Custom Passage',
        text: item.text,
        focusSkill: 'Read every word clearly, watch your -ed/-s endings, and pause naturally at punctuation.',
        isCustom: true,
      })),
    [levelSavedReadAlouds],
  );

  const activePassage = useMemo(
    () =>
      PASSAGES.find((p) => p.id === selectedPassageId) ??
      levelCustomPassages.find((p) => p.id === selectedPassageId) ??
      (transientCustomPassage &&
      transientCustomPassage.id === selectedPassageId &&
      transientCustomPassage.level === selectedLevel
        ? transientCustomPassage
        : undefined) ??
      levelPassages[0],
    [selectedPassageId, levelCustomPassages, transientCustomPassage, selectedLevel, levelPassages],
  );

  const renderedProofreadSegments = useMemo(() => {
    if (!proofreadResult) return null;
    const active = proofreadResult.highlights.filter(
      (h) => !appliedHighlightIds.includes(h.id) && !ignoredHighlightIds.includes(h.id),
    );
    const spans: Array<{ start: number; end: number; highlight: ProofreadHighlight }> = [];
    for (const h of active) {
      if (!h.original) continue;
      let searchFrom = 0;
      while (searchFrom < customText.length) {
        const idx = customText.indexOf(h.original, searchFrom);
        if (idx === -1) break;
        const end = idx + h.original.length;
        const overlaps = spans.some((s) => idx < s.end && end > s.start);
        if (!overlaps) {
          spans.push({ start: idx, end, highlight: h });
          break;
        }
        searchFrom = idx + 1;
      }
    }
    spans.sort((a, b) => a.start - b.start);

    const segments: Array<{ text: string; highlight?: ProofreadHighlight }> = [];
    let cursor = 0;
    for (const span of spans) {
      if (span.start > cursor) {
        segments.push({ text: customText.slice(cursor, span.start) });
      }
      segments.push({
        text: customText.slice(span.start, span.end),
        highlight: span.highlight,
      });
      cursor = span.end;
    }
    if (cursor < customText.length) {
      segments.push({ text: customText.slice(cursor) });
    }
    return segments;
  }, [proofreadResult, appliedHighlightIds, ignoredHighlightIds, customText]);

  const activeEscapeRoom = useMemo(
    () => (activeEscapeRoomId ? ESCAPE_ROOMS.find((r) => r.id === activeEscapeRoomId) ?? null : null),
    [activeEscapeRoomId],
  );

  useEffect(() => {
    setSpeakQuestZeroAiActive(zeroAiMode);
  }, [zeroAiMode]);

  useEffect(() => {
    const unsubscribe = onUnauthorizedAccess((message) => {
      stopSpeaking();
      setAdultUnlocked(false);
      setSpeakQuestZeroAiActive(true);
      setGateNotice(
        message || 'Your adult session expired. Returning to Child Safe Mode (Zero AI).',
      );
      setParentGateOpen(true);
    });
    return unsubscribe;
  }, []);

  // Poll /api/health on startup and whenever serverStatus leaves 'ready' until it recovers
  useEffect(() => {
    if (serverStatus === 'ready') return;
    let active = true;
    let retryTimer: number | undefined;

    const checkServerHealth = async () => {
      try {
        const res = await fetch('/api/health', { cache: 'no-store' });
        const contentType = res.headers.get('content-type') ?? '';
        if (!res.ok || !contentType.includes('application/json')) {
          if (!active) return;
          setServerStatus('warming');
          setServerStatusNote('Server is still starting up...');
          retryTimer = window.setTimeout(checkServerHealth, 3000);
          return;
        }
        const data = (await res.json()) as {
          ok?: boolean;
          hasApiKey?: boolean;
          hasAccessCode?: boolean;
        };
        if (!active) return;
        if (data.ok && data.hasApiKey && data.hasAccessCode !== false) {
          setServerStatus('ready');
          setServerStatusNote(null);
        } else if (data.ok && data.hasAccessCode === false) {
          setServerStatus('error');
          setServerStatusNote('Server is reachable, but CLASS_ACCESS_CODE is not set in Secrets.');
          retryTimer = window.setTimeout(checkServerHealth, 5000);
        } else {
          setServerStatus('error');
          setServerStatusNote('Server is reachable, but GEMINI_API_KEY is missing.');
          retryTimer = window.setTimeout(checkServerHealth, 5000);
        }
      } catch {
        if (!active) return;
        setServerStatus('warming');
        setServerStatusNote('Connecting to backend server...');
        retryTimer = window.setTimeout(checkServerHealth, 3000);
      }
    };

    void checkServerHealth();

    return () => {
      active = false;
      if (retryTimer !== undefined) {
        window.clearTimeout(retryTimer);
      }
    };
  }, [serverStatus]);

  // Re-verify an existing in-session adult token (stays in Zero-AI Safe Mode until server confirms)
  useEffect(() => {
    if (adultUnlocked) return;
    const savedToken = getAdultSessionToken();
    if (!savedToken) return;

    let active = true;
    const controller = new AbortController();

    const verifySavedAdultToken = async () => {
      try {
        const res = await fetch('/api/voices', {
          method: 'GET',
          cache: 'no-store',
          signal: controller.signal,
          headers: { Authorization: `Bearer ${savedToken}` },
        });
        if (!active) return;

        if (!res.ok) {
          if (res.status === 401 || res.status === 403) {
            clearAdultSessionToken();
          }
          return;
        }

        const contentType = res.headers.get('content-type') ?? '';
        if (!contentType.includes('application/json')) return;

        const data = (await res.json()) as { ok?: boolean; voices?: VoiceOption[] };
        if (!active) return;
        if (data.ok && Array.isArray(data.voices) && data.voices.length > 0) {
          setVoices(data.voices);
          setSelectedVoiceId((prev) =>
            data.voices!.some((v) => v.id === prev) ? prev : data.voices![0].id,
          );
        }
        setSpeakQuestZeroAiActive(false);
        setAdultUnlocked(true);
      } catch {
        // Stay in Zero-AI Safe Mode on offline/network error
      }
    };

    void verifySavedAdultToken();

    return () => {
      active = false;
      controller.abort();
    };
  }, [adultUnlocked, serverStatus]);

  // Refresh voices whenever Adult Mode is unlocked and server transitions to ready
  useEffect(() => {
    if (!adultUnlocked || serverStatus !== 'ready') return;
    let active = true;
    const controller = new AbortController();

    const loadVoices = async () => {
      try {
        const res = await apiFetch('/api/voices', {
          cache: 'no-store',
          signal: controller.signal,
        });
        const contentType = res.headers.get('content-type') ?? '';
        if (!res.ok || !contentType.includes('application/json')) return;
        const data = (await res.json()) as { ok?: boolean; voices?: VoiceOption[] };
        if (!active || !data.ok || !Array.isArray(data.voices) || data.voices.length === 0) return;
        setVoices(data.voices);
        setSelectedVoiceId((prev) =>
          data.voices!.some((v) => v.id === prev) ? prev : data.voices![0].id,
        );
      } catch {
        // Keep current voice list fallback
      }
    };
    void loadVoices();

    return () => {
      active = false;
      controller.abort();
    };
  }, [adultUnlocked, serverStatus]);

  const updateRoomProgress = useCallback(
    (
      roomId: string,
      updater: (prev: ReturnType<typeof getDefaultRoomProgress>) => ReturnType<typeof getDefaultRoomProgress>,
    ) => {
      setEscapeProgress((prev) => {
        const current = prev[roomId] ?? getDefaultRoomProgress();
        const nextRoom = updater(current);
        const nextMap: EscapeRoomProgressMap = {
          ...prev,
          [roomId]: nextRoom,
        };
        escapeProgressRef.current = nextMap;
        saveEscapeRoomProgress(nextMap);
        return nextMap;
      });
    },
    [],
  );

  const awardEscapeLockStars = useCallback(() => {
    const outcome = recordEscapeLockUnlock(gamificationRef.current);
    gamificationRef.current = outcome.state;
    setGamification(outcome.state);
  }, []);

  const handleLock1Evaluate = useCallback(
    (roomId: string, result: EvaluationResult) => {
      const passed = result.overallScore >= 6 && result.completionPercent >= 80;
      const prevRoom = escapeProgressRef.current[roomId] ?? getDefaultRoomProgress();
      const firstPass = passed && !prevRoom.lock1Passed;
      updateRoomProgress(roomId, (curr) => ({
        ...curr,
        lock1BestScore:
          curr.lock1BestScore === null
            ? result.overallScore
            : Math.max(curr.lock1BestScore, result.overallScore),
        lock1Passed: curr.lock1Passed || passed,
        lock2Unlocked: curr.lock2Unlocked || passed,
      }));
      if (firstPass) {
        awardEscapeLockStars();
      }
    },
    [awardEscapeLockStars, updateRoomProgress],
  );

  const handleTeacherOverrideLock2 = useCallback(
    (roomId: string) => {
      updateRoomProgress(roomId, (curr) => ({
        ...curr,
        lock1TeacherOverride: true,
        lock2Unlocked: true,
      }));
    },
    [updateRoomProgress],
  );

  const handleLock2Complete = useCallback(
    (roomId: string, summary?: { avgScore: number; turns: QaTurnRecord[] }) => {
      const prevRoom = escapeProgressRef.current[roomId] ?? getDefaultRoomProgress();
      const firstPass = !prevRoom.lock2Passed;
      updateRoomProgress(roomId, (curr) => ({
        ...curr,
        lock2Unlocked: true,
        lock2Passed: true,
        lock2BestScore:
          summary?.avgScore !== undefined
            ? curr.lock2BestScore === null
              ? summary.avgScore
              : Math.max(curr.lock2BestScore, summary.avgScore)
            : curr.lock2BestScore,
        lock2Turns: summary?.turns ?? curr.lock2Turns,
        lock3Unlocked: true,
      }));
      if (firstPass) {
        awardEscapeLockStars();
      }
    },
    [awardEscapeLockStars, updateRoomProgress],
  );

  const handleLock3Evaluate = useCallback(
    (roomId: string, result: PresentationEvaluationResult) => {
      const passed = result.overallScore >= 6;
      const prevRoom = escapeProgressRef.current[roomId] ?? getDefaultRoomProgress();
      const firstPass = passed && !prevRoom.lock3Passed;
      updateRoomProgress(roomId, (curr) => ({
        ...curr,
        lock3Unlocked: true,
        lock3Passed: curr.lock3Passed || passed,
        lock3BestScore:
          curr.lock3BestScore === null
            ? result.overallScore
            : Math.max(curr.lock3BestScore, result.overallScore),
        lock3LastResult: result,
        lock4Unlocked: curr.lock4Unlocked || passed,
      }));
      if (firstPass) {
        awardEscapeLockStars();
      }
    },
    [awardEscapeLockStars, updateRoomProgress],
  );

  const handleTeacherOverrideLock4 = useCallback(
    (roomId: string) => {
      updateRoomProgress(roomId, (curr) => ({
        ...curr,
        lock3Unlocked: true,
        lock3TeacherOverride: true,
        lock4Unlocked: true,
      }));
    },
    [updateRoomProgress],
  );

  const handleSaveCustomDictation = useCallback(
    (input: UpsertSavedDictationInput): SavedDictation | undefined => {
      const next = upsertSavedDictation(input);
      setSavedDictations(next);
      if (input.id) {
        const byId = next.find((item) => item.id === input.id);
        if (byId) return byId;
      }
      const normalizedTitle = (input.title.trim() || `${input.level} Weekly Dictation`)
        .replace(/\s+/g, ' ')
        .toLowerCase();
      return next.find(
        (item) =>
          item.level === input.level &&
          item.mode === input.mode &&
          item.title.trim().replace(/\s+/g, ' ').toLowerCase() === normalizedTitle,
      );
    },
    [],
  );

  const handleDeleteSavedDictation = useCallback((id: string) => {
    const next = deleteSavedDictation(id);
    setSavedDictations(next);
  }, []);

  const handleDeleteSavedReadAloud = useCallback(
    (id: string) => {
      const next = deleteSavedReadAloud(id);
      setSavedReadAlouds(next);
      if (editingCustomId === id) {
        setEditingCustomId(null);
      }
      if (selectedPassageId === id) {
        const fallback = PASSAGES.find((p) => p.level === selectedLevel) ?? PASSAGES[0];
        if (fallback) {
          setSelectedPassageId(fallback.id);
        }
        setPracticeResetSignal((n) => n + 1);
      }
    },
    [editingCustomId, selectedLevel, selectedPassageId],
  );

  const handleRecordAttempt = useCallback(
    (
      attempt: AppendAttemptInput,
      savedMatch?: {
        id?: string;
        level: Level;
        mode: DictationMode;
        title: string;
      },
    ): { starsEarned: number; isPersonalBest: boolean } | void => {
      const nextHistory = appendAttemptHistory(attempt);
      setAttemptHistory(nextHistory);
      if (savedMatch && attempt.accuracyPercent !== undefined) {
        const nextSaved = recordDictationResultOnSaved(
          savedMatch,
          attempt.accuracyPercent,
        );
        setSavedDictations(nextSaved);
      }
      if (attempt.activity === 'dictation') {
        const outcome = recordDictationCompletion({
          current: gamificationRef.current,
          level: attempt.level,
          title: attempt.title,
          accuracyPercent:
            attempt.accuracyPercent ?? Math.round(attempt.scoreOutOf10 * 10),
          scoreOutOf10: attempt.scoreOutOf10,
        });
        gamificationRef.current = outcome.state;
        setGamification(outcome.state);
        return {
          starsEarned: outcome.starsEarned,
          isPersonalBest: outcome.isPersonalBest,
        };
      }
    },
    [],
  );

  const handleClaimFixItBonus = useCallback((): number => {
    const outcome = recordDictationFixItBonus(gamificationRef.current);
    gamificationRef.current = outcome.state;
    setGamification(outcome.state);
    return outcome.bonusStars;
  }, []);

  const handleLock4Complete = useCallback(
    (roomId: string, avgScore: number, turns: QaTurnRecord[]) => {
      const prevRoom = escapeProgressRef.current[roomId] ?? getDefaultRoomProgress();
      const firstPass = !prevRoom.lock4Passed;
      updateRoomProgress(roomId, (curr) => ({
        ...curr,
        lock4Unlocked: true,
        lock4Passed: true,
        lock4BestScore:
          curr.lock4BestScore === null ? avgScore : Math.max(curr.lock4BestScore, avgScore),
        lock4Turns: turns,
        escaped: true,
        escapedAt: curr.escapedAt ?? new Date().toISOString(),
      }));
      if (firstPass) {
        awardEscapeLockStars();
      }
      const room = ESCAPE_ROOMS.find((r) => r.id === roomId);
      if (room) {
        handleRecordAttempt({
          activity: 'escape-room',
          level: room.level,
          title: room.title,
          scoreOutOf10: avgScore,
          note: 'Room Escaped',
        });
      }
    },
    [awardEscapeLockStars, handleRecordAttempt, updateRoomProgress],
  );

  const handleSwitchView = (view: AppView) => {
    stopSpeaking();
    if (view === 'home') {
      setActiveEscapeRoomId(null);
    } else {
      setResetNotice(null);
    }
    setAppView(view);
  };

  const resetProofreadState = useCallback(() => {
    if (proofreadControllerRef.current) {
      proofreadControllerRef.current.abort();
      proofreadControllerRef.current = null;
    }
    setProofreadLoading(false);
    setProofreadError(null);
    setProofreadResult(null);
    setAppliedHighlightIds([]);
    setIgnoredHighlightIds([]);
  }, []);

  const handleLevelChange = (level: Level) => {
    stopSpeaking();
    setSelectedLevel(level);
    try {
      window.localStorage.setItem(LEVEL_STORAGE_KEY, level);
    } catch {
      // Ignore storage write errors
    }
    const first = PASSAGES.find((p) => p.level === level);
    if (first) {
      setSelectedPassageId(first.id);
    }
    setTransientCustomPassage(null);
    setEditingCustomId(null);
    setCustomExtractError(null);
    setCustomExtractNotice(null);
    resetProofreadState();
    setActiveEscapeRoomId(null);
    setPracticeResetSignal((n) => n + 1);
  };

  const handlePassageChange = (passageId: string) => {
    setStudioTab('passages');
    setSelectedPassageId(passageId);
    setPracticeResetSignal((n) => n + 1);
  };

  const handleOpenNewCustomPassage = () => {
    setEditingCustomId(null);
    setCustomTitle('');
    setCustomText('');
    setCustomExtractError(null);
    setCustomExtractNotice(null);
    resetProofreadState();
    setCustomComposerOpen((prev) => (editingCustomId ? true : !prev));
  };

  const handleEditCustomPassage = (item: SavedReadAloud) => {
    setEditingCustomId(item.id);
    setCustomTitle(item.title);
    setCustomText(item.text);
    setCustomExtractError(null);
    setCustomExtractNotice(null);
    resetProofreadState();
    setCustomComposerOpen(true);
  };

  const handleCustomPassagePhotoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (customExtractControllerRef.current) {
      customExtractControllerRef.current.abort();
    }
    const controller = new AbortController();
    customExtractControllerRef.current = controller;
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort(new Error('Reading page extraction timed out after 45 seconds.'));
    }, 45_000);

    setCustomExtractError(null);
    setCustomExtractNotice(null);
    resetProofreadState();
    setCustomExtractLoading(true);

    try {
      const compressed = await compressImageToJpeg(file, { maxDimension: 1600, quality: 0.85 });
      if (controller.signal.aborted) return;

      const res = await apiFetch('/api/dictation/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          mode: 'passage',
          imageBase64: compressed.base64,
          mimeType: compressed.mimeType,
        }),
      });
      if (controller.signal.aborted) return;

      if (res.status === 401) {
        setCustomExtractError('Please enter the current class code to extract text from your photo.');
        return;
      }

      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.includes('application/json')) {
        setCustomExtractError('The page reader is still warming up. Please try again in a moment.');
        return;
      }

      const data = (await res.json()) as {
        ok?: boolean;
        extractedText?: string;
        suggestedTitle?: string;
        error?: string;
      };

      if (!res.ok || !data.ok || !data.extractedText) {
        setCustomExtractError(
          data.error || 'Could not find a clear English reading passage in that photo. Please try a sharper photo.',
        );
        return;
      }

      setCustomText(data.extractedText.slice(0, 1500));
      if (!customTitle.trim() && data.suggestedTitle) {
        setCustomTitle(data.suggestedTitle.slice(0, 80));
      }
      setCustomExtractNotice('Passage extracted from your photo! Review it below, then save or practice right away.');
    } catch (err) {
      if (controller.signal.aborted && !timedOut) return;
      setCustomExtractError(
        timedOut
          ? 'Reading the photo took too long. Please try again with a clearer picture.'
          : err instanceof Error
            ? err.message
            : 'Something went wrong while reading the photo.',
      );
    } finally {
      window.clearTimeout(timeoutId);
      if (customExtractControllerRef.current === controller) {
        customExtractControllerRef.current = null;
      }
      setCustomExtractLoading(false);
    }
  };

  const handleSaveCustomReadAloud = () => {
    const trimmedText = customText.trim().slice(0, 1500);
    if (!trimmedText) return;
    const resolvedTitle = (customTitle.trim() || `${selectedLevel} Custom Passage`).slice(0, 80);
    const next = upsertSavedReadAloud({
      id: editingCustomId ?? undefined,
      level: selectedLevel,
      title: resolvedTitle,
      text: trimmedText,
    });
    setSavedReadAlouds(next);

    const normalizedTitle = resolvedTitle.replace(/\s+/g, ' ').toLowerCase();
    const saved =
      (editingCustomId ? next.find((item) => item.id === editingCustomId) : undefined) ??
      next.find(
        (item) =>
          item.level === selectedLevel &&
          item.title.trim().replace(/\s+/g, ' ').toLowerCase() === normalizedTitle,
      );

    if (saved) {
      setSelectedPassageId(saved.id);
      setTransientCustomPassage(null);
      setPracticeResetSignal((n) => n + 1);
    }
    setCustomComposerOpen(false);
    setEditingCustomId(null);
    setCustomExtractError(null);
    setCustomExtractNotice(null);
    resetProofreadState();
  };

  const handlePracticeCustomNow = () => {
    const trimmedText = customText.trim().slice(0, 1500);
    if (!trimmedText) return;
    if (editingCustomId) {
      handleSaveCustomReadAloud();
      return;
    }
    const resolvedTitle = (customTitle.trim() || `${selectedLevel} Custom Passage`).slice(0, 80);
    const tempPassage: Passage = {
      id: `custom-now-${Date.now()}`,
      level: selectedLevel,
      number: 0,
      title: resolvedTitle,
      topic: 'Custom Passage (Practice)',
      text: trimmedText,
      focusSkill: 'Read every word clearly, watch your -ed/-s endings, and pause naturally at punctuation.',
      isCustom: true,
    };
    setTransientCustomPassage(tempPassage);
    setSelectedPassageId(tempPassage.id);
    setCustomComposerOpen(false);
    setCustomExtractError(null);
    setCustomExtractNotice(null);
    resetProofreadState();
    setPracticeResetSignal((n) => n + 1);
  };

  const handleQuickCheckCustomPassage = async () => {
    const trimmedText = customText.trim().slice(0, 1500);
    if (!trimmedText) return;
    if (zeroAiMode) {
      setProofreadError('AI Quick Check requires Parent / Adult Mode in Child Safe Mode.');
      return;
    }

    if (proofreadControllerRef.current) {
      proofreadControllerRef.current.abort();
    }
    const controller = new AbortController();
    proofreadControllerRef.current = controller;
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort(new Error('Quick Check timed out after 25 seconds.'));
    }, 25_000);

    setProofreadError(null);
    setProofreadResult(null);
    setAppliedHighlightIds([]);
    setIgnoredHighlightIds([]);
    setProofreadLoading(true);

    try {
      const res = await apiFetch('/api/read-aloud/proofread', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          text: trimmedText,
          level: selectedLevel,
        }),
      });
      if (controller.signal.aborted) return;

      if (res.status === 401) {
        setProofreadError('Please enter the current class code to run Quick Check.');
        return;
      }

      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.includes('application/json')) {
        setProofreadError('Quick Check is still warming up. You can still save or read your passage right away!');
        return;
      }

      const data = (await res.json()) as {
        ok?: boolean;
        encouragement?: string;
        highlights?: ProofreadHighlight[];
        error?: string;
      };

      if (!res.ok || !data.ok) {
        setProofreadError(
          data.error || 'Quick Check could not inspect the text right now. You can still practice as-is!',
        );
        return;
      }

      setProofreadResult({
        encouragement:
          data.encouragement ||
          'Nice writing! Review any highlighted spots below or read your passage aloud as-is.',
        highlights: Array.isArray(data.highlights) ? data.highlights : [],
      });
    } catch (err) {
      if (controller.signal.aborted && !timedOut) return;
      setProofreadError(
        timedOut
          ? 'Quick Check took too long. You can still save or practice your passage as-is.'
          : err instanceof Error
            ? err.message
            : 'Something went wrong during Quick Check.',
      );
    } finally {
      window.clearTimeout(timeoutId);
      if (proofreadControllerRef.current === controller) {
        proofreadControllerRef.current = null;
      }
      setProofreadLoading(false);
    }
  };

  const handleApplyProofreadFix = (highlight: ProofreadHighlight) => {
    const idx = customText.indexOf(highlight.original);
    if (idx !== -1) {
      const nextText = (
        customText.slice(0, idx) +
        highlight.suggestion +
        customText.slice(idx + highlight.original.length)
      ).slice(0, 1500);
      setCustomText(nextText);
    }
    setAppliedHighlightIds((prev) =>
      prev.includes(highlight.id) ? prev : [...prev, highlight.id],
    );
  };

  const handleIgnoreProofreadHighlight = (highlightId: string) => {
    setIgnoredHighlightIds((prev) =>
      prev.includes(highlightId) ? prev : [...prev, highlightId],
    );
  };

  const handleEnterRoom = (room: EscapeRoom) => {
    stopSpeaking();
    setSelectedLevel(room.level);
    try {
      window.localStorage.setItem(LEVEL_STORAGE_KEY, room.level);
    } catch {
      // Ignore storage write errors
    }
    setActiveEscapeRoomId(room.id);
  };

  const handleVoiceChange = useCallback((voiceId: string) => {
    setSelectedVoiceId(voiceId);
    saveSelectedVoiceId(voiceId);
  }, []);

  const handleImportBackup = useCallback(
    (data: {
      selectedLevel: Level;
      selectedVoiceId: string | null;
      escapeProgress: EscapeRoomProgressMap;
      savedDictations?: SavedDictation[];
      savedReadAlouds?: SavedReadAloud[];
      attemptHistory?: PracticeAttempt[];
      gamification?: StudentGamificationState;
    }) => {
      stopSpeaking();
      setSelectedLevel(data.selectedLevel);
      try {
        window.localStorage.setItem(LEVEL_STORAGE_KEY, data.selectedLevel);
      } catch {
        // ignore
      }
      const firstPassage = PASSAGES.find((p) => p.level === data.selectedLevel);
      if (firstPassage) {
        setSelectedPassageId(firstPassage.id);
      }
      if (data.selectedVoiceId && voices.some((v) => v.id === data.selectedVoiceId)) {
        setSelectedVoiceId(data.selectedVoiceId);
        saveSelectedVoiceId(data.selectedVoiceId);
      }
      escapeProgressRef.current = data.escapeProgress;
      setEscapeProgress(data.escapeProgress);
      saveEscapeRoomProgress(data.escapeProgress);
      if (data.savedDictations !== undefined) {
        setSavedDictations(saveSavedDictations(data.savedDictations));
      }
      if (data.savedReadAlouds !== undefined) {
        setSavedReadAlouds(saveSavedReadAlouds(data.savedReadAlouds));
      }
      if (data.attemptHistory !== undefined) {
        setAttemptHistory(saveAttemptHistory(data.attemptHistory));
      }
      if (data.gamification !== undefined) {
        const savedGam = saveGamificationState(data.gamification);
        gamificationRef.current = savedGam;
        setGamification(savedGam);
      }
      setTransientCustomPassage(null);
      setCustomComposerOpen(false);
      setEditingCustomId(null);
      setActiveEscapeRoomId(null);
      setStudioTab('passages');
      setPracticeResetSignal((n) => n + 1);
    },
    [voices],
  );

  const handleConfirmNextStudent = useCallback(
    (keepCustomLists: boolean) => {
      stopSpeaking();
      if (customExtractControllerRef.current) {
        customExtractControllerRef.current.abort();
        customExtractControllerRef.current = null;
      }
      resetProofreadState();

      clearEscapeRoomProgressStorage();
      escapeProgressRef.current = {};
      setEscapeProgress({});

      const clearedLists = clearCurrentStudentSessionProgress({
        keepSavedLists: keepCustomLists,
      });
      setSavedDictations(clearedLists.savedDictations);
      setSavedReadAlouds(clearedLists.savedReadAlouds);
      setAttemptHistory([]);

      const resetGam = getDefaultGamificationState();
      gamificationRef.current = resetGam;
      setGamification(resetGam);

      setDictationDraft(null);
      setTransientCustomPassage(null);
      setCustomComposerOpen(false);
      setEditingCustomId(null);
      setCustomTitle('');
      setCustomText('');
      setCustomExtractLoading(false);
      setCustomExtractError(null);
      setCustomExtractNotice(null);
      setPracticePhase('idle');
      setStudioTab('passages');

      const firstBuiltIn = PASSAGES.find((p) => p.level === selectedLevel) ?? PASSAGES[0];
      if (firstBuiltIn) {
        setSelectedPassageId(firstBuiltIn.id);
      }

      setActiveEscapeRoomId(null);
      setGuideOpen(false);
      setMyProgressOpen(false);
      setPrivacyModalOpen(false);
      setResetModalOpen(false);
      setNextStudentModalOpen(false);

      setPracticeResetSignal((n) => n + 1);
      setSessionResetKey((n) => n + 1);
      setAppView('home');
      setResetNotice(
        keepCustomLists
          ? "Ready for the next student! Previous student work and scores were cleared, while teacher's custom lists and class access stay ready."
          : 'Ready for the next student! Previous student work, scores, and custom lists were cleared. Class access stays unlocked.',
      );
    },
    [resetProofreadState, selectedLevel],
  );

  const handleClearAllBrowserData = useCallback(() => {
    stopSpeaking();
    if (customExtractControllerRef.current) {
      customExtractControllerRef.current.abort();
      customExtractControllerRef.current = null;
    }
    resetProofreadState();
    clearAllBrowserData();
    escapeProgressRef.current = {};
    setEscapeProgress({});
    setSavedDictations([]);
    setSavedReadAlouds([]);
    setAttemptHistory([]);
    const resetGam = getDefaultGamificationState();
    gamificationRef.current = resetGam;
    setGamification(resetGam);
    setDictationDraft(null);
    setTransientCustomPassage(null);
    setCustomComposerOpen(false);
    setEditingCustomId(null);
    setCustomTitle('');
    setCustomText('');
    setCustomExtractLoading(false);
    setCustomExtractError(null);
    setCustomExtractNotice(null);
    setPracticePhase('idle');
    setStudioTab('passages');
    setSelectedLevel('P3');
    setSelectedPassageId(PASSAGES.find((p) => p.level === 'P3')?.id ?? 'p3-1');
    setSelectedVoiceId(DEFAULT_VOICE_OPTIONS[0].id);
    setActiveEscapeRoomId(null);
    setPracticeResetSignal((n) => n + 1);
    setSessionResetKey((n) => n + 1);
    setResetNotice('All stored progress and settings have been erased from this browser.');
  }, [resetProofreadState]);

  const handleLaunchSavedFromProgress = useCallback(
    (item: SavedDictation, openInEditor: boolean) => {
      stopSpeaking();
      setSelectedLevel(item.level);
      try {
        window.localStorage.setItem(LEVEL_STORAGE_KEY, item.level);
      } catch {
        // ignore
      }
      const first = PASSAGES.find((p) => p.level === item.level);
      if (first) {
        setSelectedPassageId(first.id);
      }
      setActiveEscapeRoomId(null);
      setDictationDraft({
        savedId: item.id,
        title: item.title,
        level: item.level,
        mode: item.mode,
        text: item.text,
        openInEditor,
        nonce: Date.now(),
      });
      setMyProgressOpen(false);
      setAppView('dictation');
    },
    [],
  );

  const handleLaunchSavedReadAloudFromProgress = useCallback((item: SavedReadAloud) => {
    stopSpeaking();
    setSelectedLevel(item.level);
    try {
      window.localStorage.setItem(LEVEL_STORAGE_KEY, item.level);
    } catch {
      // ignore
    }
    setTransientCustomPassage(null);
    setCustomComposerOpen(false);
    setEditingCustomId(null);
    setSelectedPassageId(item.id);
    setActiveEscapeRoomId(null);
    setStudioTab('passages');
    setPracticeResetSignal((n) => n + 1);
    setMyProgressOpen(false);
    setAppView('practice');
  }, []);

  const handleReadAloudEvaluationComplete = useCallback(
    (result: EvaluationResult) => {
      if (!activePassage) return;
      handleRecordAttempt({
        activity: 'read-aloud',
        level: activePassage.level,
        title: activePassage.title,
        scoreOutOf10: result.overallScore,
        stars: result.overallStars,
      });
      if (activePassage.isCustom && savedReadAlouds.some((item) => item.id === activePassage.id)) {
        const nextSaved = recordReadAloudResultOnSaved(activePassage.id, result.overallScore);
        setSavedReadAlouds(nextSaved);
      }
      const outcome = recordReadAloudCompletion(gamificationRef.current);
      gamificationRef.current = outcome.state;
      setGamification(outcome.state);
    },
    [activePassage, handleRecordAttempt, savedReadAlouds],
  );

  const progressBadgeCount =
    savedDictations.length + savedReadAlouds.length + attemptHistory.length;
  const effectiveStreak = useMemo(() => getEffectiveStreak(gamification), [gamification]);

  const handleLockAdultMode = useCallback(() => {
    stopSpeaking();
    clearAdultSessionToken();
    clearAccessCode();
    setSpeakQuestZeroAiActive(true);
    setGateNotice(null);
    setParentGateOpen(false);
    setAdultUnlocked(false);
    setResetNotice('Returned to Child Safe Mode (Zero AI).');
  }, []);

  const handleOpenParentGate = useCallback(() => {
    setGateNotice(null);
    setParentGateOpen(true);
  }, []);

  const handleAdultUnlocked = useCallback(
    (payload: { token: string; expiresAt: number; voices?: VoiceOption[] }) => {
      setAdultSessionToken(payload.token, payload.expiresAt);
      setSpeakQuestZeroAiActive(false);
      setGateNotice(null);
      setParentGateOpen(false);
      if (payload.voices && payload.voices.length > 0) {
        setVoices(payload.voices);
        setSelectedVoiceId((prev) =>
          payload.voices!.some((v) => v.id === prev) ? prev : payload.voices![0].id,
        );
      }
      setAdultUnlocked(true);
      setResetNotice('Parent / Adult Mode unlocked for this session.');
    },
    [],
  );

  return (
    <div className="min-h-screen flex flex-col text-slate-900">
      {/* Slim Top Bar (shown inside active study modes) */}
      {appView !== 'home' && (
        <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur-sm">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-2.5">
            {/* Left: Home button + brand */}
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => handleSwitchView('home')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-600"
              >
                <Home className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
                <span>Home</span>
              </button>
              <span className="hidden md:inline font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
                SpeakQuest HK
              </span>
            </div>

            {/* Center: Quick P1–P6 Switcher */}
            <div
              className="inline-flex items-center gap-0.5 sm:gap-1 rounded-xl bg-slate-100 p-1 shrink-0"
              role="group"
              aria-label="Switch Primary Level"
            >
              {(['P1', 'P2', 'P3', 'P4', 'P5', 'P6'] as Level[]).map((lvl) => {
                const isActive = selectedLevel === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => handleLevelChange(lvl)}
                    className={`rounded-lg px-2.5 sm:px-3 py-1 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-600 ${
                      isActive
                        ? 'bg-white text-sky-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {lvl}
                  </button>
                );
              })}
            </div>

            {/* Right: Toggle between Practice & Escape Rooms + My Progress + Next Student + Lock / Switch Class Code */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div
                className="inline-flex items-center gap-1 rounded-xl bg-slate-100 p-1 shrink-0"
                role="group"
                aria-label="Switch Activity Mode"
              >
                <button
                  type="button"
                  onClick={() => handleSwitchView('dictation')}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-teal-600 ${
                    appView === 'dictation'
                      ? 'bg-teal-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Dictation
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchView('practice')}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-600 ${
                    appView === 'practice'
                      ? 'bg-sky-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Speaking Studio
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchView('escape-rooms')}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-600 ${
                    appView === 'escape-rooms'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Escape Rooms
                </button>
              </div>

              <button
                type="button"
                onClick={() => setMyProgressOpen(true)}
                title="Stars and Practice Streak"
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50/90 px-2.5 py-1 text-xs font-bold text-amber-900 transition-colors hover:bg-amber-100 whitespace-nowrap shrink-0 cursor-pointer tabular-nums focus-visible:outline-2 focus-visible:outline-amber-600"
              >
                <Star className="h-3.5 w-3.5 text-amber-500 fill-amber-400 shrink-0" aria-hidden="true" />
                <span>{gamification.stars}</span>
                <span className="text-amber-300" aria-hidden="true">·</span>
                <Flame className="h-3.5 w-3.5 text-orange-500 shrink-0" aria-hidden="true" />
                <span className="text-orange-800">{effectiveStreak}d</span>
              </button>

              <button
                type="button"
                onClick={() => setMyProgressOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50/80 px-2.5 py-1.5 text-xs font-bold text-sky-900 transition-colors hover:bg-sky-100 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-600"
              >
                <Award className="h-3.5 w-3.5 text-sky-600 shrink-0" aria-hidden="true" />
                <span>My Progress</span>
                <span className="inline-flex min-w-4 items-center justify-center rounded bg-white px-1 py-0.5 text-[10px] font-bold text-sky-800 tabular-nums">
                  {progressBadgeCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setNextStudentModalOpen(true)}
                title="Clear current student work for the next student"
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50/90 px-2.5 py-1.5 text-xs font-bold text-amber-900 transition-colors hover:bg-amber-100 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-600"
              >
                <UserPlus className="h-3.5 w-3.5 text-amber-700 shrink-0" aria-hidden="true" />
                <span>Next Student</span>
              </button>

              <button
                type="button"
                onClick={zeroAiMode ? handleOpenParentGate : handleLockAdultMode}
                title={
                  zeroAiMode
                    ? 'Child Safe Mode (Zero AI) — Open Parent Gate'
                    : 'Adult Mode Unlocked — Return to Safe Mode'
                }
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-600 ${
                  zeroAiMode
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                    : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                }`}
              >
                <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{zeroAiMode ? 'Safe Mode · Parent Gate' : 'Adult Mode · Lock'}</span>
              </button>
            </div>
          </div>
        </header>
      )}

      <main id="studio" className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 py-6 md:py-8 space-y-6">
        {resetNotice && (
          <div
            role="status"
            className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 flex items-center justify-between gap-3 text-sm text-emerald-900 shadow-2xs"
          >
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
              <span>{resetNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setResetNotice(null)}
              aria-label="Dismiss reset confirmation"
              className="rounded-lg p-1 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {appView === 'home' ? (
          <LandingHome
            key={`home-${sessionResetKey}`}
            selectedLevel={selectedLevel}
            onSelectLevel={handleLevelChange}
            progressMap={escapeProgress}
            attemptHistory={attemptHistory}
            savedDictations={savedDictations}
            savedReadAlouds={savedReadAlouds}
            onStartPractice={() => handleSwitchView('practice')}
            onStartEscapeRooms={() => {
              setActiveEscapeRoomId(null);
              handleSwitchView('escape-rooms');
            }}
            onStartDictation={() => handleSwitchView('dictation')}
            onOpenGuide={() => setGuideOpen(true)}
            onOpenPrivacyBackup={() => setPrivacyModalOpen(true)}
            onRequestNextStudent={() => setNextStudentModalOpen(true)}
            zeroAiMode={zeroAiMode}
            onOpenParentGate={handleOpenParentGate}
            onLockAdultMode={handleLockAdultMode}
          />
        ) : appView === 'dictation' ? (
          <DictationCoach
            key={`dictation-${sessionResetKey}`}
            selectedLevel={selectedLevel}
            serverStatus={serverStatus}
            voices={voices}
            selectedVoiceId={selectedVoiceId}
            onVoiceChange={handleVoiceChange}
            onBackToHome={() => handleSwitchView('home')}
            savedDictations={savedDictations}
            initialDraft={dictationDraft}
            onSaveCustomDictation={handleSaveCustomDictation}
            onDeleteSavedDictation={handleDeleteSavedDictation}
            streakDays={effectiveStreak}
            onClaimFixItBonus={handleClaimFixItBonus}
            onRecordAttempt={handleRecordAttempt}
            zeroAiMode={zeroAiMode}
          />
        ) : appView === 'practice' ? (
          <>
            {/* Speaking Studio Mode Header (Adapts subtitle to active tab) */}
            <section className="rounded-2xl border border-slate-200 bg-white px-5 py-4 sm:px-6 sm:py-5 shadow-sm">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 text-balance">
                    Speaking Studio
                  </h1>
                  <p className="mt-1 text-sm text-slate-600">
                    {studioTab === 'dialogues' ? (
                      'Everyday HK conversations — listen to your partner, swap roles, and record your turn.'
                    ) : studioTab === 'debate' ? (
                      'Build persuasive arguments — practise model speeches, sentence frames, or bullet cues.'
                    ) : (
                      <>
                        {LEVEL_INFO[selectedLevel].fullName}
                        <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
                        <span>{LEVEL_INFO[selectedLevel].guidance}</span>
                      </>
                    )}
                  </p>
                </div>

                {practicePhase !== 'idle' && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto">
                    <button
                      type="button"
                      onClick={() => setPracticeResetSignal((n) => n + 1)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Reset Practice
                    </button>
                  </div>
                )}
              </div>
            </section>

            <ReadAloudStudio
              key={`practice-${sessionResetKey}`}
              passage={activePassage}
              serverStatus={serverStatus}
              onServerStatusChange={setServerStatus}
              voices={voices}
              selectedVoiceId={selectedVoiceId}
              onVoiceChange={handleVoiceChange}
              onPhaseChange={setPracticePhase}
              onEvaluationComplete={handleReadAloudEvaluationComplete}
              studioTab={studioTab}
              onStudioTabChange={setStudioTab}
              resetSignal={practiceResetSignal}
              streakDays={effectiveStreak}
              zeroAiMode={zeroAiMode}
              passagesSelectorContent={
                <section
                  id="passages"
                  className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-5"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900">
                        Choose a Passage
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Pick one of the 3 {selectedLevel} passages below or add your own custom reading text.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto">
                      <button
                        type="button"
                        onClick={handleOpenNewCustomPassage}
                        aria-expanded={customComposerOpen}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-600 ${
                          customComposerOpen
                            ? 'border-sky-600 bg-sky-600 text-white hover:bg-sky-700'
                            : 'border-sky-300 bg-sky-50 text-sky-800 hover:bg-sky-100'
                        }`}
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Custom Passage</span>
                      </button>
                    </div>
                  </div>

                  {/* Built-in Passages (Passages 1-3) */}
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-3 pt-1 border-t border-slate-100">
                {levelPassages.map((passage) => {
                  const isSelected = passage.id === activePassage.id;
                  return (
                    <button
                      key={passage.id}
                      type="button"
                      onClick={() => handlePassageChange(passage.id)}
                      className={`text-left rounded-xl border p-4 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-600 ${
                        isSelected
                          ? 'border-sky-300 bg-sky-50/70'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-sky-700">
                          Passage {passage.number}
                        </span>
                        <span className="text-xs text-slate-500 tabular-nums">
                          {countWords(passage.text)} words
                        </span>
                      </div>
                      <p className="mt-1 font-display text-base font-bold text-slate-900">
                        {passage.title}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {passage.topic}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Saved Custom Passages for Selected Level */}
              {(levelSavedReadAlouds.length > 0 ||
                (transientCustomPassage &&
                  transientCustomPassage.level === selectedLevel &&
                  activePassage.id === transientCustomPassage.id)) && (
                <div className="space-y-2.5 pt-2 border-t border-slate-100">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-700">
                      My {selectedLevel} Custom Passages ({levelSavedReadAlouds.length})
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Saved locally in this browser (up to 20 total)
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    {transientCustomPassage &&
                      transientCustomPassage.level === selectedLevel &&
                      activePassage.id === transientCustomPassage.id && (
                        <div className="rounded-xl border border-sky-300 bg-sky-50/70 p-4 flex flex-col justify-between gap-3">
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-sky-700">
                                Quick Practice (Unsaved)
                              </span>
                              <span className="text-xs text-slate-500 tabular-nums">
                                {countWords(transientCustomPassage.text)} words
                              </span>
                            </div>
                            <p className="mt-1 font-display text-base font-bold text-slate-900 truncate">
                              {transientCustomPassage.title}
                            </p>
                          </div>
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCustomId(null);
                                setCustomTitle(transientCustomPassage.title);
                                setCustomText(transientCustomPassage.text);
                                setCustomComposerOpen(true);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-50 cursor-pointer"
                            >
                              <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                              Save Locally
                            </button>
                          </div>
                        </div>
                      )}

                    {levelSavedReadAlouds.map((item) => {
                      const isSelected = item.id === activePassage.id;
                      return (
                        <div
                          key={item.id}
                          className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                            isSelected
                              ? 'border-sky-300 bg-sky-50/70'
                              : 'border-slate-200 bg-slate-50/50 hover:border-sky-200'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handlePassageChange(item.id)}
                            className="text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-600 rounded-lg"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-sky-700">
                                Custom Passage
                              </span>
                              <span className="text-xs text-slate-500 tabular-nums">
                                {countWords(item.text)} words
                              </span>
                            </div>
                            <p className="mt-1 font-display text-base font-bold text-slate-900 truncate">
                              {item.title}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                              {item.attemptCount > 0
                                ? `Practised ${item.attemptCount}x${
                                    item.lastScore !== undefined ? ` · Last: ${item.lastScore}/10` : ''
                                  }`
                                : 'Not practised yet'}
                            </p>
                          </button>

                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-2.5">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleEditCustomPassage(item)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                <Pencil className="h-3 w-3" aria-hidden="true" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteSavedReadAloud(item.id)}
                                aria-label={`Delete custom passage ${item.title}`}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="h-3 w-3" aria-hidden="true" />
                                Delete
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => handlePassageChange(item.id)}
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold cursor-pointer ${
                                isSelected
                                  ? 'bg-sky-600 text-white'
                                  : 'bg-sky-100 text-sky-800 hover:bg-sky-200'
                              }`}
                            >
                              <Play className="h-3 w-3" aria-hidden="true" />
                              {isSelected ? 'Active' : 'Select'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Custom Passage Composer Panel (Paste, Type, or Snap Photo OCR) */}
              {customComposerOpen && (
                <div className="rounded-xl border border-sky-200 bg-sky-50/45 p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-display text-base font-bold text-slate-900">
                        {editingCustomId ? 'Edit Custom Reading Passage' : 'Add Your Own Reading Passage'}
                      </h2>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Paste or type an English reading passage, or snap/upload a photo of a book page or worksheet.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setCustomComposerOpen(false);
                        setEditingCustomId(null);
                        setCustomExtractError(null);
                        setCustomExtractNotice(null);
                        resetProofreadState();
                      }}
                      aria-label="Close custom passage panel"
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-white hover:text-slate-800 cursor-pointer"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Photo Upload / Snap OCR Bar (Parent / Adult Mode only) */}
                  {!zeroAiMode ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-sky-300 bg-white/90 px-4 py-3">
                      <input
                        ref={customFileInputRef}
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={(e) => void handleCustomPassagePhotoChange(e)}
                        className="hidden"
                      />
                      <div className="space-y-0.5">
                        <p className="text-xs font-bold text-slate-800">
                          Snap or Upload a Book / Worksheet Page
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Extracts only the English reading passage (ignoring Chinese headers &amp; page numbers).
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={customExtractLoading || serverStatus !== 'ready'}
                        onClick={() => customFileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-sky-700 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {customExtractLoading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {customExtractLoading
                            ? 'Reading Photo...'
                            : serverStatus !== 'ready'
                              ? 'Studio Warming Up...'
                              : 'Snap / Upload Photo'}
                        </span>
                      </button>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs text-emerald-900">
                      <strong>Child Safe Mode (Zero AI):</strong> Type or paste a reading passage below to save locally. Photo scanning and AI proofreading require unlocking <strong>Parent / Adult Mode</strong>.
                    </div>
                  )}

                  {customExtractError && (
                    <div
                      role="alert"
                      className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
                    >
                      {customExtractError}
                    </div>
                  )}

                  {customExtractNotice && (
                    <div
                      role="status"
                      className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 flex items-center gap-2 text-xs font-medium text-emerald-900"
                    >
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                      <span>{customExtractNotice}</span>
                    </div>
                  )}

                  <div className="space-y-3">
                    <label className="block space-y-1">
                      <span className="text-xs font-bold text-slate-700">
                        Title <span className="font-normal text-slate-500">(optional)</span>
                      </span>
                      <input
                        type="text"
                        value={customTitle}
                        onChange={(e) => setCustomTitle(e.target.value)}
                        maxLength={80}
                        placeholder={`e.g. ${selectedLevel} Unit 5 Story`}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                      />
                    </label>

                    <label className="block space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-700">English Reading Passage</span>
                        <span className="text-slate-500 tabular-nums">
                          {countWords(customText)} words · {customText.length} / 1500 chars
                        </span>
                      </div>
                      <textarea
                        rows={5}
                        value={customText}
                        maxLength={1500}
                        onChange={(e) => {
                          setCustomText(e.target.value);
                          if (proofreadResult || proofreadError) {
                            resetProofreadState();
                          }
                        }}
                        placeholder="Paste or type your English reading passage here..."
                        className="w-full rounded-xl border border-slate-200 bg-white p-3.5 text-sm leading-relaxed text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                      />
                    </label>
                  </div>

                  {/* Optional Highlight-Only Quick Check Results */}
                  {proofreadError && (
                    <div
                      role="alert"
                      className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
                    >
                      {proofreadError}
                    </div>
                  )}

                  {proofreadResult && (
                    <div className="rounded-xl border border-indigo-200 bg-white p-4 space-y-3.5 shadow-2xs">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex items-start gap-2">
                          <Sparkles className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" aria-hidden="true" />
                          <div>
                            <p className="text-xs font-bold text-slate-900">
                              Highlight-Only Quick Check ({selectedLevel} Teacher Notes)
                            </p>
                            <p className="text-xs text-emerald-800 font-medium mt-0.5">
                              {proofreadResult.encouragement}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={resetProofreadState}
                          className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                        >
                          Hide Check
                        </button>
                      </div>

                      {/* Highlighted Passage Preview */}
                      {renderedProofreadSegments && (
                        <div className="rounded-lg border border-slate-200 bg-slate-50/75 p-3 text-sm leading-relaxed text-slate-800 whitespace-pre-wrap">
                          {renderedProofreadSegments.map((seg, idx) =>
                            seg.highlight ? (
                              <mark
                                key={`${seg.highlight.id}-${idx}`}
                                title={`${PROOFREAD_CATEGORY_META[seg.highlight.category].label}: Try "${seg.highlight.suggestion}"`}
                                className={PROOFREAD_CATEGORY_META[seg.highlight.category].markClass}
                              >
                                {seg.text}
                              </mark>
                            ) : (
                              <span key={idx}>{seg.text}</span>
                            ),
                          )}
                        </div>
                      )}

                      {/* Gentle Notes List */}
                      {proofreadResult.highlights.filter(
                        (h) => !ignoredHighlightIds.includes(h.id),
                      ).length === 0 ? (
                        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs font-medium text-emerald-900">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                          <span>
                            No spelling, ending, or pause slips left to check—your passage is ready to read aloud!
                          </span>
                        </div>
                      ) : (
                        <ul className="space-y-2">
                          {proofreadResult.highlights
                            .filter((h) => !ignoredHighlightIds.includes(h.id))
                            .map((hl) => {
                              const meta = PROOFREAD_CATEGORY_META[hl.category];
                              const isApplied = appliedHighlightIds.includes(hl.id);
                              return (
                                <li
                                  key={hl.id}
                                  className={`rounded-lg border p-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between ${
                                    isApplied
                                      ? 'border-emerald-200 bg-emerald-50/50'
                                      : 'border-slate-200 bg-slate-50/40'
                                  }`}
                                >
                                  <div className="space-y-1 min-w-0">
                                    <div className="flex flex-wrap items-center gap-2 text-xs">
                                      <span
                                        className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}
                                      >
                                        {meta.label}
                                      </span>
                                      <span className="font-mono text-slate-500 line-through">
                                        {hl.original}
                                      </span>
                                      <span className="text-slate-400" aria-hidden="true">
                                        →
                                      </span>
                                      <span className="font-mono font-bold text-emerald-800">
                                        {hl.suggestion}
                                      </span>
                                    </div>
                                    <p className="text-xs text-slate-600 leading-snug">
                                      {hl.reason}
                                    </p>
                                  </div>

                                  <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                                    {isApplied ? (
                                      <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
                                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                        Applied
                                      </span>
                                    ) : (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => handleApplyProofreadFix(hl)}
                                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                                        >
                                          <Check className="h-3 w-3" aria-hidden="true" />
                                          Apply Fix
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleIgnoreProofreadHighlight(hl.id)}
                                          className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                                        >
                                          Ignore
                                        </button>
                                      </>
                                    )}
                                  </div>
                                </li>
                              );
                            })}
                        </ul>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <span className="text-xs text-slate-500">
                      Saved passages appear under {selectedLevel} and in My Progress.
                    </span>
                    <div className="flex flex-wrap items-center gap-2.5">
                      {!zeroAiMode && (
                        <button
                          type="button"
                          disabled={!customText.trim() || proofreadLoading || serverStatus !== 'ready'}
                          onClick={() => void handleQuickCheckCustomPassage()}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-300 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-indigo-800 transition-colors hover:bg-indigo-100 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
                        >
                          {proofreadLoading ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>
                            {proofreadLoading ? 'Checking...' : 'Quick Check Before Reading'}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={!customText.trim()}
                        onClick={handleSaveCustomReadAloud}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-sky-300 bg-white px-4 py-2 text-xs font-bold text-sky-800 transition-colors hover:bg-sky-50 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
                      >
                        <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{editingCustomId ? 'Save Changes' : 'Save & Practice'}</span>
                      </button>
                      {!editingCustomId && (
                        <button
                          type="button"
                          disabled={!customText.trim()}
                          onClick={handlePracticeCustomNow}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-sky-700 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
                        >
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {proofreadResult ? 'Practice Reading As-Is' : 'Practice Right Away'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </section>
              }
            />
          </>
        ) : activeEscapeRoom ? (
          <EscapeRoomMission
            key={`escape-mission-${sessionResetKey}`}
            room={activeEscapeRoom}
            progress={getRoomProgress(escapeProgress, activeEscapeRoom.id)}
            serverStatus={serverStatus}
            onServerStatusChange={setServerStatus}
            voices={voices}
            selectedVoiceId={selectedVoiceId}
            onVoiceChange={handleVoiceChange}
            onBackToHub={() => {
              stopSpeaking();
              setActiveEscapeRoomId(null);
            }}
            onLock1Evaluate={handleLock1Evaluate}
            onTeacherOverrideLock2={handleTeacherOverrideLock2}
            onLock2Complete={handleLock2Complete}
            onLock3Evaluate={handleLock3Evaluate}
            onTeacherOverrideLock4={handleTeacherOverrideLock4}
            onLock4Complete={handleLock4Complete}
            zeroAiMode={zeroAiMode}
          />
        ) : (
          <EscapeRoomHub
            key={`escape-hub-${sessionResetKey}`}
            selectedLevel={selectedLevel}
            progressMap={escapeProgress}
            onEnterRoom={handleEnterRoom}
            onStartPractice={() => handleSwitchView('practice')}
            onSelectLevel={handleLevelChange}
          />
        )}
      </main>

      {/* Slim Bottom Footer */}
      <footer className="border-t border-slate-200/80 bg-white/90 mt-8">
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-2 px-4 sm:px-6 py-3 text-xs text-slate-500">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3">
            <span>SpeakQuest HK · HK Primary (P1–P6) Weekly Dictation, Speaking Studio &amp; Oral Exam</span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className="font-medium text-sky-700 hover:underline cursor-pointer"
            >
              Oral &amp; Dictation Tips
            </button>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setPrivacyModalOpen(true)}
              className="font-medium text-emerald-700 hover:underline cursor-pointer"
            >
              Privacy &amp; Progress Backup
            </button>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <button
              type="button"
              onClick={zeroAiMode ? handleOpenParentGate : handleLockAdultMode}
              className="font-normal text-slate-500 hover:text-slate-800 hover:underline cursor-pointer"
            >
              {zeroAiMode ? 'Parent / Adult Gate' : 'Return to Child Safe Mode'}
            </button>
          </div>

          {!zeroAiMode && serverStatus !== 'ready' && (
            <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
              <span
                title={serverStatusNote ?? 'Speaking studio status'}
                className="inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <span aria-hidden="true">
                  {serverStatus === 'warming' ? '🟡' : '🔴'}
                </span>
                <span>
                  {serverStatus === 'warming'
                    ? 'Warming up your speaking studio...'
                    : 'Speaking studio is unavailable right now.'}
                </span>
              </span>
            </div>
          )}
        </div>
      </footer>

      <PracticeGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />
      <MyProgressModal
        open={myProgressOpen}
        onClose={() => setMyProgressOpen(false)}
        escapeProgress={escapeProgress}
        savedDictations={savedDictations}
        savedReadAlouds={savedReadAlouds}
        attemptHistory={attemptHistory}
        gamification={gamification}
        onPracticeSavedDictation={(item) => handleLaunchSavedFromProgress(item, false)}
        onEditSavedDictation={(item) => handleLaunchSavedFromProgress(item, true)}
        onDeleteSavedDictation={handleDeleteSavedDictation}
        onPracticeSavedReadAloud={handleLaunchSavedReadAloudFromProgress}
        onDeleteSavedReadAloud={handleDeleteSavedReadAloud}
        onOpenBackup={() => {
          setMyProgressOpen(false);
          setPrivacyModalOpen(true);
        }}
        onRequestWipeData={() => {
          setMyProgressOpen(false);
          setResetModalOpen(true);
        }}
      />
      <DataPrivacyModal
        open={privacyModalOpen}
        onClose={() => setPrivacyModalOpen(false)}
        selectedLevel={selectedLevel}
        selectedVoiceId={selectedVoiceId}
        escapeProgress={escapeProgress}
        savedDictations={savedDictations}
        savedReadAlouds={savedReadAlouds}
        attemptHistory={attemptHistory}
        gamification={gamification}
        onImportBackup={handleImportBackup}
        onClearAllData={handleClearAllBrowserData}
      />
      <ResetDataModal
        open={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        onConfirmReset={handleClearAllBrowserData}
      />
      <NextStudentModal
        open={nextStudentModalOpen}
        savedDictationsCount={savedDictations.length}
        savedReadAloudsCount={savedReadAlouds.length}
        onClose={() => setNextStudentModalOpen(false)}
        onConfirmNextStudent={handleConfirmNextStudent}
      />
      <ParentGateModal
        isOpen={parentGateOpen}
        onClose={() => setParentGateOpen(false)}
        onAdultUnlocked={handleAdultUnlocked}
        initialNotice={gateNotice}
      />
    </div>
  );
}
