import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type ClipboardEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Clock,
  Eye,
  EyeOff,
  FileText,
  Home,
  Image as ImageIcon,
  Keyboard,
  ListChecks,
  Loader2,
  Mic,
  Pause,
  Pencil,
  Play,
  Repeat,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Star,
  Trash2,
  Trophy,
  Volume2,
  Wand2,
} from 'lucide-react';
import { DICTATION_SAMPLES } from '../data/dictationSamples';
import { LEVEL_INFO } from '../data/passages';
import type {
  DictationErrorTag,
  DictationGradeResult,
  DictationMistake,
  DictationMode,
  DictationSample,
  DictationSubmissionType,
  DictationWordDiff,
} from '../types/dictation';
import type { EvaluationResult, Level, VoiceOption } from '../types/readAloud';
import { apiFetch } from '../utils/accessCode';
import { compressImageToJpeg } from '../utils/imageCompress';
import {
  DEFAULT_VOICE_OPTIONS,
  getSpeechEpoch,
  prefetchAiTtsClip,
  registerAudioStopper,
  speakPhrasedChunks,
  speakText,
  speakWithAiTts,
  stopSpeaking,
} from '../utils/speech';
import { analyzeDictationAttempt, type DictationCoachSummary } from '../utils/dictationErrorCoach';
import type { SavedDictation } from '../utils/studentProgress';
import { LiveSoundBar } from './LiveSoundBar';
import { blobToBase64, normalizeClientAudioMimeType } from './ReadAloudStudio';
import { SpeechAnalysisMeter } from './SpeechAnalysisMeter';
import { LevelRubricBadge } from './SpokenFeedbackExtras';
import { StarRating } from './StarRating';
import { SummaryCardModal, type SummaryCardData } from './SummaryCardModal';

export interface DictationDraftLaunch {
  savedId?: string;
  title: string;
  level: Level;
  mode: DictationMode;
  text: string;
  openInEditor: boolean;
  nonce: number;
}

interface DictationCoachProps {
  selectedLevel: Level;
  serverStatus: 'warming' | 'ready' | 'error';
  voices: VoiceOption[];
  selectedVoiceId: string;
  onVoiceChange: (voiceId: string) => void;
  onBackToHome?: () => void;
  savedDictations: SavedDictation[];
  initialDraft?: DictationDraftLaunch | null;
  onSaveCustomDictation: (input: {
    id?: string;
    title: string;
    level: Level;
    mode: DictationMode;
    text: string;
  }) => SavedDictation | undefined;
  onDeleteSavedDictation: (id: string) => void;
  streakDays?: number;
  onClaimFixItBonus?: () => number;
  onRecordAttempt: (
    attempt: {
      activity: 'dictation';
      level: Level;
      title: string;
      scoreOutOf10: number;
      stars?: number;
      accuracyPercent?: number;
      note?: string;
    },
    savedMatch?: {
      id?: string;
      level: Level;
      mode: DictationMode;
      title: string;
    },
  ) => { starsEarned: number; isPersonalBest: boolean } | void;
  zeroAiMode?: boolean;
}

type SetupTab = 'samples' | 'saved' | 'paste' | 'photo';
type DictationStep = 1 | 2 | 3;
type ActivePass = 1 | 2 | 3;
type AutoPauseSeconds = 3 | 5 | 8;
type Pass2PhaseNote = 'idle' | 'speaking' | 'repeat-gap' | 'writing-pause';
type BonusRecordPhase = 'idle' | 'recording' | 'review' | 'grading' | 'results';

const MAX_BONUS_RECORD_SECONDS = 120;

const ERROR_TAG_STYLES: Record<
  DictationErrorTag,
  { badge: string; shortLabel: string }
> = {
  'missing-ed-s': {
    badge: 'border-rose-200 bg-rose-50 text-rose-800',
    shortLabel: 'Dropped -ed/-s',
  },
  'silent-letter': {
    badge: 'border-purple-200 bg-purple-50 text-purple-800',
    shortLabel: 'Silent Letter',
  },
  'vowel-swap': {
    badge: 'border-amber-200 bg-amber-50 text-amber-800',
    shortLabel: 'Vowel Swap',
  },
  'consonant-swap': {
    badge: 'border-orange-200 bg-orange-50 text-orange-800',
    shortLabel: 'Consonant Swap',
  },
  'capital-punctuation': {
    badge: 'border-sky-200 bg-sky-50 text-sky-800',
    shortLabel: 'Capital / Punctuation',
  },
  'missing-or-extra-word': {
    badge: 'border-slate-300 bg-slate-100 text-slate-800',
    shortLabel: 'Missing / Extra Word',
  },
  spelling: {
    badge: 'border-indigo-200 bg-indigo-50 text-indigo-800',
    shortLabel: 'Spelling',
  },
};

function isLowerPrimaryLevel(level: Level): boolean {
  return level === 'P1' || level === 'P2' || level === 'P3';
}

function detectDictationModeFromText(rawText: string): DictationMode {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    return 'passage';
  }
  const hasSentenceEnding = /[.!?]/.test(rawText);
  if (!hasSentenceEnding) {
    return 'word-list';
  }
  const shortNoPunctLines = lines.filter(
    (line) => line.split(/\s+/).length <= 5 && !/[.!?]$/.test(line),
  );
  if (shortNoPunctLines.length >= Math.ceil(lines.length * 0.75)) {
    return 'word-list';
  }
  return 'passage';
}

function cleanWordListItem(rawLine: string): string {
  return rawLine
    .replace(/^\s*(?:\(\d+\)|\d+[.)]|[•\-*])\s*/, '')
    .trim();
}

const PASSAGE_FILLER_WORDS = new Set([
  'about',
  'after',
  'also',
  'because',
  'been',
  'before',
  'could',
  'down',
  'each',
  'even',
  'every',
  'from',
  'have',
  'here',
  'hers',
  'into',
  'just',
  'many',
  'mine',
  'more',
  'most',
  'much',
  'only',
  'other',
  'ours',
  'over',
  'should',
  'some',
  'such',
  'than',
  'that',
  'their',
  'them',
  'then',
  'there',
  'these',
  'they',
  'this',
  'those',
  'under',
  'very',
  'well',
  'were',
  'what',
  'when',
  'where',
  'which',
  'while',
  'will',
  'with',
  'would',
  'your',
]);

function extractWarmUpWords(rawText: string, mode: DictationMode): string[] {
  const seen = new Set<string>();

  if (mode === 'word-list') {
    const items = rawText
      .split(/\r?\n/)
      .map(cleanWordListItem)
      .filter(Boolean);
    const result: string[] = [];
    for (const item of items) {
      const key = item.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(item);
    }
    return result;
  }

  const tokens = rawText
    .split(/\s+/)
    .map((t) =>
      t
        .replace(/^[^A-Za-z0-9'’‘-]+|[^A-Za-z0-9'’‘-]+$/g, '')
        .replace(/[’‘]/g, "'")
        .trim(),
    )
    .filter((t) => /[A-Za-z]/.test(t));

  const primary: string[] = [];
  for (const token of tokens) {
    const lettersOnly = token.replace(/[^A-Za-z]/g, '');
    const lower = token.toLowerCase();
    if (lettersOnly.length <= 3 || PASSAGE_FILLER_WORDS.has(lower)) continue;
    if (seen.has(lower)) continue;
    seen.add(lower);
    primary.push(token);
    if (primary.length >= 12) break;
  }

  if (primary.length >= 3) {
    return primary;
  }

  // Fallback for very short lower-primary passages: include 3-letter content words too
  const fallback = [...primary];
  for (const token of tokens) {
    const lettersOnly = token.replace(/[^A-Za-z]/g, '');
    const lower = token.toLowerCase();
    if (lettersOnly.length < 3 || PASSAGE_FILLER_WORDS.has(lower)) continue;
    if (seen.has(lower)) continue;
    seen.add(lower);
    fallback.push(token);
    if (fallback.length >= 12) break;
  }
  return fallback;
}

function splitPassageIntoChunks(rawText: string): string[] {
  const normalized = rawText.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];

  const sentences = normalized
    .split(/(?<=[.!?]["'”’)]?)\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];

  for (const sentence of sentences) {
    const words = sentence.split(/\s+/).filter(Boolean);
    if (words.length <= 7) {
      chunks.push(sentence);
      continue;
    }

    // Split longer sentences along commas/semicolons while keeping tiny fragments attached
    const rawClauses = sentence
      .split(/(?<=[,;]["'”’)]?)\s+/)
      .map((c) => c.trim())
      .filter(Boolean);

    if (rawClauses.length <= 1) {
      chunks.push(sentence);
      continue;
    }

    let buffer = '';
    for (let i = 0; i < rawClauses.length; i++) {
      const clause = rawClauses[i];
      const candidate = buffer ? `${buffer} ${clause}` : clause;
      const wordCount = candidate.split(/\s+/).filter(Boolean).length;
      const isLast = i === rawClauses.length - 1;

      if (wordCount < 3 && !isLast) {
        buffer = candidate;
      } else {
        chunks.push(candidate);
        buffer = '';
      }
    }
    if (buffer) {
      if (chunks.length > 0 && buffer.split(/\s+/).filter(Boolean).length < 3) {
        chunks[chunks.length - 1] = `${chunks[chunks.length - 1]} ${buffer}`;
      } else {
        chunks.push(buffer);
      }
    }
  }

  return chunks.length > 0 ? chunks : [normalized];
}

function buildPass2Items(
  targetText: string,
  mode: DictationMode,
): Array<{ displayLabel: string; rawText: string }> {
  if (mode === 'word-list') {
    const lines = targetText
      .split(/\r?\n/)
      .map(cleanWordListItem)
      .filter(Boolean);
    return lines.map((item, idx) => ({
      displayLabel: `Item ${idx + 1}`,
      rawText: item,
    }));
  }

  return splitPassageIntoChunks(targetText).map((chunk, idx) => ({
    displayLabel: `Part ${idx + 1}`,
    rawText: chunk,
  }));
}

function applySpokenPunctuation(text: string): string {
  return text
    .replace(/["“”]/g, '')
    .replace(
      /\b(?:Mr|Mrs|Ms|Dr|No|St)\.|(?:\d+\.\d+)|\b(?:a\.m\.|p\.m\.|e\.g\.|i\.e\.)|\.{2,}|([.?!,;:])/gi,
      (match, punct?: string) => {
        if (!punct) {
          return /^\.{2,}$/.test(match) ? ', ' : match;
        }
        switch (punct) {
          case ',':
            return ', comma, ';
          case ';':
            return ', semicolon, ';
          case ':':
            return ', colon, ';
          case '?':
            return ', question mark. ';
          case '!':
            return ', exclamation mark. ';
          case '.':
            return ', full stop. ';
          default:
            return match;
        }
      },
    )
    .replace(/,\s*,+/g, ',')
    .replace(/,\s*$/g, '.')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildFullPassSpeechSegments(
  targetText: string,
  mode: DictationMode,
  includeSpokenPunctuation: boolean,
  numberWordListItems: boolean,
): string[] {
  if (mode === 'word-list') {
    const items = targetText
      .split(/\r?\n/)
      .map(cleanWordListItem)
      .filter(Boolean);
    const full = items
      .map((item, idx) => (numberWordListItems ? `Number ${idx + 1}, ${item}.` : `${item}.`))
      .join(' ')
      .trim();
    if (!full) return [];
    if (full.length <= 1400) return [full];

    // Group into <=1350-char segments for /api/tts safety
    const segments: string[] = [];
    let current = '';
    for (let i = 0; i < items.length; i++) {
      const piece = numberWordListItems ? `Number ${i + 1}, ${items[i]}.` : `${items[i]}.`;
      const next = current ? `${current} ${piece}` : piece;
      if (next.length > 1350 && current) {
        segments.push(current);
        current = piece;
      } else {
        current = next;
      }
    }
    if (current) segments.push(current);
    return segments.map((s) => s.trim()).filter(Boolean);
  }

  const transformed = includeSpokenPunctuation
    ? applySpokenPunctuation(targetText)
    : targetText.replace(/\s+/g, ' ').trim();

  if (!transformed) return [];
  if (transformed.length <= 1400) return [transformed];

  const chunks = splitPassageIntoChunks(targetText)
    .map((c) => (includeSpokenPunctuation ? applySpokenPunctuation(c) : c.trim()))
    .filter(Boolean);
  const segments: string[] = [];
  let current = '';
  for (const chunk of chunks) {
    const next = current ? `${current} ${chunk}` : chunk;
    if (next.length > 1350 && current) {
      segments.push(current);
      current = chunk;
    } else {
      current = next;
    }
  }
  if (current) segments.push(current);
  return segments.map((s) => s.trim()).filter(Boolean);
}

function countWordsSimple(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

function formatSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getFixTarget(mistake: DictationMistake): string {
  const raw = mistake.targetWord.trim();
  if (!raw || mistake.tag === 'capital-punctuation') return raw;
  const stripped = raw.replace(/^[.,!?;:"'“”‘’()[\]]+|[.,!?;:"'“”‘’()[\]]+$/g, '').trim();
  return stripped || raw;
}

function formatPass2SpokenChunk(
  rawText: string,
  idx: number,
  mode: DictationMode,
  includeSpokenPunctuation: boolean,
): string {
  const trimmed = rawText.trim();
  if (!trimmed) return '';
  if (mode === 'word-list') {
    return `Number ${idx + 1}... ${trimmed}`;
  }
  if (includeSpokenPunctuation) {
    return applySpokenPunctuation(trimmed);
  }
  return trimmed;
}

export function DictationCoach({
  selectedLevel,
  serverStatus,
  voices,
  selectedVoiceId,
  onVoiceChange,
  onBackToHome,
  savedDictations,
  initialDraft,
  onSaveCustomDictation,
  onDeleteSavedDictation,
  streakDays = 1,
  onClaimFixItBonus,
  onRecordAttempt,
  zeroAiMode = true,
}: DictationCoachProps) {
  // Step & setup state
  const [step, setStep] = useState<DictationStep>(1);
  const [setupTab, setSetupTab] = useState<SetupTab>('samples');
  const [offlineCoachSummary, setOfflineCoachSummary] = useState<DictationCoachSummary | null>(null);
  const [scaffoldSpeedLabel, setScaffoldSpeedLabel] = useState<string | null>(null);
  const [dictationTitle, setDictationTitle] = useState<string>('');
  const [dictationMode, setDictationMode] = useState<DictationMode>('passage');
  const [targetText, setTargetText] = useState<string>('');
  const [activeSavedId, setActiveSavedId] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [spokenPunctuation, setSpokenPunctuation] = useState<boolean>(() =>
    isLowerPrimaryLevel(selectedLevel),
  );

  // Handout OCR upload state (Step 1 Tab C)
  const [handoutLoading, setHandoutLoading] = useState<boolean>(false);
  const [handoutError, setHandoutError] = useState<string | null>(null);
  const [handoutNotice, setHandoutNotice] = useState<string | null>(null);
  const [handoutPreviewUrl, setHandoutPreviewUrl] = useState<string | null>(null);

  // Warm-Up (pre-test Study First) state
  const [warmupActive, setWarmupActive] = useState<boolean>(false);
  const [warmupSecondsLeft, setWarmupSecondsLeft] = useState<number>(30);
  const [warmupTimed, setWarmupTimed] = useState<boolean>(true);
  const [warmupLoadingWord, setWarmupLoadingWord] = useState<string | null>(null);
  const [warmupSpeakingWord, setWarmupSpeakingWord] = useState<string | null>(null);

  // Step 2: Teacher peek & 3-pass reader state
  const [peekConfirmOpen, setPeekConfirmOpen] = useState<boolean>(false);
  const [teacherPeekVisible, setTeacherPeekVisible] = useState<boolean>(false);
  const [activePass, setActivePass] = useState<ActivePass>(1);
  const [ttsLoading, setTtsLoading] = useState<boolean>(false);
  const [ttsPlaying, setTtsPlaying] = useState<boolean>(false);
  const [voiceSource, setVoiceSource] = useState<'ai' | 'fallback' | null>(null);

  // Pass 2 chunk playback state (hands-free auto-advance ON by default, 5s Normal default)
  const [pass2Index, setPass2Index] = useState<number>(0);
  const [pass2AutoPause, setPass2AutoPause] = useState<AutoPauseSeconds>(5);
  const [pass2AutoAdvance, setPass2AutoAdvance] = useState<boolean>(true);
  const [pass2RepeatEach, setPass2RepeatEach] = useState<boolean>(false);
  const [pass2RepeatRound, setPass2RepeatRound] = useState<1 | 2>(1);
  const [pass2Running, setPass2Running] = useState<boolean>(false);
  const [pass2Paused, setPass2Paused] = useState<boolean>(false);
  const [pass2Completed, setPass2Completed] = useState<boolean>(false);
  const [pass2PhaseNote, setPass2PhaseNote] = useState<Pass2PhaseNote>('idle');
  const [pass2Countdown, setPass2Countdown] = useState<number | null>(null);

  // Step 2: Student submission state
  const [submissionType, setSubmissionType] = useState<DictationSubmissionType>('typed');

  useEffect(() => {
    if (!zeroAiMode) return;
    setSetupTab((prev) => (prev === 'photo' ? 'samples' : prev));
    setSubmissionType((prev) => (prev === 'photo' ? 'typed' : prev));
  }, [zeroAiMode]);
  const [typedText, setTypedText] = useState<string>('');
  const [paperImageBase64, setPaperImageBase64] = useState<string | null>(null);
  const [paperImageMime, setPaperImageMime] = useState<string>('image/jpeg');
  const [paperPreviewUrl, setPaperPreviewUrl] = useState<string | null>(null);
  const [paperCompressing, setPaperCompressing] = useState<boolean>(false);
  const [gradeLoading, setGradeLoading] = useState<boolean>(false);
  const [step2Error, setStep2Error] = useState<string | null>(null);
  const [step2ErrorDetails, setStep2ErrorDetails] = useState<string | null>(null);

  // Step 3: Results & Corrections / Fix-It state
  const [gradeResult, setGradeResult] = useState<DictationGradeResult | null>(null);
  const [fixCounts, setFixCounts] = useState<Record<string, number>>({});
  const [fixInputs, setFixInputs] = useState<Record<string, string>>({});
  const [fixHints, setFixHints] = useState<Record<string, string | null>>({});
  const [paperCheckedFixes, setPaperCheckedFixes] = useState<Record<string, boolean>>({});
  const [paperTypingExpanded, setPaperTypingExpanded] = useState<Record<string, boolean>>({});
  const [hearingMistakeId, setHearingMistakeId] = useState<string | null>(null);
  const [loadingMistakeId, setLoadingMistakeId] = useState<string | null>(null);
  const [sessionStarsEarned, setSessionStarsEarned] = useState<number>(10);
  const [sessionPersonalBest, setSessionPersonalBest] = useState<boolean>(false);
  const [sessionFixItBonusClaimed, setSessionFixItBonusClaimed] = useState<boolean>(false);
  const [summaryCardOpen, setSummaryCardOpen] = useState<boolean>(false);

  // Step 3: Bonus Read Aloud state
  const [bonusPhase, setBonusPhase] = useState<BonusRecordPhase>('idle');
  const [bonusElapsed, setBonusElapsed] = useState<number>(0);
  const [bonusStream, setBonusStream] = useState<MediaStream | null>(null);
  const [bonusBlob, setBonusBlob] = useState<Blob | null>(null);
  const [bonusMime, setBonusMime] = useState<string>('audio/webm');
  const [bonusAudioUrl, setBonusAudioUrl] = useState<string | null>(null);
  const [bonusGradingStep, setBonusGradingStep] = useState<string | null>(null);
  const [bonusDone, setBonusDone] = useState<boolean>(false);
  const [bonusResult, setBonusResult] = useState<EvaluationResult | null>(null);
  const [bonusError, setBonusError] = useState<string | null>(null);

  // Refs for clean timers, async playback, and MediaRecorder lifecycle
  const mountedRef = useRef<boolean>(true);
  const playbackRunIdRef = useRef<number>(0);
  const suppressStopperRef = useRef<boolean>(false);
  const pass2RunningRef = useRef<boolean>(false);
  const pass2AutoPauseRef = useRef<AutoPauseSeconds>(5);
  const pass2AutoAdvanceRef = useRef<boolean>(true);
  const pass2RepeatEachRef = useRef<boolean>(false);
  const pass2IndexRef = useRef<number>(0);
  const pass2TimerRef = useRef<number | null>(null);
  const typingTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const shouldFocusTypingRef = useRef<boolean>(false);
  const handoutInputRef = useRef<HTMLInputElement | null>(null);
  const paperInputRef = useRef<HTMLInputElement | null>(null);
  const extractControllerRef = useRef<AbortController | null>(null);
  const gradeControllerRef = useRef<AbortController | null>(null);
  const pass2PrefetchControllerRef = useRef<AbortController | null>(null);
  const prevLevelRef = useRef<Level>(selectedLevel);
  const handledDraftNonceRef = useRef<number | null>(null);

  const bonusRecorderRef = useRef<MediaRecorder | null>(null);
  const bonusChunksRef = useRef<Blob[]>([]);
  const bonusStreamRef = useRef<MediaStream | null>(null);
  const bonusAudioUrlRef = useRef<string | null>(null);
  const bonusEpochRef = useRef<number>(0);
  const bonusControllerRef = useRef<AbortController | null>(null);
  const bonusRecordStartMsRef = useRef<number>(0);

  const selectedVoice = useMemo(
    () => voices.find((v) => v.id === selectedVoiceId) ?? voices[0] ?? DEFAULT_VOICE_OPTIONS[0],
    [voices, selectedVoiceId],
  );

  const levelSamples = useMemo(
    () => DICTATION_SAMPLES.filter((sample) => sample.level === selectedLevel),
    [selectedLevel],
  );

  const pass2Items = useMemo(
    () => buildPass2Items(targetText, dictationMode),
    [targetText, dictationMode],
  );

  const warmUpWords = useMemo(
    () => extractWarmUpWords(targetText, dictationMode),
    [targetText, dictationMode],
  );

  const clearPass2Timer = useCallback(() => {
    if (pass2TimerRef.current !== null) {
      window.clearInterval(pass2TimerRef.current);
      pass2TimerRef.current = null;
    }
  }, []);

  const clearPass2Prefetch = useCallback(() => {
    if (pass2PrefetchControllerRef.current) {
      pass2PrefetchControllerRef.current.abort();
      pass2PrefetchControllerRef.current = null;
    }
  }, []);

  const stopAllDictationPlayback = useCallback(() => {
    playbackRunIdRef.current += 1;
    clearPass2Timer();
    clearPass2Prefetch();
    pass2RunningRef.current = false;
    setPass2Running(false);
    setPass2Paused(false);
    setPass2PhaseNote('idle');
    setPass2Countdown(null);
    setTtsLoading(false);
    setTtsPlaying(false);
    setHearingMistakeId(null);
    setLoadingMistakeId(null);
    setWarmupLoadingWord(null);
    setWarmupSpeakingWord(null);
    stopSpeaking();
  }, [clearPass2Prefetch, clearPass2Timer]);

  const stopBonusMediaTracks = useCallback(() => {
    if (bonusStreamRef.current) {
      bonusStreamRef.current.getTracks().forEach((track) => track.stop());
      bonusStreamRef.current = null;
    }
    setBonusStream(null);
  }, []);

  const stopBonusRecorderSafely = useCallback(() => {
    const recorder = bonusRecorderRef.current;
    bonusRecorderRef.current = null;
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

  const clearBonusAudioUrl = useCallback(() => {
    if (bonusAudioUrlRef.current) {
      URL.revokeObjectURL(bonusAudioUrlRef.current);
      bonusAudioUrlRef.current = null;
    }
    setBonusAudioUrl(null);
  }, []);

  const resetBonusRecorder = useCallback(() => {
    bonusEpochRef.current += 1;
    if (bonusControllerRef.current) {
      bonusControllerRef.current.abort();
      bonusControllerRef.current = null;
    }
    stopBonusRecorderSafely();
    bonusChunksRef.current = [];
    stopBonusMediaTracks();
    clearBonusAudioUrl();
    setBonusBlob(null);
    setBonusMime('audio/webm');
    setBonusElapsed(0);
    setBonusGradingStep(null);
    setBonusDone(false);
    setBonusResult(null);
    setBonusError(null);
    setBonusPhase('idle');
  }, [clearBonusAudioUrl, stopBonusMediaTracks, stopBonusRecorderSafely]);

  // Sync Spoken Punctuation default & stop playback/recorder when P1–P6 level changes
  useEffect(() => {
    setSpokenPunctuation(isLowerPrimaryLevel(selectedLevel));
    if (prevLevelRef.current !== selectedLevel) {
      prevLevelRef.current = selectedLevel;
      stopAllDictationPlayback();
      resetBonusRecorder();
    }
  }, [resetBonusRecorder, selectedLevel, stopAllDictationPlayback]);

  // Keep refs synced
  useEffect(() => {
    pass2AutoPauseRef.current = pass2AutoPause;
  }, [pass2AutoPause]);

  useEffect(() => {
    pass2AutoAdvanceRef.current = pass2AutoAdvance;
  }, [pass2AutoAdvance]);

  useEffect(() => {
    pass2RepeatEachRef.current = pass2RepeatEach;
  }, [pass2RepeatEach]);

  useEffect(() => {
    pass2IndexRef.current = pass2Index;
  }, [pass2Index]);

  useEffect(() => {
    if (step === 2 && !warmupActive && submissionType === 'typed' && shouldFocusTypingRef.current) {
      shouldFocusTypingRef.current = false;
      window.requestAnimationFrame(() => {
        typingTextareaRef.current?.focus({ preventScroll: true });
      });
    }
  }, [step, submissionType, warmupActive]);

  // Optional 30-second countdown timer during Warm-Up (never auto-advances)
  useEffect(() => {
    if (step !== 2 || !warmupActive || !warmupTimed || warmupSecondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setWarmupSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [step, warmupActive, warmupTimed, warmupSecondsLeft]);

  useEffect(() => {
    const unregister = registerAudioStopper(() => {
      if (suppressStopperRef.current) return;
      playbackRunIdRef.current += 1;
      clearPass2Timer();
      clearPass2Prefetch();
      pass2RunningRef.current = false;
      setPass2Running(false);
      setPass2Paused(false);
      setPass2PhaseNote('idle');
      setPass2Countdown(null);
      setTtsLoading(false);
      setTtsPlaying(false);
      setHearingMistakeId(null);
      setLoadingMistakeId(null);
      setWarmupLoadingWord(null);
      setWarmupSpeakingWord(null);
    });
    return unregister;
  }, [clearPass2Prefetch, clearPass2Timer]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      playbackRunIdRef.current += 1;
      clearPass2Timer();
      clearPass2Prefetch();
      stopSpeaking();
      if (extractControllerRef.current) {
        extractControllerRef.current.abort();
      }
      if (gradeControllerRef.current) {
        gradeControllerRef.current.abort();
      }
      bonusEpochRef.current += 1;
      if (bonusControllerRef.current) {
        bonusControllerRef.current.abort();
      }
      stopBonusRecorderSafely();
      stopBonusMediaTracks();
      if (bonusAudioUrlRef.current) {
        URL.revokeObjectURL(bonusAudioUrlRef.current);
      }
    };
  }, [clearPass2Prefetch, clearPass2Timer, stopBonusMediaTracks, stopBonusRecorderSafely]);

  // Bonus recording timer
  const stopBonusRecording = useCallback(() => {
    const recorder = bonusRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    }
  }, []);

  useEffect(() => {
    if (bonusPhase !== 'recording') return;
    const timer = window.setInterval(() => {
      setBonusElapsed((prev) => {
        const next = prev + 1;
        if (next >= MAX_BONUS_RECORD_SECONDS) {
          window.clearInterval(timer);
          stopBonusRecording();
          return MAX_BONUS_RECORD_SECONDS;
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [bonusPhase, stopBonusRecording]);

  const navigateToStep = useCallback(
    (nextStep: DictationStep) => {
      stopAllDictationPlayback();
      setWarmupActive(false);
      if (nextStep !== 3) {
        resetBonusRecorder();
      }
      if (nextStep === 1 && gradeControllerRef.current) {
        gradeControllerRef.current.abort();
        gradeControllerRef.current = null;
      }
      setStep(nextStep);
    },
    [resetBonusRecorder, stopAllDictationPlayback],
  );

  const handleBackToHome = useCallback(() => {
    stopAllDictationPlayback();
    resetBonusRecorder();
    if (extractControllerRef.current) {
      extractControllerRef.current.abort();
      extractControllerRef.current = null;
    }
    if (gradeControllerRef.current) {
      gradeControllerRef.current.abort();
      gradeControllerRef.current = null;
    }
    onBackToHome?.();
  }, [onBackToHome, resetBonusRecorder, stopAllDictationPlayback]);

  const enterStep2WithDictation = useCallback(
    (
      nextTitle: string,
      nextMode: DictationMode,
      nextText: string,
      savedId: string | null = null,
    ) => {
      const trimmedText = nextText.trim();
      if (buildPass2Items(trimmedText, nextMode).length === 0) {
        return;
      }
      if (extractControllerRef.current) {
        extractControllerRef.current.abort();
        extractControllerRef.current = null;
      }
      if (gradeControllerRef.current) {
        gradeControllerRef.current.abort();
        gradeControllerRef.current = null;
      }
      stopAllDictationPlayback();
      resetBonusRecorder();
      setActiveSavedId(savedId);
      setSaveNotice(null);
      setDictationTitle(nextTitle.trim() || `${selectedLevel} Weekly Dictation`);
      setDictationMode(nextMode);
      setTargetText(trimmedText);
      setPass2Index(0);
      pass2IndexRef.current = 0;
      setPass2RepeatRound(1);
      setPass2Paused(false);
      setPass2Completed(false);
      setPass2PhaseNote('idle');
      setActivePass(1);
      setTeacherPeekVisible(false);
      setPeekConfirmOpen(false);
      setTypedText('');
      setPaperImageBase64(null);
      setPaperPreviewUrl(null);
      setStep2Error(null);
      setStep2ErrorDetails(null);
      setGradeResult(null);
      setFixCounts({});
      setFixInputs({});
      setFixHints({});
      setPaperCheckedFixes({});
      setPaperTypingExpanded({});
      setSessionStarsEarned(10);
      setSessionPersonalBest(false);
      setSessionFixItBonusClaimed(false);
      setSummaryCardOpen(false);
      setWarmupSecondsLeft(30);
      setWarmupTimed(true);
      setWarmupLoadingWord(null);
      setWarmupSpeakingWord(null);
      setWarmupActive(true);
      setStep(2);
    },
    [resetBonusRecorder, selectedLevel, stopAllDictationPlayback],
  );

  const handleBeginDictationTestFromWarmup = useCallback(() => {
    stopAllDictationPlayback();
    setWarmupActive(false);
    if (submissionType === 'typed') {
      shouldFocusTypingRef.current = true;
    }
  }, [stopAllDictationPlayback, submissionType]);

  const handleSpeakWarmUpWord = useCallback(
    async (word: string) => {
      const clean = word.trim();
      if (!clean) return;
      if (warmupSpeakingWord === clean || warmupLoadingWord === clean) {
        stopAllDictationPlayback();
        return;
      }

      stopAllDictationPlayback();
      const myRunId = ++playbackRunIdRef.current;

      let ttsPromise: Promise<void>;
      suppressStopperRef.current = true;
      try {
        ttsPromise = speakWithAiTts(clean, {
          voiceId: selectedVoice.id,
          voiceKind: selectedVoice.voiceKind,
          pace: 'slow',
          onLoading: () => {
            if (mountedRef.current && playbackRunIdRef.current === myRunId) {
              setWarmupLoadingWord(clean);
            }
          },
          onStart: () => {
            if (!mountedRef.current || playbackRunIdRef.current !== myRunId) return;
            setWarmupLoadingWord(null);
            setWarmupSpeakingWord(clean);
          },
          onEnd: () => {
            if (!mountedRef.current || playbackRunIdRef.current !== myRunId) return;
            setWarmupLoadingWord(null);
            setWarmupSpeakingWord((curr) => (curr === clean ? null : curr));
          },
          onError: () => {
            if (!mountedRef.current || playbackRunIdRef.current !== myRunId) return;
            setWarmupLoadingWord(null);
            setWarmupSpeakingWord((curr) => (curr === clean ? null : curr));
          },
        });
      } finally {
        suppressStopperRef.current = false;
      }
      await ttsPromise;
    },
    [
      selectedVoice.id,
      selectedVoice.voiceKind,
      stopAllDictationPlayback,
      warmupLoadingWord,
      warmupSpeakingWord,
    ],
  );

  // Load saved dictation launched from My Progress modal (Practice or Edit)
  useEffect(() => {
    if (!initialDraft) return;
    if (handledDraftNonceRef.current === initialDraft.nonce) return;
    handledDraftNonceRef.current = initialDraft.nonce;

    if (initialDraft.openInEditor) {
      stopAllDictationPlayback();
      resetBonusRecorder();
      setActiveSavedId(initialDraft.savedId ?? null);
      setDictationTitle(initialDraft.title);
      setDictationMode(initialDraft.mode);
      setTargetText(initialDraft.text);
      setHandoutNotice(null);
      setSaveNotice(null);
      setSetupTab('paste');
      setStep(1);
      return;
    }

    enterStep2WithDictation(
      initialDraft.title,
      initialDraft.mode,
      initialDraft.text,
      initialDraft.savedId ?? null,
    );
  }, [enterStep2WithDictation, initialDraft, resetBonusRecorder, stopAllDictationPlayback]);

  const handleLaunchSample = (sample: DictationSample) => {
    enterStep2WithDictation(sample.title, sample.mode, sample.text, null);
  };

  const handleEditSampleInTabB = (sample: DictationSample) => {
    setActiveSavedId(null);
    setDictationTitle(sample.title);
    setDictationMode(sample.mode);
    setTargetText(sample.text);
    setHandoutNotice(null);
    setSaveNotice(null);
    setSetupTab('paste');
  };

  const handleLaunchSavedItem = (item: SavedDictation) => {
    enterStep2WithDictation(item.title, item.mode, item.text, item.id);
  };

  const handleEditSavedItem = (item: SavedDictation) => {
    setActiveSavedId(item.id);
    setDictationTitle(item.title);
    setDictationMode(item.mode);
    setTargetText(item.text);
    setHandoutNotice(null);
    setSaveNotice(null);
    setSetupTab('paste');
  };

  const handleSaveCurrentDraft = () => {
    const trimmedText = targetText.trim();
    if (buildPass2Items(trimmedText, dictationMode).length === 0) return;
    const resolvedTitle = dictationTitle.trim() || `${selectedLevel} Weekly Dictation`;
    const saved = onSaveCustomDictation({
      id: activeSavedId ?? undefined,
      title: resolvedTitle,
      level: selectedLevel,
      mode: dictationMode,
      text: trimmedText,
    });
    if (saved) {
      setActiveSavedId(saved.id);
      setDictationTitle(saved.title);
    }
    setSaveNotice('Saved to My Lists!');
  };

  const handleStartCustomDictation = () => {
    const trimmedText = targetText.trim();
    if (buildPass2Items(trimmedText, dictationMode).length === 0) return;
    const resolvedTitle = dictationTitle.trim() || `${selectedLevel} Weekly Dictation`;
    const saved = onSaveCustomDictation({
      id: activeSavedId ?? undefined,
      title: resolvedTitle,
      level: selectedLevel,
      mode: dictationMode,
      text: trimmedText,
    });
    const savedId = saved?.id ?? activeSavedId;
    enterStep2WithDictation(
      saved?.title ?? resolvedTitle,
      dictationMode,
      trimmedText,
      savedId,
    );
  };

  const handlePasteInTarget = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const pasted = e.clipboardData.getData('text');
    if (!pasted) return;
    const current = targetText.trim();
    const textToInspect = current ? `${current}\n${pasted}` : pasted;
    setDictationMode(detectDictationModeFromText(textToInspect));
  };

  const handleHandoutFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (zeroAiMode) {
      setHandoutError('Handout scanning requires Parent / Adult Mode in Child Safe Mode.');
      return;
    }

    if (extractControllerRef.current) {
      extractControllerRef.current.abort();
    }
    const controller = new AbortController();
    extractControllerRef.current = controller;
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort(new Error('Handout extraction timed out after 45 seconds.'));
    }, 45_000);

    setHandoutError(null);
    setHandoutNotice(null);
    setHandoutLoading(true);

    try {
      const compressed = await compressImageToJpeg(file, { maxDimension: 1600, quality: 0.85 });
      if (!mountedRef.current || controller.signal.aborted) return;
      setHandoutPreviewUrl(compressed.dataUrl);

      const res = await apiFetch('/api/dictation/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          imageBase64: compressed.base64,
          mimeType: compressed.mimeType,
        }),
      });
      if (!mountedRef.current || controller.signal.aborted) return;

      if (res.status === 401) {
        setHandoutError('Please enter the current class code to extract handout text.');
        return;
      }

      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.includes('application/json')) {
        setHandoutError('The handout reader is still warming up. Please try again in a moment.');
        return;
      }

      const data = (await res.json()) as {
        ok?: boolean;
        extractedText?: string;
        detectedMode?: DictationMode;
        suggestedTitle?: string;
        error?: string;
        retryAfterSeconds?: number;
        code?: string;
      };

      if (res.status === 429) {
        const waitHint =
          typeof data.retryAfterSeconds === 'number' && data.retryAfterSeconds > 0
            ? data.retryAfterSeconds >= 120
              ? ` Please try again in about ${Math.ceil(data.retryAfterSeconds / 60)} minutes or enter the words manually.`
              : ` Please wait ${data.retryAfterSeconds} seconds and try again.`
            : ' Please pause briefly and try again, or enter the words manually.';
        setHandoutError(data.error || `Scan limit reached.${waitHint}`);
        return;
      }

      if (res.status === 413) {
        setHandoutError(
          data.error ||
            'That image is too large (max ~5 MB, one page per scan). Please crop or compress the photo and try again.',
        );
        return;
      }

      if (!res.ok || !data.ok || !data.extractedText) {
        setHandoutError(
          data.error || 'Could not extract clear English dictation text from that photo. Please try a sharper photo.',
        );
        return;
      }

      setActiveSavedId(null);
      setSaveNotice(null);
      setTargetText(data.extractedText.slice(0, 1500));
      setDictationMode(data.detectedMode === 'word-list' ? 'word-list' : 'passage');
      setDictationTitle(data.suggestedTitle || `${selectedLevel} Handout Dictation`);
      setHandoutNotice('Handout text extracted! Review, save to My Lists, or click Start Dictation.');
      setSetupTab('paste');
    } catch (err) {
      if (!mountedRef.current) return;
      if (controller.signal.aborted && !timedOut) return;
      setHandoutError(
        timedOut
          ? 'Reading the handout took too long. Please try again with a clearer photo.'
          : err instanceof Error
            ? err.message
            : 'Something went wrong while reading the handout photo.',
      );
    } finally {
      window.clearTimeout(timeoutId);
      if (extractControllerRef.current === controller) {
        extractControllerRef.current = null;
      }
      if (mountedRef.current) {
        setHandoutLoading(false);
      }
    }
  };

  // Sequential segment playback for Pass 1 & Pass 3
  const playSegmentsSequentially = useCallback(
    async (segments: string[], passNumber: 1 | 3) => {
      const cleanSegments = segments.map((s) => s.trim()).filter(Boolean);
      if (cleanSegments.length === 0) return;

      stopAllDictationPlayback();
      const myRunId = ++playbackRunIdRef.current;
      setActivePass(passNumber);

      const playSegmentAt = async (segIdx: number) => {
        if (!mountedRef.current || playbackRunIdRef.current !== myRunId) return;
        if (segIdx >= cleanSegments.length) {
          setTtsLoading(false);
          setTtsPlaying(false);
          return;
        }

        const segmentText = cleanSegments[segIdx];
        const speechEpochBefore = getSpeechEpoch();
        let ttsPromise: Promise<void>;
        suppressStopperRef.current = true;
        try {
          ttsPromise = speakWithAiTts(segmentText, {
            voiceId: selectedVoice.id,
            voiceKind: selectedVoice.voiceKind,
            pace: 'normal',
            onLoading: () => {
              if (playbackRunIdRef.current === myRunId) {
                setTtsLoading(true);
              }
            },
            onStart: ({ usedFallback }) => {
              if (playbackRunIdRef.current !== myRunId) return;
              setTtsLoading(false);
              setTtsPlaying(true);
              setVoiceSource(usedFallback ? 'fallback' : 'ai');
            },
            onEnd: () => {
              if (playbackRunIdRef.current !== myRunId) return;
              if (segIdx + 1 < cleanSegments.length) {
                void playSegmentAt(segIdx + 1);
              } else {
                setTtsLoading(false);
                setTtsPlaying(false);
              }
            },
            onError: () => {
              if (playbackRunIdRef.current !== myRunId) return;
              if (getSpeechEpoch() === speechEpochBefore + 1) {
                setTtsLoading(false);
                setTtsPlaying(false);
              }
            },
          });
        } finally {
          suppressStopperRef.current = false;
        }
        await ttsPromise;
      };

      await playSegmentAt(0);
    },
    [selectedVoice.id, selectedVoice.voiceKind, stopAllDictationPlayback],
  );

  const focusTypingBoxIfTyped = useCallback(() => {
    if (submissionType !== 'typed') return;
    typingTextareaRef.current?.focus({ preventScroll: true });
  }, [submissionType]);

  const handleTogglePass1 = async () => {
    if (activePass === 1 && (ttsPlaying || ttsLoading)) {
      stopAllDictationPlayback();
      return;
    }
    const segments = buildFullPassSpeechSegments(targetText, dictationMode, false, false);
    await playSegmentsSequentially(segments, 1);
  };

  const handleTogglePass3 = async () => {
    if (activePass === 3 && (ttsPlaying || ttsLoading)) {
      stopAllDictationPlayback();
      return;
    }
    focusTypingBoxIfTyped();
    const segments = buildFullPassSpeechSegments(
      targetText,
      dictationMode,
      dictationMode === 'passage' && spokenPunctuation,
      dictationMode === 'word-list',
    );
    await playSegmentsSequentially(segments, 3);
  };

  // Pass 2 chunk-by-chunk slow player with hands-free auto-advance, Repeat 2x & background prefetch
  const playPass2ChunkAt = useCallback(
    async (index: number, repeatRound: 1 | 2 = 1) => {
      if (pass2Items.length === 0) return;
      const clampedIdx = Math.max(0, Math.min(pass2Items.length - 1, index));

      stopAllDictationPlayback();
      const myRunId = ++playbackRunIdRef.current;

      const item = pass2Items[clampedIdx];
      const spokenChunk = formatPass2SpokenChunk(
        item.rawText,
        clampedIdx,
        dictationMode,
        spokenPunctuation,
      );

      if (!spokenChunk.trim()) {
        pass2RunningRef.current = false;
        setPass2Running(false);
        setPass2PhaseNote('idle');
        return;
      }

      setActivePass(2);
      setPass2Index(clampedIdx);
      pass2IndexRef.current = clampedIdx;
      setPass2RepeatRound(repeatRound);
      setPass2Paused(false);
      setPass2Completed(false);
      setPass2PhaseNote('speaking');
      pass2RunningRef.current = true;
      setPass2Running(true);
      setPass2Countdown(null);

      let ttsPromise: Promise<void>;
      suppressStopperRef.current = true;
      try {
        ttsPromise = speakWithAiTts(spokenChunk, {
          voiceId: selectedVoice.id,
          voiceKind: selectedVoice.voiceKind,
          pace: 'slow',
          onLoading: () => {
            if (playbackRunIdRef.current === myRunId) {
              setTtsLoading(true);
            }
          },
          onStart: ({ usedFallback }) => {
            if (playbackRunIdRef.current !== myRunId) return;
            setTtsLoading(false);
            setTtsPlaying(true);
            setVoiceSource(usedFallback ? 'fallback' : 'ai');

            // Gently pre-fetch the next chunk while this chunk plays and pauses
            const nextIdx = clampedIdx + 1;
            if (!usedFallback && nextIdx < pass2Items.length) {
              const nextSpokenChunk = formatPass2SpokenChunk(
                pass2Items[nextIdx].rawText,
                nextIdx,
                dictationMode,
                spokenPunctuation,
              );
              if (nextSpokenChunk) {
                clearPass2Prefetch();
                const prefetchController = new AbortController();
                pass2PrefetchControllerRef.current = prefetchController;
                void prefetchAiTtsClip(
                  nextSpokenChunk,
                  selectedVoice.id,
                  selectedVoice.voiceKind,
                  prefetchController.signal,
                  'slow',
                );
              }
            }
          },
          onEnd: () => {
            if (!mountedRef.current || playbackRunIdRef.current !== myRunId) return;
            setTtsLoading(false);
            setTtsPlaying(false);

            if (!pass2RunningRef.current) return;

            const currentIdx = pass2IndexRef.current;

            // Optional "Repeat each part 2x" — brief 2s gap before reading the same part again
            if (pass2RepeatEachRef.current && repeatRound === 1) {
              let gap = 2;
              setPass2PhaseNote('repeat-gap');
              setPass2Countdown(gap);
              clearPass2Timer();
              pass2TimerRef.current = window.setInterval(() => {
                if (
                  !mountedRef.current ||
                  playbackRunIdRef.current !== myRunId ||
                  !pass2RunningRef.current
                ) {
                  clearPass2Timer();
                  return;
                }
                gap -= 1;
                if (gap <= 0) {
                  clearPass2Timer();
                  setPass2Countdown(null);
                  void playPass2ChunkAt(currentIdx, 2);
                } else {
                  setPass2Countdown(gap);
                }
              }, 1000);
              return;
            }

            const hasNext = currentIdx < pass2Items.length - 1;

            if (!hasNext) {
              pass2RunningRef.current = false;
              setPass2Running(false);
              setPass2Countdown(null);
              setPass2PhaseNote('idle');
              setPass2Paused(false);
              setPass2Completed(true);
              return;
            }

            if (!pass2AutoAdvanceRef.current) {
              pass2RunningRef.current = false;
              setPass2Running(false);
              setPass2Countdown(null);
              setPass2PhaseNote('idle');
              return;
            }

            let remaining = pass2AutoPauseRef.current;
            setPass2PhaseNote('writing-pause');
            setPass2Countdown(remaining);
            clearPass2Timer();
            pass2TimerRef.current = window.setInterval(() => {
              if (
                !mountedRef.current ||
                playbackRunIdRef.current !== myRunId ||
                !pass2RunningRef.current
              ) {
                clearPass2Timer();
                return;
              }
              remaining -= 1;
              if (remaining <= 0) {
                clearPass2Timer();
                setPass2Countdown(null);
                void playPass2ChunkAt(currentIdx + 1, 1);
              } else {
                setPass2Countdown(remaining);
              }
            }, 1000);
          },
          onError: () => {
            if (!mountedRef.current || playbackRunIdRef.current !== myRunId) return;
            clearPass2Timer();
            clearPass2Prefetch();
            pass2RunningRef.current = false;
            setPass2Running(false);
            setPass2PhaseNote('idle');
            setPass2Countdown(null);
            setTtsLoading(false);
            setTtsPlaying(false);
          },
        });
      } finally {
        suppressStopperRef.current = false;
      }
      await ttsPromise;
    },
    [
      clearPass2Prefetch,
      clearPass2Timer,
      dictationMode,
      pass2Items,
      selectedVoice.id,
      selectedVoice.voiceKind,
      spokenPunctuation,
      stopAllDictationPlayback,
    ],
  );

  const handlePass2PlayPause = () => {
    if (
      pass2Running ||
      (activePass === 2 && (ttsPlaying || ttsLoading || pass2Countdown !== null))
    ) {
      stopAllDictationPlayback();
      setPass2Paused(true);
      return;
    }
    focusTypingBoxIfTyped();
    const startIdx = pass2Completed ? 0 : pass2Index;
    void playPass2ChunkAt(startIdx, 1);
  };

  const handlePass2Replay = () => {
    focusTypingBoxIfTyped();
    void playPass2ChunkAt(pass2Index, 1);
  };

  const handlePass2Next = () => {
    if (pass2Index >= pass2Items.length - 1) return;
    focusTypingBoxIfTyped();
    void playPass2ChunkAt(pass2Index + 1, 1);
  };

  const handlePass2Prev = () => {
    if (pass2Index <= 0) return;
    focusTypingBoxIfTyped();
    void playPass2ChunkAt(pass2Index - 1, 1);
  };

  const handleToggleManualStep = () => {
    setPass2AutoAdvance((prev) => {
      const nextAutoAdvance = !prev;
      pass2AutoAdvanceRef.current = nextAutoAdvance;
      if (!nextAutoAdvance && pass2Countdown !== null) {
        playbackRunIdRef.current += 1;
        clearPass2Timer();
        pass2RunningRef.current = false;
        setPass2Running(false);
        setPass2PhaseNote('idle');
        setPass2Countdown(null);
      }
      return nextAutoAdvance;
    });
  };

  // Student paper photo upload (Step 2 Option 2)
  const handlePaperFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setStep2Error(null);
    setStep2ErrorDetails(null);
    setPaperCompressing(true);
    try {
      const compressed = await compressImageToJpeg(file, { maxDimension: 1600, quality: 0.85 });
      if (!mountedRef.current) return;
      setPaperPreviewUrl(compressed.dataUrl);
      setPaperImageBase64(compressed.base64);
      setPaperImageMime(compressed.mimeType);
    } catch (err) {
      if (!mountedRef.current) return;
      setStep2Error(err instanceof Error ? err.message : 'Could not load your paper photo.');
    } finally {
      if (mountedRef.current) {
        setPaperCompressing(false);
      }
    }
  };

  // Submit dictation for grading
  const handleGradeDictation = async () => {
    setStep2Error(null);
    setStep2ErrorDetails(null);

    if (submissionType === 'typed' && !typedText.trim()) {
      setStep2Error('Please type your dictation answer before checking.');
      return;
    }
    if (submissionType === 'photo' && !paperImageBase64) {
      setStep2Error('Please upload or snap a photo of your dictation book first.');
      return;
    }

    if (gradeControllerRef.current) {
      gradeControllerRef.current.abort();
    }
    const controller = new AbortController();
    gradeControllerRef.current = controller;
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort(new Error('Grading timed out after 60 seconds.'));
    }, 60_000);

    stopAllDictationPlayback();
    setGradeLoading(true);

    try {
      const res = await apiFetch('/api/dictation/grade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          level: selectedLevel,
          mode: dictationMode,
          targetText: targetText.trim().slice(0, 1500),
          submissionType,
          ...(submissionType === 'typed'
            ? { typedText: typedText.trim().slice(0, 2500) }
            : { imageBase64: paperImageBase64, mimeType: paperImageMime }),
        }),
      });
      if (!mountedRef.current || controller.signal.aborted) return;

      if (res.status === 401) {
        setStep2Error('Please enter the current class code. Your dictation answer is saved right here.');
        return;
      }

      const contentType = res.headers.get('content-type') ?? '';
      const rawText = await res.text();
      if (!contentType.includes('application/json')) {
        setStep2Error('The dictation coach is still warming up. Please wait a few seconds and try again.');
        return;
      }

      let payload: (DictationGradeResult & {
        error?: string;
        details?: string;
        retryAfterSeconds?: number;
      }) | null = null;
      try {
        payload = JSON.parse(rawText) as DictationGradeResult & {
          error?: string;
          details?: string;
          retryAfterSeconds?: number;
        };
      } catch {
        payload = null;
      }

      if (res.status === 429) {
        const waitHint =
          typeof payload?.retryAfterSeconds === 'number' && payload.retryAfterSeconds > 0
            ? payload.retryAfterSeconds >= 120
              ? ` Please try again in about ${Math.ceil(payload.retryAfterSeconds / 60)} minutes.`
              : ` Please wait ${payload.retryAfterSeconds} seconds and try again.`
            : ' Please wait briefly and try again.';
        setStep2Error(payload?.error || `AI/scan limit reached.${waitHint}`);
        return;
      }

      if (res.status === 413) {
        setStep2Error(
          payload?.error ||
            'That image is too large (max ~5 MB, one page per scan). Please crop or compress the photo and try again.',
        );
        return;
      }

      if (!res.ok || !payload) {
        setStep2Error(payload?.error || `Grading failed (HTTP ${res.status}).`);
        setStep2ErrorDetails(payload?.details ?? null);
        return;
      }

      setGradeResult(payload);
      setFixCounts({});
      setFixInputs({});
      setFixHints({});
      setPaperCheckedFixes({});
      setPaperTypingExpanded({});
      setSessionFixItBonusClaimed(false);
      setSummaryCardOpen(false);
      resetBonusRecorder();
      setStep(3);

      const resolvedTitle = dictationTitle.trim() || `${selectedLevel} Weekly Dictation`;
      const awardOutcome = onRecordAttempt(
        {
          activity: 'dictation',
          level: selectedLevel,
          title: resolvedTitle,
          scoreOutOf10: payload.overallScore,
          stars: payload.overallStars,
          accuracyPercent: payload.accuracyPercent,
          note: submissionType === 'photo' ? 'Paper photo' : 'Typed',
        },
        {
          id: activeSavedId ?? undefined,
          level: selectedLevel,
          mode: dictationMode,
          title: resolvedTitle,
        },
      );
      setSessionStarsEarned(
        awardOutcome?.starsEarned ?? (10 + (payload.accuracyPercent === 100 ? 5 : 0)),
      );
      setSessionPersonalBest(Boolean(awardOutcome?.isPersonalBest));
    } catch (err) {
      if (!mountedRef.current) return;
      if (controller.signal.aborted && !timedOut) return;
      setStep2Error(
        timedOut
          ? 'Dictation checking timed out. Please try submitting again.'
          : 'Could not connect to the dictation coach. Please try again.',
      );
      setStep2ErrorDetails(!timedOut && err instanceof Error ? err.message : null);
    } finally {
      window.clearTimeout(timeoutId);
      if (gradeControllerRef.current === controller) {
        gradeControllerRef.current = null;
      }
      if (mountedRef.current) {
        setGradeLoading(false);
      }
    }
  };

  // Step 3: Hear mistake word
  const handleHearMistakeWord = async (mistake: DictationMistake) => {
    if (hearingMistakeId === mistake.id) {
      stopAllDictationPlayback();
      return;
    }

    const spokenTarget = getFixTarget(mistake) || mistake.targetWord.trim();
    if (!spokenTarget) return;

    stopAllDictationPlayback();
    const myRunId = ++playbackRunIdRef.current;

    let ttsPromise: Promise<void>;
    suppressStopperRef.current = true;
    try {
      ttsPromise = speakWithAiTts(spokenTarget, {
        voiceId: selectedVoice.id,
        voiceKind: selectedVoice.voiceKind,
        pace: 'slow',
        onLoading: () => {
          if (mountedRef.current && playbackRunIdRef.current === myRunId) {
            setLoadingMistakeId(mistake.id);
          }
        },
        onStart: () => {
          if (!mountedRef.current || playbackRunIdRef.current !== myRunId) return;
          setLoadingMistakeId(null);
          setHearingMistakeId(mistake.id);
        },
        onEnd: () => {
          if (!mountedRef.current || playbackRunIdRef.current !== myRunId) return;
          setLoadingMistakeId(null);
          setHearingMistakeId((curr) => (curr === mistake.id ? null : curr));
        },
        onError: () => {
          if (!mountedRef.current || playbackRunIdRef.current !== myRunId) return;
          setLoadingMistakeId(null);
          setHearingMistakeId((curr) => (curr === mistake.id ? null : curr));
        },
      });
    } finally {
      suppressStopperRef.current = false;
    }
    await ttsPromise;
  };

  // Step 3: Interactive Corrections / Fix-It submit
  const handleFixSubmit = (mistake: DictationMistake) => {
    const currentCount = fixCounts[mistake.id] ?? 0;
    if (currentCount >= 2) return;

    const typed = (fixInputs[mistake.id] ?? '').trim();
    const expected = mistake.targetWord.trim();
    const cleanTarget = getFixTarget(mistake);

    if (!typed) {
      setFixHints((prev) => ({
        ...prev,
        [mistake.id]: `Type "${cleanTarget}" in the box first.`,
      }));
      return;
    }

    if (typed === cleanTarget || typed === expected) {
      const nextCount = currentCount + 1;
      setFixCounts((prev) => ({ ...prev, [mistake.id]: nextCount }));
      setFixInputs((prev) => ({ ...prev, [mistake.id]: '' }));
      setFixHints((prev) => ({
        ...prev,
        [mistake.id]:
          nextCount === 1
            ? 'Nice! 1/2 done — type it one more time to lock it in!'
            : null,
      }));
      return;
    }

    if (
      typed.toLowerCase() === cleanTarget.toLowerCase() ||
      typed.toLowerCase() === expected.toLowerCase()
    ) {
      setFixHints((prev) => ({
        ...prev,
        [mistake.id]: `Almost! Check your capital/lowercase letters to match "${cleanTarget}".`,
      }));
      return;
    }

    setFixHints((prev) => ({
      ...prev,
      [mistake.id]:
        mistake.tag === 'capital-punctuation'
          ? `Not quite — check every letter and punctuation mark in "${cleanTarget}".`
          : `Not quite — check every letter in "${cleanTarget}".`,
    }));
  };

  // Step 3: Bonus Read Aloud recording & grading
  const readAloudBonusTarget = useMemo(() => {
    const cleaned =
      dictationMode === 'word-list'
        ? targetText
            .split(/\r?\n/)
            .map(cleanWordListItem)
            .filter(Boolean)
            .join('. ')
        : targetText.replace(/\s+/g, ' ').trim();
    if (cleaned.length <= 1500) return cleaned;
    return cleaned.slice(0, 1497).replace(/\s+\S*$/, '') + '...';
  }, [dictationMode, targetText]);

  const startBonusRecording = async () => {
    setBonusError(null);
    stopAllDictationPlayback();

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setBonusError('Microphone recording is not supported in this browser. Please use Google Chrome.');
      return;
    }

    const myEpoch = ++bonusEpochRef.current;
    stopBonusRecorderSafely();
    stopBonusMediaTracks();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current || myEpoch !== bonusEpochRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      bonusStreamRef.current = stream;
      setBonusStream(stream);

      const mimeCandidates = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/ogg;codecs=opus',
        'audio/mp4',
      ];
      const preferredMime = mimeCandidates.find((type) => MediaRecorder.isTypeSupported(type)) ?? '';

      let recorder: MediaRecorder;
      try {
        recorder = preferredMime
          ? new MediaRecorder(stream, { mimeType: preferredMime, audioBitsPerSecond: 48000 })
          : new MediaRecorder(stream, { audioBitsPerSecond: 48000 });
      } catch {
        recorder = preferredMime
          ? new MediaRecorder(stream, { mimeType: preferredMime })
          : new MediaRecorder(stream);
      }

      bonusChunksRef.current = [];
      clearBonusAudioUrl();
      setBonusBlob(null);
      setBonusElapsed(0);

      recorder.ondataavailable = (event: BlobEvent) => {
        if (!mountedRef.current || myEpoch !== bonusEpochRef.current) return;
        if (event.data && event.data.size > 0) {
          bonusChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        if (!mountedRef.current || myEpoch !== bonusEpochRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const durationMs = Date.now() - bonusRecordStartMsRef.current;
        const rawType = recorder.mimeType || preferredMime || 'audio/webm';
        const normalizedType = normalizeClientAudioMimeType(rawType);
        const blob = new Blob(bonusChunksRef.current, { type: normalizedType });
        stopBonusMediaTracks();
        bonusRecorderRef.current = null;

        if (durationMs < 900 || blob.size < 200) {
          setBonusError('Recording was too short. Please read clearly for at least 1 second and try again.');
          setBonusPhase('idle');
          return;
        }

        const url = URL.createObjectURL(blob);
        bonusAudioUrlRef.current = url;
        setBonusBlob(blob);
        setBonusMime(normalizedType);
        setBonusAudioUrl(url);
        setBonusPhase('review');
      };

      bonusRecorderRef.current = recorder;
      bonusRecordStartMsRef.current = Date.now();
      recorder.start(250);
      setBonusPhase('recording');
    } catch (err) {
      if (!mountedRef.current || myEpoch !== bonusEpochRef.current) return;
      stopBonusMediaTracks();
      const message =
        err instanceof DOMException && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')
          ? 'Microphone access was blocked. Please allow microphone permission in Chrome.'
          : 'Could not access your microphone. Please check your device settings.';
      setBonusError(message);
    }
  };

  const handleSubmitBonusReadAloud = async () => {
    if (!bonusBlob || bonusBlob.size === 0) {
      setBonusError('Please record yourself reading your dictation first.');
      return;
    }
    if (!readAloudBonusTarget.trim()) {
      setBonusError('No dictation text is available to read aloud.');
      return;
    }

    if (zeroAiMode) {
      setBonusError(
        'Bonus audio stays strictly on this device in Child Safe Mode (no server AI grading). Use local playback to check your reading.',
      );
      setBonusPhase('review');
      return;
    }

    if (bonusControllerRef.current) {
      bonusControllerRef.current.abort();
    }
    const controller = new AbortController();
    bonusControllerRef.current = controller;
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort(new Error('Grading timed out after 65 seconds.'));
    }, 65_000);
    let succeeded = false;

    setBonusError(null);
    setBonusDone(false);
    setBonusGradingStep('Preparing your reading audio...');
    setBonusPhase('grading');

    try {
      const rawBase64 = await blobToBase64(bonusBlob);
      if (!mountedRef.current || controller.signal.aborted) return;
      const audioBase64 = rawBase64.replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
      const normalizedMime = normalizeClientAudioMimeType(bonusMime || bonusBlob.type || 'audio/webm');

      setBonusGradingStep('Checking pronunciation, -ed endings & intonation...');
      const res = await apiFetch('/api/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          audioBase64,
          mimeType: normalizedMime,
          targetText: readAloudBonusTarget,
          level: selectedLevel,
          passageTitle: dictationTitle || 'Weekly Dictation',
        }),
      });
      if (!mountedRef.current || controller.signal.aborted) return;

      if (res.status === 401) {
        setBonusError('Please enter the current class code. Your recording is preserved below.');
        return;
      }

      const contentType = res.headers.get('content-type') ?? '';
      const rawText = await res.text();
      if (!contentType.includes('application/json')) {
        setBonusError('The speaking studio is warming up. Please try again in a few seconds.');
        return;
      }

      let payload: (EvaluationResult & { error?: string }) | null = null;
      try {
        payload = JSON.parse(rawText) as EvaluationResult & { error?: string };
      } catch {
        payload = null;
      }

      if (!res.ok || !payload) {
        setBonusError(payload?.error || `Evaluation failed (HTTP ${res.status}).`);
        return;
      }

      succeeded = true;
      setBonusGradingStep('Analysis complete!');
      setBonusDone(true);
      await new Promise((resolve) => window.setTimeout(resolve, 220));
      if (!mountedRef.current || controller.signal.aborted) return;

      setBonusResult(payload);
      setBonusPhase('results');
    } catch (err) {
      if (!mountedRef.current) return;
      if (controller.signal.aborted && !timedOut) return;
      setBonusError(
        timedOut
          ? 'Speech grading timed out. Please try submitting again.'
          : err instanceof Error
            ? err.message
            : 'Could not grade your reading right now.',
      );
    } finally {
      window.clearTimeout(timeoutId);
      if (bonusControllerRef.current === controller) {
        bonusControllerRef.current = null;
      }
      if (mountedRef.current) {
        setBonusGradingStep(null);
        if (!succeeded && !(controller.signal.aborted && !timedOut)) {
          setBonusPhase((curr) => (curr === 'grading' ? 'review' : curr));
        }
      }
    }
  };

  // Derived fix-it progress
  const totalMistakes = gradeResult?.mistakes.length ?? 0;
  const fixedMistakesCount = useMemo(() => {
    if (!gradeResult) return 0;
    return gradeResult.mistakes.filter((m) =>
      submissionType === 'photo'
        ? Boolean(paperCheckedFixes[m.id]) || (fixCounts[m.id] ?? 0) >= 2
        : (fixCounts[m.id] ?? 0) >= 2,
    ).length;
  }, [fixCounts, gradeResult, paperCheckedFixes, submissionType]);
  const allFixed = totalMistakes === 0 || fixedMistakesCount === totalMistakes;

  useEffect(() => {
    if (
      step === 3 &&
      gradeResult &&
      totalMistakes > 0 &&
      allFixed &&
      !sessionFixItBonusClaimed
    ) {
      setSessionFixItBonusClaimed(true);
      const bonus = onClaimFixItBonus?.() ?? 5;
      setSessionStarsEarned((prev) => prev + bonus);
    }
  }, [
    allFixed,
    gradeResult,
    onClaimFixItBonus,
    sessionFixItBonusClaimed,
    step,
    totalMistakes,
  ]);

  const currentTypedWords = useMemo(() => countWordsSimple(typedText), [typedText]);
  const pass2ProgressPercent =
    pass2Items.length > 0 ? Math.round(((pass2Index + 1) / pass2Items.length) * 100) : 0;

  const isCompactTestStep = step === 2 && !warmupActive;

  return (
    <div className={isCompactTestStep ? 'space-y-3' : 'space-y-6'}>
      {/* Top Banner + 3-Step Navigation (Compact single strip on Step 2 Test for zero-scroll Studio) */}
      <section
        className={
          isCompactTestStep
            ? 'rounded-2xl border border-teal-200/90 bg-gradient-to-r from-white via-teal-50/45 to-indigo-50/40 px-4 py-2.5 shadow-sm'
            : 'rounded-2xl border border-teal-200/90 bg-gradient-to-br from-white via-teal-50/55 to-indigo-50/50 p-5 sm:p-6 shadow-sm space-y-4'
        }
      >
        {!isCompactTestStep ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-teal-800">
                <span className="rounded-md border border-teal-200 bg-white px-2 py-0.5">
                  {selectedLevel} Dictation Coach
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-indigo-700">{LEVEL_INFO[selectedLevel].fullName}</span>
              </div>
              <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-slate-900 text-balance">
                Weekly Dictation Coach
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Load your weekly words or passage, listen in 3 guided passes, and master every tricky spelling with Corrections / Fix-It.
              </p>
            </div>

            {step > 1 && (
              <button
                type="button"
                onClick={() => navigateToStep(1)}
                className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Change Dictation
              </button>
            )}
          </div>
        ) : null}

        {/* 3-Step Bar */}
        <div
          className={
            isCompactTestStep
              ? 'flex flex-col gap-2 md:flex-row md:items-center md:justify-between'
              : 'grid grid-cols-1 gap-2 sm:grid-cols-3 border-t border-teal-200/60 pt-4'
          }
        >
          <div
            className={
              isCompactTestStep
                ? 'grid flex-1 grid-cols-3 gap-1.5'
                : 'contents'
            }
          >
            {[
              { num: 1 as DictationStep, label: 'Step 1 · Load Dictation' },
              {
                num: 2 as DictationStep,
                label: warmupActive
                  ? 'Step 2 · Warm-Up & 3-Pass Test'
                  : 'Step 2 · 3-Pass Dictation & Answer',
              },
              { num: 3 as DictationStep, label: 'Step 3 · Audit, Fix-It & Bonus' },
            ].map((item) => {
              const isCurrent = step === item.num;
              const isDone = step > item.num;
              const canClick =
                item.num === 1 ||
                (item.num === 2 && pass2Items.length > 0) ||
                (item.num === 3 && Boolean(gradeResult));

              return (
                <button
                  key={item.num}
                  type="button"
                  disabled={!canClick}
                  onClick={() => {
                    if (!canClick) return;
                    navigateToStep(item.num);
                  }}
                  className={`rounded-xl border font-bold transition-colors flex items-center justify-between gap-2 ${
                    isCompactTestStep ? 'px-2.5 py-1.5 text-[11px] sm:text-xs' : 'px-3.5 py-2.5 text-left text-xs'
                  } ${
                    isCurrent
                      ? 'border-teal-600 bg-teal-600 text-white shadow-xs'
                      : isDone
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 cursor-pointer'
                        : canClick
                          ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer'
                          : 'border-slate-200/80 bg-white/60 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <span className="truncate">{item.label}</span>
                  {isDone && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                </button>
              );
            })}
          </div>

          {isCompactTestStep && (
            <button
              type="button"
              onClick={() => navigateToStep(1)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Change Dictation
            </button>
          )}
        </div>
      </section>

      {/* ================================================================
          STEP 1 — LOAD THIS WEEK'S DICTATION
         ================================================================ */}
      {step === 1 && (
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-5">
            {/* Source Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div
                className="inline-flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-100 p-1"
                role="tablist"
                aria-label="Choose dictation input method"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={setupTab === 'samples'}
                  onClick={() => setSetupTab('samples')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    setupTab === 'samples'
                      ? 'bg-teal-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  Sample Sets ({selectedLevel})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={setupTab === 'saved'}
                  onClick={() => setSetupTab('saved')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                    setupTab === 'saved'
                      ? 'bg-teal-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                  My Saved Lists ({savedDictations.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={setupTab === 'paste'}
                  onClick={() => setSetupTab('paste')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    setupTab === 'paste'
                      ? 'bg-teal-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
                  Paste Text / Word List
                </button>
                {!zeroAiMode && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={setupTab === 'photo'}
                    onClick={() => setSetupTab('photo')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      setupTab === 'photo'
                        ? 'bg-teal-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                    Snap / Upload Handout
                  </button>
                )}
              </div>
            </div>

            {/* Voice & Spoken Punctuation Settings Bar */}
            <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/45 p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <Volume2 className="h-4 w-4 text-indigo-600 shrink-0" aria-hidden="true" />
                  <span>Teacher Voice:</span>
                  <select
                    aria-label="Choose dictation teacher voice"
                    value={selectedVoice.id}
                    onChange={(e) => onVoiceChange(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 shadow-2xs focus-visible:outline-2 focus-visible:outline-teal-600 cursor-pointer"
                  >
                    {voices.map((voice) => (
                      <option key={voice.id} value={voice.id}>
                        {voice.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  role="switch"
                  aria-checked={spokenPunctuation}
                  onClick={() => setSpokenPunctuation((prev) => !prev)}
                  className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                    spokenPunctuation
                      ? 'border-teal-500 bg-teal-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span>Spoken Punctuation (Pass 2 &amp; 3):</span>
                  <span className="rounded bg-black/15 px-1.5 py-0.5 text-[11px]">
                    {spokenPunctuation ? 'ON' : 'OFF'}
                  </span>
                </button>
                <span className="text-[11px] text-slate-500">
                  {isLowerPrimaryLevel(selectedLevel)
                    ? `${selectedLevel} default: ON (reads "comma", "full stop")`
                    : `${selectedLevel} default: OFF (Passage mode)`}
                </span>
              </div>
            </div>

            {/* TAB A: SAMPLE SETS */}
            {setupTab === 'samples' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    {selectedLevel} Ready-to-Go Practice Sets
                  </h2>
                  <span className="text-xs text-slate-500">
                    Click to start right away, or edit before starting
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  {levelSamples.map((sample) => {
                    const isWordList = sample.mode === 'word-list';
                    const itemCount = isWordList
                      ? sample.text.split(/\r?\n/).filter(Boolean).length
                      : countWordsSimple(sample.text);

                    return (
                      <div
                        key={sample.id}
                        className="rounded-2xl border border-slate-200 bg-slate-50/50 p-5 flex flex-col justify-between gap-4 hover:border-teal-300 transition-colors"
                      >
                        <div className="space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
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
                            <span className="text-xs font-medium text-slate-500 tabular-nums">
                              {itemCount} {isWordList ? 'items' : 'words'}
                            </span>
                          </div>

                          <div>
                            <h3 className="font-display text-lg font-bold text-slate-900">
                              {sample.title}
                            </h3>
                            <p className="text-xs font-medium text-slate-500">{sample.topic}</p>
                          </div>

                          <p className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs leading-relaxed text-slate-600 line-clamp-3 whitespace-pre-line">
                            {sample.text}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleEditSampleInTabB(sample)}
                            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            Edit First
                          </button>
                          <button
                            type="button"
                            onClick={() => handleLaunchSample(sample)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-teal-700 cursor-pointer"
                          >
                            <span>Start This Dictation</span>
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB S: MY SAVED LISTS */}
            {setupTab === 'saved' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="font-display text-lg font-bold text-slate-900 tabular-nums">
                    My Saved Dictation Lists ({savedDictations.length} / 20)
                  </h2>
                  <span className="text-xs text-slate-500">
                    Saved in this browser — reload, add more words, or delete anytime
                  </span>
                </div>

                {savedDictations.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 p-6 text-center space-y-3">
                    <p className="font-display text-base font-bold text-slate-800">
                      No saved dictation lists yet
                    </p>
                    <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
                      Paste your weekly words or snap a handout photo, then click &ldquo;Save to My Lists&rdquo; or &ldquo;Start Dictation&rdquo; to save it here.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSavedId(null);
                          setSaveNotice(null);
                          setSetupTab('paste');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-700 cursor-pointer"
                      >
                        <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
                        Paste Word List / Passage
                      </button>
                      <button
                        type="button"
                        onClick={() => setSetupTab('photo')}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                        Snap Handout
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {savedDictations.map((item) => {
                      const isWordList = item.mode === 'word-list';
                      const itemCount = isWordList
                        ? item.text.split(/\r?\n/).filter(Boolean).length
                        : countWordsSimple(item.text);

                      return (
                        <div
                          key={item.id}
                          className="rounded-2xl border border-slate-200 bg-slate-50/50 p-5 flex flex-col justify-between gap-4 hover:border-teal-300 transition-colors"
                        >
                          <div className="space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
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
                              </div>
                              <span className="text-xs font-medium text-slate-500 tabular-nums">
                                {itemCount} {isWordList ? 'items' : 'words'}
                              </span>
                            </div>

                            <div>
                              <h3 className="font-display text-lg font-bold text-slate-900">
                                {item.title}
                              </h3>
                              {item.bestAccuracy !== undefined && (
                                <p className="text-xs font-semibold text-emerald-700 tabular-nums mt-0.5">
                                  Best accuracy: {item.bestAccuracy}%
                                  {item.lastAccuracy !== undefined && item.attemptCount > 1
                                    ? ` · Last: ${item.lastAccuracy}%`
                                    : ''}
                                </p>
                              )}
                            </div>

                            <p className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs leading-relaxed text-slate-600 line-clamp-3 whitespace-pre-line">
                              {item.text}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleEditSavedItem(item)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                Edit / Add Words
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (activeSavedId === item.id) {
                                    setActiveSavedId(null);
                                  }
                                  onDeleteSavedDictation(item.id);
                                }}
                                aria-label={`Delete saved list ${item.title}`}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 whitespace-nowrap cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                Delete
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleLaunchSavedItem(item)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-teal-700 whitespace-nowrap cursor-pointer"
                            >
                              <span>Start</span>
                              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB B: PASTE TEXT / WORD LIST */}
            {setupTab === 'paste' && (
              <div className="space-y-4">
                {handoutNotice && (
                  <div
                    role="status"
                    className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 flex items-center gap-2.5 text-xs font-medium text-emerald-900"
                  >
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
                    <span>{handoutNotice}</span>
                  </div>
                )}

                {saveNotice && (
                  <div
                    role="status"
                    className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 flex items-center justify-between gap-2.5 text-xs font-semibold text-teal-900"
                  >
                    <div className="flex items-center gap-2">
                      <BookmarkCheck className="h-4 w-4 text-teal-700 shrink-0" aria-hidden="true" />
                      <span>{saveNotice}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSetupTab('saved')}
                      className="text-xs font-bold text-teal-800 hover:underline cursor-pointer"
                    >
                      View My Saved Lists →
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-bold text-slate-700">Dictation Title</span>
                    <input
                      type="text"
                      value={dictationTitle}
                      onChange={(e) => {
                        setDictationTitle(e.target.value);
                        setSaveNotice(null);
                      }}
                      maxLength={80}
                      placeholder={`e.g. ${selectedLevel} Unit 5 Dictation`}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                  </label>

                  <div className="space-y-1.5">
                    <span className="block text-xs font-bold text-slate-700">
                      Dictation Mode (Auto-detected on paste)
                    </span>
                    <div className="inline-flex w-full rounded-xl border border-slate-200 bg-slate-100 p-1">
                      <button
                        type="button"
                        onClick={() => {
                          setDictationMode('passage');
                          setSaveNotice(null);
                        }}
                        className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                          dictationMode === 'passage'
                            ? 'bg-teal-600 text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                        Passage
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDictationMode('word-list');
                          setSaveNotice(null);
                        }}
                        className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors cursor-pointer ${
                          dictationMode === 'word-list'
                            ? 'bg-indigo-600 text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
                        Word List
                      </button>
                    </div>
                  </div>
                </div>

                <label className="block space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-700">
                      {dictationMode === 'word-list'
                        ? 'Target Words / Phrases (one item per line)'
                        : 'Target Dictation Passage'}
                    </span>
                    <span className="text-slate-500 tabular-nums">
                      {targetText.length} / 1500 chars
                    </span>
                  </div>
                  <textarea
                    rows={7}
                    value={targetText}
                    maxLength={1500}
                    onPaste={handlePasteInTarget}
                    onChange={(e) => {
                      setTargetText(e.target.value);
                      setSaveNotice(null);
                    }}
                    placeholder={
                      dictationMode === 'word-list'
                        ? 'Paste words or phrases, one per line:\nruler\nwater bottle\nlunch box'
                        : 'Paste your school dictation paragraph here...'
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 p-4 text-sm leading-relaxed text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                  />
                </label>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <span className="text-xs text-slate-500 tabular-nums">
                    {dictationMode === 'word-list'
                      ? `${pass2Items.length} word list items ready`
                      : `${countWordsSimple(targetText)} words ready`}
                  </span>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={pass2Items.length === 0}
                      onClick={handleSaveCurrentDraft}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-teal-300 bg-white px-4 py-2.5 text-xs sm:text-sm font-bold text-teal-800 transition-colors hover:bg-teal-50 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
                    >
                      <Bookmark className="h-4 w-4" aria-hidden="true" />
                      <span>{activeSavedId ? 'Update My Saved List' : 'Save to My Lists'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={pass2Items.length === 0}
                      onClick={handleStartCustomDictation}
                      className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-bold text-white shadow-xs transition-colors hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
                    >
                      <span>Start Dictation</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* TAB C: SNAP / UPLOAD HANDOUT */}
            {setupTab === 'photo' && (
              <div className="space-y-4">
                <div className="rounded-2xl border-2 border-dashed border-teal-300 bg-teal-50/40 p-6 sm:p-8 text-center space-y-4">
                  <input
                    ref={handoutInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) => void handleHandoutFileChange(e)}
                    className="hidden"
                  />

                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-100 text-teal-700">
                    {handoutLoading ? (
                      <Loader2 className="h-7 w-7 animate-spin" aria-hidden="true" />
                    ) : (
                      <Camera className="h-7 w-7" aria-hidden="true" />
                    )}
                  </div>

                  <div className="space-y-1">
                    <h2 className="font-display text-lg font-bold text-slate-900">
                      {handoutLoading
                        ? 'Reading English text from your handout...'
                        : 'Snap or Upload Dictation Handout'}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
                      AI will automatically extract only the English words or passage (ignoring Chinese headers and page numbers) so you can review and start right away.
                    </p>
                  </div>

                  <div className="flex flex-col items-center gap-2.5">
                    <button
                      type="button"
                      disabled={handoutLoading || serverStatus !== 'ready'}
                      onClick={() => handoutInputRef.current?.click()}
                      className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-3 text-sm font-bold text-white shadow-xs transition-colors hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ImageIcon className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {handoutLoading
                          ? 'Extracting Text...'
                          : serverStatus === 'ready'
                            ? 'Choose / Snap Handout Photo'
                            : 'Warming up AI...'}
                      </span>
                    </button>

                    <p className="text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1">
                      Privacy tip: Crop out student names or faces before uploading.
                    </p>
                  </div>

                  {handoutPreviewUrl && !handoutLoading && (
                    <div className="pt-2">
                      <img
                        src={handoutPreviewUrl}
                        alt="Uploaded handout preview"
                        className="mx-auto max-h-48 rounded-xl border border-slate-200 object-contain shadow-2xs"
                      />
                    </div>
                  )}
                </div>

                {handoutError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-200 bg-rose-50 p-4 flex items-start gap-3 text-sm text-rose-900"
                  >
                    <AlertCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                    <p>{handoutError}</p>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ================================================================
          OPTIONAL PRE-TEST WARM-UP — STUDY FIRST (UNMOUNTS BEFORE TEST)
         ================================================================ */}
      {step === 2 && warmupActive && (
        <section
          aria-labelledby="warmup-heading"
          className="rounded-2xl border border-teal-200 bg-white p-5 sm:p-6 shadow-sm space-y-5"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between border-b border-slate-100 pb-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-teal-800">
                <span className="rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5">
                  Optional Warm-Up
                </span>
                <span aria-hidden="true">·</span>
                <span>{dictationTitle}</span>
                <span aria-hidden="true">·</span>
                <span className="text-slate-500">
                  {dictationMode === 'word-list'
                    ? `${warmUpWords.length} study items`
                    : `${warmUpWords.length} key words from passage`}
                </span>
              </div>
              <h2
                id="warmup-heading"
                className="font-display text-xl sm:text-2xl font-bold text-slate-900"
              >
                Warm-Up Words (Study First)
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                Tap any card to hear how it sounds and look closely at tricky spellings before your 3-pass dictation test.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <select
                aria-label="Choose teacher voice"
                value={selectedVoice.id}
                onChange={(e) => {
                  stopAllDictationPlayback();
                  onVoiceChange(e.target.value);
                }}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 cursor-pointer focus-visible:outline-2 focus-visible:outline-teal-600"
              >
                {voices.map((voice) => (
                  <option key={voice.id} value={voice.id}>
                    {voice.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleBeginDictationTestFromWarmup}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <span>Skip to Dictation Test</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Soft Optional 30-Second Countdown Helper */}
          <div
            className={`rounded-xl border px-4 py-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between ${
              warmupTimed && warmupSecondsLeft === 0
                ? 'border-emerald-200 bg-emerald-50/75'
                : 'border-sky-200 bg-sky-50/60'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <Clock
                className={`h-4 w-4 shrink-0 ${
                  warmupTimed && warmupSecondsLeft === 0 ? 'text-emerald-700' : 'text-sky-700'
                }`}
                aria-hidden="true"
              />
              {warmupTimed ? (
                warmupSecondsLeft === 0 ? (
                  <p className="text-xs sm:text-sm font-semibold text-emerald-900">
                    Warm-up complete! Start whenever you&apos;re ready.
                  </p>
                ) : (
                  <p className="text-xs sm:text-sm text-slate-700 tabular-nums">
                    Optional 30-second study timer:{' '}
                    <strong className="font-bold text-sky-900">
                      {formatSeconds(warmupSecondsLeft)}
                    </strong>{' '}
                    <span className="text-slate-500">(take your time — it won&apos;t auto-skip)</span>
                  </p>
                )
              ) : (
                <p className="text-xs sm:text-sm font-medium text-slate-700">
                  Untimed self-paced review — listen and study as long as you like.
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {warmupTimed ? (
                <>
                  {warmupSecondsLeft < 30 && (
                    <button
                      type="button"
                      onClick={() => setWarmupSecondsLeft(30)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Restart 30s
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setWarmupTimed(false)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Stay Untimed
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setWarmupSecondsLeft(30);
                    setWarmupTimed(true);
                  }}
                  className="rounded-lg border border-sky-200 bg-white px-2.5 py-1 text-xs font-semibold text-sky-800 hover:bg-sky-50 cursor-pointer"
                >
                  Start 30s Timer
                </button>
              )}
            </div>
          </div>

          {/* Large, Clean Tap-to-Hear Word Cards */}
          {warmUpWords.length > 0 ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {warmUpWords.map((word) => {
                const isSpeaking = warmupSpeakingWord === word;
                const isLoading = warmupLoadingWord === word;
                return (
                  <button
                    key={word}
                    type="button"
                    onClick={() => void handleSpeakWarmUpWord(word)}
                    className={`group rounded-2xl border p-4 text-left transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 flex flex-col justify-between gap-2.5 ${
                      isSpeaking
                        ? 'border-teal-500 bg-teal-50 ring-2 ring-teal-500/25 shadow-sm'
                        : isLoading
                          ? 'border-sky-300 bg-sky-50/70'
                          : 'border-slate-200 bg-slate-50/60 hover:border-teal-300 hover:bg-white hover:shadow-xs'
                    }`}
                  >
                    <span className="font-display text-lg sm:text-xl font-bold text-slate-900 break-words leading-snug">
                      {word}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                        isSpeaking
                          ? 'text-teal-700'
                          : isLoading
                            ? 'text-sky-700'
                            : 'text-slate-500 group-hover:text-teal-700'
                      }`}
                    >
                      {isLoading ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
                          <span>Loading...</span>
                        </>
                      ) : isSpeaking ? (
                        <>
                          <Volume2 className="h-3.5 w-3.5 shrink-0 animate-pulse" aria-hidden="true" />
                          <span>Speaking...</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>Tap to hear</span>
                        </>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
              Your dictation is ready! Click below whenever you want to start the 3-pass reader.
            </p>
          )}

          {/* Prominent Start / Skip Footer */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-slate-100 pt-4">
            <p className="text-xs text-slate-500">
              All study words will be hidden as soon as the dictation test starts.
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleBeginDictationTestFromWarmup}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Skip to Dictation Test
              </button>
              <button
                type="button"
                onClick={handleBeginDictationTestFromWarmup}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 px-5 py-3 text-sm font-bold text-white shadow-xs transition-colors hover:bg-teal-700 cursor-pointer"
              >
                <span>I&apos;m Ready — Start Dictation Test</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>
      )}

      {/* ================================================================
          STEP 2 — COMPACT 3-PASS AUDIO BAR + ZERO-SCROLL WORKSPACE
         ================================================================ */}
      {step === 2 && !warmupActive && (
        <div className="space-y-3">
          {/* Compact 3-Pass AI Teacher Audio Control Bar */}
          <section className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 shadow-sm space-y-2.5">
            {/* Compact Studio Header + Voice + Spoken Punctuation + Teacher Peek */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
                <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 truncate">
                  {dictationTitle}
                </h2>
                <div className="flex items-center gap-1.5 text-xs text-slate-500">
                  <span className="font-semibold text-teal-700">{selectedLevel}</span>
                  <span aria-hidden="true">·</span>
                  <span>{dictationMode === 'word-list' ? 'Word List' : 'Passage'}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {pass2Items.length} {dictationMode === 'word-list' ? 'items' : 'parts'}
                  </span>
                  {voiceSource && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          voiceSource === 'ai'
                            ? 'font-medium text-emerald-700'
                            : 'font-medium text-amber-700'
                        }
                      >
                        {voiceSource === 'ai' ? 'AI Voice' : 'Browser Voice'}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <select
                  aria-label="Choose teacher voice"
                  value={selectedVoice.id}
                  onChange={(e) => {
                    stopAllDictationPlayback();
                    onVoiceChange(e.target.value);
                  }}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 cursor-pointer focus-visible:outline-2 focus-visible:outline-teal-600"
                >
                  {voices.map((voice) => (
                    <option key={voice.id} value={voice.id}>
                      {voice.label}
                    </option>
                  ))}
                </select>

                {dictationMode === 'passage' && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={spokenPunctuation}
                    onClick={() => {
                      stopAllDictationPlayback();
                      setSpokenPunctuation((prev) => !prev);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      spokenPunctuation
                        ? 'border-teal-500 bg-teal-50 text-teal-800'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span>Punctuation:</span>
                    <span>{spokenPunctuation ? 'ON' : 'OFF'}</span>
                  </button>
                )}

                {teacherPeekVisible ? (
                  <button
                    type="button"
                    onClick={() => {
                      setTeacherPeekVisible(false);
                      setPeekConfirmOpen(false);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-900 hover:bg-amber-100 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                    Hide Text
                  </button>
                ) : peekConfirmOpen ? (
                  <div className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs">
                    <span className="font-semibold text-amber-900">Peek?</span>
                    <button
                      type="button"
                      onClick={() => {
                        setTeacherPeekVisible(true);
                        setPeekConfirmOpen(false);
                      }}
                      className="rounded bg-amber-600 px-2 py-0.5 font-bold text-white hover:bg-amber-700 cursor-pointer"
                    >
                      Yes
                    </button>
                    <button
                      type="button"
                      onClick={() => setPeekConfirmOpen(false)}
                      className="rounded border border-slate-200 bg-white px-2 py-0.5 font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      No
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setPeekConfirmOpen(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    Teacher Peek
                  </button>
                )}
              </div>
            </div>

            {/* Optional Compact Teacher Peek Text Drawer */}
            {teacherPeekVisible && (
              <div className="max-h-24 overflow-y-auto rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2 text-xs sm:text-sm leading-relaxed text-slate-800 whitespace-pre-line">
                {targetText}
              </div>
            )}

            {/* 3-Pass One-Click Control Row */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {/* Pass 1 */}
              <div
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 transition-colors ${
                  activePass === 1 && (ttsPlaying || ttsLoading)
                    ? 'border-sky-400 bg-sky-50/80'
                    : 'border-slate-200 bg-slate-50/50'
                }`}
              >
                <div className="min-w-0">
                  <p className="font-display text-xs font-bold text-slate-900 truncate">
                    Pass 1 · Listen Only
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">
                    Normal speed, full read
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleTogglePass1()}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activePass === 1 && (ttsPlaying || ttsLoading)
                      ? 'bg-rose-600 text-white hover:bg-rose-700'
                      : 'bg-sky-600 text-white hover:bg-sky-700'
                  }`}
                >
                  {activePass === 1 && ttsLoading ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      <span>Loading</span>
                    </>
                  ) : activePass === 1 && ttsPlaying ? (
                    <>
                      <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                      <span>Stop</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Play</span>
                    </>
                  )}
                </button>
              </div>

              {/* Pass 2 (Primary Hands-Free Auto-Advance) */}
              <div
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 transition-colors ${
                  activePass === 2 || pass2Running || pass2Paused
                    ? 'border-teal-400 bg-teal-50/65'
                    : 'border-teal-200 bg-teal-50/35'
                }`}
              >
                <div className="min-w-0">
                  <p className="font-display text-xs font-bold text-slate-900 truncate">
                    Pass 2 · Write Slowly
                  </p>
                  <p className="text-[11px] text-teal-800 truncate tabular-nums">
                    {pass2AutoAdvance
                      ? `Auto-advance · ${pass2AutoPause}s pause`
                      : 'Manual step mode'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={pass2Items.length === 0}
                  onClick={handlePass2PlayPause}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer ${
                    pass2Running ||
                    (activePass === 2 && (ttsPlaying || ttsLoading || pass2Countdown !== null))
                      ? 'bg-amber-600 text-white hover:bg-amber-700'
                      : 'bg-teal-600 text-white hover:bg-teal-700'
                  }`}
                >
                  {activePass === 2 && ttsLoading ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      <span>Loading</span>
                    </>
                  ) : pass2Running ||
                    (activePass === 2 && (ttsPlaying || pass2Countdown !== null)) ? (
                    <>
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Pause</span>
                    </>
                  ) : pass2Paused ? (
                    <>
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Resume</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{pass2Completed ? 'Play Again' : 'Play'}</span>
                    </>
                  )}
                </button>
              </div>

              {/* Pass 3 */}
              <div
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 transition-colors ${
                  activePass === 3 && (ttsPlaying || ttsLoading)
                    ? 'border-indigo-400 bg-indigo-50/80'
                    : 'border-slate-200 bg-slate-50/50'
                }`}
              >
                <div className="min-w-0">
                  <p className="font-display text-xs font-bold text-slate-900 truncate">
                    Pass 3 · Check Work
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">
                    Full read to proofread
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleTogglePass3()}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activePass === 3 && (ttsPlaying || ttsLoading)
                      ? 'bg-rose-600 text-white hover:bg-rose-700'
                      : 'bg-indigo-600 text-white hover:bg-indigo-700'
                  }`}
                >
                  {activePass === 3 && ttsLoading ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      <span>Loading</span>
                    </>
                  ) : activePass === 3 && ttsPlaying ? (
                    <>
                      <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                      <span>Stop</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Play</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Pass 2 Hands-Free Progress & Options Strip */}
            <div className="rounded-xl border border-teal-200/80 bg-teal-50/35 px-3 py-2 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {/* Part Progress + Live Countdown Status */}
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <span className="text-xs font-bold text-teal-900 tabular-nums whitespace-nowrap">
                    Part {pass2Items.length > 0 ? pass2Index + 1 : 0} of {pass2Items.length}
                  </span>
                  <div className="h-1.5 w-24 sm:w-32 overflow-hidden rounded-full bg-slate-200/90 shrink-0">
                    <div
                      className="h-full bg-teal-600 transition-all duration-300"
                      style={{ width: `${pass2ProgressPercent}%` }}
                    />
                  </div>
                  <span className="text-xs font-medium text-slate-600 truncate tabular-nums">
                    {pass2Countdown !== null ? (
                      pass2PhaseNote === 'repeat-gap' ? (
                        <strong className="font-bold text-teal-800">
                          Repeating Part {pass2Index + 1} (2/2) in {pass2Countdown}s...
                        </strong>
                      ) : (
                        <strong className="font-bold text-teal-800">
                          Write now · next part in {pass2Countdown}s
                        </strong>
                      )
                    ) : pass2PhaseNote === 'speaking' && (ttsPlaying || ttsLoading) ? (
                      pass2RepeatEach ? (
                        `Reading Part ${pass2Index + 1} (${pass2RepeatRound}/2) slowly...`
                      ) : (
                        `Reading Part ${pass2Index + 1} slowly...`
                      )
                    ) : pass2Paused ? (
                      `Paused at Part ${pass2Index + 1} — click Resume or Replay Part`
                    ) : pass2Completed ? (
                      'Pass 2 complete — play Pass 3 to check your work!'
                    ) : pass2AutoAdvance ? (
                      'Hands-free: plays every part automatically'
                    ) : (
                      'Manual step: click Next Part when ready'
                    )}
                  </span>
                </div>

                {/* Optional Part Navigation & Replay Controls */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={pass2Items.length === 0}
                    onClick={handlePass2Replay}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    Replay Part
                  </button>
                  <button
                    type="button"
                    disabled={pass2Index <= 0}
                    onClick={handlePass2Prev}
                    aria-label="Previous part"
                    className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
                  >
                    <ArrowLeft className="h-3 w-3" aria-hidden="true" />
                    <span className="hidden sm:inline">Prev</span>
                  </button>
                  <button
                    type="button"
                    disabled={pass2Index >= pass2Items.length - 1}
                    onClick={handlePass2Next}
                    aria-label="Next part"
                    className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
                  >
                    <span className="hidden sm:inline">Next</span>
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Pause Pills + Repeat 2x + Unobtrusive Manual Step Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-teal-200/50 pt-1.5 text-[11px]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-600">Writing pause:</span>
                  <div className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white p-0.5">
                    {(
                      [
                        { label: 'Fast 3s', value: 3 as AutoPauseSeconds },
                        { label: 'Normal 5s', value: 5 as AutoPauseSeconds },
                        { label: 'Extra 8s', value: 8 as AutoPauseSeconds },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        disabled={!pass2AutoAdvance}
                        onClick={() => setPass2AutoPause(opt.value)}
                        className={`rounded-md px-2 py-0.5 font-bold transition-colors whitespace-nowrap disabled:opacity-45 cursor-pointer ${
                          pass2AutoPause === opt.value && pass2AutoAdvance
                            ? 'bg-teal-600 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={pass2RepeatEach}
                    onClick={() => setPass2RepeatEach((prev) => !prev)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      pass2RepeatEach
                        ? 'border-teal-500 bg-teal-600 text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Repeat className="h-3 w-3" aria-hidden="true" />
                    <span>Repeat each part 2x</span>
                  </button>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={!pass2AutoAdvance}
                  onClick={handleToggleManualStep}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-0.5 font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    !pass2AutoAdvance
                      ? 'border border-amber-300 bg-amber-50 text-amber-900'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <span>Manual step:</span>
                  <span className="font-bold">{!pass2AutoAdvance ? 'ON' : 'OFF'}</span>
                </button>
              </div>
            </div>
          </section>

          {/* Directly Below: Type on Screen / Upload Paper Photo Workspace */}
          <section className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 shadow-sm space-y-3">
            <div className="space-y-2.5">
              <div
                className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
                role="tablist"
                aria-label="Choose how to submit your dictation"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={submissionType === 'typed'}
                  onClick={() => {
                    setSubmissionType('typed');
                    setStep2Error(null);
                    shouldFocusTypingRef.current = true;
                  }}
                  className={`rounded-xl border p-3 text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                    submissionType === 'typed'
                      ? 'border-teal-500 bg-teal-50/60 ring-2 ring-teal-500/20 shadow-2xs'
                      : 'border-slate-200 bg-slate-50/50 hover:border-teal-300 hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold ${
                        submissionType === 'typed' ? 'text-teal-900' : 'text-slate-800'
                      }`}
                    >
                      <Keyboard className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Type on Screen</span>
                    </span>
                    {submissionType === 'typed' && (
                      <span className="text-xs font-semibold tabular-nums text-teal-800">
                        {currentTypedWords} {currentTypedWords === 1 ? 'word' : 'words'}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Spellcheck is turned off, just like real dictation.
                  </p>
                </button>

                {!zeroAiMode && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={submissionType === 'photo'}
                    onClick={() => {
                      setSubmissionType('photo');
                      setStep2Error(null);
                    }}
                    className={`rounded-xl border p-3 text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                      submissionType === 'photo'
                        ? 'border-emerald-500 bg-emerald-50/65 ring-2 ring-emerald-500/20 shadow-2xs'
                        : 'border-emerald-200/90 bg-emerald-50/30 hover:border-emerald-400 hover:bg-emerald-50/50'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold ${
                          submissionType === 'photo' ? 'text-emerald-950' : 'text-slate-900'
                        }`}
                      >
                        <Camera className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
                        <span>Upload Paper Photo (Exercise Book)</span>
                      </span>
                      <span className="inline-flex items-center rounded-md border border-emerald-300 bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-900 whitespace-nowrap">
                        Recommended for Real Exam Practice
                      </span>
                    </div>
                    <p className="text-[11px] text-emerald-900/90 leading-snug">
                      Writing with pencil and paper builds real dictation memory—just snap a photo when you finish!
                    </p>
                  </button>
                )}
              </div>
            </div>

            {/* 3-Speed Scaffolded Dictation Audio Bar */}
            <div
              data-testid="dictation-3speed-bar"
              className="rounded-xl border border-teal-200 bg-teal-50/50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
            >
              <div className="text-xs font-bold text-teal-950">
                3-Speed Audio Helper
                {scaffoldSpeedLabel && (
                  <span className="ml-2 rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-bold text-teal-800">
                    {scaffoldSpeedLabel}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    stopAllDictationPlayback();
                    setScaffoldSpeedLabel('Natural (1.0x)');
                    speakText(targetText.trim(), {
                      rate: 1.0,
                      onEnd: () => setScaffoldSpeedLabel(null),
                      onError: () => setScaffoldSpeedLabel(null),
                    });
                  }}
                  className="rounded-lg border border-teal-300 bg-white px-2.5 py-1 text-[11px] font-bold text-teal-900 hover:bg-teal-100 cursor-pointer"
                >
                  1. Natural (1.0x)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopAllDictationPlayback();
                    setScaffoldSpeedLabel('Phrased Chunks');
                    speakPhrasedChunks(targetText.trim(), {
                      rate: 0.9,
                      pauseMs: 950,
                      onChunkChange: (idx, _chunk, total) =>
                        setScaffoldSpeedLabel(`Chunk ${idx + 1}/${total}`),
                      onEnd: () => setScaffoldSpeedLabel(null),
                      onError: () => setScaffoldSpeedLabel(null),
                    });
                  }}
                  className="rounded-lg border border-teal-300 bg-white px-2.5 py-1 text-[11px] font-bold text-teal-900 hover:bg-teal-100 cursor-pointer"
                >
                  2. Phrased Chunks (0.9x)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopAllDictationPlayback();
                    setScaffoldSpeedLabel('Slow (0.80x)');
                    speakText(targetText.trim(), {
                      rate: 0.8,
                      onEnd: () => setScaffoldSpeedLabel(null),
                      onError: () => setScaffoldSpeedLabel(null),
                    });
                  }}
                  className="rounded-lg border border-teal-300 bg-white px-2.5 py-1 text-[11px] font-bold text-teal-900 hover:bg-teal-100 cursor-pointer"
                >
                  3. Slow Breakdown (0.80x)
                </button>
                {scaffoldSpeedLabel && (
                  <button
                    type="button"
                    onClick={() => {
                      stopSpeaking();
                      setScaffoldSpeedLabel(null);
                    }}
                    className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-800 hover:bg-rose-100 cursor-pointer"
                  >
                    Stop
                  </button>
                )}
              </div>
            </div>

            {/* Option 1: Type on Screen */}
            {submissionType === 'typed' && (
              <textarea
                ref={typingTextareaRef}
                rows={7}
                value={typedText}
                maxLength={2500}
                spellCheck={false}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                onChange={(e) => setTypedText(e.target.value)}
                placeholder={
                  dictationMode === 'word-list'
                    ? 'Click Play on Pass 2 above and start typing — press Enter after each word or phrase...'
                    : 'Click Play on Pass 2 above and start typing what you hear, including capital letters and punctuation...'
                }
                className="w-full min-h-[168px] rounded-xl border border-slate-200 bg-slate-50/40 p-3.5 text-base leading-relaxed text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              />
            )}

            {/* Option 2: Upload Paper Photo */}
            {!zeroAiMode && submissionType === 'photo' && (
              <div className="space-y-3">
                <input
                  ref={paperInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => void handlePaperFileChange(e)}
                  className="hidden"
                />

                {!paperPreviewUrl ? (
                  <div className="rounded-2xl border-2 border-dashed border-indigo-200 bg-indigo-50/35 p-5 text-center space-y-2.5">
                    <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
                      {paperCompressing ? (
                        <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Camera className="h-5 w-5" aria-hidden="true" />
                      )}
                    </div>
                    <div className="space-y-1">
                      <p className="font-display text-sm sm:text-base font-bold text-slate-900">
                        {paperCompressing
                          ? 'Optimizing your photo...'
                          : 'Snap or Upload Your Paper Exercise Book'}
                      </p>
                      <p className="text-xs text-slate-600 max-w-md mx-auto">
                        Write neatly in dark pen or pencil in good light, then take or choose a clear flat photo.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={paperCompressing}
                      onClick={() => paperInputRef.current?.click()}
                      className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 cursor-pointer"
                    >
                      <Camera className="h-4 w-4" aria-hidden="true" />
                      Choose / Take Photo
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                      <img
                        src={paperPreviewUrl}
                        alt="Student handwritten dictation preview"
                        className="mx-auto max-h-52 rounded-lg object-contain"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-slate-500">
                        Tip: Write neatly in dark pen/pencil in good light.
                      </span>
                      <button
                        type="button"
                        onClick={() => paperInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        Retake / Choose Another
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {step2Error && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 p-3 flex items-start gap-2.5 text-xs sm:text-sm text-rose-900"
              >
                <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-semibold">Heads up</p>
                  <p className="mt-0.5 text-rose-800">{step2Error}</p>
                  {step2ErrorDetails && (
                    <p className="mt-1 font-mono text-xs text-rose-700 break-words">
                      {step2ErrorDetails}
                    </p>
                  )}
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={gradeLoading || (!zeroAiMode && serverStatus !== 'ready')}
              onClick={() => void handleGradeDictation()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 px-5 py-3 text-sm font-bold text-white shadow-xs transition-colors hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {gradeLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Checking your dictation &amp; spelling...</span>
                </>
              ) : !zeroAiMode && serverStatus !== 'ready' ? (
                <span>Warming up dictation coach...</span>
              ) : (
                <>
                  <Send className="h-4 w-4" aria-hidden="true" />
                  <span>{zeroAiMode ? 'Check My Dictation (On-Device)' : 'Check My Dictation!'}</span>
                </>
              )}
            </button>
          </section>
        </div>
      )}

      {/* ================================================================
          STEP 3 — HK ESL AUDIT, CORRECTIONS / FIX-IT & READ ALOUD BONUS
         ================================================================ */}
      {step === 3 && gradeResult && (
        <div className="space-y-6">
          {/* Result Summary Card */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 md:p-8 shadow-sm space-y-6">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
              <div className="space-y-3 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
                  <span>{selectedLevel} Dictation Report</span>
                  <span aria-hidden="true">·</span>
                  <span>{dictationTitle}</span>
                  <LevelRubricBadge level={selectedLevel} rubricLabel={gradeResult.rubricLabel} />
                </div>

                <h2 className="font-display text-2xl md:text-3xl font-bold text-slate-900 text-balance">
                  {gradeResult.summaryPraise}
                </h2>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <StarRating stars={gradeResult.overallStars} size="lg" showLabel />
                  <span className="inline-flex items-center rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-1.5 text-sm font-bold text-teal-900 tabular-nums">
                    Accuracy: {gradeResult.accuracyPercent}%
                  </span>
                  <span className="text-sm text-slate-600">
                    Score:{' '}
                    <strong className="font-bold text-slate-900 tabular-nums">
                      {gradeResult.overallScore}/10
                    </strong>
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 tabular-nums">
                    <Star className="h-3.5 w-3.5 text-amber-500 fill-amber-400" aria-hidden="true" />
                    +{sessionStarsEarned} Stars Earned
                  </span>
                  {sessionPersonalBest && (
                    <span className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-gradient-to-r from-amber-50 to-yellow-50 px-3 py-1.5 text-xs font-bold text-amber-900">
                      <Trophy className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                      Personal Best!
                    </span>
                  )}
                  {(offlineCoachSummary?.missedTargets.length || gradeResult.mistakes.length > 0) && (
                    <button
                      type="button"
                      data-testid="dictation-redrill-missed-btn"
                      onClick={() => {
                        const missedList =
                          offlineCoachSummary && offlineCoachSummary.missedTargets.length > 0
                            ? offlineCoachSummary.missedTargets
                            : Array.from(
                                new Set(
                                  gradeResult.mistakes
                                    .map((m) => m.targetWord.replace(/^[.,!?;:"'“”‘’()[\]]+|[.,!?;:"'“”‘’()[\]]+$/g, '').trim())
                                    .filter(Boolean),
                                ),
                              );
                        if (missedList.length === 0) return;
                        stopAllDictationPlayback();
                        setDictationTitle(`${dictationTitle || `${selectedLevel} Dictation`} (Missed Words Drill)`);
                        setDictationMode('word-list');
                        setTargetText(missedList.join('\n'));
                        setTypedText('');
                        setGradeResult(null);
                        setOfflineCoachSummary(null);
                        setStep(2);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-2xs hover:bg-teal-700 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        Re-Drill Missed Words (
                        {offlineCoachSummary?.missedTargets.length || gradeResult.mistakes.length})
                      </span>
                    </button>
                  )}
                </div>

                <div className="rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-xs sm:text-sm text-sky-950">
                  <strong className="font-bold">Next Study Tip: </strong>
                  {gradeResult.shortTip}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setSummaryCardOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100 whitespace-nowrap cursor-pointer"
                >
                  <ImageIcon className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                  Save Summary Card for Google Classroom
                </button>
                <button
                  type="button"
                  onClick={() => navigateToStep(2)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Try Dictation Again
                </button>
                <button
                  type="button"
                  onClick={() => navigateToStep(1)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-teal-700 cursor-pointer"
                >
                  New Dictation
                </button>
              </div>
            </div>

            {/* Transcribed Handwriting Box (if submitted via photo) */}
            {submissionType === 'photo' && gradeResult.transcribedStudentText && (
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-wide text-indigo-900">
                  What AI Read From Your Handwritten Paper
                </p>
                <p className="text-sm leading-relaxed text-slate-800 whitespace-pre-line font-medium">
                  {gradeResult.transcribedStudentText}
                </p>
              </div>
            )}

            {/* Super Wins Cards */}
            {gradeResult.superWins.length > 0 && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/55 p-4 space-y-2.5">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
                  <h3 className="font-display text-xs font-bold uppercase tracking-wide text-emerald-900">
                    🌟 Super Wins
                  </h3>
                </div>
                <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {gradeResult.superWins.map((win, idx) => (
                    <li
                      key={`${win.label}-${idx}`}
                      className="rounded-xl border border-emerald-200/80 bg-white px-3.5 py-2.5 text-xs"
                    >
                      <p className="font-bold text-emerald-900">{win.label}</p>
                      <p className="mt-0.5 text-slate-600 leading-relaxed">{win.detail}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* Color-Coded Word Diff */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Word-by-Word Comparison
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Compare every word and punctuation mark against the target dictation.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded border border-emerald-400 bg-emerald-100" />
                  <span className="font-semibold text-emerald-800">Correct</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded border border-rose-400 bg-rose-100" />
                  <span className="font-semibold text-rose-800">Wrong</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded border border-dashed border-slate-400 bg-slate-100" />
                  <span className="font-semibold text-slate-700">Missing</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded border border-violet-400 bg-violet-100" />
                  <span className="font-semibold text-violet-800">Extra</span>
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-baseline gap-2 leading-loose text-base sm:text-lg">
              {gradeResult.wordDiffs.map((diff, idx) => {
                if (diff.status === 'correct') {
                  return (
                    <span
                      key={idx}
                      className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-medium text-emerald-900"
                    >
                      {diff.target || diff.heardOrTyped}
                    </span>
                  );
                }
                if (diff.status === 'wrong') {
                  return (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-2 py-0.5 text-rose-900"
                    >
                      <span className="line-through decoration-rose-500 text-rose-700">
                        {diff.heardOrTyped || '?'}
                      </span>
                      <span className="text-xs text-slate-400" aria-hidden="true">→</span>
                      <span className="font-bold text-amber-900">{diff.target}</span>
                    </span>
                  );
                }
                if (diff.status === 'missing') {
                  return (
                    <span
                      key={idx}
                      className="rounded-lg border border-dashed border-slate-400 bg-slate-100 px-2 py-0.5 font-medium text-slate-700"
                      title="Missing word"
                    >
                      [{diff.target}]
                    </span>
                  );
                }
                return (
                  <span
                    key={idx}
                    className="rounded-lg border border-violet-300 bg-violet-50 px-2 py-0.5 font-medium text-violet-900 line-through decoration-violet-400"
                    title="Extra word"
                  >
                    +{diff.heardOrTyped}
                  </span>
                );
              })}
            </div>
          </section>

          {/* Interactive Corrections / Fix-It Checklist */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Interactive Corrections / Fix-It Checklist
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {submissionType === 'photo' ? (
                    <>
                      Listen to each word, write corrections <strong>3× in your Paper Exercise Book</strong>, and tick Done!
                    </>
                  ) : (
                    <>
                      Listen to each word and type the correct spelling <strong>2 times</strong> to clear it!
                    </>
                  )}
                </p>
              </div>
              <span className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-bold text-teal-800 tabular-nums">
                {fixedMistakesCount} / {totalMistakes} Fixed
              </span>
            </div>

            {allFixed && (
              <div
                role="status"
                className="rounded-2xl border border-emerald-300 bg-gradient-to-r from-emerald-50 via-teal-50 to-amber-50 p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-emerald-950"
              >
                <div className="flex items-start sm:items-center gap-3.5">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-600 text-white shrink-0">
                    <Award className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="font-display text-base font-bold">
                      {totalMistakes === 0
                        ? 'Perfect Dictation — 100% Clean!'
                        : 'All Corrections / Fix-It Complete!'}
                    </p>
                    <p className="text-xs sm:text-sm text-emerald-900 mt-0.5">
                      {totalMistakes === 0
                        ? 'Every single word, ending, and punctuation mark matched cleanly. Try the Read Aloud bonus below!'
                        : submissionType === 'photo'
                          ? 'Awesome persistence! Every mistake has been practiced in your Paper Exercise Book and checked off.'
                          : 'Awesome persistence! Every mistake has been practiced twice and cleared.'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-900 shadow-2xs tabular-nums">
                    <Star className="h-3.5 w-3.5 text-amber-500 fill-amber-400" aria-hidden="true" />
                    +{sessionStarsEarned} Stars Earned!
                  </span>
                  {sessionPersonalBest && (
                    <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400 bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-950 shadow-2xs">
                      <Trophy className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
                      Personal Best!
                    </span>
                  )}
                </div>
              </div>
            )}

            {totalMistakes > 0 && (
              <ul className="space-y-4">
                {gradeResult.mistakes.map((mistake) => {
                  const count = fixCounts[mistake.id] ?? 0;
                  const isPaperChecked = Boolean(paperCheckedFixes[mistake.id]);
                  const isCleared =
                    submissionType === 'photo' ? isPaperChecked || count >= 2 : count >= 2;
                  const showPaperTypingBox = Boolean(paperTypingExpanded[mistake.id]);
                  const tagStyle = ERROR_TAG_STYLES[mistake.tag] ?? ERROR_TAG_STYLES.spelling;
                  const isHearing = hearingMistakeId === mistake.id;
                  const isLoadingAudio = loadingMistakeId === mistake.id;
                  const hint = fixHints[mistake.id];
                  const fixTarget = getFixTarget(mistake);

                  return (
                    <li
                      key={mistake.id}
                      className={`rounded-2xl border p-4 sm:p-5 transition-colors space-y-3 ${
                        isCleared
                          ? 'border-emerald-300 bg-emerald-50/45'
                          : 'border-slate-200 bg-slate-50/40'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${tagStyle.badge}`}
                            >
                              {mistake.tagLabel || tagStyle.shortLabel}
                            </span>
                            <span className="text-xs text-slate-500">
                              You wrote:{' '}
                              <span className="font-semibold text-rose-700 line-through">
                                {mistake.studentAttempt}
                              </span>
                            </span>
                            <span className="text-slate-400" aria-hidden="true">→</span>
                            <span className="font-display text-base font-bold text-slate-900">
                              {mistake.targetWord}
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                            {mistake.explanation}
                          </p>
                          <p className="text-xs text-teal-800 font-medium">
                            💡 Tip: {mistake.tip}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={isLoadingAudio}
                            onClick={() => void handleHearMistakeWord(mistake)}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                              isHearing
                                ? 'bg-teal-600 text-white'
                                : 'border border-slate-200 bg-white text-slate-700 hover:bg-teal-50 hover:text-teal-800'
                            }`}
                          >
                            {isLoadingAudio ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            {isLoadingAudio ? 'Loading...' : isHearing ? 'Playing' : 'Hear Word'}
                          </button>

                          {submissionType === 'photo' ? (
                            <span
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold tabular-nums ${
                                isCleared
                                  ? 'border-emerald-300 bg-emerald-600 text-white'
                                  : 'border-slate-200 bg-white text-slate-600'
                              }`}
                            >
                              {isCleared && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                              {isCleared ? 'Done!' : '3× in book'}
                            </span>
                          ) : (
                            <span
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold tabular-nums ${
                                isCleared
                                  ? 'border-emerald-300 bg-emerald-600 text-white'
                                  : count === 1
                                    ? 'border-amber-300 bg-amber-50 text-amber-800'
                                    : 'border-slate-200 bg-white text-slate-600'
                              }`}
                            >
                              {isCleared && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                              {isCleared ? '2/2 Fixed!' : `${count}/2`}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Written Paper Mode: Paper Exercise Book 3x checklist + optional typing practice */}
                      {submissionType === 'photo' ? (
                        <div className="space-y-2.5 pt-1">
                          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5">
                            <label className="inline-flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-slate-800 cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={isPaperChecked}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setPaperCheckedFixes((prev) => ({
                                    ...prev,
                                    [mistake.id]: checked,
                                  }));
                                }}
                                className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                              />
                              <span>
                                Write corrections 3× in your Paper Exercise Book —{' '}
                                <strong className={isPaperChecked ? 'text-emerald-700' : 'text-teal-800'}>
                                  Done in my book
                                </strong>
                              </span>
                            </label>

                            <button
                              type="button"
                              onClick={() =>
                                setPaperTypingExpanded((prev) => ({
                                  ...prev,
                                  [mistake.id]: !prev[mistake.id],
                                }))
                              }
                              className="text-xs font-semibold text-indigo-700 hover:text-indigo-900 hover:underline underline-offset-2 whitespace-nowrap cursor-pointer"
                            >
                              {showPaperTypingBox
                                ? 'Hide typing box'
                                : 'Practice typing it here'}
                            </button>
                          </div>

                          {showPaperTypingBox && count < 2 && (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                handleFixSubmit(mistake);
                              }}
                              className="space-y-1.5"
                            >
                              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                                <input
                                  type="text"
                                  value={fixInputs[mistake.id] ?? ''}
                                  onChange={(e) =>
                                    setFixInputs((prev) => ({ ...prev, [mistake.id]: e.target.value }))
                                  }
                                  spellCheck={false}
                                  autoComplete="off"
                                  autoCorrect="off"
                                  autoCapitalize="off"
                                  placeholder={`Type "${fixTarget}" (${count + 1} of 2)...`}
                                  aria-label={`Fix-It input for ${fixTarget}`}
                                  className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                                />
                                <button
                                  type="submit"
                                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-700 whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                  Check ({count}/2)
                                </button>
                              </div>
                              {hint && (
                                <p className="text-xs font-medium text-amber-800">{hint}</p>
                              )}
                            </form>
                          )}
                        </div>
                      ) : (
                        !isCleared && (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              handleFixSubmit(mistake);
                            }}
                            className="space-y-1.5 pt-1"
                          >
                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                              <input
                                type="text"
                                value={fixInputs[mistake.id] ?? ''}
                                onChange={(e) =>
                                  setFixInputs((prev) => ({ ...prev, [mistake.id]: e.target.value }))
                                }
                                spellCheck={false}
                                autoComplete="off"
                                autoCorrect="off"
                                autoCapitalize="off"
                                placeholder={`Type "${fixTarget}" (${count + 1} of 2)...`}
                                aria-label={`Fix-It input for ${fixTarget}`}
                                className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                              />
                              <button
                                type="submit"
                                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white hover:bg-teal-700 whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                Check ({count}/2)
                              </button>
                            </div>
                            {hint && (
                              <p className="text-xs font-medium text-amber-800">{hint}</p>
                            )}
                          </form>
                        )
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Optional "Read Your Dictation Aloud" Bonus Card */}
          <section className="rounded-2xl border border-indigo-200/90 bg-gradient-to-br from-white via-indigo-50/45 to-sky-50/50 p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700">
                  <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Bonus Oral Practice</span>
                </div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Read Your Dictation Aloud!
                </h3>
                <p className="text-xs sm:text-sm text-slate-600">
                  Now that you know how to spell every word, read it aloud for instant feedback on pronunciation, <code className="font-mono text-indigo-700">-ed</code> endings, and intonation.
                </p>
              </div>
            </div>

            {/* Always show the full target passage cleanly above Record controls so students can read while reciting */}
            <div className="rounded-xl border border-indigo-200/80 bg-white/95 p-4 space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wide text-indigo-700">
                Passage to Read Aloud
              </p>
              <p className="text-sm sm:text-base leading-relaxed text-slate-900 whitespace-pre-line font-medium">
                {targetText}
              </p>
            </div>

            {bonusError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 flex items-start gap-2.5 text-xs sm:text-sm text-rose-900"
              >
                <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{bonusError}</span>
              </div>
            )}

            {bonusPhase === 'idle' && (
              <div className="rounded-xl border border-indigo-200/80 bg-white/90 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Read the passage above clearly at a steady pace and watch your <code className="font-mono text-indigo-700">-ed</code> / <code className="font-mono text-indigo-700">-s</code> endings.
                </p>
                <button
                  type="button"
                  onClick={() => void startBonusRecording()}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-indigo-700 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Mic className="h-4 w-4" aria-hidden="true" />
                  Record Bonus Reading
                </button>
              </div>
            )}

            {bonusPhase === 'recording' && (
              <div className="rounded-xl border border-rose-200 bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="h-3 w-3 rounded-full bg-rose-600 animate-pulse" aria-hidden="true" />
                    <span className="text-sm font-bold text-slate-900">
                      Recording... {formatSeconds(bonusElapsed)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={resetBonusRecorder}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={stopBonusRecording}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-rose-700 cursor-pointer"
                    >
                      <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      Finish Recording
                    </button>
                  </div>
                </div>
                <LiveSoundBar stream={bonusStream} isRecording={bonusPhase === 'recording'} />
              </div>
            )}

            {bonusPhase === 'review' && (
              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm font-bold text-slate-900">
                    Recording Saved ({formatSeconds(bonusElapsed)})
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void startBonusRecording()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Re-record
                    </button>
                    <button
                      type="button"
                      disabled={serverStatus !== 'ready'}
                      onClick={() => void handleSubmitBonusReadAloud()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                    >
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      {serverStatus === 'ready' ? 'Check My Speaking!' : 'Warming up...'}
                    </button>
                  </div>
                </div>
                {bonusAudioUrl && (
                  <audio controls src={bonusAudioUrl} className="h-10 w-full" />
                )}
              </div>
            )}

            {bonusPhase === 'grading' && (
              <SpeechAnalysisMeter
                mode="read-aloud"
                statusHint={bonusGradingStep}
                completed={bonusDone}
              />
            )}

            {bonusPhase === 'results' && bonusResult && (
              <div className="rounded-xl border border-indigo-200 bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <StarRating stars={bonusResult.overallStars} size="md" showLabel />
                      <span className="text-sm font-bold text-indigo-800 tabular-nums">
                        {bonusResult.overallScore}/10
                      </span>
                    </div>
                    <p className="font-display text-base font-bold text-slate-900">
                      {bonusResult.summaryPraise}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={resetBonusRecorder}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Read Again
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  {[
                    {
                      title: 'Pronunciation & -ed',
                      score: bonusResult.pronunciationScore,
                      note: bonusResult.pronunciationFeedback,
                    },
                    {
                      title: 'Intonation',
                      score: bonusResult.intonationScore,
                      note: bonusResult.intonationFeedback,
                    },
                    {
                      title: 'Punctuation & Pacing',
                      score: bonusResult.punctuationScore,
                      note: bonusResult.punctuationFeedback,
                    },
                  ].map((skill) => (
                    <div
                      key={skill.title}
                      className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900">{skill.title}</span>
                        <span className="text-sm font-bold text-indigo-700 tabular-nums">
                          {skill.score}/10
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">{skill.note}</p>
                    </div>
                  ))}
                </div>

                {bonusResult.encouragingTips?.length > 0 && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/55 px-4 py-3 text-xs text-emerald-900 space-y-1">
                    <p className="font-bold">Speaking Tips:</p>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {bonusResult.encouragingTips.slice(0, 2).map((tip, i) => (
                        <li key={i}>{tip}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* End-of-Page Actions */}
          <section
            aria-label="Next dictation actions"
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <p className="font-display text-base font-bold text-slate-900">
                Ready for your next step?
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Retry this dictation for 100% accuracy or start a new weekly list.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {onBackToHome && (
                <button
                  type="button"
                  onClick={handleBackToHome}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap cursor-pointer"
                >
                  <Home className="h-4 w-4 text-slate-600" aria-hidden="true" />
                  Back to Home
                </button>
              )}
              <button
                type="button"
                onClick={() => setSummaryCardOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs sm:text-sm font-bold text-emerald-900 hover:bg-emerald-100 whitespace-nowrap cursor-pointer"
              >
                <ImageIcon className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                Save Summary Card for Google Classroom
              </button>
              <button
                type="button"
                onClick={() => navigateToStep(2)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-teal-300 bg-teal-50 px-4 py-2.5 text-xs sm:text-sm font-bold text-teal-900 hover:bg-teal-100 whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Try This Dictation Again
              </button>
              <button
                type="button"
                onClick={() => navigateToStep(1)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-xs hover:bg-teal-700 whitespace-nowrap cursor-pointer"
              >
                <span>New Dictation</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </section>

          <SummaryCardModal
            open={summaryCardOpen}
            onClose={() => setSummaryCardOpen(false)}
            summary={{
              activityLabel: 'Weekly Dictation Coach',
              level: selectedLevel,
              title: dictationTitle.trim() || `${selectedLevel} Weekly Dictation`,
              scoreText: `${gradeResult.overallScore}/10 (${gradeResult.accuracyPercent}% Accuracy)`,
              starsEarned: sessionStarsEarned,
              streakDays: Math.max(1, streakDays),
              correctionsStatus:
                totalMistakes === 0
                  ? 'Zero Mistakes — Perfect Dictation!'
                  : allFixed
                    ? 'All Fix-It Corrections Completed!'
                    : `${fixedMistakesCount} / ${totalMistakes} Fix-It Corrections Completed`,
              highlightLine:
                gradeResult.superWins.length > 0
                  ? `Super Win (${gradeResult.superWins[0].label}): ${gradeResult.superWins[0].detail}`
                  : gradeResult.summaryPraise,
              isPersonalBest: sessionPersonalBest,
            } satisfies SummaryCardData}
          />
        </div>
      )}
    </div>
  );
}
