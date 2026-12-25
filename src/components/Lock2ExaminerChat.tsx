import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Loader2,
  Mic,
  RotateCcw,
  Search,
  Send,
  Square,
  Unlock,
  Volume2,
} from 'lucide-react';
import type { EscapeRoom, QaEvaluationResult, QaTurnRecord } from '../types/escapeRoom';
import type { VoiceOption } from '../types/readAloud';
import { apiFetch } from '../utils/accessCode';
import {
  DEFAULT_VOICE_OPTIONS,
  registerAudioStopper,
  speakWithAiTts,
  stopSpeaking,
} from '../utils/speech';
import { LiveSoundBar } from './LiveSoundBar';
import { blobToBase64, normalizeClientAudioMimeType } from './ReadAloudStudio';
import { SpeechAnalysisMeter } from './SpeechAnalysisMeter';
import { EslDiagnosticsPanel, LevelRubricBadge } from './SpokenFeedbackExtras';
import { StarRating } from './StarRating';
import { ZeroAiPeelHelper } from './ZeroAiPeelHelper';

const MAX_QA_RECORD_SECONDS = 45;

function formatSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

interface Lock2ExaminerChatProps {
  room: EscapeRoom;
  serverStatus: 'warming' | 'ready' | 'error';
  onServerStatusChange: (status: 'warming' | 'ready' | 'error') => void;
  voices: VoiceOption[];
  selectedVoiceId: string;
  onVoiceChange: (voiceId: string) => void;
  alreadyPassed: boolean;
  onAllQuestionsComplete: (summary?: { avgScore: number; turns: QaTurnRecord[] }) => void;
  onOpenLock3: () => void;
  zeroAiMode?: boolean;
}

export function Lock2ExaminerChat({
  room,
  serverStatus,
  onServerStatusChange,
  voices,
  selectedVoiceId,
  onVoiceChange,
  alreadyPassed,
  onAllQuestionsComplete,
  onOpenLock3,
  zeroAiMode = false,
}: Lock2ExaminerChatProps) {
  const [questionIndex, setQuestionIndex] = useState<number>(0);
  const [completedTurns, setCompletedTurns] = useState<QaTurnRecord[]>([]);
  const [currentResult, setCurrentResult] = useState<QaEvaluationResult | null>(null);
  const [showQuestionText, setShowQuestionText] = useState<boolean>(true);
  const [showPassageHint, setShowPassageHint] = useState<boolean>(false);

  const [examinerSpeakingState, setExaminerSpeakingState] = useState<
    'idle' | 'loading' | 'speaking'
  >('idle');
  const [examinerVoiceSource, setExaminerVoiceSource] = useState<'ai' | 'fallback' | null>(null);

  const [qaPhase, setQaPhase] = useState<'ready' | 'recording' | 'review' | 'grading'>('ready');
  const [gradingDone, setGradingDone] = useState<boolean>(false);
  const [recordElapsed, setRecordElapsed] = useState<number>(0);
  const [mediaStream, setMediaStream] = useState<MediaStream | null>(null);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedMimeType, setRecordedMimeType] = useState<string>('audio/webm');
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string | null>(null);
  const [lockCompletedNow, setLockCompletedNow] = useState<boolean>(false);
  const [showTurnFullAssessment, setShowTurnFullAssessment] = useState<boolean>(false);
  const [showHistoryFullAssessment, setShowHistoryFullAssessment] = useState<boolean>(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const recordedAudioUrlRef = useRef<string | null>(null);
  const completedTurnsRef = useRef<QaTurnRecord[]>([]);
  const lastAutoSpokenQuestionRef = useRef<string | null>(null);
  const recordingEpochRef = useRef<number>(0);
  const gradingControllerRef = useRef<AbortController | null>(null);
  const mountedRef = useRef<boolean>(true);
  const lockCompletedRef = useRef<boolean>(false);

  const selectedVoice = useMemo(
    () => voices.find((v) => v.id === selectedVoiceId) ?? voices[0] ?? DEFAULT_VOICE_OPTIONS[0],
    [voices, selectedVoiceId],
  );

  const currentQuestion = room.questions[questionIndex];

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

  const clearCurrentAudioUrl = useCallback(() => {
    if (recordedAudioUrlRef.current) {
      URL.revokeObjectURL(recordedAudioUrlRef.current);
      recordedAudioUrlRef.current = null;
    }
    setRecordedAudioUrl(null);
  }, []);

  const revokeCompletedTurnUrls = useCallback(() => {
    completedTurnsRef.current.forEach((turn) => {
      if (turn.audioUrl) URL.revokeObjectURL(turn.audioUrl);
    });
    completedTurnsRef.current = [];
  }, []);

  const playQuestionAudio = useCallback(
    async (questionText: string) => {
      if (!questionText) return;
      await speakWithAiTts(questionText, {
        voiceId: selectedVoice.id,
        voiceKind: selectedVoice.voiceKind,
        fallbackRate: 0.9,
        onLoading: () => setExaminerSpeakingState('loading'),
        onStart: ({ usedFallback }) => {
          setExaminerSpeakingState('speaking');
          setExaminerVoiceSource(usedFallback ? 'fallback' : 'ai');
        },
        onEnd: () => setExaminerSpeakingState('idle'),
        onError: () => setExaminerSpeakingState('idle'),
      });
    },
    [selectedVoice.id, selectedVoice.voiceKind],
  );

  // Reset when switching Escape Rooms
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
    clearCurrentAudioUrl();
    revokeCompletedTurnUrls();
    setQuestionIndex(0);
    setCompletedTurns([]);
    setCurrentResult(null);
    setQaPhase('ready');
    setGradingDone(false);
    setRecordedBlob(null);
    setRecordedMimeType('audio/webm');
    setRecordElapsed(0);
    setErrorMessage(null);
    setErrorDetails(null);
    setLockCompletedNow(false);
    lockCompletedRef.current = false;
    setShowTurnFullAssessment(false);
    setShowHistoryFullAssessment(false);
    lastAutoSpokenQuestionRef.current = null;
  }, [room.id, stopActiveRecorderSafely, stopMediaTracks, clearCurrentAudioUrl, revokeCompletedTurnUrls]);

  // Speak each new question aloud automatically once when entering it
  useEffect(() => {
    if (!currentQuestion || lockCompletedNow) return;
    if (lastAutoSpokenQuestionRef.current === currentQuestion.id) return;
    lastAutoSpokenQuestionRef.current = currentQuestion.id;
    void playQuestionAudio(currentQuestion.question);
  }, [currentQuestion, lockCompletedNow, playQuestionAudio]);

  useEffect(() => {
    mountedRef.current = true;
    const unregisterStopper = registerAudioStopper(() => {
      setExaminerSpeakingState('idle');
    });
    return () => {
      mountedRef.current = false;
      recordingEpochRef.current += 1;
      if (gradingControllerRef.current) {
        gradingControllerRef.current.abort();
        gradingControllerRef.current = null;
      }
      unregisterStopper();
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
      completedTurnsRef.current.forEach((turn) => {
        if (turn.audioUrl) URL.revokeObjectURL(turn.audioUrl);
      });
      completedTurnsRef.current = [];
    };
  }, []);

  const stopRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    }
  }, []);

  useEffect(() => {
    if (qaPhase !== 'recording') return;

    const timer = window.setInterval(() => {
      setRecordElapsed((prev) => {
        const next = prev + 1;
        if (next >= MAX_QA_RECORD_SECONDS) {
          window.clearInterval(timer);
          stopRecording();
          return MAX_QA_RECORD_SECONDS;
        }
        return next;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [qaPhase, stopRecording]);

  const startRecording = async () => {
    setErrorMessage(null);
    setErrorDetails(null);
    setCurrentResult(null);
    setGradingDone(false);
    setQaPhase('ready');
    setShowTurnFullAssessment(false);
    stopSpeaking();
    setExaminerSpeakingState('idle');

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
      setExaminerSpeakingState('idle');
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
      clearCurrentAudioUrl();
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
          setQaPhase('ready');
          return;
        }

        const url = URL.createObjectURL(blob);
        recordedAudioUrlRef.current = url;
        setRecordedBlob(blob);
        setRecordedMimeType(normalizedType);
        setRecordedAudioUrl(url);
        setQaPhase('review');
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setQaPhase('recording');
    } catch (err) {
      if (!mountedRef.current || myEpoch !== recordingEpochRef.current) return;
      stopMediaTracks();
      setQaPhase(recordedBlob ? 'review' : 'ready');
      const message =
        err instanceof DOMException && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')
          ? 'Microphone access was blocked. Please allow microphone permission in Chrome and try again.'
          : 'Could not access your microphone. Please check your device settings and try again.';
      setErrorMessage(message);
    }
  };

  const handleSubmitAnswer = async () => {
    if (!recordedBlob || !currentQuestion) return;

    if (gradingControllerRef.current) {
      gradingControllerRef.current.abort();
    }

    const controller = new AbortController();
    gradingControllerRef.current = controller;
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort(new Error('Examiner grading timed out after 65 seconds.'));
    }, 65_000);
    let didSucceed = false;

    setErrorMessage(null);
    setErrorDetails(null);
    setShowTurnFullAssessment(false);
    setGradingDone(false);
    setQaPhase('grading');

    if (zeroAiMode) {
      const localResult: QaEvaluationResult = {
        relevanceScore: 8,
        relevanceNote: 'Answered the question directly using on-device practice.',
        grammarScore: 8,
        grammarNote: 'Check complete sentences and -s / -ed endings during replay.',
        elaborationScore: 8,
        elaborationNote: 'Try adding a "because..." reason and one short example.',
        overallScore: 8,
        transcriptSummary: '(On-device audio only — no transcript sent to cloud)',
        feedback:
          'Nice spoken answer! Your recording stayed 100% on this device. Replay it below to check full sentences, -s/-ed endings, and clear pauses.',
        tip: 'Include a "because..." reason and one example from school or home.',
        superWins: [{ label: 'Safe Local Practice', detail: 'Zero audio uploaded off-device.' }],
        rubricLabel: 'On-Device Self-Check (Zero AI)',
        modelUsed: 'zero-ai-local-self-check',
      };
      const turnRecord: QaTurnRecord = {
        questionId: currentQuestion.id,
        question: currentQuestion.question,
        audioUrl: recordedAudioUrl,
        result: localResult,
      };
      setCurrentResult(localResult);
      setCompletedTurns((prev) => {
        const filtered = prev.filter((t) => t.questionId !== turnRecord.questionId);
        return [...filtered, turnRecord];
      });
      setQaPhase('review');
      return;
    }

    try {
      const rawBase64 = await blobToBase64(recordedBlob);
      if (!mountedRef.current || controller.signal.aborted) return;

      const audioBase64 = rawBase64.replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
      if (!audioBase64) {
        throw new Error('Recorded audio was empty.');
      }

      const normalizedMimeType = normalizeClientAudioMimeType(
        recordedMimeType || recordedBlob.type || 'audio/webm',
      );

      const res = await apiFetch('/api/evaluate-qa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          audioBase64,
          mimeType: normalizedMimeType,
          question: currentQuestion.question,
          passageText: room.passageText,
          level: room.level,
          roomTitle: room.title,
          questionNumber: currentQuestion.order,
          totalQuestions: room.questions.length,
        }),
      });
      if (!mountedRef.current || controller.signal.aborted) return;

      if (res.status === 401) {
        setErrorMessage('Please enter the current class code. Your recorded answer is still saved below.');
        return;
      }

      const contentType = res.headers.get('content-type') ?? '';
      const rawText = await res.text();
      if (!mountedRef.current || controller.signal.aborted) return;

      if (!contentType.includes('application/json')) {
        onServerStatusChange('warming');
        setErrorMessage('The speaking studio is warming up. Please wait a few seconds and try again.');
        setErrorDetails(`Expected JSON from /api/evaluate-qa, received ${contentType || 'HTML/text'}.`);
        return;
      }

      let payload: (QaEvaluationResult & { error?: string; details?: string }) | null = null;
      try {
        payload = JSON.parse(rawText) as QaEvaluationResult & { error?: string; details?: string };
      } catch {
        payload = null;
      }

      if (!res.ok || !payload) {
        setErrorMessage(payload?.error || `Grading failed (HTTP ${res.status}).`);
        setErrorDetails(payload?.details || rawText || `HTTP ${res.status}`);
        return;
      }

      didSucceed = true;
      setGradingDone(true);
      await new Promise((resolve) => window.setTimeout(resolve, 240));
      if (!mountedRef.current || controller.signal.aborted) return;

      setCurrentResult(payload);
      setQaPhase('review');
    } catch (err) {
      if (!mountedRef.current) return;
      if (controller.signal.aborted && !timedOut) return;
      const isAbort =
        timedOut ||
        (err instanceof DOMException && err.name === 'AbortError') ||
        (err instanceof Error && err.message.toLowerCase().includes('timed out'));
      setErrorMessage(
        isAbort
          ? 'Examiner grading timed out after 65 seconds. Please submit again.'
          : 'Could not grade your answer right now. Please try submitting again.',
      );
      setErrorDetails(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      window.clearTimeout(timeoutId);
      if (gradingControllerRef.current === controller) {
        gradingControllerRef.current = null;
      }
      if (mountedRef.current && !didSucceed && !(controller.signal.aborted && !timedOut)) {
        setQaPhase('review');
      }
    }
  };

  const handleNextQuestion = (openLock3Immediately = false) => {
    if (!currentQuestion || !currentResult || lockCompletedRef.current) return;

    const turnRecord: QaTurnRecord = {
      questionId: currentQuestion.id,
      question: currentQuestion.question,
      audioUrl: recordedAudioUrlRef.current,
      result: currentResult,
    };

    const nextTurns = [...completedTurns, turnRecord];
    completedTurnsRef.current = nextTurns;
    setCompletedTurns(nextTurns);
    // Preserve blob URL inside turnRecord history without revoking
    recordedAudioUrlRef.current = null;
    setRecordedAudioUrl(null);
    setRecordedBlob(null);
    setCurrentResult(null);
    setShowTurnFullAssessment(false);
    setGradingDone(false);
    setRecordElapsed(0);
    setErrorMessage(null);
    setErrorDetails(null);

    if (questionIndex < room.questions.length - 1) {
      setQuestionIndex((prev) => prev + 1);
      setQaPhase('ready');
    } else {
      lockCompletedRef.current = true;
      const avgScore =
        Math.round(
          (nextTurns.reduce((sum, t) => sum + t.result.overallScore, 0) / nextTurns.length) * 10,
        ) / 10;
      setLockCompletedNow(true);
      setQaPhase('ready');
      // Pass serializable copies without ephemeral local blob URLs to parent progress state
      onAllQuestionsComplete({
        avgScore,
        turns: nextTurns.map((t) => ({ ...t, audioUrl: null })),
      });
      if (openLock3Immediately) {
        onOpenLock3();
      }
    }
  };

  const handleRestartQa = () => {
    stopSpeaking();
    recordingEpochRef.current += 1;
    if (gradingControllerRef.current) {
      gradingControllerRef.current.abort();
      gradingControllerRef.current = null;
    }
    stopActiveRecorderSafely();
    stopMediaTracks();
    revokeCompletedTurnUrls();
    clearCurrentAudioUrl();
    setCompletedTurns([]);
    setQuestionIndex(0);
    setCurrentResult(null);
    setShowTurnFullAssessment(false);
    setShowHistoryFullAssessment(false);
    setGradingDone(false);
    setRecordedBlob(null);
    setRecordElapsed(0);
    setErrorMessage(null);
    setErrorDetails(null);
    setLockCompletedNow(false);
    lockCompletedRef.current = false;
    setQaPhase('ready');
    lastAutoSpokenQuestionRef.current = null;
  };

  return (
    <div className="space-y-6">
      {/* Top Bar: Examiner Progress + Voice Picker + Show/Hide Text + Passage Peek */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-sky-700">Lock 2 · Teacher-Student Interaction</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {lockCompletedNow
                  ? 'All 3 questions completed'
                  : `Question ${questionIndex + 1} of ${room.questions.length}`}
              </span>
            </div>
            <h2 className="mt-1 font-display text-xl sm:text-2xl font-bold text-slate-900">
              Talk with the Oral Examiner
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              {room.level === 'P1'
                ? 'Listen to each question and answer in a short, clear sentence (up to 45 seconds).'
                : room.level === 'P2'
                  ? 'Listen to each question and answer in 1–2 simple sentences (up to 45 seconds).'
                  : room.level === 'P6'
                    ? 'Listen to each question and give a thoughtful, well-reasoned answer (up to 45 seconds).'
                    : 'Listen to each question carefully and answer in full sentences (up to 45 seconds).'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="inline-flex items-center gap-1.5">
              <label htmlFor="lock2-voice-select" className="text-xs font-medium text-slate-600">
                Examiner Voice:
              </label>
              <select
                id="lock2-voice-select"
                value={selectedVoice.id}
                onChange={(e) => onVoiceChange(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus-visible:outline-2 focus-visible:outline-sky-600 cursor-pointer"
              >
                {voices.map((voice) => (
                  <option key={voice.id} value={voice.id}>
                    {voice.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => setShowQuestionText((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {showQuestionText ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  Hide Question Text
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  Show Question Text
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowPassageHint((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
              <span>{showPassageHint ? 'Hide Lock 1 Passage' : 'Show Lock 1 Passage'}</span>
              {showPassageHint ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {showPassageHint && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5">
            <p className="text-xs font-semibold text-sky-800">
              Lock 1 Passage · {room.title}
            </p>
            <p className="text-sm leading-relaxed text-slate-800">{room.passageText}</p>
          </div>
        )}
      </section>

      {/* Previous Completed Chat Turns (compact unless Full Assessment expanded) */}
      {completedTurns.length > 0 && (
        <section className="space-y-3" aria-label="Completed Q&A turns">
          {completedTurns.map((turn, idx) => (
            <div
              key={turn.questionId}
              className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <p className="text-xs font-semibold text-sky-700">
                    Examiner · Question {idx + 1}
                  </p>
                  {showQuestionText ? (
                    <p className="font-display text-sm sm:text-base font-semibold text-slate-900">
                      {turn.question}
                    </p>
                  ) : (
                    <p className="text-sm italic text-slate-500">
                      Question text hidden (listening practice mode)
                    </p>
                  )}
                  <p className="text-xs text-slate-600 pt-0.5">{turn.result.feedback}</p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 tabular-nums shrink-0">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  {turn.result.overallScore}/10
                </span>
              </div>

              {showHistoryFullAssessment && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <LevelRubricBadge level={room.level} rubricLabel={turn.result.rubricLabel} />
                    {turn.result.modelUsed && (
                      <span className="text-[11px] text-slate-400">Graded by {turn.result.modelUsed}</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600">
                    <strong className="font-semibold text-slate-800">What you said: </strong>
                    {turn.result.transcriptSummary}
                  </p>
                  {turn.audioUrl && (
                    <audio controls src={turn.audioUrl} className="h-9 w-full max-w-md" />
                  )}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs pt-1">
                    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                      <span className="text-slate-500">Relevance: </span>
                      <strong className="text-slate-900 tabular-nums">{turn.result.relevanceScore}/10</strong>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                      <span className="text-slate-500">Sentences &amp; Grammar: </span>
                      <strong className="text-slate-900 tabular-nums">{turn.result.grammarScore}/10</strong>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                      <span className="text-slate-500">Details &amp; Reasons: </span>
                      <strong className="text-slate-900 tabular-nums">{turn.result.elaborationScore}/10</strong>
                    </div>
                  </div>
                  <EslDiagnosticsPanel
                    compact
                    superWins={turn.result.superWins}
                    sentenceStructureIssues={turn.result.sentenceStructureIssues}
                    intonationFeedback={turn.result.intonationFeedback}
                  />
                </div>
              )}
            </div>
          ))}
        </section>
      )}

      {/* Lock 2 Completion Card OR Active Examiner Turn */}
      {lockCompletedNow ? (
        <section className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 sm:p-8 shadow-sm space-y-4">
          {(() => {
            const avgScore =
              completedTurns.length > 0
                ? Math.round(
                    (completedTurns.reduce((sum, t) => sum + t.result.overallScore, 0) /
                      completedTurns.length) *
                      10,
                  ) / 10
                : 8;
            const avgStars = Math.round((avgScore / 2) * 2) / 2;
            return (
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="space-y-2 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-800">
                      <Unlock className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                      🔓 Unlocked!
                    </span>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="font-display text-lg font-bold text-slate-900 tabular-nums">
                      {avgScore}/10
                    </span>
                    <StarRating stars={avgStars} size="md" />
                  </div>
                  <p className="text-sm text-slate-700">
                    Awesome conversation! You answered all 3 examiner questions for{' '}
                    <strong>{room.title}</strong> and unlocked Lock 3.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowHistoryFullAssessment((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {showHistoryFullAssessment ? (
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
                  <button
                    type="button"
                    onClick={handleRestartQa}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    Practice Again
                  </button>
                  <button
                    type="button"
                    onClick={onOpenLock3}
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Next Lock →</span>
                  </button>
                </div>
              </div>
            );
          })()}
        </section>
      ) : (
        currentQuestion && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-6">
            {/* Examiner Prompt Bubble */}
            <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <span className="font-semibold text-sky-800">
                    Examiner Question {currentQuestion.order} of {room.questions.length}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {currentQuestion.bridgeType === 'passage'
                      ? 'From Lock 1 Passage'
                      : 'Personal Experience'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {examinerVoiceSource && (
                    <span className="text-[11px] font-medium text-slate-500">
                      {examinerVoiceSource === 'ai' ? 'AI Teacher Voice' : 'Browser Voice (Fallback)'}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => void playQuestionAudio(currentQuestion.question)}
                    disabled={examinerSpeakingState === 'loading'}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-white px-3 py-1.5 text-xs font-semibold text-sky-800 transition-colors hover:bg-sky-100 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {examinerSpeakingState === 'loading' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {examinerSpeakingState === 'loading'
                      ? 'Loading voice...'
                      : examinerSpeakingState === 'speaking'
                        ? 'Speaking...'
                        : 'Replay Question'}
                  </button>
                </div>
              </div>

              {showQuestionText ? (
                <p className="font-display text-xl sm:text-2xl font-bold text-slate-900 leading-snug">
                  &ldquo;{currentQuestion.question}&rdquo;
                </p>
              ) : (
                <div className="rounded-lg border border-dashed border-sky-300 bg-white/80 px-4 py-3 text-sm text-slate-600">
                  Question text is hidden for listening practice. Click <strong>Replay Question</strong> to hear it again, or toggle <strong>Show Question Text</strong> above.
                </div>
              )}

              <p className="text-xs text-slate-600">
                <strong className="font-semibold text-slate-800">Hint:</strong> {currentQuestion.hint}
              </p>
            </div>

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

            {/* Recording / Review / Compact Graded Answer Area */}
            {currentResult ? (
              (() => {
                const isLastQuestion = questionIndex >= room.questions.length - 1;
                const turnPassed = currentResult.overallScore >= 5;
                const resultStars = Math.round((currentResult.overallScore / 2) * 2) / 2;

                return (
                  <div className="space-y-5 border-t border-slate-100 pt-5">
                    {/* Compact Summary Card (Default View) */}
                    <div
                      className={`rounded-xl border p-5 space-y-4 ${
                        turnPassed
                          ? 'border-emerald-200 bg-emerald-50/70'
                          : 'border-amber-200 bg-amber-50/70'
                      }`}
                    >
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                        <div className="space-y-1.5 max-w-2xl">
                          <div className="flex flex-wrap items-center gap-3">
                            <span
                              className={`inline-flex items-center gap-1.5 text-sm font-bold ${
                                turnPassed ? 'text-emerald-800' : 'text-amber-900'
                              }`}
                            >
                              {turnPassed ? '🔓 Unlocked!' : '🔒 Try Again'}
                            </span>
                            <span className="text-slate-300" aria-hidden="true">·</span>
                            <span className="font-display text-lg font-bold text-slate-900 tabular-nums">
                              {currentResult.overallScore}/10
                            </span>
                            <StarRating stars={resultStars} size="md" />
                          </div>
                          <p className="text-sm text-slate-700 leading-relaxed">
                            {currentResult.feedback}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setShowTurnFullAssessment((prev) => !prev)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {showTurnFullAssessment ? (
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

                          <button
                            type="button"
                            onClick={() => void startRecording()}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <RotateCcw className="h-4 w-4" aria-hidden="true" />
                            Re-record
                          </button>

                          <button
                            type="button"
                            onClick={() => handleNextQuestion(isLastQuestion)}
                            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <span>{isLastQuestion ? 'Next Lock →' : 'Next Question'}</span>
                            {!isLastQuestion && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Expanded Full Assessment (Only when View Full Assessment is clicked) */}
                    {showTurnFullAssessment && (
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <LevelRubricBadge level={room.level} rubricLabel={currentResult.rubricLabel} />
                          {currentResult.modelUsed && (
                            <span className="text-xs text-slate-400">Graded by {currentResult.modelUsed}</span>
                          )}
                        </div>

                        {recordedAudioUrl && (
                          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                            <p className="text-xs text-slate-600">
                              <strong className="font-semibold text-slate-800">What we heard: </strong>
                              {currentResult.transcriptSummary}
                            </p>
                            <audio controls src={recordedAudioUrl} className="h-9 w-full max-w-md" />
                          </div>
                        )}

                        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold text-slate-700">Relevance</span>
                              <span className="font-display text-lg font-bold text-sky-700 tabular-nums">
                                {currentResult.relevanceScore}/10
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 leading-relaxed">
                              {currentResult.relevanceNote}
                            </p>
                          </div>

                          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold text-slate-700">
                                Full Sentences &amp; Grammar
                              </span>
                              <span className="font-display text-lg font-bold text-sky-700 tabular-nums">
                                {currentResult.grammarScore}/10
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 leading-relaxed">
                              {currentResult.grammarNote}
                            </p>
                          </div>

                          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold text-slate-700">
                                Elaboration &amp; Reasons
                              </span>
                              <span className="font-display text-lg font-bold text-sky-700 tabular-nums">
                                {currentResult.elaborationScore}/10
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 leading-relaxed">
                              {currentResult.elaborationNote}
                            </p>
                          </div>
                        </div>

                        <EslDiagnosticsPanel
                          superWins={currentResult.superWins}
                          sentenceStructureIssues={currentResult.sentenceStructureIssues}
                          intonationFeedback={currentResult.intonationFeedback}
                        />

                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                          <span>
                            <strong className="text-slate-700">Next tip:</strong> {currentResult.tip}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()
            ) : (
              <div className="border-t border-slate-100 pt-5">
                {qaPhase === 'ready' && (
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h3 className="font-display text-base font-semibold text-slate-900">
                        Your Turn to Answer (up to 45s)
                      </h3>
                      <p className="text-sm text-slate-600 mt-0.5">
                        {room.level === 'P1'
                          ? 'Answer in 1–2 short, clear sentences!'
                          : room.level === 'P2'
                            ? 'Answer in 1–2 clear sentences and add a simple detail.'
                            : room.level === 'P6'
                              ? 'Answer in 2–4 thoughtful sentences with a clear reason and example.'
                              : 'Speak in 2–3 clear sentences and give a reason when you can.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void startRecording()}
                      className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-sky-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Mic className="h-4 w-4" aria-hidden="true" />
                      <span>Record Spoken Answer</span>
                    </button>
                  </div>
                )}

                {qaPhase === 'recording' && (
                  <div className="space-y-4">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-3">
                        <span className="inline-flex h-3 w-3 rounded-full bg-rose-600 animate-pulse" aria-hidden="true" />
                        <div>
                          <h3 className="font-display text-base font-semibold text-slate-900">
                            Listening to Your Answer...
                          </h3>
                          <p className="text-xs text-slate-500 tabular-nums">
                            {formatSeconds(recordElapsed)} / {formatSeconds(MAX_QA_RECORD_SECONDS)} max
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={stopRecording}
                        className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-700 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                        Finish Answer
                      </button>
                    </div>

                    <LiveSoundBar stream={mediaStream} isRecording={qaPhase === 'recording'} />
                  </div>
                )}

                {qaPhase === 'review' && (
                  <div className="space-y-4">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h3 className="font-display text-base font-semibold text-slate-900">
                          Answer Recorded ({formatSeconds(recordElapsed)})
                        </h3>
                        <p className="text-sm text-slate-600 mt-0.5">
                          Check your recording or submit it to the oral examiner now.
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
                          onClick={() => void handleSubmitAnswer()}
                          className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Send className="h-4 w-4" aria-hidden="true" />
                          {zeroAiMode
                            ? 'Complete On-Device Check'
                            : serverStatus === 'ready'
                              ? 'Submit Answer'
                              : 'Warming up...'}
                        </button>
                      </div>
                    </div>
                    {zeroAiMode && (
                      <ZeroAiPeelHelper
                        promptLabel="Lock 2 · Guided PEEL Answer Builder (Zero AI)"
                        band2Example="Yes, I like it because it is fun."
                        band4Example="Yes, I strongly agree because working with my classmates helps me practise clear English. For example, we listen carefully to final -s and -ed endings and pause at commas. Therefore, I think it is a great activity."
                      />
                    )}

                    {recordedAudioUrl && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <audio controls src={recordedAudioUrl} className="h-10 w-full" />
                      </div>
                    )}
                  </div>
                )}

                {qaPhase === 'grading' && (
                  <SpeechAnalysisMeter mode="qa" completed={gradingDone} />
                )}
              </div>
            )}

            {alreadyPassed && !currentResult && qaPhase === 'ready' && (
              <div className="border-t border-slate-100 pt-4 flex items-center justify-between text-xs text-emerald-800">
                <span>Lock 2 was previously completed for this room.</span>
                <button
                  type="button"
                  onClick={onOpenLock3}
                  className="font-semibold underline cursor-pointer"
                >
                  View Lock 3 Preview
                </button>
              </div>
            )}
          </section>
        )
      )}
    </div>
  );
}
