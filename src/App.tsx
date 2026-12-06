import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Award, CheckCircle2, Flame, Home, Lock, RotateCcw, Star, X } from 'lucide-react';
import { ClassCodeGate } from './components/ClassCodeGate';
import { DictationCoach, type DictationDraftLaunch } from './components/DictationCoach';
import { EscapeRoomHub } from './components/EscapeRoomHub';
import { EscapeRoomMission } from './components/EscapeRoomMission';
import { LandingHome } from './components/LandingHome';
import { MyProgressModal } from './components/MyProgressModal';
import { PracticeGuideModal } from './components/PracticeGuideModal';
import { ReadAloudStudio } from './components/ReadAloudStudio';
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
import type { EvaluationResult, Level, PracticePhase, VoiceOption } from './types/readAloud';
import {
  apiFetch,
  clearAccessCode,
  getAccessCode,
  hasAccessCode,
  onUnauthorizedAccess,
} from './utils/accessCode';
import {
  LEVEL_STORAGE_KEY,
  clearAllBrowserData,
  getDefaultRoomProgress,
  getRoomProgress,
  loadEscapeRoomProgress,
  loadSavedVoiceId,
  saveEscapeRoomProgress,
  saveSelectedVoiceId,
} from './utils/escapeProgress';
import {
  appendAttemptHistory,
  deleteSavedDictation,
  getDefaultGamificationState,
  getEffectiveStreak,
  loadAttemptHistory,
  loadGamificationState,
  loadSavedDictations,
  recordDictationCompletion,
  recordDictationFixItBonus,
  recordDictationResultOnSaved,
  recordEscapeLockUnlock,
  recordReadAloudCompletion,
  saveAttemptHistory,
  saveGamificationState,
  saveSavedDictations,
  upsertSavedDictation,
  type AppendAttemptInput,
  type PracticeAttempt,
  type SavedDictation,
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
  const [practiceResetSignal, setPracticeResetSignal] = useState<number>(0);

  // Escape Rooms state
  const [activeEscapeRoomId, setActiveEscapeRoomId] = useState<string | null>(null);
  const [escapeProgress, setEscapeProgress] = useState<EscapeRoomProgressMap>(() =>
    loadEscapeRoomProgress(),
  );

  // Class Access Gate state (never trust unverified localStorage code without server check)
  const [isUnlocked, setIsUnlocked] = useState<boolean>(false);
  const [authChecking, setAuthChecking] = useState<boolean>(() => hasAccessCode());
  const [reauthOpen, setReauthOpen] = useState<boolean>(false);
  const [gateNotice, setGateNotice] = useState<string | null>(null);

  // Shared server, voices, and modal state
  const [serverStatus, setServerStatus] = useState<'warming' | 'ready' | 'error'>('warming');
  const [serverStatusNote, setServerStatusNote] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState<boolean>(false);
  const [myProgressOpen, setMyProgressOpen] = useState<boolean>(false);
  const [privacyModalOpen, setPrivacyModalOpen] = useState<boolean>(false);
  const [resetModalOpen, setResetModalOpen] = useState<boolean>(false);
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [savedDictations, setSavedDictations] = useState<SavedDictation[]>(() =>
    loadSavedDictations(),
  );
  const [attemptHistory, setAttemptHistory] = useState<PracticeAttempt[]>(() =>
    loadAttemptHistory(),
  );
  const [gamification, setGamification] = useState<StudentGamificationState>(() =>
    loadGamificationState(),
  );
  const [dictationDraft, setDictationDraft] = useState<DictationDraftLaunch | null>(null);
  const [voices, setVoices] = useState<VoiceOption[]>(DEFAULT_VOICE_OPTIONS);
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>(() =>
    loadSavedVoiceId(DEFAULT_VOICE_OPTIONS[0].id),
  );

  const gamificationRef = useRef<StudentGamificationState>(gamification);
  const escapeProgressRef = useRef<EscapeRoomProgressMap>(escapeProgress);

  useEffect(() => {
    gamificationRef.current = gamification;
  }, [gamification]);

  useEffect(() => {
    escapeProgressRef.current = escapeProgress;
  }, [escapeProgress]);

  const levelPassages = useMemo(
    () => PASSAGES.filter((p) => p.level === selectedLevel),
    [selectedLevel],
  );

  const activePassage = useMemo(
    () => PASSAGES.find((p) => p.id === selectedPassageId) ?? levelPassages[0],
    [selectedPassageId, levelPassages],
  );

  const activeEscapeRoom = useMemo(
    () => (activeEscapeRoomId ? ESCAPE_ROOMS.find((r) => r.id === activeEscapeRoomId) ?? null : null),
    [activeEscapeRoomId],
  );

  useEffect(() => {
    const unsubscribe = onUnauthorizedAccess((message) => {
      stopSpeaking();
      setGateNotice(message || 'Please enter the current class code');
      setIsUnlocked((currentlyUnlocked) => {
        if (currentlyUnlocked) {
          // Keep active studio mounted so unsaved recordings/turns are preserved while re-authenticating
          setReauthOpen(true);
          return true;
        }
        return false;
      });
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

  // Verify any saved localStorage access code against the backend before unlocking the studio
  useEffect(() => {
    if (isUnlocked) return;
    if (!hasAccessCode()) {
      setAuthChecking(false);
      return;
    }

    let active = true;
    const controller = new AbortController();
    setAuthChecking(true);

    const verifySavedCode = async () => {
      try {
        const saved = getAccessCode();
        if (!saved) {
          if (active) setAuthChecking(false);
          return;
        }
        const res = await fetch('/api/voices', {
          method: 'GET',
          cache: 'no-store',
          signal: controller.signal,
          headers: { 'x-access-code': saved },
        });
        if (!active) return;

        if (res.status === 401) {
          clearAccessCode();
          setGateNotice('Please enter the current class code.');
          setAuthChecking(false);
          return;
        }

        const contentType = res.headers.get('content-type') ?? '';
        if (res.status === 503) {
          let errMsg = 'Class access code is not configured on the server.';
          if (contentType.includes('application/json')) {
            const payload = (await res.json()) as { error?: string };
            if (payload.error) errMsg = payload.error;
          }
          setGateNotice(errMsg);
          setAuthChecking(false);
          return;
        }

        if (!res.ok || !contentType.includes('application/json')) {
          if (serverStatus !== 'warming') {
            setAuthChecking(false);
          }
          return;
        }

        const data = (await res.json()) as { ok?: boolean; voices?: VoiceOption[] };
        if (!active) return;
        if (data.ok && Array.isArray(data.voices) && data.voices.length > 0) {
          setVoices(data.voices);
          setSelectedVoiceId((prev) =>
            data.voices!.some((v) => v.id === prev) ? prev : data.voices![0].id,
          );
        }
        setGateNotice(null);
        setIsUnlocked(true);
        setAuthChecking(false);
      } catch {
        if (!active || controller.signal.aborted) return;
        if (serverStatus !== 'warming') {
          setAuthChecking(false);
        }
      }
    };

    void verifySavedCode();

    return () => {
      active = false;
      controller.abort();
    };
  }, [isUnlocked, serverStatus]);

  // Refresh voices whenever unlocked and server transitions to ready
  useEffect(() => {
    if (!isUnlocked || reauthOpen || serverStatus !== 'ready') return;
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
  }, [isUnlocked, reauthOpen, serverStatus]);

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
    }
    setAppView(view);
  };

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
    setActiveEscapeRoomId(null);
    setPracticeResetSignal((n) => n + 1);
  };

  const handlePassageChange = (passageId: string) => {
    setSelectedPassageId(passageId);
    setPracticeResetSignal((n) => n + 1);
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
      if (data.attemptHistory !== undefined) {
        setAttemptHistory(saveAttemptHistory(data.attemptHistory));
      }
      if (data.gamification !== undefined) {
        const savedGam = saveGamificationState(data.gamification);
        gamificationRef.current = savedGam;
        setGamification(savedGam);
      }
      setActiveEscapeRoomId(null);
      setPracticeResetSignal((n) => n + 1);
    },
    [voices],
  );

  const handleClearAllBrowserData = useCallback(() => {
    stopSpeaking();
    clearAllBrowserData();
    escapeProgressRef.current = {};
    setEscapeProgress({});
    setSavedDictations([]);
    setAttemptHistory([]);
    const resetGam = getDefaultGamificationState();
    gamificationRef.current = resetGam;
    setGamification(resetGam);
    setDictationDraft(null);
    setSelectedLevel('P3');
    setSelectedPassageId(PASSAGES.find((p) => p.level === 'P3')?.id ?? 'p3-1');
    setSelectedVoiceId(DEFAULT_VOICE_OPTIONS[0].id);
    setActiveEscapeRoomId(null);
    setPracticeResetSignal((n) => n + 1);
    setResetNotice('All stored progress and settings have been erased from this browser.');
  }, []);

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
      const outcome = recordReadAloudCompletion(gamificationRef.current);
      gamificationRef.current = outcome.state;
      setGamification(outcome.state);
    },
    [activePassage, handleRecordAttempt],
  );

  const progressBadgeCount = savedDictations.length + attemptHistory.length;
  const effectiveStreak = useMemo(() => getEffectiveStreak(gamification), [gamification]);

  const handleSwitchClassCode = useCallback(() => {
    stopSpeaking();
    clearAccessCode();
    setGateNotice(null);
    setReauthOpen(false);
    setAuthChecking(false);
    setIsUnlocked(false);
  }, []);

  const handleGateUnlocked = useCallback((loadedVoices?: VoiceOption[]) => {
    setGateNotice(null);
    setAuthChecking(false);
    setReauthOpen(false);
    if (loadedVoices && loadedVoices.length > 0) {
      setVoices(loadedVoices);
      setSelectedVoiceId((prev) =>
        loadedVoices.some((v) => v.id === prev) ? prev : loadedVoices[0].id,
      );
    }
    setIsUnlocked(true);
  }, []);

  if (!isUnlocked) {
    return (
      <ClassCodeGate
        initialNotice={gateNotice}
        checkingSavedCode={authChecking}
        serverStatus={serverStatus}
        serverStatusNote={serverStatusNote}
        onUnlocked={handleGateUnlocked}
      />
    );
  }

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

            {/* Right: Toggle between Practice & Escape Rooms + My Progress + Lock / Switch Class Code */}
            <div className="flex items-center gap-2 shrink-0">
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
                  onClick={() => handleSwitchView('escape-rooms')}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-600 ${
                    appView === 'escape-rooms'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Escape Rooms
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
                  Read Aloud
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
                onClick={handleSwitchClassCode}
                title="Lock / Switch Class Code"
                aria-label="Lock / Switch Class Code"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-600"
              >
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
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
            selectedLevel={selectedLevel}
            onSelectLevel={handleLevelChange}
            progressMap={escapeProgress}
            onStartPractice={() => handleSwitchView('practice')}
            onStartEscapeRooms={() => {
              setActiveEscapeRoomId(null);
              handleSwitchView('escape-rooms');
            }}
            onStartDictation={() => handleSwitchView('dictation')}
            onOpenGuide={() => setGuideOpen(true)}
            onOpenPrivacyBackup={() => setPrivacyModalOpen(true)}
            onRequestResetData={() => setResetModalOpen(true)}
          />
        ) : appView === 'dictation' ? (
          <DictationCoach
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
          />
        ) : appView === 'practice' ? (
          <>
            {/* Practice Passage Selector Toolbar */}
            <section
              id="passages"
              className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-5"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 text-balance">
                    English Read Aloud Exam Practice
                  </h1>
                  <p className="mt-1 text-sm text-slate-600">
                    {LEVEL_INFO[selectedLevel].fullName}
                    <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
                    <span>{LEVEL_INFO[selectedLevel].guidance}</span>
                  </p>
                </div>

                {practicePhase !== 'idle' && (
                  <button
                    type="button"
                    onClick={() => setPracticeResetSignal((n) => n + 1)}
                    className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Reset Practice
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-1 border-t border-slate-100">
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
            </section>

            <ReadAloudStudio
              passage={activePassage}
              serverStatus={serverStatus}
              onServerStatusChange={setServerStatus}
              voices={voices}
              selectedVoiceId={selectedVoiceId}
              onVoiceChange={handleVoiceChange}
              onPhaseChange={setPracticePhase}
              onEvaluationComplete={handleReadAloudEvaluationComplete}
              resetSignal={practiceResetSignal}
              streakDays={effectiveStreak}
            />
          </>
        ) : activeEscapeRoom ? (
          <EscapeRoomMission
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
          />
        ) : (
          <EscapeRoomHub
            selectedLevel={selectedLevel}
            progressMap={escapeProgress}
            onEnterRoom={handleEnterRoom}
            onOpenPrivacyBackup={() => setPrivacyModalOpen(true)}
            onRequestResetData={() => setResetModalOpen(true)}
            onStartPractice={() => handleSwitchView('practice')}
            onSelectLevel={handleLevelChange}
          />
        )}
      </main>

      {/* Slim Bottom Footer */}
      <footer className="border-t border-slate-200/80 bg-white/90 mt-8">
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-2 px-4 sm:px-6 py-3 text-xs text-slate-500">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3">
            <span>SpeakQuest HK · HK Primary (P1–P6) Weekly Dictation, Oral Exam &amp; Speaking Studio</span>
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
              onClick={handleSwitchClassCode}
              className="font-normal text-slate-500 hover:text-slate-800 hover:underline cursor-pointer"
            >
              Change Access Code
            </button>
          </div>

          {serverStatus !== 'ready' && (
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
        attemptHistory={attemptHistory}
        gamification={gamification}
        onPracticeSavedDictation={(item) => handleLaunchSavedFromProgress(item, false)}
        onEditSavedDictation={(item) => handleLaunchSavedFromProgress(item, true)}
        onDeleteSavedDictation={handleDeleteSavedDictation}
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
      {reauthOpen && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-slate-50/95 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Re-enter class access code"
        >
          <ClassCodeGate
            initialNotice={gateNotice}
            serverStatus={serverStatus}
            serverStatusNote={serverStatusNote}
            onUnlocked={handleGateUnlocked}
          />
        </div>
      )}
    </div>
  );
}
