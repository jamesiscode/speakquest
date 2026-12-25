import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronUp,
  Circle,
  Clock,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  SkipForward,
  Sparkles,
  Square,
} from 'lucide-react';
import type {
  EscapeRoom,
  PresentationEvaluationResult,
} from '../types/escapeRoom';
import { apiFetch } from '../utils/accessCode';
import { stopSpeaking } from '../utils/speech';
import { LiveSoundBar } from './LiveSoundBar';
import { blobToBase64, normalizeClientAudioMimeType } from './ReadAloudStudio';
import { SpeechAnalysisMeter } from './SpeechAnalysisMeter';
import { EslDiagnosticsPanel, LevelRubricBadge } from './SpokenFeedbackExtras';
import { StarRating } from './StarRating';
import { ZeroAiPeelHelper } from './ZeroAiPeelHelper';
import { TsaVisualStimulus, buildVisualStimulusSummary } from './TsaVisualStimulus';

const DEFAULT_PREP_OPTIONS = [
  { label: 'No Prep (0s)', seconds: 0 },
  { label: '1 min', seconds: 60 },
  { label: '2 min', seconds: 120 },
  { label: '3 min', seconds: 180 },
] as const;

const KS1_PREP_OPTIONS = [
  { label: 'No Prep (0s)', seconds: 0 },
  { label: '30s', seconds: 30 },
  { label: '1 min', seconds: 60 },
  { label: '2 min', seconds: 120 },
] as const;

type PresentationPhase = 'idle' | 'preparing' | 'ready' | 'recording' | 'review' | 'grading' | 'results';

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

interface Lock3PresentationProps {
  room: EscapeRoom;
  serverStatus: 'warming' | 'ready' | 'error';
  onServerStatusChange: (status: 'warming' | 'ready' | 'error') => void;
  savedResult: PresentationEvaluationResult | null;
  lock4Unlocked: boolean;
  onPresentationEvaluated: (roomId: string, result: PresentationEvaluationResult) => void;
  onTeacherOverrideLock4: (roomId: string) => void;
  onOpenLock4: () => void;
  zeroAiMode?: boolean;
}

export function Lock3Presentation({
  room,
  serverStatus,
  onServerStatusChange,
  savedResult,
  lock4Unlocked,
  onPresentationEvaluated,
  onTeacherOverrideLock4,
  onOpenLock4,
  zeroAiMode = false,
}: Lock3PresentationProps) {
  const isPictureCard = room.presentationTopic.tsaFormat === 'picture-card';
  const isP2Story = room.level === 'P2';
  const defaultPrepSeconds =
    room.presentationTopic.defaultPrepSeconds ?? (isPictureCard || isP2Story ? 60 : 180);
  const maxPresentationSeconds =
    room.presentationTopic.maxSeconds ?? (isPictureCard ? 60 : isP2Story ? 90 : 120);
  const prepOptions = isPictureCard || isP2Story ? KS1_PREP_OPTIONS : DEFAULT_PREP_OPTIONS;

  const [phase, setPhase] = useState<PresentationPhase>(() => (savedResult ? 'results' : 'idle'));
  const [showFullAssessment, setShowFullAssessment] = useState<boolean>(false);

  const [prepDuration, setPrepDuration] = useState<number>(defaultPrepSeconds);
  const [prepTotalSeconds, setPrepTotalSeconds] = useState<number>(defaultPrepSeconds);
  const [prepRemaining, setPrepRemaining] = useState<number>(defaultPrepSeconds);
  const [prepPaused, setPrepPaused] = useState<boolean>(false);

  const [recordElapsed, setRecordElapsed] = useState<number>(0);
  const [mediaStream, setMediaStream] = useState<MediaStream | null>(null);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedMimeType, setRecordedMimeType] = useState<string>('audio/webm');
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);

  const [evaluation, setEvaluation] = useState<PresentationEvaluationResult | null>(savedResult);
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
    (nextPhase: PresentationPhase = 'idle', customPrepSeconds?: number) => {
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
      setShowFullAssessment(false);
      setGradingStep(null);
      setGradingDone(false);
      setErrorMessage(null);
      setErrorDetails(null);
      if (nextPhase !== 'results') {
        setEvaluation(null);
      }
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

  // Sync when switching rooms
  useEffect(() => {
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
    setRecordElapsed(0);
    setPrepPaused(false);
    setPrepDuration(defaultPrepSeconds);
    setPrepTotalSeconds(defaultPrepSeconds);
    setPrepRemaining(defaultPrepSeconds);
    setGradingStep(null);
    setGradingDone(false);
    setErrorMessage(null);
    setErrorDetails(null);
    setShowFullAssessment(false);
    setEvaluation(savedResult);
    setPhase(savedResult ? 'results' : 'idle');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.id]);

  useEffect(() => {
    if (!savedResult && evaluation && phase === 'results') {
      setEvaluation(null);
      setPhase('idle');
    }
  }, [evaluation, phase, savedResult]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      recordingEpochRef.current += 1;
      if (gradingControllerRef.current) {
        gradingControllerRef.current.abort();
        gradingControllerRef.current = null;
      }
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

  // Selectable Silent Preparation Timer -> plays soft chime and enters Ready checkpoint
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
        if (next >= maxPresentationSeconds) {
          window.clearInterval(timer);
          stopRecording();
          return maxPresentationSeconds;
        }
        return next;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [phase, stopRecording, maxPresentationSeconds]);

  const handleStartPrep = () => {
    if (prepDuration <= 0) {
      resetSession('ready', 0);
      return;
    }
    resetSession('preparing', prepDuration);
  };

  const handleSkipTimer = () => {
    setPrepRemaining(0);
    setPrepPaused(false);
    setPhase('ready');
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
        'Microphone recording is not supported in this browser. Please use Google Chrome on desktop or Android.',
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
          ? 'Microphone access was blocked. Please allow microphone permission in Chrome and click Start Presentation.'
          : 'Could not access your microphone. Please check that a microphone is connected and try again.';
      setErrorMessage(message);
    }
  };

  const handleSubmitForGrading = async () => {
    if (!recordedBlob || recordedBlob.size === 0) {
      setErrorMessage('Please record your presentation first.');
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
      controller.abort(new Error('Presentation grading timed out after 60 seconds.'));
    }, 60_000);
    let didSucceed = false;

    setErrorMessage(null);
    setErrorDetails(null);
    setGradingDone(false);
    setGradingStep(`Preparing presentation audio (${sizeKb} KB)...`);
    setPhase('grading');

    if (zeroAiMode) {
      const localPresentationResult = {
        overallScore: 8,
        overallStars: 4,
        rubricLabel: 'On-Device Self-Check (Zero AI)',
        summaryPraise:
          'Great presentation practice! Your voice stayed 100% on this device. Replay your recording to check volume, pacing, and clear PEEL structure.',
        shortTip: 'Open with a clear topic sentence, give 2–3 points with examples, and finish with "Thank you for listening."',
        studentTranscript: '(On-device audio only — no transcript sent to cloud)',
        followUpQuestions: [],
        superWins: [{ label: 'Safe Local Practice', detail: 'Zero audio uploaded off-device.' }],
        modelUsed: 'zero-ai-local-self-check',
      } as unknown as PresentationEvaluationResult;
      setEvaluation(localPresentationResult);
      setPhase('results');
      onPresentationEvaluated(room.id, localPresentationResult);
      return;
    }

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

      setGradingStep('Examiner is listening to your presentation...');
      const response = await apiFetch('/api/evaluate-presentation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          audioBase64,
          mimeType: normalizedMimeType,
          level: room.level,
          roomTitle: room.title,
          topicTitle: room.presentationTopic.title,
          topicPrompt: room.presentationTopic.prompt,
          bullets: room.presentationTopic.bullets,
          tsaFormat: room.presentationTopic.tsaFormat,
          visualSummary: buildVisualStimulusSummary(room.presentationTopic),
          targetTimeLabel: room.presentationTopic.targetTimeLabel,
          followUpCount: room.presentationTopic.followUpCount,
        }),
      });
      if (!mountedRef.current || controller.signal.aborted) return;

      if (response.status === 401) {
        setErrorMessage('Please enter the current class code. Your recording is still saved below.');
        return;
      }

      setGradingStep('Preparing feedback & Lock 4 follow-up questions...');
      const contentType = response.headers.get('content-type') ?? '';
      const rawText = await response.text();
      if (!mountedRef.current || controller.signal.aborted) return;

      if (!contentType.includes('application/json')) {
        onServerStatusChange('warming');
        setErrorMessage('The speaking studio is warming up. Please wait a few seconds and try again.');
        setErrorDetails(`Expected JSON from /api/evaluate-presentation, received ${contentType || 'HTML/text'}.`);
        return;
      }

      let payload: (PresentationEvaluationResult & { error?: string; details?: string }) | null = null;
      try {
        payload = JSON.parse(rawText) as PresentationEvaluationResult & { error?: string; details?: string };
      } catch {
        payload = null;
      }

      if (!response.ok || !payload) {
        setErrorMessage(payload?.error || `Grading failed (HTTP ${response.status}).`);
        setErrorDetails(payload?.details || rawText || `HTTP ${response.status} ${response.statusText}`);
        return;
      }

      didSucceed = true;
      setGradingStep('Analysis complete!');
      setGradingDone(true);
      await new Promise((resolve) => window.setTimeout(resolve, 260));
      if (!mountedRef.current || controller.signal.aborted) return;

      setEvaluation(payload);
      setShowFullAssessment(false);
      setPhase('results');
      onPresentationEvaluated(room.id, payload);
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
            : 'Unknown error';
      setErrorMessage(
        isAbort
          ? 'Presentation grading took longer than 60 seconds and timed out. Please try submitting again.'
          : 'Could not grade your presentation right now. Please try submitting again.',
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
          setPhase((curr) => (curr === 'grading' ? 'review' : curr));
        }
      }
    }
  };

  const activePrepOptionLabel =
    prepOptions.find((opt) => opt.seconds === prepDuration)?.label ?? `${prepDuration}s`;
  const prepPercent =
    prepTotalSeconds > 0
      ? Math.min(100, Math.round(((prepTotalSeconds - prepRemaining) / prepTotalSeconds) * 100))
      : 100;
  const recordPercent = Math.min(100, Math.round((recordElapsed / maxPresentationSeconds) * 100));
  const { targetMinSeconds, targetMaxSeconds, targetTimeLabel } = room.presentationTopic;
  const targetMinPct = Math.round((targetMinSeconds / maxPresentationSeconds) * 100);
  const targetMaxPct = Math.round((targetMaxSeconds / maxPresentationSeconds) * 100);

  const timeProgressFeedback = useMemo(() => {
    if (recordElapsed < targetMinSeconds) {
      return `Keep going calmly · Target: ${targetTimeLabel}`;
    }
    if (recordElapsed <= targetMaxSeconds) {
      return `Right inside target zone! (${targetTimeLabel})`;
    }
    return `Great length! Wrap up with a polite closing soon.`;
  }, [recordElapsed, targetMinSeconds, targetMaxSeconds, targetTimeLabel]);

  if (phase === 'results' && evaluation) {
    const passed = evaluation.overallScore >= 6;
    const lock4Ready = passed || lock4Unlocked;

    return (
      <div className="space-y-6">
        {zeroAiMode && (
          <ZeroAiPeelHelper
            promptLabel="Lock 3 · Presentation Self-Check & PEEL Builder (Zero AI)"
            band2Example="Today I will talk about my favourite place. It is nice and fun. Thank you."
            band4Example="Good morning everyone. Today I would like to share my favourite place in Hong Kong. First, it is peaceful and full of interesting things to see. For example, last weekend my family visited together and we took photos by the harbour. Therefore, I recommend it to everyone. Thank you for listening."
          />
        )}
        {/* Compact Lock 3 Result Banner */}
        <section
          className={`rounded-2xl border p-6 shadow-sm space-y-4 ${
            lock4Ready
              ? 'border-emerald-200 bg-emerald-50/70'
              : 'border-amber-200 bg-amber-50/70'
          }`}
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-2 max-w-2xl">
              <div className="flex flex-wrap items-center gap-3">
                <span
                  className={`inline-flex items-center gap-1.5 text-sm font-bold ${
                    lock4Ready ? 'text-emerald-800' : 'text-amber-900'
                  }`}
                >
                  {lock4Ready ? '🔓 Unlocked!' : '🔒 Try Again'}
                </span>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span className="font-display text-lg font-bold text-slate-900 tabular-nums">
                  {evaluation.overallScore}/10
                </span>
                <StarRating stars={evaluation.overallStars} size="md" />
                <span className="text-xs font-semibold text-slate-600">
                  Lock 3 · Presentation
                </span>
              </div>

              <p className="text-sm leading-relaxed text-slate-800">
                {evaluation.feedback}
              </p>

              <p className="text-xs text-slate-700">
                <strong className="font-semibold text-slate-900">Tip:</strong> {evaluation.shortTip}
              </p>

              {!lock4Ready && (
                <p className="text-xs text-amber-900">
                  Score at least <strong>6/10 overall</strong> to unlock Lock 4 (Examiner Follow-Up Q&amp;A).
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowFullAssessment((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {showFullAssessment ? (
                  <>
                    <ChevronUp className="h-4 w-4" aria-hidden="true" />
                    Hide Full Assessment
                  </>
                ) : (
                  <>
                    <Search className="h-4 w-4 text-sky-600" aria-hidden="true" />
                    🔍 View Full Assessment
                  </>
                )}
              </button>

              {lock4Ready ? (
                <>
                  <button
                    type="button"
                    onClick={() => resetSession('idle')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    Retry
                  </button>
                  <button
                    type="button"
                    onClick={onOpenLock4}
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Next Lock →</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => resetSession('preparing')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    Retry Presentation
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onTeacherOverrideLock4(room.id);
                      onOpenLock4();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ShieldCheck className="h-4 w-4 text-sky-600" aria-hidden="true" />
                    Teacher Override
                  </button>
                </>
              )}
            </div>
          </div>
        </section>

        {/* Expanded Full 4-Pillar Assessment & Bullet-Point Checklist */}
        {showFullAssessment && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="font-display text-xl font-bold text-slate-900">
                    Full Presentation Assessment
                  </h2>
                  <LevelRubricBadge level={room.level} rubricLabel={evaluation.rubricLabel} />
                </div>
                <p className="text-xs text-slate-500">
                  Topic: {room.presentationTopic.title} · {room.level} Target ({targetTimeLabel})
                </p>
              </div>
              {evaluation.modelUsed && (
                <span className="text-xs text-slate-400">Graded by {evaluation.modelUsed}</span>
              )}
            </div>

            {/* What the Student Said + Audio Replay */}
            <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-4 space-y-3">
              <p className="text-xs font-bold text-sky-800">
                What the Examiner Heard in Your Talk
              </p>
              <p className="text-sm text-slate-800 leading-relaxed">{evaluation.spokenSummary}</p>
              {recordedAudioUrl && (
                <audio controls src={recordedAudioUrl} className="h-9 w-full max-w-md" />
              )}
            </div>

            {/* 4-Pillar Breakdown */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {[
                {
                  title: '01. Content & Guiding Points',
                  score: evaluation.contentScore,
                  note: evaluation.contentNote,
                },
                {
                  title: '02. Structure (Greeting, Body, Closing)',
                  score: evaluation.structureScore,
                  note: evaluation.structureNote,
                },
                {
                  title: '03. Grammar & Vocabulary',
                  score: evaluation.grammarScore,
                  note: evaluation.grammarNote,
                },
                {
                  title: '04. Fluency & Expression',
                  score: evaluation.fluencyScore,
                  note: evaluation.fluencyNote,
                },
              ].map((pillar) => (
                <div
                  key={pillar.title}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900">{pillar.title}</span>
                    <span className="font-display text-lg font-bold text-sky-700 tabular-nums">
                      {pillar.score}/10
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className={`h-full rounded-full ${
                        pillar.score >= 7
                          ? 'bg-emerald-500'
                          : pillar.score >= 5
                            ? 'bg-sky-500'
                            : 'bg-amber-500'
                      }`}
                      style={{ width: `${Math.min(100, pillar.score * 10)}%` }}
                    />
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{pillar.note}</p>
                </div>
              ))}
            </div>

            <EslDiagnosticsPanel
              superWins={evaluation.superWins}
              sentenceStructureIssues={evaluation.sentenceStructureIssues}
              intonationFeedback={evaluation.intonationFeedback}
            />

            {/* Guiding Bullet-Point Checklist */}
            <div className="space-y-3">
              <h3 className="font-display text-base font-bold text-slate-900">
                Guiding Points Checklist
              </h3>
              <ul className="space-y-2.5">
                {evaluation.bulletChecklist.map((item, idx) => (
                  <li
                    key={idx}
                    className={`rounded-xl border p-3.5 flex items-start gap-3 ${
                      item.covered
                        ? 'border-emerald-200 bg-emerald-50/50'
                        : 'border-amber-200 bg-amber-50/50'
                    }`}
                  >
                    {item.covered ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                    ) : (
                      <Circle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">{item.bullet}</p>
                      <p className="text-xs text-slate-600 mt-0.5">{item.note}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            {/* Lock 4 Preview Note */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <Sparkles className="h-4 w-4 text-sky-600 shrink-0 mt-0.5" aria-hidden="true" />
                <p className="text-xs text-slate-700">
                  The examiner has prepared <strong>{evaluation.followUpQuestions.length} follow-up questions</strong> based on your talk for Lock 4!
                </p>
              </div>
              {lock4Ready && (
                <button
                  type="button"
                  onClick={onOpenLock4}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Continue to Lock 4 →
                </button>
              )}
            </div>
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Official HK TSA Presentation Instruction Card */}
      <section className="rounded-2xl border border-slate-300 bg-white shadow-sm overflow-hidden">
        {/* Authentic Instruction Card Header Bar */}
        <div className="border-b border-slate-200 bg-slate-100/90 px-5 py-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold uppercase tracking-wider text-slate-900">
              {isPictureCard
                ? 'P1 Show-and-Tell · Picture Card'
                : isP2Story
                  ? 'P2 Early Storyteller · 4-Panel Picture Story'
                  : 'HK TSA Presentation · Instruction Card'}
            </span>
            <span className="text-slate-400" aria-hidden="true">|</span>
            <span className="font-medium text-slate-700">
              {isPictureCard
                ? 'Look at the picture and answer the 3 easy questions'
                : isP2Story
                  ? 'Tell the story in order from Picture 1 to Picture 4'
                  : 'Do not write on this Instruction Card • Use the information on the right or your own ideas'}
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs shrink-0">
            <span className="font-semibold text-emerald-700 tabular-nums">
              {room.level} Target: {targetTimeLabel}
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2.5 py-1 font-semibold text-sky-800 tabular-nums">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              Max {formatSeconds(maxPresentationSeconds)}
            </span>
          </div>
        </div>

        <div className="p-5 sm:p-7 space-y-5">
          {/* Topic Title & Task Prompt */}
          <div className="border-b border-slate-100 pb-4">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
              {room.presentationTopic.title}
            </h2>
            <p className="mt-1 text-sm sm:text-base font-medium text-slate-700">
              {room.presentationTopic.prompt}
            </p>
          </div>

          {/* 2-Column Split: Left = Guiding Questions | Right = Visual Stimulus */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
            {/* Left Side: Guiding Questions */}
            <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-slate-50/80 p-4 sm:p-5 space-y-3.5">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-700">
                {isPictureCard
                  ? 'Look at the picture and talk about:'
                  : 'The following questions may help you:'}
              </p>
              <ul className="space-y-2 text-sm text-slate-800">
                {room.presentationTopic.bullets.map((bullet, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className="font-display text-xs font-bold text-sky-700 tabular-nums mt-0.5 shrink-0">
                      0{idx + 1}.
                    </span>
                    <span className="leading-snug">{bullet}</span>
                  </li>
                ))}
              </ul>

              <div className="border-t border-slate-200/80 pt-3 text-xs text-slate-600 leading-relaxed">
                <strong className="font-semibold text-slate-800">Helpful Frame:</strong>{' '}
                {isPictureCard ? (
                  <>
                    Start with <em>&ldquo;Hello, teacher. In this picture, I can see...&rdquo;</em> and end with{' '}
                    <em>&ldquo;Thank you!&rdquo;</em>
                  </>
                ) : (
                  <>
                    Start with <em>&ldquo;Good morning, teacher. Today I am going to talk about...&rdquo;</em> and finish with{' '}
                    <em>&ldquo;Thank you for listening!&rdquo;</em>
                  </>
                )}
              </div>
            </div>

            {/* Right Side: Format A Mind-Map or Format B 4-Panel Story Sequence */}
            <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
              <TsaVisualStimulus
                topic={room.presentationTopic}
                accentTone={room.accentTone}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Controls & Rubric Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Left Zone: Prep Timer & Presentation Recorder */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 sm:p-7 shadow-sm space-y-5">
          {/* Error Banner */}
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
                    Details: {errorDetails}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Interactive Prep / Record / Review / Grading Controls */}
          <div>
            {phase === 'idle' && (
              <div className="space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-900">
                      {isPictureCard || isP2Story
                        ? 'Step 1: Choose Planning Time (Up to 2 Min)'
                        : 'Step 1: Choose Silent Prep Time (Up to 3 Min)'}
                    </h3>
                    <p className="text-sm text-slate-600 mt-0.5">
                      {isPictureCard
                        ? 'Look at the picture and pick 3 things to share, or skip straight to speaking.'
                        : isP2Story
                          ? 'Look at the 4 pictures and plan what happens first, next, and at the end.'
                          : 'Official TSA prep is 3 minutes. Plan your greeting, main points, and closing.'}
                    </p>
                  </div>
                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={handleStartPrep}
                    className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-700 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Clock className="h-4 w-4" aria-hidden="true" />
                    {prepDuration === 0 ? 'Ready to Present' : `Start ${activePrepOptionLabel} Prep`}
                  </button>
                  <button
                    type="button"
                    onClick={handleSkipTimer}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <SkipForward className="h-4 w-4" aria-hidden="true" />
                    Skip Timer
                  </button>
                </div>
              </div>

              <div
                className="flex flex-wrap items-center gap-2"
                role="group"
                aria-label="Choose presentation preparation duration"
              >
                {prepOptions.map((option) => {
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
                      className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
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
                      Silent Planning Time
                    </h3>
                    <p className="text-sm text-slate-600">
                      Organize your ideas in your head. A soft chime plays when prep finishes.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPrepPaused((p) => !p)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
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
                    className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 whitespace-nowrap shrink-0 cursor-pointer"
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
                    {isPictureCard ? 'Ready for Show-and-Tell?' : 'Ready to Present?'}
                  </h3>
                  <p className="text-sm text-slate-600 mt-0.5">
                    Aim for <strong>{targetTimeLabel}</strong> (up to {formatSeconds(maxPresentationSeconds)} max). Speak loudly and clearly!
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={handleExtraPrep}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Clock className="h-4 w-4" aria-hidden="true" />
                  +15s More Prep
                </button>
                <button
                  type="button"
                  onClick={() => void startRecording()}
                  className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-5 py-3 text-sm font-semibold text-white shadow-xs hover:bg-sky-700 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Mic className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {isPictureCard ? "Yes, I'm Ready — Start Show & Tell" : "Yes, I'm Ready — Start Presentation"}
                  </span>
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
                      {isPictureCard ? 'Show-and-Tell Live' : 'Presenting Live'} · Target: {targetTimeLabel}
                    </h3>
                    <p className="text-xs text-slate-600 tabular-nums">
                      {formatSeconds(recordElapsed)} / {formatSeconds(maxPresentationSeconds)} max ·{' '}
                      <span className="font-medium text-sky-700">{timeProgressFeedback}</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => resetSession('ready')}
                    className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={stopRecording}
                    className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                    Finish Presentation
                  </button>
                </div>
              </div>

              <LiveSoundBar stream={mediaStream} isRecording={phase === 'recording'} />

              {/* Gentle Live Time Progress Bar with Target Zone Band */}
              <div className="space-y-1.5">
                <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="absolute top-0 bottom-0 bg-emerald-200/80"
                    style={{
                      left: `${targetMinPct}%`,
                      width: `${Math.max(4, targetMaxPct - targetMinPct)}%`,
                    }}
                    title={`Target zone: ${targetTimeLabel}`}
                  />
                  <div
                    className={`relative z-10 h-full transition-all duration-300 ${
                      recordElapsed >= targetMinSeconds && recordElapsed <= targetMaxSeconds
                        ? 'bg-emerald-500'
                        : 'bg-sky-500'
                    }`}
                    style={{ width: `${recordPercent}%` }}
                  />
                </div>
                <div className="flex justify-between text-[11px] text-slate-500 tabular-nums">
                  <span>0:00</span>
                  <span className="font-medium text-emerald-700">Target Zone ({targetTimeLabel})</span>
                  <span>{formatSeconds(maxPresentationSeconds)} max</span>
                </div>
              </div>
            </div>
          )}

          {phase === 'review' && (
            <div className="space-y-4">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-900">
                    Presentation Saved ({formatSeconds(recordElapsed)})
                  </h3>
                  <p className="text-sm text-slate-600 mt-0.5">
                    Listen back or submit to the examiner for your 4-pillar score and Lock 4 questions.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => void startRecording()}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    Re-record
                  </button>
                  <button
                    type="button"
                    disabled={!zeroAiMode && serverStatus !== 'ready'}
                    onClick={() => void handleSubmitForGrading()}
                    className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    {zeroAiMode
                      ? 'Complete On-Device Check'
                      : serverStatus === 'ready'
                        ? 'Submit Presentation'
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
              mode="presentation"
              statusHint={gradingStep}
              completed={gradingDone}
            />
          )}
        </div>
      </section>

        {/* Right Zone: Lock 3 Pass Requirement & 4-Pillar Rubric */}
        <aside className="lg:col-span-5 space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
            <h3 className="font-display text-base font-bold text-slate-900">
              Lock 3 Pass Requirement
            </h3>
            <p className="text-xs leading-relaxed text-slate-600">
              Score at least <strong>6/10 overall</strong> on your presentation to unlock{' '}
              <strong>Lock 4 (Examiner Follow-Up Q&amp;A)</strong>.
            </p>

            <div className="border-t border-slate-100 pt-3 flex flex-wrap items-center justify-between gap-2">
              {lock4Unlocked ? (
                <>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                    Lock 4 is unlocked
                  </span>
                  <button
                    type="button"
                    onClick={onOpenLock4}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    Go to Lock 4 →
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onTeacherOverrideLock4(room.id);
                    onOpenLock4();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
                  Teacher Override: Unlock Lock 4
                </button>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
            <div>
              <h3 className="font-display text-lg font-semibold text-slate-900">
                How Your Presentation Is Graded
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                4 key oral presentation skills, each graded out of 10.
              </p>
            </div>

            <div className="space-y-3 border-t border-slate-100 pt-4 text-sm">
              {[
                {
                  num: '01',
                  name: 'Content & Guiding Points',
                  desc: 'Use the guiding questions and visual ideas—plus your own ending or examples.',
                },
                {
                  num: '02',
                  name: 'Structure (Greeting, Body, Closing)',
                  desc: 'Open with a greeting, group ideas clearly, and end politely.',
                },
                {
                  num: '03',
                  name: 'Grammar & Vocabulary',
                  desc: 'Speak in complete sentences with accurate tenses and lively words.',
                },
                {
                  num: '04',
                  name: 'Fluency & Expression',
                  desc: 'Maintain steady pacing, clear voice, and confident energy.',
                },
              ].map((item, idx) => (
                <div
                  key={item.num}
                  className={`flex items-start justify-between gap-3 ${
                    idx > 0 ? 'border-t border-slate-100 pt-3' : ''
                  }`}
                >
                  <div>
                    <p className="font-semibold text-slate-900">
                      {item.num}. {item.name}
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5">{item.desc}</p>
                  </div>
                  <span className="text-xs font-semibold text-slate-500 tabular-nums shrink-0">
                    / 10
                  </span>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
