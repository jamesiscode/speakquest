import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowLeftRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  EyeOff,
  Lightbulb,
  Loader2,
  MessageSquare,
  Mic,
  Pause,
  PenLine,
  Play,
  RotateCcw,
  Scale,
  Send,
  SkipForward,
  Sparkles,
  Square,
  Users,
  Volume2,
} from 'lucide-react';
import {
  DEBATE_LEVELS,
  getDebatesForLevel,
  isDebateLevel,
  type DebateDifficulty,
  type DebateLevel,
  type DebateSide,
  type DebateTopic,
} from '../data/debates';
import {
  getDialoguesForLevel,
  type DialogueSpeaker,
  type DialogueTurn,
  type PartnerDialogue,
} from '../data/dialogues';
import { countPunctuation, countWords } from '../data/passages';
import { getTongueTwistersForLevel, type TongueTwister } from '../data/tongueTwisters';
import type { EvaluationResult, Passage, PracticePhase, VoiceOption } from '../types/readAloud';
import { apiFetch } from '../utils/accessCode';
import { ZeroAiPeelHelper } from './ZeroAiPeelHelper';
import { registerAudioStopper, speakWithAiTts, stopSpeaking } from '../utils/speech';
import { LiveSoundBar } from './LiveSoundBar';
import { ModelReadingPlayer } from './ModelReadingPlayer';
import { ResultsView } from './ResultsView';
import { SpeechAnalysisMeter } from './SpeechAnalysisMeter';

const DEFAULT_PREP_SECONDS = 60;
const MAX_RECORD_SECONDS = 120;

type DebateQuickCheckCategory = 'spelling' | 'grammar' | 'punctuation' | 'ending';

interface DebateQuickCheckHighlight {
  id: string;
  original: string;
  suggestion: string;
  reason: string;
  category: DebateQuickCheckCategory;
}

interface DebateQuickCheckResult {
  encouragement: string;
  highlights: DebateQuickCheckHighlight[];
}

const DEBATE_QUICK_CHECK_META: Record<
  DebateQuickCheckCategory,
  { label: string; badgeClass: string }
> = {
  spelling: {
    label: 'Spelling',
    badgeClass: 'border-rose-200 bg-rose-50 text-rose-800',
  },
  ending: {
    label: 'Ending (-ed/-s)',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-900',
  },
  punctuation: {
    label: 'Punctuation Pause',
    badgeClass: 'border-sky-200 bg-sky-50 text-sky-900',
  },
  grammar: {
    label: 'Grammar Tip',
    badgeClass: 'border-indigo-200 bg-indigo-50 text-indigo-900',
  },
};

function ReadAloudStorybookSvg() {
  return (
    <svg
      viewBox="0 0 400 300"
      fill="none"
      aria-hidden="true"
      className="h-full w-full select-none"
    >
      <defs>
        <linearGradient id="raSkyBg" x1="0" y1="0" x2="400" y2="300" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F0F9FF" />
          <stop offset="55%" stopColor="#E0F2FE" />
          <stop offset="100%" stopColor="#FEF3C7" stopOpacity="0.65" />
        </linearGradient>
        <linearGradient id="raSunGlow" x1="322" y1="24" x2="322" y2="96" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE68A" />
          <stop offset="100%" stopColor="#FDBA74" stopOpacity="0.55" />
        </linearGradient>
        <linearGradient id="raMicBody" x1="176" y1="68" x2="224" y2="152" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0EA5E9" />
          <stop offset="100%" stopColor="#0284C7" />
        </linearGradient>
        <linearGradient id="raBookCover" x1="68" y1="186" x2="332" y2="256" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0D9488" />
          <stop offset="100%" stopColor="#0F766E" />
        </linearGradient>
      </defs>

      {/* Soft storybook sky backdrop */}
      <rect width="400" height="300" fill="url(#raSkyBg)" />

      {/* Warm sun & dotted halo */}
      <circle cx="322" cy="58" r="28" fill="url(#raSunGlow)" />
      <circle
        cx="322"
        cy="58"
        r="40"
        stroke="#F59E0B"
        strokeWidth="1.75"
        strokeDasharray="4 6"
        opacity="0.45"
      />

      {/* Soft storybook clouds */}
      <path
        d="M52 72 C52 65 58 60 65 60 C68 54 76 51 83 54 C89 52 96 57 97 64 C103 65 107 70 107 76 H52 Z"
        fill="#FFFFFF"
        opacity="0.88"
      />
      <path
        d="M286 112 C286 107 291 103 296 103 C299 98 305 96 310 99 C315 97 320 101 321 106 C325 107 328 110 328 115 H286 Z"
        fill="#FFFFFF"
        opacity="0.78"
      />

      {/* Soft studio spotlight halo behind microphone */}
      <circle cx="200" cy="126" r="76" fill="#FFFFFF" opacity="0.6" />

      {/* Warm soundwave arcs (amber & coral-warm + sky) */}
      <path
        d="M142 86 C125 106 125 138 142 158"
        stroke="#F59E0B"
        strokeWidth="5"
        strokeLinecap="round"
        opacity="0.85"
      />
      <path
        d="M122 70 C98 100 98 144 122 174"
        stroke="#FBBF24"
        strokeWidth="4"
        strokeLinecap="round"
        opacity="0.65"
      />
      <path
        d="M258 86 C275 106 275 138 258 158"
        stroke="#F59E0B"
        strokeWidth="5"
        strokeLinecap="round"
        opacity="0.85"
      />
      <path
        d="M278 70 C302 100 302 144 278 174"
        stroke="#FBBF24"
        strokeWidth="4"
        strokeLinecap="round"
        opacity="0.65"
      />

      {/* Friendly studio microphone */}
      <rect x="174" y="64" width="52" height="84" rx="26" fill="url(#raMicBody)" />
      <rect x="184" y="74" width="32" height="44" rx="16" fill="#7DD3FC" opacity="0.45" />
      <path
        d="M184 90 H216 M184 101 H216 M184 112 H216"
        stroke="#E0F2FE"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      {/* Friendly microphone eyes & smile */}
      <circle cx="192" cy="127" r="2.8" fill="#FFFFFF" />
      <circle cx="208" cy="127" r="2.8" fill="#FFFFFF" />
      <path
        d="M194 134 C197 137 203 137 206 134"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeLinecap="round"
      />

      {/* Microphone cradle & stand */}
      <path
        d="M158 118 C158 144 176 162 200 162 C224 162 242 144 242 118"
        stroke="#0369A1"
        strokeWidth="5.5"
        strokeLinecap="round"
      />
      <path d="M200 162 V186" stroke="#0369A1" strokeWidth="5.5" strokeLinecap="round" />
      <ellipse cx="200" cy="188" rx="24" ry="5.5" fill="#0369A1" opacity="0.22" />

      {/* Open reading book */}
      <g>
        {/* Outer cover */}
        <path
          d="M70 192 C70 186 75 182 81 182 H190 L200 190 L210 182 H319 C325 182 330 186 330 192 V252 C330 258 325 262 319 262 H212 L200 268 L188 262 H81 C75 262 70 258 70 252 Z"
          fill="url(#raBookCover)"
        />
        {/* Left white page */}
        <path
          d="M82 184 C118 176 164 178 198 192 V252 C164 240 118 240 82 248 Z"
          fill="#FFFFFF"
          stroke="#CBD5E1"
          strokeWidth="2"
        />
        {/* Right white page */}
        <path
          d="M318 184 C282 176 236 178 202 192 V252 C236 240 282 240 318 248 Z"
          fill="#FFFFFF"
          stroke="#CBD5E1"
          strokeWidth="2"
        />
        {/* Center spine fold */}
        <path d="M200 191 V255" stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" />

        {/* Left page text lines */}
        <path d="M98 199 C125 194 156 195 182 203" stroke="#0EA5E9" strokeWidth="4" strokeLinecap="round" opacity="0.85" />
        <path d="M98 212 C125 207 156 208 182 216" stroke="#BAE6FD" strokeWidth="4" strokeLinecap="round" />
        <path d="M98 225 C125 220 154 221 176 228" stroke="#BAE6FD" strokeWidth="4" strokeLinecap="round" />
        <path d="M98 238 C122 234 148 234 168 240" stroke="#FDE68A" strokeWidth="4" strokeLinecap="round" />

        {/* Right page text lines */}
        <path d="M218 203 C244 195 275 194 302 199" stroke="#10B981" strokeWidth="4" strokeLinecap="round" opacity="0.8" />
        <path d="M218 216 C244 208 275 207 302 212" stroke="#A7F3D0" strokeWidth="4" strokeLinecap="round" />
        <path d="M222 228 C246 221 275 220 302 225" stroke="#A7F3D0" strokeWidth="4" strokeLinecap="round" />
        <path d="M228 240 C250 234 276 234 298 238" stroke="#FDE68A" strokeWidth="4" strokeLinecap="round" />

        {/* Cheerful coral bookmark ribbon */}
        <path d="M238 244 V276 L246 269 L254 276 V243 Z" fill="#F43F5E" />
      </g>

      {/* Playful floating musical / story sparkles */}
      <circle cx="96" cy="128" r="5" fill="#10B981" opacity="0.8" />
      <circle cx="308" cy="144" r="5.5" fill="#6366F1" opacity="0.7" />
      <path
        d="M148 52 L151 59 L158 62 L151 65 L148 72 L145 65 L138 62 L145 59 Z"
        fill="#F59E0B"
        opacity="0.85"
      />
      <path
        d="M256 46 L258 51 L263 53 L258 55 L256 60 L254 55 L249 53 L254 51 Z"
        fill="#0EA5E9"
        opacity="0.8"
      />
    </svg>
  );
}

const PREP_OPTIONS = [
  { label: 'No Prep (0s)', seconds: 0 },
  { label: '30s', seconds: 30 },
  { label: '1 min', seconds: 60 },
  { label: '1.5 min', seconds: 90 },
  { label: '2 min', seconds: 120 },
] as const;

function playSoftChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const startTime = ctx.currentTime + idx * 0.13;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startTime);

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.exponentialRampToValueAtTime(0.11, startTime + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.55);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(startTime);
      osc.stop(startTime + 0.6);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1500);
  } catch {
    // Ignore audio context errors on restricted browsers
  }
}

function formatSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('Could not read recorded audio.'));
        return;
      }
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

export function normalizeClientAudioMimeType(rawMime: string): string {
  const base = rawMime.split(';')[0].trim().toLowerCase();
  if (base === 'audio/wave' || base === 'audio/x-wav') return 'audio/wav';
  if (base === 'audio/mp3') return 'audio/mpeg';
  if (base === 'audio/x-m4a' || base === 'audio/m4a') return 'audio/mp4';
  if (
    base === 'audio/mp4' ||
    base === 'audio/wav' ||
    base === 'audio/ogg' ||
    base === 'audio/mpeg' ||
    base === 'audio/aac' ||
    base === 'audio/flac' ||
    base === 'audio/webm'
  ) {
    return base;
  }
  return 'audio/webm';
}

export type SpeakingStudioTab = 'passages' | 'dialogues' | 'debate';

interface ReadAloudStudioProps {
  passage: Passage;
  serverStatus: 'warming' | 'ready' | 'error';
  onServerStatusChange: (status: 'warming' | 'ready' | 'error') => void;
  voices: VoiceOption[];
  selectedVoiceId: string;
  onVoiceChange: (voiceId: string) => void;
  onPhaseChange?: (phase: PracticePhase) => void;
  onEvaluationComplete?: (result: EvaluationResult) => void;
  collapseResultsByDefault?: boolean;
  renderResultsTopBanner?: (
    result: EvaluationResult,
    retry: () => void,
    assessmentControls: {
      showFullAssessment: boolean;
      toggleFullAssessment: () => void;
    },
  ) => ReactNode;
  asideTopContent?: ReactNode;
  passagesSelectorContent?: ReactNode;
  studioTab?: SpeakingStudioTab;
  onStudioTabChange?: (tab: SpeakingStudioTab) => void;
  showHarbourIllustration?: boolean;
  resetSignal?: number;
  streakDays?: number;
  zeroAiMode?: boolean;
}

export function ReadAloudStudio({
  passage,
  serverStatus,
  onServerStatusChange,
  voices,
  selectedVoiceId,
  onVoiceChange,
  onPhaseChange,
  onEvaluationComplete,
  collapseResultsByDefault = false,
  renderResultsTopBanner,
  asideTopContent,
  passagesSelectorContent,
  studioTab: controlledStudioTab,
  onStudioTabChange,
  showHarbourIllustration = true,
  resetSignal = 0,
  streakDays = 1,
  zeroAiMode = false,
}: ReadAloudStudioProps) {
  const [phase, setPhase] = useState<PracticePhase>('idle');
  const audioControlsLocked = phase === 'recording' || phase === 'grading';
  const [showFullAssessment, setShowFullAssessment] = useState<boolean>(false);
  const [prepDuration, setPrepDuration] = useState<number>(DEFAULT_PREP_SECONDS);
  const [prepTotalSeconds, setPrepTotalSeconds] = useState<number>(DEFAULT_PREP_SECONDS);
  const [prepRemaining, setPrepRemaining] = useState<number>(DEFAULT_PREP_SECONDS);
  const [prepPaused, setPrepPaused] = useState<boolean>(false);

  const [recordElapsed, setRecordElapsed] = useState<number>(0);
  const [mediaStream, setMediaStream] = useState<MediaStream | null>(null);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedMimeType, setRecordedMimeType] = useState<string>('audio/webm');
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);

  const [evaluation, setEvaluation] = useState<EvaluationResult | null>(null);
  const [gradingStep, setGradingStep] = useState<string | null>(null);
  const [gradingDone, setGradingDone] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string | null>(null);

  const [internalStudioTab, setInternalStudioTab] = useState<SpeakingStudioTab>('passages');
  const studioTab = controlledStudioTab ?? internalStudioTab;
  const setStudioTab = useCallback(
    (nextTab: SpeakingStudioTab) => {
      if (controlledStudioTab === undefined) {
        setInternalStudioTab(nextTab);
      }
      onStudioTabChange?.(nextTab);
    },
    [controlledStudioTab, onStudioTabChange],
  );
  const [twistersOpen, setTwistersOpen] = useState<boolean>(() => !collapseResultsByDefault);
  const [activeTwister, setActiveTwister] = useState<TongueTwister | null>(null);
  const [loadingTwisterKey, setLoadingTwisterKey] = useState<string | null>(null);
  const [playingTwisterKey, setPlayingTwisterKey] = useState<string | null>(null);

  const [selectedDialogueId, setSelectedDialogueId] = useState<string>(
    () => getDialoguesForLevel(passage.level)[0]?.id ?? 'dlg-p3-1',
  );
  const [dialogueUserRole, setDialogueUserRole] = useState<DialogueSpeaker>('B');
  const [dialogueLoadingTurnId, setDialogueLoadingTurnId] = useState<string | null>(null);
  const [dialoguePlayingTurnId, setDialoguePlayingTurnId] = useState<string | null>(null);
  const [isPlayingFullConversation, setIsPlayingFullConversation] = useState<boolean>(false);

  const initialDebateLevel: DebateLevel = isDebateLevel(passage.level) ? passage.level : 'P4';
  const [debateLevel, setDebateLevel] = useState<DebateLevel>(initialDebateLevel);
  const [selectedDebateId, setSelectedDebateId] = useState<string>(
    () => getDebatesForLevel(initialDebateLevel)[0]?.id ?? 'deb-p4-1',
  );
  const [debateSide, setDebateSide] = useState<DebateSide>('for');
  const [debateDifficulty, setDebateDifficulty] = useState<DebateDifficulty>('easy');
  const [mediumDraft, setMediumDraft] = useState<string>(
    () => getDebatesForLevel(initialDebateLevel)[0]?.forSide.medium.frames.join('\n') ?? '',
  );
  const [hardNotes, setHardNotes] = useState<string>('');
  const [hardScoreMode, setHardScoreMode] = useState<'notes' | 'sample'>('sample');
  const [showMediumExample, setShowMediumExample] = useState<boolean>(false);
  const [showHardSample, setShowHardSample] = useState<boolean>(false);
  const [debateTtsLoadingKey, setDebateTtsLoadingKey] = useState<string | null>(null);
  const [debateTtsPlayingKey, setDebateTtsPlayingKey] = useState<string | null>(null);
  const [debateCheckLoading, setDebateCheckLoading] = useState<boolean>(false);
  const [debateCheckError, setDebateCheckError] = useState<string | null>(null);
  const [debateCheckResult, setDebateCheckResult] = useState<DebateQuickCheckResult | null>(null);
  const [appliedDebateHighlightIds, setAppliedDebateHighlightIds] = useState<string[]>([]);
  const [ignoredDebateHighlightIds, setIgnoredDebateHighlightIds] = useState<string[]>([]);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const recordedAudioUrlRef = useRef<string | null>(null);
  const recordingEpochRef = useRef<number>(0);
  const gradingControllerRef = useRef<AbortController | null>(null);
  const debateCheckControllerRef = useRef<AbortController | null>(null);
  const mountedRef = useRef<boolean>(true);
  const twisterPlaybackIdRef = useRef<number>(0);
  const dialoguePlayRunIdRef = useRef<number>(0);
  const debatePlaybackIdRef = useRef<number>(0);
  const pendingDialogueTurnResolveRef = useRef<(() => void) | null>(null);
  const suppressNextStopResetRef = useRef<boolean>(false);
  const autoSubmitOnStopRef = useRef<boolean>(false);
  const mediumTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const mediumCursorPlacedRef = useRef<boolean>(false);
  const debateReviewAudioRef = useRef<HTMLAudioElement | null>(null);
  const prevPassageLevelRef = useRef(passage.level);
  const prevPassageIdRef = useRef(passage.id);
  const prevResetSignalRef = useRef(resetSignal);

  const levelTwisters = useMemo(() => getTongueTwistersForLevel(passage.level), [passage.level]);
  const levelDialogues = useMemo(() => getDialoguesForLevel(passage.level), [passage.level]);
  const activeDialogue: PartnerDialogue | null = useMemo(
    () => levelDialogues.find((d) => d.id === selectedDialogueId) ?? levelDialogues[0] ?? null,
    [levelDialogues, selectedDialogueId],
  );
  const dialogueUserTurns = useMemo(
    () => (activeDialogue ? activeDialogue.turns.filter((t) => t.speaker === dialogueUserRole) : []),
    [activeDialogue, dialogueUserRole],
  );
  const dialogueUserExpectedText = useMemo(
    () => dialogueUserTurns.map((t) => t.text).join(' '),
    [dialogueUserTurns],
  );
  const dialogueUserRoleLabel = activeDialogue
    ? dialogueUserRole === 'A'
      ? activeDialogue.roleA
      : activeDialogue.roleB
    : 'You';
  const dialoguePartnerRoleLabel = activeDialogue
    ? dialogueUserRole === 'A'
      ? activeDialogue.roleB
      : activeDialogue.roleA
    : 'Partner';

  const levelDebates = useMemo(() => getDebatesForLevel(debateLevel), [debateLevel]);
  const activeDebate: DebateTopic | null = useMemo(
    () => levelDebates.find((d) => d.id === selectedDebateId) ?? levelDebates[0] ?? null,
    [levelDebates, selectedDebateId],
  );
  const activeDebateSide = useMemo(
    () =>
      activeDebate
        ? debateSide === 'for'
          ? activeDebate.forSide
          : activeDebate.againstSide
        : null,
    [activeDebate, debateSide],
  );

  const effectivePassage: Passage = useMemo(() => {
    if (studioTab === 'debate' && activeDebate && activeDebateSide) {
      const difficultyLabel =
        debateDifficulty === 'easy'
          ? 'Easy Model'
          : debateDifficulty === 'medium'
            ? 'Guided Draft'
            : 'Bullet Cues';
      const targetDebateText =
        debateDifficulty === 'easy'
          ? activeDebateSide.easy.modelSpeech
          : debateDifficulty === 'medium'
            ? (mediumDraft.trim() || activeDebateSide.medium.exampleSpeech).slice(0, 1500)
            : (hardScoreMode === 'notes' && hardNotes.trim()
                ? hardNotes.trim()
                : activeDebateSide.hard.exampleSpeech
              ).slice(0, 1500);
      return {
        id: `${activeDebate.id}-${debateSide}-${debateDifficulty}`,
        level: activeDebate.level,
        number: activeDebate.number,
        title: `Debate (${debateSide === 'for' ? 'For' : 'Against'} · ${difficultyLabel}): ${activeDebate.motion}`,
        topic: `KS2 Debate · ${activeDebate.category}`,
        text: targetDebateText,
        focusSkill: activeDebateSide.focusSkill,
      };
    }
    if (studioTab === 'dialogues' && activeDialogue) {
      return {
        id: `${activeDialogue.id}-${dialogueUserRole}`,
        level: activeDialogue.level,
        number: activeDialogue.number,
        title: `${activeDialogue.title} (${dialogueUserRoleLabel})`,
        topic: `Partner Dialogue · ${activeDialogue.setting}`,
        text: dialogueUserExpectedText,
        focusSkill: activeDialogue.focusSkill,
      };
    }
    if (!activeTwister) return passage;
    return {
      id: activeTwister.id,
      level: activeTwister.level,
      number: 0,
      title: `Warm-Up: ${activeTwister.title}`,
      topic: activeTwister.focusTag,
      text: activeTwister.text,
      focusSkill: activeTwister.tip,
    };
  }, [
    activeDebate,
    activeDebateSide,
    activeDialogue,
    activeTwister,
    debateDifficulty,
    debateSide,
    dialogueUserExpectedText,
    dialogueUserRole,
    dialogueUserRoleLabel,
    hardNotes,
    hardScoreMode,
    mediumDraft,
    passage,
    studioTab,
  ]);

  const effectivePassageRef = useRef<Passage>(effectivePassage);
  effectivePassageRef.current = effectivePassage;
  const shouldReportCompletionRef = useRef<boolean>(studioTab === 'passages' && !activeTwister);
  shouldReportCompletionRef.current = studioTab === 'passages' && !activeTwister;

  const wordCount = useMemo(() => countWords(effectivePassage.text), [effectivePassage.text]);
  const punctCounts = useMemo(() => countPunctuation(effectivePassage.text), [effectivePassage.text]);

  useEffect(() => {
    onPhaseChange?.(phase);
  }, [phase, onPhaseChange]);

  const stopMediaTracks = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setMediaStream(null);
  }, []);

  const stopActiveRecorderSafely = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    mediaRecorderRef.current = null;
    if (recorder) {
      recorder.ondataavailable = null;
      recorder.onstop = null;
      if (recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          // ignore
        }
      }
    }
  }, []);

  const clearRecordingUrl = useCallback(() => {
    if (recordedAudioUrlRef.current) {
      URL.revokeObjectURL(recordedAudioUrlRef.current);
      recordedAudioUrlRef.current = null;
    }
    setRecordedAudioUrl(null);
  }, []);

  const resetSession = useCallback(
    (nextPhase: PracticePhase = 'idle', customPrepSeconds?: number) => {
      autoSubmitOnStopRef.current = false;
      stopSpeaking();
      recordingEpochRef.current += 1;
      if (gradingControllerRef.current) {
        gradingControllerRef.current.abort();
        gradingControllerRef.current = null;
      }
      stopActiveRecorderSafely();
      audioChunksRef.current = [];
      stopMediaTracks();
      clearRecordingUrl();
      setRecordedBlob(null);
      setRecordedMimeType('audio/webm');
      setEvaluation(null);
      setShowFullAssessment(false);
      setGradingStep(null);
      setGradingDone(false);
      setErrorMessage(null);
      setErrorDetails(null);
      const targetPrep = customPrepSeconds ?? prepDuration;
      const resolvedPhase = nextPhase === 'preparing' && targetPrep <= 0 ? 'ready' : nextPhase;
      setPrepTotalSeconds(targetPrep);
      setPrepRemaining(resolvedPhase === 'ready' ? 0 : targetPrep);
      setPrepPaused(false);
      setRecordElapsed(0);
      setPhase(resolvedPhase);
    },
    [clearRecordingUrl, prepDuration, stopActiveRecorderSafely, stopMediaTracks],
  );

  // Reset cleanly when passage, level, or external reset signal changes
  useEffect(() => {
    const levelChanged = passage.level !== prevPassageLevelRef.current;
    const passageChanged = passage.id !== prevPassageIdRef.current;
    const resetChanged = resetSignal !== prevResetSignalRef.current;

    prevPassageLevelRef.current = passage.level;
    prevPassageIdRef.current = passage.id;
    prevResetSignalRef.current = resetSignal;

    if (levelChanged) {
      const firstDlg = getDialoguesForLevel(passage.level)[0];
      if (firstDlg) {
        setSelectedDialogueId(firstDlg.id);
      }
      if (isDebateLevel(passage.level)) {
        const firstDeb = getDebatesForLevel(passage.level)[0];
        setDebateLevel(passage.level);
        if (firstDeb) {
          setSelectedDebateId(firstDeb.id);
          const nextSide = debateSide === 'for' ? firstDeb.forSide : firstDeb.againstSide;
          setMediumDraft(nextSide.medium.frames.join('\n'));
        }
        setHardNotes('');
        setShowHardSample(false);
        setShowMediumExample(false);
        mediumCursorPlacedRef.current = false;
      }
      setActiveTwister(null);
      resetSession('idle');
    } else if (passageChanged) {
      setStudioTab('passages');
      setActiveTwister(null);
      resetSession('idle');
    } else if (resetChanged) {
      setActiveTwister(null);
      resetSession('idle');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passage.id, passage.level, resetSignal]);

  useEffect(() => {
    const unregister = registerAudioStopper(() => {
      if (suppressNextStopResetRef.current) {
        suppressNextStopResetRef.current = false;
        return;
      }
      twisterPlaybackIdRef.current += 1;
      dialoguePlayRunIdRef.current += 1;
      debatePlaybackIdRef.current += 1;
      setLoadingTwisterKey(null);
      setPlayingTwisterKey(null);
      setDialogueLoadingTurnId(null);
      setDialoguePlayingTurnId(null);
      setIsPlayingFullConversation(false);
      setDebateTtsLoadingKey(null);
      setDebateTtsPlayingKey(null);
      if (pendingDialogueTurnResolveRef.current) {
        const resolve = pendingDialogueTurnResolveRef.current;
        pendingDialogueTurnResolveRef.current = null;
        resolve();
      }
    });
    return unregister;
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      recordingEpochRef.current += 1;
      if (gradingControllerRef.current) {
        gradingControllerRef.current.abort();
        gradingControllerRef.current = null;
      }
      if (debateCheckControllerRef.current) {
        debateCheckControllerRef.current.abort();
        debateCheckControllerRef.current = null;
      }
      stopSpeaking();
      const recorder = mediaRecorderRef.current;
      mediaRecorderRef.current = null;
      if (recorder) {
        recorder.ondataavailable = null;
        recorder.onstop = null;
        if (recorder.state !== 'inactive') {
          try {
            recorder.stop();
          } catch {
            // ignore
          }
        }
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      if (recordedAudioUrlRef.current) {
        URL.revokeObjectURL(recordedAudioUrlRef.current);
        recordedAudioUrlRef.current = null;
      }
    };
  }, []);

  // Selectable Silent Preparation Timer -> plays soft chime and enters Ready confirmation
  useEffect(() => {
    if (phase !== 'preparing' || prepPaused) return;

    if (prepRemaining <= 0) {
      playSoftChime();
      setPhase('ready');
      return;
    }

    const timer = window.setTimeout(() => {
      setPrepRemaining((prev) => Math.max(0, prev - 1));
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [phase, prepPaused, prepRemaining]);

  const stopRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    }
  }, []);

  useEffect(() => {
    if (phase !== 'recording') return;

    const timer = window.setInterval(() => {
      setRecordElapsed((prev) => {
        const next = prev + 1;
        if (next >= MAX_RECORD_SECONDS) {
          window.clearInterval(timer);
          stopRecording();
          return MAX_RECORD_SECONDS;
        }
        return next;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [phase, stopRecording]);

  const handleStartPrep = () => {
    if (prepDuration <= 0) {
      resetSession('ready', 0);
      return;
    }
    resetSession('preparing', prepDuration);
  };

  const handleExtraPrep = () => {
    stopSpeaking();
    setErrorMessage(null);
    setErrorDetails(null);
    setPrepTotalSeconds(15);
    setPrepRemaining(15);
    setPrepPaused(false);
    setPhase('preparing');
  };

  const handlePlayTwister = useCallback(
    (twister: TongueTwister, pace: 'slow' | 'normal') => {
      if (!twister.text.trim()) return;
      const key = `${twister.id}:${pace}`;
      if (playingTwisterKey === key || loadingTwisterKey === key) {
        stopSpeaking();
        setLoadingTwisterKey(null);
        setPlayingTwisterKey(null);
        return;
      }

      stopSpeaking();
      const playbackId = ++twisterPlaybackIdRef.current;
      const voice = voices.find((v) => v.id === selectedVoiceId) ?? voices[0];

      setLoadingTwisterKey(null);
      setPlayingTwisterKey(null);
      suppressNextStopResetRef.current = true;

      void speakWithAiTts(twister.text, {
        voiceId: voice?.id ?? selectedVoiceId,
        voiceKind: voice?.voiceKind ?? 'prebuilt',
        pace,
        onLoading: () => {
          if (mountedRef.current && playbackId === twisterPlaybackIdRef.current) {
            setLoadingTwisterKey(key);
          }
        },
        onStart: () => {
          if (mountedRef.current && playbackId === twisterPlaybackIdRef.current) {
            setLoadingTwisterKey(null);
            setPlayingTwisterKey(key);
          }
        },
        onEnd: () => {
          if (mountedRef.current && playbackId === twisterPlaybackIdRef.current) {
            setLoadingTwisterKey(null);
            setPlayingTwisterKey(null);
          }
        },
        onError: () => {
          if (mountedRef.current && playbackId === twisterPlaybackIdRef.current) {
            setLoadingTwisterKey(null);
            setPlayingTwisterKey(null);
          }
        },
      });
      suppressNextStopResetRef.current = false;
    },
    [loadingTwisterKey, playingTwisterKey, selectedVoiceId, voices],
  );

  const handlePracticeTwister = useCallback(
    (twister: TongueTwister) => {
      setActiveTwister(twister);
      resetSession('ready', 0);
    },
    [resetSession],
  );

  const handleExitTwister = useCallback(() => {
    setActiveTwister(null);
    resetSession('idle');
  }, [resetSession]);

  const getVoiceForSpeaker = useCallback(
    (speaker: DialogueSpeaker): VoiceOption => {
      const primary = voices.find((v) => v.id === selectedVoiceId) ?? voices[0];
      if (speaker === dialogueUserRole || voices.length <= 1) {
        return primary;
      }
      const contrasting =
        voices.find((v) => v.id !== primary.id && v.gender !== primary.gender) ??
        voices.find((v) => v.id !== primary.id) ??
        primary;
      return contrasting;
    },
    [dialogueUserRole, selectedVoiceId, voices],
  );

  const handleHearPartnerTurn = useCallback(
    (turn: DialogueTurn) => {
      if (!turn.text.trim()) return;
      if (
        !isPlayingFullConversation &&
        (dialoguePlayingTurnId === turn.id || dialogueLoadingTurnId === turn.id)
      ) {
        stopSpeaking();
        return;
      }

      stopSpeaking();
      const runId = ++dialoguePlayRunIdRef.current;
      const voice = getVoiceForSpeaker(turn.speaker);

      setIsPlayingFullConversation(false);
      setDialogueLoadingTurnId(null);
      setDialoguePlayingTurnId(null);
      suppressNextStopResetRef.current = true;

      void speakWithAiTts(turn.text, {
        voiceId: voice?.id ?? selectedVoiceId,
        voiceKind: voice?.voiceKind ?? 'prebuilt',
        pace: 'normal',
        onLoading: () => {
          if (mountedRef.current && runId === dialoguePlayRunIdRef.current) {
            setDialogueLoadingTurnId(turn.id);
          }
        },
        onStart: () => {
          if (mountedRef.current && runId === dialoguePlayRunIdRef.current) {
            setDialogueLoadingTurnId(null);
            setDialoguePlayingTurnId(turn.id);
          }
        },
        onEnd: () => {
          if (mountedRef.current && runId === dialoguePlayRunIdRef.current) {
            setDialogueLoadingTurnId(null);
            setDialoguePlayingTurnId(null);
          }
        },
        onError: () => {
          if (mountedRef.current && runId === dialoguePlayRunIdRef.current) {
            setDialogueLoadingTurnId(null);
            setDialoguePlayingTurnId(null);
          }
        },
      });
      suppressNextStopResetRef.current = false;
    },
    [
      dialogueLoadingTurnId,
      dialoguePlayingTurnId,
      getVoiceForSpeaker,
      isPlayingFullConversation,
      selectedVoiceId,
    ],
  );

  const handlePlayFullConversation = useCallback(async () => {
    if (isPlayingFullConversation) {
      stopSpeaking();
      return;
    }
    if (!activeDialogue || activeDialogue.turns.length === 0) return;

    stopSpeaking();
    const runId = ++dialoguePlayRunIdRef.current;
    setIsPlayingFullConversation(true);
    setDialogueLoadingTurnId(null);
    setDialoguePlayingTurnId(null);

    try {
      for (const turn of activeDialogue.turns) {
        if (!mountedRef.current || runId !== dialoguePlayRunIdRef.current) break;
        if (!turn.text.trim()) continue;

        const voice = getVoiceForSpeaker(turn.speaker);
        await new Promise<void>((resolve) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            if (pendingDialogueTurnResolveRef.current === finish) {
              pendingDialogueTurnResolveRef.current = null;
            }
            resolve();
          };
          pendingDialogueTurnResolveRef.current = finish;
          suppressNextStopResetRef.current = true;

          void speakWithAiTts(turn.text, {
            voiceId: voice?.id ?? selectedVoiceId,
            voiceKind: voice?.voiceKind ?? 'prebuilt',
            pace: 'normal',
            onLoading: () => {
              if (mountedRef.current && runId === dialoguePlayRunIdRef.current) {
                setDialogueLoadingTurnId(turn.id);
              }
            },
            onStart: () => {
              if (mountedRef.current && runId === dialoguePlayRunIdRef.current) {
                setDialogueLoadingTurnId(null);
                setDialoguePlayingTurnId(turn.id);
              }
            },
            onEnd: () => {
              if (mountedRef.current && runId === dialoguePlayRunIdRef.current) {
                setDialogueLoadingTurnId(null);
                setDialoguePlayingTurnId(null);
              }
              finish();
            },
            onError: () => {
              if (mountedRef.current && runId === dialoguePlayRunIdRef.current) {
                setDialogueLoadingTurnId(null);
                setDialoguePlayingTurnId(null);
              }
              finish();
            },
          });
          suppressNextStopResetRef.current = false;
        });
      }
    } finally {
      if (mountedRef.current && runId === dialoguePlayRunIdRef.current) {
        setIsPlayingFullConversation(false);
        setDialogueLoadingTurnId(null);
        setDialoguePlayingTurnId(null);
      }
    }
  }, [activeDialogue, getVoiceForSpeaker, isPlayingFullConversation, selectedVoiceId]);

  const resetDebateQuickCheck = useCallback(() => {
    if (debateCheckControllerRef.current) {
      debateCheckControllerRef.current.abort();
      debateCheckControllerRef.current = null;
    }
    setDebateCheckLoading(false);
    setDebateCheckError(null);
    setDebateCheckResult(null);
    setAppliedDebateHighlightIds([]);
    setIgnoredDebateHighlightIds([]);
  }, []);

  const handleSwitchStudioTab = useCallback(
    (nextTab: SpeakingStudioTab) => {
      if (nextTab === studioTab) return;
      stopSpeaking();
      setActiveTwister(null);
      resetDebateQuickCheck();
      setStudioTab(nextTab);
      resetSession('idle');
    },
    [resetDebateQuickCheck, resetSession, setStudioTab, studioTab],
  );

  const handleSelectDialogue = useCallback(
    (dialogueId: string) => {
      if (dialogueId === selectedDialogueId && phase === 'idle') return;
      stopSpeaking();
      setSelectedDialogueId(dialogueId);
      resetSession('idle');
    },
    [phase, resetSession, selectedDialogueId],
  );

  const handleSwapDialogueRoles = useCallback(() => {
    stopSpeaking();
    setDialogueUserRole((prev) => (prev === 'A' ? 'B' : 'A'));
    resetSession('idle');
  }, [resetSession]);

  const syncDraftForTopicAndSide = useCallback(
    (topic: DebateTopic | undefined, side: DebateSide) => {
      if (!topic) return;
      const sideContent = side === 'for' ? topic.forSide : topic.againstSide;
      setMediumDraft(sideContent.medium.frames.join('\n'));
      setHardNotes('');
      setHardScoreMode('sample');
      setShowMediumExample(false);
      setShowHardSample(false);
      mediumCursorPlacedRef.current = false;
      resetDebateQuickCheck();
    },
    [resetDebateQuickCheck],
  );

  const handleSelectDebateLevel = useCallback(
    (nextLevel: DebateLevel) => {
      if (nextLevel === debateLevel && phase === 'idle') return;
      stopSpeaking();
      const topics = getDebatesForLevel(nextLevel);
      const firstTopic = topics[0];
      setDebateLevel(nextLevel);
      if (firstTopic) {
        setSelectedDebateId(firstTopic.id);
        syncDraftForTopicAndSide(firstTopic, debateSide);
      }
      resetSession('idle');
    },
    [debateLevel, debateSide, phase, resetSession, syncDraftForTopicAndSide],
  );

  const handleSelectDebateTopic = useCallback(
    (topic: DebateTopic) => {
      if (topic.id === selectedDebateId && phase === 'idle') return;
      stopSpeaking();
      setSelectedDebateId(topic.id);
      syncDraftForTopicAndSide(topic, debateSide);
      resetSession('idle');
    },
    [debateSide, phase, resetSession, selectedDebateId, syncDraftForTopicAndSide],
  );

  const handleSelectDebateSide = useCallback(
    (nextSide: DebateSide) => {
      if (nextSide === debateSide && phase === 'idle') return;
      stopSpeaking();
      setDebateSide(nextSide);
      if (activeDebate) {
        syncDraftForTopicAndSide(activeDebate, nextSide);
      }
      resetSession('idle');
    },
    [activeDebate, debateSide, phase, resetSession, syncDraftForTopicAndSide],
  );

  const handleSelectDebateDifficulty = useCallback(
    (nextDifficulty: DebateDifficulty) => {
      if (nextDifficulty === debateDifficulty && phase === 'idle') return;
      stopSpeaking();
      setDebateDifficulty(nextDifficulty);
      setShowMediumExample(false);
      setShowHardSample(false);
      resetDebateQuickCheck();
      resetSession('idle');
    },
    [debateDifficulty, phase, resetDebateQuickCheck, resetSession],
  );

  const handlePlayDebateTts = useCallback(
    (key: string, text: string, pace: 'slow' | 'normal') => {
      if (!text.trim() || audioControlsLocked) return;
      if (debateTtsPlayingKey === key || debateTtsLoadingKey === key) {
        stopSpeaking();
        setDebateTtsLoadingKey(null);
        setDebateTtsPlayingKey(null);
        return;
      }

      stopSpeaking();
      const playbackId = ++debatePlaybackIdRef.current;
      const voice = voices.find((v) => v.id === selectedVoiceId) ?? voices[0];

      setDebateTtsLoadingKey(null);
      setDebateTtsPlayingKey(null);
      suppressNextStopResetRef.current = true;

      void speakWithAiTts(text, {
        voiceId: voice?.id ?? selectedVoiceId,
        voiceKind: voice?.voiceKind ?? 'prebuilt',
        pace,
        onLoading: () => {
          if (mountedRef.current && playbackId === debatePlaybackIdRef.current) {
            setDebateTtsLoadingKey(key);
          }
        },
        onStart: () => {
          if (mountedRef.current && playbackId === debatePlaybackIdRef.current) {
            setDebateTtsLoadingKey(null);
            setDebateTtsPlayingKey(key);
          }
        },
        onEnd: () => {
          if (mountedRef.current && playbackId === debatePlaybackIdRef.current) {
            setDebateTtsLoadingKey(null);
            setDebateTtsPlayingKey(null);
          }
        },
        onError: () => {
          if (mountedRef.current && playbackId === debatePlaybackIdRef.current) {
            setDebateTtsLoadingKey(null);
            setDebateTtsPlayingKey(null);
          }
        },
      });
      suppressNextStopResetRef.current = false;
    },
    [audioControlsLocked, debateTtsLoadingKey, debateTtsPlayingKey, selectedVoiceId, voices],
  );

  const handleInsertChipIntoDraft = useCallback(
    (chip: string) => {
      if (audioControlsLocked) return;
      const textarea = mediumTextareaRef.current;
      const current = mediumDraft;

      // If the student has not manually positioned a cursor yet and a blank placeholder exists, fill the next blank
      if (!mediumCursorPlacedRef.current && current.includes('___')) {
        const blankIndex = current.indexOf('___');
        const nextText = (
          current.slice(0, blankIndex) +
          chip +
          current.slice(blankIndex + 3)
        ).slice(0, 1500);
        setMediumDraft(nextText);
        resetDebateQuickCheck();
        requestAnimationFrame(() => {
          if (textarea) {
            textarea.focus();
            const pos = Math.min(nextText.length, blankIndex + chip.length);
            textarea.setSelectionRange(pos, pos);
            mediumCursorPlacedRef.current = true;
          }
        });
        return;
      }

      const start = textarea?.selectionStart ?? current.length;
      const end = textarea?.selectionEnd ?? current.length;
      const before = current.slice(0, start);
      const after = current.slice(end);
      const needsLeadingSpace = before.length > 0 && !/[\s\n]$/.test(before);
      const needsTrailingSpace = after.length > 0 && !/^[\s.,!?;:\n]/.test(after);
      const insertion = `${needsLeadingSpace ? ' ' : ''}${chip}${needsTrailingSpace ? ' ' : ''}`;
      const nextText = (before + insertion + after).slice(0, 1500);
      setMediumDraft(nextText);
      resetDebateQuickCheck();

      requestAnimationFrame(() => {
        if (textarea) {
          textarea.focus();
          const pos = Math.min(nextText.length, before.length + insertion.length);
          textarea.setSelectionRange(pos, pos);
          mediumCursorPlacedRef.current = true;
        }
      });
    },
    [audioControlsLocked, mediumDraft, resetDebateQuickCheck],
  );

  const handleQuickCheckDebateDraft = useCallback(async () => {
    const trimmed = mediumDraft.trim().slice(0, 1500);
    if (!trimmed || !activeDebate) return;

    if (debateCheckControllerRef.current) {
      debateCheckControllerRef.current.abort();
    }
    const controller = new AbortController();
    debateCheckControllerRef.current = controller;
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort(new Error('Quick Check timed out after 25 seconds.'));
    }, 25_000);

    setDebateCheckError(null);
    setDebateCheckResult(null);
    setAppliedDebateHighlightIds([]);
    setIgnoredDebateHighlightIds([]);
    setDebateCheckLoading(true);

    try {
      const res = await apiFetch('/api/read-aloud/proofread', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          text: trimmed,
          level: activeDebate.level,
        }),
      });
      if (!mountedRef.current || controller.signal.aborted) return;

      if (res.status === 401) {
        setDebateCheckError('Please enter the current class code to run Quick Check.');
        return;
      }

      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.includes('application/json')) {
        setDebateCheckError('Quick Check is still warming up. You can still record your speech right away!');
        return;
      }

      const data = (await res.json()) as {
        ok?: boolean;
        encouragement?: string;
        highlights?: DebateQuickCheckHighlight[];
        error?: string;
      };

      if (!res.ok || !data.ok) {
        setDebateCheckError(
          data.error || 'Quick Check could not inspect your draft right now. You can still record!',
        );
        return;
      }

      setDebateCheckResult({
        encouragement:
          data.encouragement ||
          'Nice work on your debate speech! Check any tips below or record it aloud.',
        highlights: Array.isArray(data.highlights) ? data.highlights : [],
      });
    } catch (err) {
      if (!mountedRef.current) return;
      if (controller.signal.aborted && !timedOut) return;
      setDebateCheckError(
        timedOut
          ? 'Quick Check took too long. You can still record your speech right away.'
          : err instanceof Error
            ? err.message
            : 'Something went wrong during Quick Check.',
      );
    } finally {
      window.clearTimeout(timeoutId);
      if (debateCheckControllerRef.current === controller) {
        debateCheckControllerRef.current = null;
      }
      if (mountedRef.current) {
        setDebateCheckLoading(false);
      }
    }
  }, [activeDebate, mediumDraft]);

  const handleApplyDebateFix = useCallback(
    (highlight: DebateQuickCheckHighlight) => {
      const idx = mediumDraft.indexOf(highlight.original);
      if (idx !== -1) {
        const nextText = (
          mediumDraft.slice(0, idx) +
          highlight.suggestion +
          mediumDraft.slice(idx + highlight.original.length)
        ).slice(0, 1500);
        setMediumDraft(nextText);
      }
      setAppliedDebateHighlightIds((prev) =>
        prev.includes(highlight.id) ? prev : [...prev, highlight.id],
      );
    },
    [mediumDraft],
  );

  const handleIgnoreDebateHighlight = useCallback((highlightId: string) => {
    setIgnoredDebateHighlightIds((prev) =>
      prev.includes(highlightId) ? prev : [...prev, highlightId],
    );
  }, []);

  const startRecording = async () => {
    setErrorMessage(null);
    setErrorDetails(null);
    if (debateReviewAudioRef.current) {
      try {
        debateReviewAudioRef.current.pause();
      } catch {
        // ignore
      }
    }
    stopSpeaking();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorMessage(
        'Microphone recording is not supported in this browser. Please use Google Chrome or Safari on desktop, tablet, or mobile.',
      );
      return;
    }

    const myEpoch = ++recordingEpochRef.current;
    stopActiveRecorderSafely();
    stopMediaTracks();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current || myEpoch !== recordingEpochRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      stopSpeaking();
      streamRef.current = stream;
      setMediaStream(stream);

      const mimeCandidates = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/ogg;codecs=opus',
        'audio/mp4',
      ];
      const preferredMimeType = mimeCandidates.find((type) => MediaRecorder.isTypeSupported(type)) ?? '';

      let recorder: MediaRecorder;
      try {
        recorder = preferredMimeType
          ? new MediaRecorder(stream, { mimeType: preferredMimeType, audioBitsPerSecond: 48000 })
          : new MediaRecorder(stream, { audioBitsPerSecond: 48000 });
      } catch {
        recorder = preferredMimeType
          ? new MediaRecorder(stream, { mimeType: preferredMimeType })
          : new MediaRecorder(stream);
      }

      audioChunksRef.current = [];
      clearRecordingUrl();
      setRecordedBlob(null);
      setRecordElapsed(0);

      recorder.ondataavailable = (event: BlobEvent) => {
        if (!mountedRef.current || myEpoch !== recordingEpochRef.current) return;
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        if (!mountedRef.current || myEpoch !== recordingEpochRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        const shouldAutoSubmit = autoSubmitOnStopRef.current;
        autoSubmitOnStopRef.current = false;

        const rawType = recorder.mimeType || preferredMimeType || 'audio/webm';
        const normalizedType = normalizeClientAudioMimeType(rawType);
        const blob = new Blob(audioChunksRef.current, { type: normalizedType });
        stopMediaTracks();
        mediaRecorderRef.current = null;

        if (blob.size < 200) {
          setErrorMessage('The recording was too short. Please speak clearly and try again.');
          setErrorDetails(`Recorded audio size was ${blob.size} bytes.`);
          setPhase(studioTab === 'dialogues' || studioTab === 'debate' ? 'idle' : 'ready');
          return;
        }

        const url = URL.createObjectURL(blob);
        recordedAudioUrlRef.current = url;
        setRecordedBlob(blob);
        setRecordedMimeType(normalizedType);
        setRecordedAudioUrl(url);

        if (shouldAutoSubmit) {
          void submitAudioForGrading(blob, normalizedType);
        } else {
          setPhase('review');
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setPhase('recording');
    } catch (err) {
      if (!mountedRef.current || myEpoch !== recordingEpochRef.current) return;
      stopMediaTracks();
      const message =
        err instanceof DOMException && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')
          ? 'Microphone access was blocked. Please allow microphone permission in Google Chrome or Safari and click Start Recording.'
          : 'Could not access your microphone. Please check that a microphone is connected and try again.';
      setErrorMessage(message);
    }
  };

  const handleSkipTimer = () => {
    setPrepRemaining(0);
    setPrepPaused(false);
    setPhase('ready');
  };

  const submitAudioForGrading = async (
    blobOverride?: Blob,
    mimeOverride?: string,
    targetTextOverride?: string,
  ) => {
    const targetBlob = blobOverride ?? recordedBlob;
    const targetMime = mimeOverride ?? recordedMimeType;
    if (!targetBlob || targetBlob.size === 0) {
      setErrorMessage('Please record your reading first.');
      setErrorDetails('Recorded audio blob is empty.');
      return;
    }

    if (gradingControllerRef.current) {
      gradingControllerRef.current.abort();
    }

    const baseSnapshot = effectivePassageRef.current;
    const passageSnapshot = targetTextOverride?.trim()
      ? { ...baseSnapshot, text: targetTextOverride.trim().slice(0, 1500) }
      : baseSnapshot;
    const reportCompletion = shouldReportCompletionRef.current;
    const sizeKb = Math.max(1, Math.round(targetBlob.size / 1024));
    const controller = new AbortController();
    gradingControllerRef.current = controller;
    if (zeroAiMode) {
      const localResult: EvaluationResult = {
        overallScore: 8,
        overallStars: 4,
        rubricLabel: 'On-Device Safe Self-Check (Zero AI)',
        completionPercent: 100,
        encouragement:
          'Great reading practice! Your voice stayed 100% on this device. Use Model-vs-Me playback and your TSA self-check ticks to review endings, pauses, and intonation.',
        fluencyTip: 'Pause briefly at every comma and take a calm breath at each full stop.',
        intonationTip: 'Lift your voice gently on questions (?) and key words.',
        endingSoundsTip: 'Sound out final -s, -ed, -t, and -d endings cleanly.',
        wordScores: [],
        pronunciationTips: [],
        superWins: [
          {
            label: 'On-Device Practice Complete',
            detail: `Recorded locally for ${passageSnapshot.title} (${recordElapsed}s).`,
          },
        ],
        modelUsed: 'zero-ai-local-self-check',
      } as unknown as EvaluationResult;
      setEvaluation(localResult);
      setErrorMessage(null);
      setErrorDetails(null);
      setPhase('results');
      onEvaluationComplete?.(localResult);
      return;
    }

    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort(new Error('Grading request timed out after 65 seconds.'));
    }, 65_000);
    let didSucceed = false;

    setErrorMessage(null);
    setErrorDetails(null);
    setGradingDone(false);
    setGradingStep(`Preparing audio (${sizeKb} KB)...`);
    setPhase('grading');

    try {
      const rawBase64 = await blobToBase64(targetBlob);
      if (!mountedRef.current || controller.signal.aborted) return;

      const audioBase64 = rawBase64.replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
      if (!audioBase64) {
        throw new Error('Recorded audio was empty after encoding.');
      }

      const normalizedMimeType = normalizeClientAudioMimeType(
        targetMime || targetBlob.type || 'audio/webm',
      );

      const healthRes = await fetch('/api/health', { signal: controller.signal, cache: 'no-store' });
      if (!mountedRef.current || controller.signal.aborted) return;

      const healthContentType = healthRes.headers.get('content-type') ?? '';
      if (!healthRes.ok || !healthContentType.includes('application/json')) {
        onServerStatusChange('warming');
        throw new Error('The speaking studio is still warming up. Please wait a few seconds and try again.');
      }
      const healthData = (await healthRes.json()) as {
        ok?: boolean;
        hasApiKey?: boolean;
      };
      if (!mountedRef.current || controller.signal.aborted) return;

      if (!healthData.hasApiKey) {
        onServerStatusChange('error');
        throw new Error('Server is reachable, but GEMINI_API_KEY is not configured in Settings > Secrets.');
      }
      onServerStatusChange('ready');

      setGradingStep('Analysing pronunciation, ending sounds & pauses...');
      const response = await apiFetch('/api/evaluate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        signal: controller.signal,
        body: JSON.stringify({
          audioBase64,
          mimeType: normalizedMimeType,
          targetText: passageSnapshot.text,
          level: passageSnapshot.level,
          passageTitle: passageSnapshot.title,
        }),
      });
      if (!mountedRef.current || controller.signal.aborted) return;

      if (response.status === 401) {
        setErrorMessage('Please enter the current class code. Your recording is still saved below.');
        return;
      }

      setGradingStep('Building your scorecard...');
      const evalContentType = response.headers.get('content-type') ?? '';
      const rawResponseText = await response.text();
      if (!mountedRef.current || controller.signal.aborted) return;

      if (!evalContentType.includes('application/json')) {
        onServerStatusChange('warming');
        setErrorMessage('The speaking studio is warming up. Please wait a few seconds and try again.');
        setErrorDetails(`Expected JSON from /api/evaluate, received ${evalContentType || 'HTML/text'} (HTTP ${response.status}).`);
        return;
      }

      let payload: (EvaluationResult & { error?: string; details?: string }) | null = null;
      try {
        payload = JSON.parse(rawResponseText) as EvaluationResult & { error?: string; details?: string };
      } catch {
        payload = null;
      }

      if (!response.ok || !payload) {
        const friendly = payload?.error || `Grading request failed (HTTP ${response.status}).`;
        const details = payload?.details || rawResponseText || `HTTP ${response.status} ${response.statusText}`;
        setErrorMessage(friendly);
        setErrorDetails(details);
        return;
      }

      didSucceed = true;
      setGradingStep('Analysis complete!');
      setGradingDone(true);
      await new Promise((resolve) => window.setTimeout(resolve, 260));
      if (!mountedRef.current || controller.signal.aborted) return;

      setEvaluation(payload);
      setPhase('results');
      if (reportCompletion) {
        onEvaluationComplete?.(payload);
      }
    } catch (err) {
      if (!mountedRef.current) return;
      if (controller.signal.aborted && !timedOut) return;
      const isAbort =
        timedOut ||
        (err instanceof DOMException && err.name === 'AbortError') ||
        (err instanceof Error && (err.name === 'AbortError' || err.message.toLowerCase().includes('timed out')));
      const reason =
        controller.signal.reason instanceof Error
          ? controller.signal.reason.message
          : err instanceof Error
            ? err.message
            : 'Unknown network or grading error.';
      setErrorMessage(
        isAbort
          ? 'Grading took longer than 65 seconds and timed out. Please try submitting again.'
          : 'Something went wrong while grading your recording. Please try submitting again.',
      );
      setErrorDetails(reason);
    } finally {
      window.clearTimeout(timeoutId);
      if (gradingControllerRef.current === controller) {
        gradingControllerRef.current = null;
      }
      if (mountedRef.current) {
        setGradingStep(null);
        if (!didSucceed && !(controller.signal.aborted && !timedOut)) {
          setPhase((current) => (current === 'grading' ? 'review' : current));
        }
      }
    }
  };

  const handleStopAndCheckDialogue = () => {
    autoSubmitOnStopRef.current = true;
    stopRecording();
  };

  const activePrepOptionLabel =
    PREP_OPTIONS.find((opt) => opt.seconds === prepDuration)?.label ?? `${prepDuration}s`;
  const prepPercent =
    prepTotalSeconds > 0
      ? Math.min(100, Math.round(((prepTotalSeconds - prepRemaining) / prepTotalSeconds) * 100))
      : 100;
  const recordPercent = Math.min(100, Math.round((recordElapsed / MAX_RECORD_SECONDS) * 100));

  const showStudioTabs = !asideTopContent;

  if (phase === 'results' && evaluation) {
    const isDialogueResult = studioTab === 'dialogues' && Boolean(activeDialogue);
    const isDebateResult = studioTab === 'debate' && Boolean(activeDebate && activeDebateSide);
    const isFullAssessmentVisible =
      isDialogueResult ||
      isDebateResult ||
      Boolean(activeTwister) ||
      !collapseResultsByDefault ||
      showFullAssessment;

    return (
      <div className="space-y-6">
        {isDebateResult && activeDebate && activeDebateSide ? (
          <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 px-5 py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between shadow-xs">
            <div className="flex items-start gap-2.5">
              <Scale className="h-5 w-5 text-indigo-600 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="text-sm font-bold text-slate-900">
                  Debate Speech Check Complete: {activeDebate.motion} ({activeDebateSide.label})
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  KS2 Debate Studio ({activeDebate.level} ·{' '}
                  {debateDifficulty === 'easy'
                    ? 'Easy Model'
                    : debateDifficulty === 'medium'
                      ? 'Medium Guided Frames'
                      : 'Hard Bullet Cues'}
                  ) · Debate practice does not alter your passage completion count.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => resetSession('idle')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back to Debate Studio</span>
              </button>
              <button
                type="button"
                onClick={() => handleSwitchStudioTab('passages')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-white px-3.5 py-2 text-xs font-semibold text-sky-800 transition-colors hover:bg-sky-50 whitespace-nowrap cursor-pointer"
              >
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Passages &amp; Stories</span>
              </button>
            </div>
          </div>
        ) : isDialogueResult && activeDialogue ? (
          <div className="rounded-2xl border border-sky-200 bg-sky-50/70 px-5 py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between shadow-xs">
            <div className="flex items-start gap-2.5">
              <MessageSquare className="h-5 w-5 text-sky-600 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="text-sm font-bold text-slate-900">
                  Partner Dialogue Check Complete: {activeDialogue.title} ({dialogueUserRoleLabel})
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  Scored on your {dialogueUserTurns.length} highlighted lines · Warm-up &amp; dialogue practice do not alter your passage completion count.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => resetSession('idle')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back to Dialogue Script</span>
              </button>
              <button
                type="button"
                onClick={() => handleSwitchStudioTab('passages')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-white px-3.5 py-2 text-xs font-semibold text-sky-800 transition-colors hover:bg-sky-50 whitespace-nowrap cursor-pointer"
              >
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Passages &amp; Stories</span>
              </button>
            </div>
          </div>
        ) : activeTwister ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-5 py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between shadow-xs">
            <div className="flex items-start gap-2.5">
              <Sparkles className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="text-sm font-bold text-slate-900">
                  Tongue Twister Warm-Up Complete: {activeTwister.title}
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  {activeTwister.focusTag} · Warm-up drills do not change your passage completion count.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleExitTwister}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to Passage: {passage.title}</span>
            </button>
          </div>
        ) : (
          renderResultsTopBanner?.(evaluation, () => resetSession('preparing'), {
            showFullAssessment,
            toggleFullAssessment: () => setShowFullAssessment((prev) => !prev),
          })
        )}
        {zeroAiMode && (
          <ZeroAiPeelHelper
            promptLabel={
              isDebateResult
                ? 'Debate PEEL Builder & Follow-Up'
                : isDialogueResult
                  ? 'Dialogue Self-Check & Follow-Up'
                  : 'Read-Aloud TSA Self-Check & Level Up'
            }
            band2Example="I like it because it is good. We can do it with friends."
            band4Example="I strongly agree because working together builds confidence and helps everyone practise clear English. For example, during group reading at school, we listened carefully to final -s and -ed endings and paused naturally at every comma. Therefore, I think this activity is very helpful."
          />
        )}
        {isFullAssessmentVisible && (
          <ResultsView
            passage={effectivePassage}
            result={evaluation}
            recordedAudioUrl={recordedAudioUrl}
            voices={voices}
            selectedVoiceId={selectedVoiceId}
            onVoiceChange={onVoiceChange}
            onRetrySamePassage={() =>
              isDialogueResult || isDebateResult
                ? void startRecording()
                : resetSession(activeTwister ? 'ready' : 'preparing', activeTwister ? 0 : undefined)
            }
            onBackToSelection={
              isDialogueResult || isDebateResult
                ? () => resetSession('idle')
                : activeTwister
                  ? handleExitTwister
                  : () => resetSession('idle')
            }
            streakDays={streakDays}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Studio Mode Tabs: Passages & Stories vs Partner Dialogues vs KS2 Debate Studio */}
      {showStudioTabs && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
          <div
            className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1"
            role="tablist"
            aria-label="Speaking Studio Modes"
          >
            <button
              type="button"
              role="tab"
              aria-selected={studioTab === 'passages'}
              disabled={audioControlsLocked}
              onClick={() => handleSwitchStudioTab('passages')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                studioTab === 'passages'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Passages &amp; Stories</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={studioTab === 'dialogues'}
              disabled={audioControlsLocked}
              onClick={() => handleSwitchStudioTab('dialogues')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                studioTab === 'dialogues'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Partner Dialogues</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={studioTab === 'debate'}
              disabled={audioControlsLocked}
              onClick={() => handleSwitchStudioTab('debate')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                studioTab === 'debate'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Scale className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>KS2 Debate Studio (P4–P6)</span>
            </button>
          </div>

          <p className="text-xs text-slate-500">
            {studioTab === 'debate'
              ? `${debateLevel} Persuasive Speaking · Choose a motion, side & difficulty tier`
              : studioTab === 'dialogues'
                ? `${passage.level} Everyday Conversations · Listen to your partner, then record your lines in one clip`
                : `${passage.level} Reading Studio · Tongue Twister Warm-Ups & Passages`}
          </p>
        </div>
      )}

      {studioTab === 'debate' && activeDebate && activeDebateSide ? (
        <div className="space-y-5">
          {!isDebateLevel(passage.level) && (
            <div
              role="note"
              className="rounded-2xl border border-amber-200 bg-amber-50/85 px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-amber-950 shadow-2xs"
            >
              <Lightbulb className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
              <p className="font-medium">
                Designed for Primary 4–6 — younger learners are welcome to listen and try!
              </p>
            </div>
          )}

          {/* Step 1: Debate Level (P4–P6) & Topic Picker */}
          <section
            aria-label="Choose a KS2 Debate Topic"
            className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Scale className="h-4 w-4 text-indigo-600 shrink-0" aria-hidden="true" />
                <h2 className="font-display text-base font-bold text-slate-900">
                  KS2 Debate Motions ({debateLevel})
                </h2>
              </div>

              <div
                className="inline-flex items-center gap-1 rounded-xl bg-slate-100 p-1"
                role="group"
                aria-label="Switch Debate Level P4 to P6"
              >
                {DEBATE_LEVELS.map((lvl) => {
                  const isActive = debateLevel === lvl;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      disabled={audioControlsLocked}
                      onClick={() => handleSelectDebateLevel(lvl)}
                      className={`rounded-lg px-3 py-1 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                        isActive
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {lvl}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {levelDebates.map((topic) => {
                const isSelected = topic.id === activeDebate.id;
                return (
                  <button
                    key={topic.id}
                    type="button"
                    disabled={audioControlsLocked}
                    onClick={() => handleSelectDebateTopic(topic)}
                    className={`text-left rounded-xl border p-4 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-indigo-600 ${
                      isSelected
                        ? 'border-indigo-300 bg-indigo-50/75 ring-1 ring-indigo-200'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-indigo-700">
                        {topic.level} Motion {topic.number} · {topic.category}
                      </span>
                      <span className="text-[11px] font-medium text-slate-500">
                        For &amp; Against
                      </span>
                    </div>
                    <p className="mt-1 font-display text-base font-bold text-slate-900">
                      &ldquo;{topic.motion}&rdquo;
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
            {/* Left Zone: Side, Difficulty Tier, Content & Safari-Safe Recording */}
            <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 shadow-sm space-y-5">
              {/* Motion Header + Voice Selector */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-indigo-700">{activeDebate.level}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeDebate.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{wordCount} target words</span>
                  </div>
                  <h3 className="mt-1.5 font-display text-xl sm:text-2xl font-bold text-slate-900">
                    &ldquo;{activeDebate.motion}&rdquo;
                  </h3>
                </div>

                <label className="inline-flex items-center gap-1.5 shrink-0">
                  <span className="text-xs text-slate-500 font-medium">Teacher Voice:</span>
                  <select
                    aria-label="Choose teacher voice accent"
                    disabled={audioControlsLocked}
                    value={selectedVoiceId}
                    onChange={(e) => onVoiceChange(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus-visible:outline-2 focus-visible:outline-indigo-600 cursor-pointer disabled:opacity-55"
                  >
                    {voices.map((voice) => (
                      <option key={voice.id} value={voice.id}>
                        {voice.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Choose Side (For / Against) & Difficulty Tier (Easy / Medium / Hard) */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Step 1: Choose Your Side
                  </span>
                  <div
                    className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1"
                    role="group"
                    aria-label="Choose debate side"
                  >
                    {(['for', 'against'] as DebateSide[]).map((side) => {
                      const isActive = debateSide === side;
                      return (
                        <button
                          key={side}
                          type="button"
                          disabled={audioControlsLocked}
                          onClick={() => handleSelectDebateSide(side)}
                          className={`rounded-lg px-3 py-2 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                            isActive
                              ? side === 'for'
                                ? 'bg-emerald-600 text-white shadow-xs'
                                : 'bg-rose-600 text-white shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {side === 'for' ? 'For (Agree)' : 'Against (Disagree)'}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Step 2: Choose Difficulty
                  </span>
                  <div
                    className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1"
                    role="group"
                    aria-label="Choose debate difficulty tier"
                  >
                    {(
                      [
                        { id: 'easy', label: 'Easy' },
                        { id: 'medium', label: 'Medium' },
                        { id: 'hard', label: 'Hard' },
                      ] as const
                    ).map((tier) => {
                      const isActive = debateDifficulty === tier.id;
                      return (
                        <button
                          key={tier.id}
                          type="button"
                          disabled={audioControlsLocked}
                          onClick={() => handleSelectDebateDifficulty(tier.id)}
                          className={`rounded-lg px-2.5 py-2 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                            isActive
                              ? 'bg-indigo-600 text-white shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {tier.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/75 px-3.5 py-2.5 text-xs text-slate-700">
                <strong className="font-semibold text-slate-900">
                  {activeDebateSide.label} Stance:
                </strong>{' '}
                {activeDebateSide.stanceSummary}
              </div>

              {/* Tier-Specific Debate Practice Area */}
              {debateDifficulty === 'easy' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wide text-indigo-700">
                      Easy · Model Speech (4–5 Sentences)
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {(['slow', 'normal'] as const).map((pace) => {
                        const ttsKey = `easy-${pace}`;
                        const isLoading = debateTtsLoadingKey === ttsKey;
                        const isPlaying = debateTtsPlayingKey === ttsKey;
                        return (
                          <button
                            key={pace}
                            type="button"
                            disabled={audioControlsLocked}
                            onClick={() =>
                              handlePlayDebateTts(
                                ttsKey,
                                activeDebateSide.easy.modelSpeech,
                                pace,
                              )
                            }
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                              isPlaying
                                ? 'border-indigo-600 bg-indigo-600 text-white hover:bg-indigo-700'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {isLoading ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
                            ) : isPlaying ? (
                              <Square className="h-3 w-3 fill-current shrink-0" aria-hidden="true" />
                            ) : (
                              <Volume2
                                className={`h-3.5 w-3.5 shrink-0 ${
                                  pace === 'slow' ? 'text-sky-600' : 'text-indigo-600'
                                }`}
                                aria-hidden="true"
                              />
                            )}
                            <span>
                              {isLoading
                                ? 'Loading...'
                                : isPlaying
                                  ? 'Stop'
                                  : pace === 'slow'
                                    ? 'Hear Slow'
                                    : 'Hear Normal'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 sm:p-6">
                    <p className="text-lg sm:text-xl leading-[1.8] font-medium text-slate-900">
                      {activeDebateSide.easy.modelSpeech}
                    </p>
                  </div>
                </div>
              )}

              {debateDifficulty === 'medium' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wide text-indigo-700">
                        Medium · Guided Sentence Frames
                      </span>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Replace each blank (___) with your own ideas, tap chips to insert phrases, then record your speech.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={audioControlsLocked}
                        onClick={() =>
                          handlePlayDebateTts(
                            'medium-example',
                            activeDebateSide.medium.exampleSpeech,
                            'normal',
                          )
                        }
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                          debateTtsPlayingKey === 'medium-example'
                            ? 'border-indigo-600 bg-indigo-600 text-white hover:bg-indigo-700'
                            : 'border-indigo-200 bg-indigo-50 text-indigo-900 hover:bg-indigo-100'
                        }`}
                      >
                        {debateTtsLoadingKey === 'medium-example' ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
                        ) : debateTtsPlayingKey === 'medium-example' ? (
                          <Square className="h-3 w-3 fill-current shrink-0" aria-hidden="true" />
                        ) : (
                          <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        )}
                        <span>
                          {debateTtsLoadingKey === 'medium-example'
                            ? 'Loading...'
                            : debateTtsPlayingKey === 'medium-example'
                              ? 'Stop Example'
                              : 'Hear Example'}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={audioControlsLocked}
                        onClick={() => setShowMediumExample((prev) => !prev)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {showMediumExample ? (
                          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>{showMediumExample ? 'Hide Example' : 'View Example'}</span>
                      </button>
                    </div>
                  </div>

                  {showMediumExample && (
                    <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-1">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-indigo-700">
                        Reference Example Speech
                      </p>
                      <p className="text-sm leading-relaxed text-slate-800">
                        {activeDebateSide.medium.exampleSpeech}
                      </p>
                    </div>
                  )}

                  {/* Clickable Linking & Vocabulary Chips */}
                  <div className="space-y-1.5">
                    <span className="text-xs font-semibold text-slate-600">
                      Helpful Words &amp; Connectors (click to insert):
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {activeDebateSide.medium.linkingChips.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          disabled={audioControlsLocked}
                          onClick={() => handleInsertChipIntoDraft(chip)}
                          className="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-900 transition-colors hover:bg-sky-100 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          + {chip}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Editable Guided Draft Box */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <label htmlFor="debate-medium-draft" className="font-bold text-slate-800 inline-flex items-center gap-1.5">
                        <PenLine className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                        <span>Your Speech Draft</span>
                      </label>
                      <div className="flex items-center gap-3">
                        <span className="text-slate-500 tabular-nums">
                          {countWords(mediumDraft)} words · {mediumDraft.length} / 1500 chars
                        </span>
                        <button
                          type="button"
                          disabled={audioControlsLocked}
                          onClick={() => {
                            setMediumDraft(activeDebateSide.medium.frames.join('\n'));
                            mediumCursorPlacedRef.current = false;
                            resetDebateQuickCheck();
                          }}
                          className="font-semibold text-slate-600 hover:text-slate-900 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          Reset Frames
                        </button>
                      </div>
                    </div>

                    <textarea
                      id="debate-medium-draft"
                      ref={mediumTextareaRef}
                      rows={6}
                      maxLength={1500}
                      disabled={audioControlsLocked}
                      value={mediumDraft}
                      onFocus={() => {
                        mediumCursorPlacedRef.current = true;
                      }}
                      onClick={() => {
                        mediumCursorPlacedRef.current = true;
                      }}
                      onChange={(e) => {
                        mediumCursorPlacedRef.current = true;
                        setMediumDraft(e.target.value);
                        if (debateCheckResult || debateCheckError) {
                          resetDebateQuickCheck();
                        }
                      }}
                      placeholder="Complete your 4-sentence debate speech here..."
                      className="w-full rounded-xl border border-slate-200 bg-white p-3.5 text-sm sm:text-base leading-relaxed text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50 disabled:text-slate-500"
                    />

                    {mediumDraft.includes('___') && (
                      <p className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                        Tip: Fill in each &ldquo;___&rdquo; blank with your own words before recording.
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        disabled={
                          !mediumDraft.trim() ||
                          debateCheckLoading ||
                          audioControlsLocked ||
                          serverStatus !== 'ready'
                        }
                        onClick={() => void handleQuickCheckDebateDraft()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-800 transition-colors hover:bg-indigo-100 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        {debateCheckLoading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>{debateCheckLoading ? 'Checking Draft...' : 'Quick Check Draft'}</span>
                      </button>
                    </div>

                    {debateCheckError && (
                      <div
                        role="alert"
                        className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
                      >
                        {debateCheckError}
                      </div>
                    )}

                    {debateCheckResult && (
                      <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-semibold text-emerald-800">
                            {debateCheckResult.encouragement}
                          </p>
                          <button
                            type="button"
                            onClick={resetDebateQuickCheck}
                            className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer shrink-0"
                          >
                            Hide
                          </button>
                        </div>

                        {debateCheckResult.highlights.filter(
                          (h) => !ignoredDebateHighlightIds.includes(h.id),
                        ).length === 0 ? (
                          <p className="text-xs text-emerald-800 flex items-center gap-1.5">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>Your draft looks clear and ready to record!</span>
                          </p>
                        ) : (
                          <ul className="space-y-2">
                            {debateCheckResult.highlights
                              .filter((h) => !ignoredDebateHighlightIds.includes(h.id))
                              .map((hl) => {
                                const meta = DEBATE_QUICK_CHECK_META[hl.category];
                                const isApplied = appliedDebateHighlightIds.includes(hl.id);
                                return (
                                  <li
                                    key={hl.id}
                                    className="rounded-lg border border-slate-200 bg-white p-2.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
                                  >
                                    <div className="space-y-0.5 min-w-0">
                                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                        <span
                                          className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}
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
                                      <p className="text-[11px] text-slate-600">{hl.reason}</p>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      {isApplied ? (
                                        <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                                          <Check className="h-3 w-3" aria-hidden="true" />
                                          Applied
                                        </span>
                                      ) : (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() => handleApplyDebateFix(hl)}
                                            className="rounded bg-emerald-600 px-2 py-1 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                                          >
                                            Apply Fix
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handleIgnoreDebateHighlight(hl.id)}
                                            className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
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
                  </div>
                </div>
              )}

              {debateDifficulty === 'hard' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wide text-indigo-700">
                        Hard · Bullet Cues (Speak Freely)
                      </span>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Use these idea cues and debate connectors to build your own spoken argument.
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={audioControlsLocked}
                      onClick={() => setShowHardSample((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {showHardSample ? (
                        <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{showHardSample ? 'Hide Sample Answer' : 'Show Sample Answer'}</span>
                    </button>
                  </div>

                  {/* Short Idea Bullet Points */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 sm:p-5 space-y-3">
                    <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
                      Idea Bullet Points
                    </p>
                    <ul className="space-y-2 list-disc pl-5 text-sm sm:text-base font-medium text-slate-900">
                      {activeDebateSide.hard.bulletCues.map((cue, idx) => (
                        <li key={idx}>{cue}</li>
                      ))}
                    </ul>

                    <div className="border-t border-slate-200/80 pt-3 space-y-1.5">
                      <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
                        Key Debate Connectors
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        {activeDebateSide.hard.keyConnectors.map((connector) => (
                          <span
                            key={connector}
                            className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-semibold text-indigo-800"
                          >
                            {connector}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Toggleable Sample Answer */}
                  {showHardSample && (
                    <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[11px] font-bold uppercase tracking-wide text-indigo-700">
                          Sample Answer
                        </p>
                        <button
                          type="button"
                          disabled={audioControlsLocked}
                          onClick={() =>
                            handlePlayDebateTts(
                              'hard-sample',
                              activeDebateSide.hard.exampleSpeech,
                              'normal',
                            )
                          }
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                            debateTtsPlayingKey === 'hard-sample'
                              ? 'border-indigo-600 bg-indigo-600 text-white'
                              : 'border-indigo-200 bg-white text-indigo-900 hover:bg-indigo-100'
                          }`}
                        >
                          {debateTtsLoadingKey === 'hard-sample' ? (
                            <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                          ) : debateTtsPlayingKey === 'hard-sample' ? (
                            <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                          ) : (
                            <Volume2 className="h-3 w-3" aria-hidden="true" />
                          )}
                          <span>
                            {debateTtsLoadingKey === 'hard-sample'
                              ? 'Loading...'
                              : debateTtsPlayingKey === 'hard-sample'
                                ? 'Stop Sample'
                                : 'Hear Sample'}
                          </span>
                        </button>
                      </div>
                      <p className="text-sm leading-relaxed text-slate-800">
                        {activeDebateSide.hard.exampleSpeech}
                      </p>
                    </div>
                  )}

                  {/* Optional Speaker Notes Box */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <label htmlFor="debate-hard-notes" className="font-bold text-slate-700">
                        Optional Speaker Notes
                      </label>
                      <span className="text-slate-500 tabular-nums">
                        {hardNotes.length} / 1500 chars
                      </span>
                    </div>
                    <textarea
                      id="debate-hard-notes"
                      rows={3}
                      maxLength={1500}
                      disabled={audioControlsLocked}
                      value={hardNotes}
                      onChange={(e) => setHardNotes(e.target.value)}
                      placeholder="Optional: jot down key phrases or your own speech if you want AI scoring against your notes..."
                      className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50 disabled:text-slate-500"
                    />
                  </div>
                </div>
              )}

              <p className="text-xs text-slate-600">
                <strong className="font-semibold text-slate-800">Teacher&apos;s Focus:</strong>{' '}
                {activeDebateSide.focusSkill}
              </p>

              {/* Inline Error Alert */}
              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 p-4 flex items-start gap-3 text-sm text-rose-900"
                >
                  <AlertCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="font-semibold">Heads up</p>
                    <p className="mt-0.5 text-rose-800">{errorMessage}</p>
                    {errorDetails && (
                      <p className="mt-1.5 font-mono text-xs text-rose-700 break-words">
                        Server/API error: {errorDetails}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Safari-Safe Debate Recording & Review Controls */}
              <div className="border-t border-slate-100 pt-5">
                {(phase === 'idle' || phase === 'ready' || phase === 'preparing') && (
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 sm:p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h4 className="font-display text-base font-bold text-slate-900">
                        Ready to Deliver Your Speech?
                      </h4>
                      <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                        {debateDifficulty === 'easy'
                          ? 'Listen slow or normal first, then record the model speech clearly.'
                          : debateDifficulty === 'medium'
                            ? 'Finish your guided draft above, then record and check your speech.'
                            : 'Speak from the bullet cues, listen back to your own speech, and optionally score it.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={debateDifficulty === 'medium' && !mediumDraft.trim()}
                      onClick={() => void startRecording()}
                      className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Mic className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Record My Speech</span>
                    </button>
                  </div>
                )}

                {phase === 'recording' && (
                  <div className="space-y-4">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-3">
                        <span className="inline-flex h-3 w-3 rounded-full bg-rose-600 animate-pulse" aria-hidden="true" />
                        <div>
                          <h4 className="font-display text-base font-semibold text-slate-900">
                            Recording Your Debate Speech
                          </h4>
                          <p className="text-xs text-slate-500 tabular-nums">
                            {formatSeconds(recordElapsed)} / {formatSeconds(MAX_RECORD_SECONDS)} max · Audio playback paused for clean mic input
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => resetSession('idle')}
                          className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            autoSubmitOnStopRef.current = false;
                            stopRecording();
                          }}
                          className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                          <span>Stop &amp; Listen</span>
                        </button>
                        {debateDifficulty !== 'hard' && (
                          <button
                            type="button"
                            disabled={serverStatus !== 'ready'}
                            onClick={() => {
                              autoSubmitOnStopRef.current = true;
                              stopRecording();
                            }}
                            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Send className="h-4 w-4" aria-hidden="true" />
                            <span>{serverStatus === 'ready' ? 'Stop & Check' : 'Warming up...'}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <LiveSoundBar stream={mediaStream} isRecording={phase === 'recording'} />

                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full bg-rose-500 transition-all duration-300"
                        style={{ width: `${recordPercent}%` }}
                      />
                    </div>
                  </div>
                )}

                {phase === 'review' && (
                  <div className="space-y-4">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h4 className="font-display text-base font-semibold text-slate-900">
                          Speech Recorded ({formatSeconds(recordElapsed)})
                        </h4>
                        <p className="text-sm text-slate-600 mt-0.5">
                          {debateDifficulty === 'hard'
                            ? 'Listen to your speech below, or run optional scoring against your notes or the sample answer.'
                            : 'Listen to your speech below or submit it now for pronunciation and pacing feedback.'}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void startRecording()}
                          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <RotateCcw className="h-4 w-4" aria-hidden="true" />
                          <span>Re-record</span>
                        </button>

                        {debateDifficulty === 'hard' ? (
                          <>
                            {hardNotes.trim().length > 0 && (
                              <button
                                type="button"
                                disabled={serverStatus !== 'ready'}
                                onClick={() => {
                                  setHardScoreMode('notes');
                                  void submitAudioForGrading(undefined, undefined, hardNotes.trim());
                                }}
                                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Send className="h-4 w-4" aria-hidden="true" />
                                <span>
                                  {serverStatus === 'ready'
                                    ? 'Score Against My Notes'
                                    : 'Warming up...'}
                                </span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={serverStatus !== 'ready'}
                              onClick={() => {
                                setHardScoreMode('sample');
                                void submitAudioForGrading(
                                  undefined,
                                  undefined,
                                  activeDebateSide.hard.exampleSpeech,
                                );
                              }}
                              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer ${
                                hardNotes.trim().length > 0
                                  ? 'border border-indigo-200 bg-indigo-50 text-indigo-900 hover:bg-indigo-100'
                                  : 'bg-indigo-600 text-white hover:bg-indigo-700'
                              }`}
                            >
                              <Send className="h-4 w-4" aria-hidden="true" />
                              <span>
                                {serverStatus === 'ready'
                                  ? 'Score Against Sample Answer'
                                  : 'Warming up...'}
                              </span>
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={
                              serverStatus !== 'ready' ||
                              (debateDifficulty === 'medium' && !mediumDraft.trim())
                            }
                            onClick={() => void submitAudioForGrading()}
                            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Send className="h-4 w-4" aria-hidden="true" />
                            <span>
                              {serverStatus === 'ready' ? 'Check My Speech' : 'Warming up...'}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>

                    {recordedAudioUrl && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                        <p className="text-xs font-bold text-slate-700 inline-flex items-center gap-1.5">
                          <Mic className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                          <span>Listen to My Speech</span>
                        </p>
                        <audio
                          ref={debateReviewAudioRef}
                          controls
                          src={recordedAudioUrl}
                          className="h-10 w-full"
                        />
                      </div>
                    )}
                  </div>
                )}

                {phase === 'grading' && (
                  <SpeechAnalysisMeter
                    mode="read-aloud"
                    statusHint={gradingStep}
                    completed={gradingDone}
                  />
                )}
              </div>
            </section>

            {/* Right Zone: Debate Guide & Speaking Rubric */}
            <aside className="lg:col-span-5 space-y-6">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-900">
                    How KS2 Debate Studio Works
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Build clear persuasive speaking skills for upper primary and S1 interviews.
                  </p>
                </div>

                <ol className="space-y-3 border-t border-slate-100 pt-4 text-xs sm:text-sm text-slate-700">
                  <li className="flex items-start gap-2.5">
                    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-800">
                      1
                    </span>
                    <span>
                      Pick a motion for <strong>P4, P5, or P6</strong> and choose either{' '}
                      <strong>For (Agree)</strong> or <strong>Against (Disagree)</strong>.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-800">
                      2
                    </span>
                    <span>
                      Start on <strong>Easy</strong> to hear and read a model speech, step up to{' '}
                      <strong>Medium</strong> to complete guided frames, or challenge yourself on{' '}
                      <strong>Hard</strong> with bullet cues.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-800">
                      3
                    </span>
                    <span>
                      Tap <strong>Record My Speech</strong>, listen back anytime, and check your delivery. Debate practice never changes your Home passage completion count.
                    </span>
                  </li>
                </ol>
              </div>

              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="p-5 sm:p-6 space-y-4">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-slate-900">
                      What Makes a Great Debate Speech
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Each delivery skill is scored out of 10.
                    </p>
                  </div>

                  <div className="space-y-3 border-t border-slate-100 pt-4 text-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-slate-900">01. Pronunciation</p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          Clear vowels and crisp endings on key topic words (-s, -ed, -t).
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-slate-500 tabular-nums shrink-0">
                        / 10
                      </span>
                    </div>

                    <div className="flex items-start justify-between gap-3 border-t border-slate-100 pt-3">
                      <div>
                        <p className="font-semibold text-slate-900">02. Intonation &amp; Expression</p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          Confident persuasive stress on linking words like &ldquo;First&rdquo; and &ldquo;Therefore&rdquo;.
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-slate-500 tabular-nums shrink-0">
                        / 10
                      </span>
                    </div>

                    <div className="flex items-start justify-between gap-3 border-t border-slate-100 pt-3">
                      <div>
                        <p className="font-semibold text-slate-900">03. Punctuation &amp; Pacing</p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          Calm, steady speed with clear pauses between your opening, reason, example, and conclusion.
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-slate-500 tabular-nums shrink-0">
                        / 10
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </aside>
          </div>
        </div>
      ) : studioTab === 'dialogues' && activeDialogue ? (
        <div className="space-y-5">
          {/* Dialogue Picker for Selected P1–P6 Level */}
          <section
            aria-label="Choose a Partner Dialogue"
            className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-sky-600 shrink-0" aria-hidden="true" />
                <h2 className="font-display text-base font-bold text-slate-900">
                  {passage.level} Partner Dialogues
                </h2>
              </div>
              <span className="text-xs text-slate-500">
                Choose a conversation, swap roles anytime, and practise your lines aloud.
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {levelDialogues.map((dlg) => {
                const isSelected = dlg.id === activeDialogue.id;
                return (
                  <button
                    key={dlg.id}
                    type="button"
                    disabled={audioControlsLocked}
                    onClick={() => handleSelectDialogue(dlg.id)}
                    className={`text-left rounded-xl border p-4 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-sky-600 ${
                      isSelected
                        ? 'border-sky-300 bg-sky-50/75 ring-1 ring-sky-200'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-sky-700">
                        Dialogue {dlg.number} · {dlg.roleA} &amp; {dlg.roleB}
                      </span>
                      <span className="text-xs text-slate-500 tabular-nums">
                        {dlg.turns.length} turns
                      </span>
                    </div>
                    <p className="mt-1 font-display text-base font-bold text-slate-900">
                      {dlg.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">{dlg.setting}</p>
                  </button>
                );
              })}
            </div>
          </section>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
            {/* Left Zone: Script Chat Bubbles + Safari-Safe Recording Controls */}
            <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 shadow-sm space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-semibold text-sky-700">{activeDialogue.level}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeDialogue.setting}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {dialogueUserTurns.length} Your Turn lines ({wordCount} words)
                    </span>
                  </div>
                  <h3 className="mt-1.5 font-display text-2xl font-bold text-slate-900">
                    {activeDialogue.title}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={audioControlsLocked}
                    onClick={() => void handlePlayFullConversation()}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                      isPlayingFullConversation
                        ? 'border-sky-600 bg-sky-600 text-white hover:bg-sky-700'
                        : 'border-sky-200 bg-sky-50 text-sky-900 hover:bg-sky-100'
                    }`}
                  >
                    {isPlayingFullConversation ? (
                      <>
                        <Square className="h-3.5 w-3.5 fill-current shrink-0" aria-hidden="true" />
                        <span>Stop Conversation</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Play Full Conversation</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={audioControlsLocked}
                    onClick={handleSwapDialogueRoles}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5 text-sky-600 shrink-0" aria-hidden="true" />
                    <span>Swap Roles</span>
                  </button>
                </div>
              </div>

              {/* Role & Voice Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-slate-600">
                    Partner (left): <strong className="text-slate-900">{dialoguePartnerRoleLabel}</strong>
                  </span>
                  <span className="text-slate-300" aria-hidden="true">|</span>
                  <span className="text-sky-800">
                    Your Turn (right): <strong className="text-sky-950">{dialogueUserRoleLabel}</strong>
                  </span>
                </div>

                <label className="inline-flex items-center gap-1.5">
                  <span className="text-slate-500 font-medium">Teacher Voice:</span>
                  <select
                    aria-label="Choose teacher voice accent"
                    disabled={audioControlsLocked}
                    value={selectedVoiceId}
                    onChange={(e) => onVoiceChange(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 focus-visible:outline-2 focus-visible:outline-sky-600 cursor-pointer disabled:opacity-55"
                  >
                    {voices.map((voice) => (
                      <option key={voice.id} value={voice.id}>
                        {voice.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Chat Bubbles Script */}
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5">
                {(() => {
                  let userTurnNumber = 0;
                  return activeDialogue.turns.map((turn) => {
                    const isUserTurn = turn.speaker === dialogueUserRole;
                    if (isUserTurn) {
                      userTurnNumber += 1;
                    }
                    const isTurnLoading = dialogueLoadingTurnId === turn.id;
                    const isTurnPlaying = dialoguePlayingTurnId === turn.id;
                    const speakerName = turn.speaker === 'A' ? activeDialogue.roleA : activeDialogue.roleB;

                    if (isUserTurn) {
                      return (
                        <div key={turn.id} className="flex justify-end">
                          <div
                            className={`w-full sm:max-w-[85%] rounded-2xl rounded-br-sm border px-4 py-3 shadow-2xs transition-colors ${
                              isTurnPlaying
                                ? 'border-sky-500 bg-sky-100 ring-2 ring-sky-300'
                                : phase === 'recording'
                                  ? 'border-sky-400 bg-sky-50 ring-1 ring-sky-200'
                                  : 'border-sky-300 bg-sky-50/90'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-sky-800">
                                <span className="inline-flex h-4 min-w-4 items-center justify-center rounded bg-sky-600 px-1 text-[10px] font-bold text-white tabular-nums">
                                  {userTurnNumber}
                                </span>
                                <span>Your Turn · {speakerName}</span>
                              </span>
                              {isTurnPlaying && (
                                <span className="text-[11px] font-semibold text-sky-700">
                                  Speaking...
                                </span>
                              )}
                            </div>
                            <p className="text-base sm:text-lg font-medium leading-relaxed text-slate-900">
                              {turn.text}
                            </p>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div key={turn.id} className="flex justify-start">
                        <div
                          className={`w-full sm:max-w-[85%] rounded-2xl rounded-bl-sm border px-4 py-3 shadow-2xs transition-colors ${
                            isTurnPlaying
                              ? 'border-amber-400 bg-amber-50/80 ring-2 ring-amber-300'
                              : 'border-slate-200 bg-white'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                              Partner · {speakerName}
                            </span>
                            <button
                              type="button"
                              disabled={audioControlsLocked}
                              onClick={() => handleHearPartnerTurn(turn)}
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                                isTurnPlaying && !isPlayingFullConversation
                                  ? 'border-sky-600 bg-sky-600 text-white'
                                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              {isTurnLoading ? (
                                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                              ) : isTurnPlaying && !isPlayingFullConversation ? (
                                <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                              ) : (
                                <Volume2 className="h-3 w-3 text-sky-600" aria-hidden="true" />
                              )}
                              <span>
                                {isTurnLoading
                                  ? 'Loading...'
                                  : isTurnPlaying && !isPlayingFullConversation
                                    ? 'Stop'
                                    : 'Hear'}
                              </span>
                            </button>
                          </div>
                          <p className="text-sm sm:text-base font-medium leading-relaxed text-slate-800">
                            {turn.text}
                          </p>
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>

              <p className="text-xs text-slate-600">
                <strong className="font-semibold text-slate-800">Teacher&apos;s Focus:</strong>{' '}
                {activeDialogue.focusSkill}
              </p>

              {/* Inline Error Alert */}
              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 p-4 flex items-start gap-3 text-sm text-rose-900"
                >
                  <AlertCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="font-semibold">Heads up</p>
                    <p className="mt-0.5 text-rose-800">{errorMessage}</p>
                    {errorDetails && (
                      <p className="mt-1.5 font-mono text-xs text-rose-700 break-words">
                        Server/API error: {errorDetails}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Safari-Safe Dialogue Recording Controls */}
              <div className="border-t border-slate-100 pt-5">
                {(phase === 'idle' || phase === 'ready' || phase === 'preparing') && (
                  <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-4 sm:p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h4 className="font-display text-base font-bold text-slate-900">
                        Ready to Practise Your Lines?
                      </h4>
                      <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                        Listen to your partner cues first, then record all {dialogueUserTurns.length} of your highlighted lines in order in one clear clip.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void startRecording()}
                      className="inline-flex items-center justify-center gap-2 rounded-lg bg-sky-600 px-5 py-3 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-sky-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Mic className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Record My Lines</span>
                    </button>
                  </div>
                )}

                {phase === 'recording' && (
                  <div className="space-y-4">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-3">
                        <span className="inline-flex h-3 w-3 rounded-full bg-rose-600 animate-pulse" aria-hidden="true" />
                        <div>
                          <h4 className="font-display text-base font-semibold text-slate-900">
                            Recording Your Lines (Turns 1–{dialogueUserTurns.length})
                          </h4>
                          <p className="text-xs text-slate-500 tabular-nums">
                            {formatSeconds(recordElapsed)} / {formatSeconds(MAX_RECORD_SECONDS)} max · Audio playback paused for clean mic input
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => resetSession('idle')}
                          className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={serverStatus !== 'ready'}
                          onClick={handleStopAndCheckDialogue}
                          className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                          <span>{serverStatus === 'ready' ? 'Stop & Check' : 'Warming up...'}</span>
                        </button>
                      </div>
                    </div>

                    <LiveSoundBar stream={mediaStream} isRecording={phase === 'recording'} />

                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full bg-rose-500 transition-all duration-300"
                        style={{ width: `${recordPercent}%` }}
                      />
                    </div>
                  </div>
                )}

                {phase === 'review' && (
                  <div className="space-y-4">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h4 className="font-display text-base font-semibold text-slate-900">
                          Recording Saved ({formatSeconds(recordElapsed)})
                        </h4>
                        <p className="text-sm text-slate-600 mt-0.5">
                          Listen to your recording or submit your {dialogueUserTurns.length} lines for scoring.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 shrink-0">
                        <button
                          type="button"
                          onClick={() => void startRecording()}
                          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <RotateCcw className="h-4 w-4" aria-hidden="true" />
                          Re-record
                        </button>
                        <button
                          type="button"
                          disabled={serverStatus !== 'ready'}
                          onClick={() => void submitAudioForGrading()}
                          className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-700 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Send className="h-4 w-4" aria-hidden="true" />
                          {serverStatus === 'ready' ? 'Check My Lines' : 'Warming up...'}
                        </button>
                      </div>
                    </div>

                    {recordedAudioUrl && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <audio controls src={recordedAudioUrl} className="h-10 w-full" />
                      </div>
                    )}
                  </div>
                )}

                {phase === 'grading' && (
                  <SpeechAnalysisMeter
                    mode="read-aloud"
                    statusHint={gradingStep}
                    completed={gradingDone}
                  />
                )}
              </div>
            </section>

            {/* Right Zone: Dialogue Tips & Grading Rubric */}
            <aside className="lg:col-span-5 space-y-6">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-900">
                    How Partner Dialogue Practice Works
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Clean, echo-free speaking practice on tablets, Safari, Chrome, and mobile.
                  </p>
                </div>

                <ol className="space-y-3 border-t border-slate-100 pt-4 text-xs sm:text-sm text-slate-700">
                  <li className="flex items-start gap-2.5">
                    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-100 text-xs font-bold text-sky-800">
                      1
                    </span>
                    <span>
                      Tap <strong>Play Full Conversation</strong> or <strong>Hear</strong> on any partner bubble to learn the rhythm and tone.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-100 text-xs font-bold text-sky-800">
                      2
                    </span>
                    <span>
                      Use <strong>Swap Roles</strong> whenever you want to practise the other speaker&apos;s lines.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-100 text-xs font-bold text-sky-800">
                      3
                    </span>
                    <span>
                      Tap <strong>Record My Lines</strong>, read your numbered blue bubbles (1–{dialogueUserTurns.length}) in order, then tap <strong>Stop &amp; Check</strong> for instant feedback.
                    </span>
                  </li>
                </ol>
              </div>

              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="p-5 sm:p-6 space-y-4">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-slate-900">
                      How Your Dialogue Lines Are Graded
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Only your highlighted lines are checked out of 10.
                    </p>
                  </div>

                  <div className="space-y-3 border-t border-slate-100 pt-4 text-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-slate-900">01. Pronunciation</p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          Clear vowels and crisp word endings (-t, -d, -s, -k, -ed).
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-slate-500 tabular-nums shrink-0">
                        / 10
                      </span>
                    </div>

                    <div className="flex items-start justify-between gap-3 border-t border-slate-100 pt-3">
                      <div>
                        <p className="font-semibold text-slate-900">02. Intonation &amp; Expression</p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          Friendly conversational tone, rising questions (?), and warm energy (!).
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-slate-500 tabular-nums shrink-0">
                        / 10
                      </span>
                    </div>

                    <div className="flex items-start justify-between gap-3 border-t border-slate-100 pt-3">
                      <div>
                        <p className="font-semibold text-slate-900">03. Punctuation &amp; Pacing</p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          Natural conversational speed with clear pauses between turns.
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-slate-500 tabular-nums shrink-0">
                        / 10
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </aside>
          </div>
        </div>
      ) : (
        <>
          {passagesSelectorContent}

          {/* Compact Collapsible Warm-Up: Tongue Twisters Card */}
      {levelTwisters.length > 0 && (
        <section
          aria-label="Tongue Twister Warm-Ups"
          className="rounded-2xl border border-amber-200/90 bg-gradient-to-br from-amber-50/75 via-white to-sky-50/40 p-4 sm:p-5 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-700 shrink-0">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-sm sm:text-base font-bold text-slate-900">
                    Warm-Up: Tongue Twisters
                  </h2>
                  <span className="text-xs font-semibold text-amber-800">
                    {passage.level} · {levelTwisters.length} Pronunciation Drills
                  </span>
                </div>
                <p className="text-xs text-slate-600 truncate">
                  Listen slow or normal first, then tap Practice Now to warm up your voice.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {activeTwister && (
                <button
                  type="button"
                  disabled={audioControlsLocked}
                  onClick={handleExitTwister}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800 transition-colors hover:bg-sky-100 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Back to Passage</span>
                </button>
              )}
              <button
                type="button"
                aria-expanded={twistersOpen}
                onClick={() => setTwistersOpen((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <span>{twistersOpen ? 'Hide' : 'Show'}</span>
                {twistersOpen ? (
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {twistersOpen && (
            <div className="mt-3.5 grid grid-cols-1 gap-3 md:grid-cols-2 border-t border-amber-200/60 pt-3.5">
              {levelTwisters.map((twister) => {
                const slowKey = `${twister.id}:slow`;
                const normalKey = `${twister.id}:normal`;
                const isSlowLoading = loadingTwisterKey === slowKey;
                const isSlowPlaying = playingTwisterKey === slowKey;
                const isNormalLoading = loadingTwisterKey === normalKey;
                const isNormalPlaying = playingTwisterKey === normalKey;
                const isActive = activeTwister?.id === twister.id;

                return (
                  <div
                    key={twister.id}
                    className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition-colors ${
                      isActive
                        ? 'border-sky-300 bg-sky-50/50 ring-1 ring-sky-200'
                        : 'border-slate-200/90 bg-white'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-display text-sm font-bold text-slate-900">
                          {twister.title}
                        </h3>
                        <span className="rounded-md border border-amber-200 bg-amber-50/90 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                          {twister.focusTag}
                        </span>
                      </div>
                      <p className="text-sm font-medium leading-relaxed text-slate-800">
                        {twister.text}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        disabled={audioControlsLocked}
                        onClick={() => handlePlayTwister(twister, 'slow')}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                          isSlowPlaying
                            ? 'border-sky-600 bg-sky-600 text-white hover:bg-sky-700'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {isSlowLoading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
                        ) : isSlowPlaying ? (
                          <Square className="h-3 w-3 fill-current shrink-0" aria-hidden="true" />
                        ) : (
                          <Volume2 className="h-3.5 w-3.5 shrink-0 text-sky-600" aria-hidden="true" />
                        )}
                        <span>
                          {isSlowLoading ? 'Loading...' : isSlowPlaying ? 'Stop' : 'Hear Slow'}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={audioControlsLocked}
                        onClick={() => handlePlayTwister(twister, 'normal')}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                          isNormalPlaying
                            ? 'border-sky-600 bg-sky-600 text-white hover:bg-sky-700'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {isNormalLoading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
                        ) : isNormalPlaying ? (
                          <Square className="h-3 w-3 fill-current shrink-0" aria-hidden="true" />
                        ) : (
                          <Volume2 className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
                        )}
                        <span>
                          {isNormalLoading ? 'Loading...' : isNormalPlaying ? 'Stop' : 'Hear Normal'}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={audioControlsLocked}
                        onClick={() => handlePracticeTwister(twister)}
                        className={`ml-auto inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                          isActive
                            ? 'bg-sky-700 text-white shadow-xs'
                            : 'bg-sky-600 text-white hover:bg-sky-700 shadow-2xs'
                        }`}
                      >
                        <Mic className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{isActive ? 'Practising' : 'Practice Now'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
      {/* Left Zone (62%): Reading Passage & Timer / Recorder Stage */}
      <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-sky-700">{effectivePassage.level}</span>
              <span aria-hidden="true">·</span>
              <span>{effectivePassage.topic}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{wordCount} words</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {punctCounts.commas} commas, {punctCounts.periods} periods, {punctCounts.expressive} !/?
              </span>
            </div>
            <h2 className="mt-1.5 font-display text-2xl font-bold text-slate-900">
              {effectivePassage.title}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {activeTwister ? (
              <button
                type="button"
                disabled={audioControlsLocked}
                onClick={handleExitTwister}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back to Passage</span>
              </button>
            ) : (
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <BookOpen className="h-4 w-4 text-sky-600" aria-hidden="true" />
                <span>Read every word clearly</span>
              </div>
            )}
          </div>
        </div>

        {/* Passage Text Display */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 sm:p-6">
          <p className="text-xl sm:text-2xl leading-[1.8] font-medium text-slate-900">
            {effectivePassage.text}
          </p>
        </div>

        <div className="space-y-3">
          <p className="text-xs text-slate-600">
            <strong className="font-semibold text-slate-800">Teacher&apos;s Focus:</strong>{' '}
            {effectivePassage.focusSkill}
          </p>

          {phase !== 'recording' && phase !== 'grading' && (
            <ModelReadingPlayer
              text={effectivePassage.text}
              buttonLabel="🔊 Hear Model Reading"
              helperTag="Practice Aid"
              voices={voices}
              selectedVoiceId={selectedVoiceId}
              onVoiceChange={onVoiceChange}
              compact
            />
          )}
        </div>

        {/* Inline Error Alert */}
        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 p-4 flex items-start gap-3 text-sm text-rose-900"
          >
            <AlertCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-semibold">Heads up</p>
              <p className="mt-0.5 text-rose-800">{errorMessage}</p>
              {errorDetails && (
                <p className="mt-1.5 font-mono text-xs text-rose-700 break-words">
                  Server/API error: {errorDetails}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Interactive Controls Area by Phase */}
        <div className="border-t border-slate-100 pt-6">
          {phase === 'idle' && (
            <div className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-900">
                    Step 1: Choose Silent Prep Time
                  </h3>
                  <p className="text-sm text-slate-600 mt-0.5">
                    Pick up to 2 minutes to read silently first, or skip straight to the Ready screen.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={handleStartPrep}
                    className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Clock className="h-4 w-4" aria-hidden="true" />
                    {prepDuration === 0 ? 'Start Practice' : `Start ${activePrepOptionLabel} Prep`}
                  </button>
                  <button
                    type="button"
                    onClick={handleSkipTimer}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-400 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <SkipForward className="h-4 w-4" aria-hidden="true" />
                    Skip Timer
                  </button>
                </div>
              </div>

              <div
                className="flex flex-wrap items-center gap-2"
                role="group"
                aria-label="Choose silent preparation duration"
              >
                {PREP_OPTIONS.map((option) => {
                  const isSelected = prepDuration === option.seconds;
                  return (
                    <button
                      key={option.seconds}
                      type="button"
                      onClick={() => {
                        setPrepDuration(option.seconds);
                        setPrepTotalSeconds(option.seconds);
                        setPrepRemaining(option.seconds);
                      }}
                      className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-sky-600 ${
                        isSelected
                          ? 'border-sky-600 bg-sky-50 text-sky-800 shadow-xs'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {phase === 'preparing' && (
            <div className="space-y-4">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-4">
                  <div className="flex h-16 w-20 items-center justify-center rounded-xl border border-sky-200 bg-sky-50 shrink-0">
                    <span className="font-display text-xl font-bold text-sky-700 tabular-nums">
                      {formatSeconds(prepRemaining)}
                    </span>
                  </div>
                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-900">
                      Silent Preparation Timer
                    </h3>
                    <p className="text-sm text-slate-600">
                      Practise quietly in your head. You will hear a soft chime before recording begins.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPrepPaused((p) => !p)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {prepPaused ? (
                      <>
                        <Play className="h-4 w-4" aria-hidden="true" />
                        Resume
                      </>
                    ) : (
                      <>
                        <Pause className="h-4 w-4" aria-hidden="true" />
                        Pause
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleSkipTimer}
                    className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <SkipForward className="h-4 w-4" aria-hidden="true" />
                    Skip Timer
                  </button>
                </div>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full bg-sky-500 transition-all duration-300"
                  style={{ width: `${prepPercent}%` }}
                />
              </div>
            </div>
          )}

          {phase === 'ready' && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    Ready to Record?
                  </h3>
                  <p className="text-sm text-slate-600 mt-0.5">
                    Take a calm breath. Your microphone only turns on when you click the button below (up to 2 minutes).
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={handleExtraPrep}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Clock className="h-4 w-4" aria-hidden="true" />
                  +15s More Prep
                </button>
                <button
                  type="button"
                  onClick={() => void startRecording()}
                  className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-5 py-3 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-sky-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>🎤 Yes, I&apos;m Ready — Start Recording</span>
                </button>
              </div>
            </div>
          )}

          {phase === 'recording' && (
            <div className="space-y-4">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-3 w-3 rounded-full bg-rose-600 animate-pulse" aria-hidden="true" />
                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-900">
                      Recording Your Voice
                    </h3>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {formatSeconds(recordElapsed)} / {formatSeconds(MAX_RECORD_SECONDS)} max
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => resetSession('ready')}
                    className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={stopRecording}
                    className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                    Finish Recording
                  </button>
                </div>
              </div>

              <LiveSoundBar stream={mediaStream} isRecording={phase === 'recording'} />

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full bg-rose-500 transition-all duration-300"
                  style={{ width: `${recordPercent}%` }}
                />
              </div>
            </div>
          )}

          {phase === 'review' && (
            <div className="space-y-4">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-900">
                    Recording Saved ({formatSeconds(recordElapsed)})
                  </h3>
                  <p className="text-sm text-slate-600 mt-0.5">
                    Listen to your reading or submit it now for your star rating and tips.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => void startRecording()}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    Re-record
                  </button>
                  <button
                    type="button"
                    disabled={!zeroAiMode && serverStatus !== 'ready'}
                    onClick={() => void submitAudioForGrading()}
                    className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-700 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    {zeroAiMode
                      ? 'Complete On-Device Check'
                      : serverStatus === 'ready'
                        ? 'Submit for Grading'
                        : 'Warming up...'}
                  </button>
                </div>
              </div>

              {recordedAudioUrl && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <audio controls src={recordedAudioUrl} className="h-10 w-full" />
                </div>
              )}
            </div>
          )}

          {phase === 'grading' && (
            <SpeechAnalysisMeter
              mode="read-aloud"
              statusHint={gradingStep}
              completed={gradingDone}
            />
          )}
        </div>
      </section>

      {/* Right Zone (38%): Optional Mission Helper + Exam Rubric Deck */}
      <aside id="rubric" className="lg:col-span-5 space-y-6">
        {asideTopContent}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {showHarbourIllustration && (
            <div className="aspect-[4/3] w-full bg-sky-50 overflow-hidden border-b border-slate-100">
              <ReadAloudStorybookSvg />
            </div>
          )}

          <div className="p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                How Your Reading Is Graded
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Each skill is scored out of 10, just like school oral assessments.
              </p>
            </div>

            <div className="space-y-3 border-t border-slate-100 pt-4 text-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-900">01. Pronunciation</p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Clear vowels and crisp word endings (-t, -d, -s, -k, -ed).
                  </p>
                </div>
                <span className="text-xs font-semibold text-slate-500 tabular-nums shrink-0">
                  / 10
                </span>
              </div>

              <div className="flex items-start justify-between gap-3 border-t border-slate-100 pt-3">
                <div>
                  <p className="font-semibold text-slate-900">02. Intonation &amp; Expression</p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Natural rise and fall for questions (?) and lively energy for (!).
                  </p>
                </div>
                <span className="text-xs font-semibold text-slate-500 tabular-nums shrink-0">
                  / 10
                </span>
              </div>

              <div className="flex items-start justify-between gap-3 border-t border-slate-100 pt-3">
                <div>
                  <p className="font-semibold text-slate-900">03. Punctuation &amp; Pacing</p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Steady reading speed with clear pauses at commas and full stops.
                  </p>
                </div>
                <span className="text-xs font-semibold text-slate-500 tabular-nums shrink-0">
                  / 10
                </span>
              </div>
            </div>
          </div>
        </div>
      </aside>
      </div>
        </>
      )}
    </div>
  );
}
