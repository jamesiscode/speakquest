import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Clock,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Send,
  SkipForward,
  Square,
} from 'lucide-react';
import { countPunctuation, countWords } from '../data/passages';
import type { EvaluationResult, Passage, PracticePhase, VoiceOption } from '../types/readAloud';
import { apiFetch } from '../utils/accessCode';
import { stopSpeaking } from '../utils/speech';
import { LiveSoundBar } from './LiveSoundBar';
import { ModelReadingPlayer } from './ModelReadingPlayer';
import { ResultsView } from './ResultsView';
import { SpeechAnalysisMeter } from './SpeechAnalysisMeter';

const DEFAULT_PREP_SECONDS = 60;
const MAX_RECORD_SECONDS = 120;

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
  showHarbourIllustration?: boolean;
  resetSignal?: number;
  streakDays?: number;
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
  showHarbourIllustration = true,
  resetSignal = 0,
  streakDays = 1,
}: ReadAloudStudioProps) {
  const [phase, setPhase] = useState<PracticePhase>('idle');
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

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const recordedAudioUrlRef = useRef<string | null>(null);
  const recordingEpochRef = useRef<number>(0);
  const gradingControllerRef = useRef<AbortController | null>(null);
  const mountedRef = useRef<boolean>(true);

  const wordCount = useMemo(() => countWords(passage.text), [passage.text]);
  const punctCounts = useMemo(() => countPunctuation(passage.text), [passage.text]);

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

  // Reset cleanly when passage or external reset signal changes
  useEffect(() => {
    resetSession('idle');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passage.id, resetSignal]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      recordingEpochRef.current += 1;
      if (gradingControllerRef.current) {
        gradingControllerRef.current.abort();
        gradingControllerRef.current = null;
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

  const startRecording = async () => {
    setErrorMessage(null);
    setErrorDetails(null);
    stopSpeaking();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorMessage(
        'Microphone recording is not supported in this browser. Please use Google Chrome or Safari on desktop, iPad, or mobile.',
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
        const rawType = recorder.mimeType || preferredMimeType || 'audio/webm';
        const normalizedType = normalizeClientAudioMimeType(rawType);
        const blob = new Blob(audioChunksRef.current, { type: normalizedType });
        stopMediaTracks();
        mediaRecorderRef.current = null;

        if (blob.size < 200) {
          setErrorMessage('The recording was too short. Please speak clearly and try again.');
          setErrorDetails(`Recorded audio size was ${blob.size} bytes.`);
          setPhase('ready');
          return;
        }

        const url = URL.createObjectURL(blob);
        recordedAudioUrlRef.current = url;
        setRecordedBlob(blob);
        setRecordedMimeType(normalizedType);
        setRecordedAudioUrl(url);
        setPhase('review');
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

  const handleSubmitForGrading = async () => {
    if (!recordedBlob || recordedBlob.size === 0) {
      setErrorMessage('Please record yourself reading the passage first.');
      setErrorDetails('Recorded audio blob is empty.');
      return;
    }

    if (gradingControllerRef.current) {
      gradingControllerRef.current.abort();
    }

    const sizeKb = Math.max(1, Math.round(recordedBlob.size / 1024));
    const controller = new AbortController();
    gradingControllerRef.current = controller;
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
      const rawBase64 = await blobToBase64(recordedBlob);
      if (!mountedRef.current || controller.signal.aborted) return;

      const audioBase64 = rawBase64.replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
      if (!audioBase64) {
        throw new Error('Recorded audio was empty after encoding.');
      }

      const normalizedMimeType = normalizeClientAudioMimeType(
        recordedMimeType || recordedBlob.type || 'audio/webm',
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
        hasAccessCode?: boolean;
      };
      if (!mountedRef.current || controller.signal.aborted) return;

      if (healthData.hasAccessCode === false) {
        onServerStatusChange('error');
        throw new Error('Class access code is not configured in Settings > Secrets.');
      }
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
          targetText: passage.text,
          level: passage.level,
          passageTitle: passage.title,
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
      onEvaluationComplete?.(payload);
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

  const activePrepOptionLabel =
    PREP_OPTIONS.find((opt) => opt.seconds === prepDuration)?.label ?? `${prepDuration}s`;
  const prepPercent =
    prepTotalSeconds > 0
      ? Math.min(100, Math.round(((prepTotalSeconds - prepRemaining) / prepTotalSeconds) * 100))
      : 100;
  const recordPercent = Math.min(100, Math.round((recordElapsed / MAX_RECORD_SECONDS) * 100));

  if (phase === 'results' && evaluation) {
    const isFullAssessmentVisible = !collapseResultsByDefault || showFullAssessment;
    return (
      <div className="space-y-6">
        {renderResultsTopBanner?.(evaluation, () => resetSession('preparing'), {
          showFullAssessment,
          toggleFullAssessment: () => setShowFullAssessment((prev) => !prev),
        })}
        {isFullAssessmentVisible && (
          <ResultsView
            passage={passage}
            result={evaluation}
            recordedAudioUrl={recordedAudioUrl}
            voices={voices}
            selectedVoiceId={selectedVoiceId}
            onVoiceChange={onVoiceChange}
            onRetrySamePassage={() => resetSession('preparing')}
            onBackToSelection={() => resetSession('idle')}
            streakDays={streakDays}
          />
        )}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
      {/* Left Zone (62%): Reading Passage & Timer / Recorder Stage */}
      <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-sky-700">{passage.level}</span>
              <span aria-hidden="true">·</span>
              <span>{passage.topic}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{wordCount} words</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {punctCounts.commas} commas, {punctCounts.periods} periods, {punctCounts.expressive} !/?
              </span>
            </div>
            <h2 className="mt-1.5 font-display text-2xl font-bold text-slate-900">
              {passage.title}
            </h2>
          </div>
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <BookOpen className="h-4 w-4 text-sky-600" aria-hidden="true" />
            <span>Read every word clearly</span>
          </div>
        </div>

        {/* Passage Text Display */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 sm:p-6">
          <p className="text-xl sm:text-2xl leading-[1.8] font-medium text-slate-900">
            {passage.text}
          </p>
        </div>

        <div className="space-y-3">
          <p className="text-xs text-slate-600">
            <strong className="font-semibold text-slate-800">Teacher&apos;s Focus:</strong>{' '}
            {passage.focusSkill}
          </p>

          {phase !== 'recording' && phase !== 'grading' && (
            <ModelReadingPlayer
              text={passage.text}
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
                    disabled={serverStatus !== 'ready'}
                    onClick={() => void handleSubmitForGrading()}
                    className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-700 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    {serverStatus === 'ready' ? 'Submit for Grading' : 'Warming up...'}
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
  );
}
