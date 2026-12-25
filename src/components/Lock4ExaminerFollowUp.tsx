import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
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
  ShieldCheck,
  Square,
  Volume2,
} from 'lucide-react';
import type {
  EscapeRoom,
  PresentationEvaluationResult,
  PresentationFollowUpQuestion,
  QaEvaluationResult,
  QaTurnRecord,
} from '../types/escapeRoom';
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

const MAX_FOLLOWUP_RECORD_SECONDS = 45;

function formatSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function buildFallbackQuestions(room: EscapeRoom): PresentationFollowUpQuestion[] {
  const count = room.presentationTopic.followUpCount ?? (room.level === 'P1' || room.level === 'P2' ? 2 : 3);
  const hint =
    room.level === 'P1'
      ? 'Answer in 1–2 short, clear sentences!'
      : room.level === 'P2'
        ? 'Answer in 1–2 clear sentences and add a simple detail.'
        : room.level === 'P6'
          ? 'Give a thoughtful 2–4 sentence S1-interview answer with a reason and real-life example.'
          : 'Speak in 2–3 complete sentences and give a clear reason using "because".';

  return room.presentationTopic.bullets.slice(0, count).map((bullet, idx) => ({
    id: `${room.id}-l4-fallback-${idx + 1}`,
    order: idx + 1,
    question:
      room.level === 'P1' || room.level === 'P2'
        ? `Thank you for sharing "${room.presentationTopic.title}"! Can you tell me more about: ${bullet.replace(/\?$/, '')}?`
        : room.level === 'P6'
          ? `Thank you for your talk on "${room.presentationTopic.title}". Why do you think this point matters in real life: ${bullet.replace(/\?$/, '')}?`
          : `Thank you for your presentation on "${room.presentationTopic.title}". Could you share a little more about: ${bullet.replace(/\?$/, '')}?`,
    hint,
  }));
}

interface Lock4ExaminerFollowUpProps {
  room: EscapeRoom;
  lock3Result: PresentationEvaluationResult | null;
  serverStatus: 'warming' | 'ready' | 'error';
  onServerStatusChange: (status: 'warming' | 'ready' | 'error') => void;
  voices: VoiceOption[];
  selectedVoiceId: string;
  onVoiceChange: (voiceId: string) => void;
  alreadyEscaped: boolean;
  onLock4Complete: (roomId: string, avgScore: number, turns: QaTurnRecord[]) => void;
  onOpenVictoryCertificate: () => void;
  zeroAiMode?: boolean;
}

export function Lock4ExaminerFollowUp({
  room,
  lock3Result,
  serverStatus,
  onServerStatusChange,
  voices,
  selectedVoiceId,
  onVoiceChange,
  alreadyEscaped,
  onLock4Complete,
  onOpenVictoryCertificate,
  zeroAiMode = false,
}: Lock4ExaminerFollowUpProps) {
  const followUpQuestions = useMemo<PresentationFollowUpQuestion[]>(() => {
    const targetCount = room.presentationTopic.followUpCount;
    if (lock3Result?.followUpQuestions && lock3Result.followUpQuestions.length >= 2) {
      return targetCount
        ? lock3Result.followUpQuestions.slice(0, targetCount)
        : lock3Result.followUpQuestions;
    }
    return buildFallbackQuestions(room);
  }, [lock3Result, room]);

  const spokenSummary = useMemo(() => {
    if (lock3Result?.spokenSummary?.trim()) {
      return lock3Result.spokenSummary.trim();
    }
    return `You presented on "${room.presentationTopic.title}" and shared thoughtful ideas on the topic.`;
  }, [lock3Result, room.presentationTopic.title]);

  const [questionIndex, setQuestionIndex] = useState<number>(0);
  const [completedTurns, setCompletedTurns] = useState<QaTurnRecord[]>([]);
  const [currentResult, setCurrentResult] = useState<QaEvaluationResult | null>(null);
  const [showQuestionText, setShowQuestionText] = useState<boolean>(true);
  const [showTopicSummary, setShowTopicSummary] = useState<boolean>(false);

  const [examinerSpeakingState, setExaminerSpeakingState] = useState<'idle' | 'loading' | 'speaking'>('idle');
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

  useEffect(() => {
    setQuestionIndex((prev) => Math.min(prev, Math.max(0, followUpQuestions.length - 1)));
  }, [followUpQuestions.length]);

  const currentQuestion = followUpQuestions[questionIndex];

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
    async (textToSpeak: string) => {
      if (!textToSpeak) return;
      await speakWithAiTts(textToSpeak, {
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

  // Speak each new question aloud once; on Q1 include the warm Examiner greeting
  useEffect(() => {
    if (!currentQuestion || lockCompletedNow) return;
    if (lastAutoSpokenQuestionRef.current === currentQuestion.id) return;
    lastAutoSpokenQuestionRef.current = currentQuestion.id;
    const spokenPrompt =
      questionIndex === 0
        ? `Thank you for your presentation! ${currentQuestion.question}`
        : currentQuestion.question;
    void playQuestionAudio(spokenPrompt);
  }, [currentQuestion, lockCompletedNow, playQuestionAudio, questionIndex]);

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
        if (next >= MAX_FOLLOWUP_RECORD_SECONDS) {
          window.clearInterval(timer);
          stopRecording();
          return MAX_FOLLOWUP_RECORD_SECONDS;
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
        relevanceNote: 'Responded to the follow-up prompt using on-device practice.',
        grammarScore: 8,
        grammarNote: 'Check complete sentences and -s / -ed endings during replay.',
        elaborationScore: 8,
        elaborationNote: 'Connect back to your main idea with "Because..." or "For example...".',
        overallScore: 8,
        transcriptSummary: '(On-device audio only — no transcript sent to cloud)',
        feedback:
          'Well done on your follow-up answer! Your recording stayed 100% on this device. Replay it to check clear endings and full sentences.',
        tip: 'Connect back to your main idea with "Because..." or "For example...".',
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
          presentationTopic: room.presentationTopic.title,
          spokenSummary,
          level: room.level,
          roomTitle: room.title,
          questionNumber: currentQuestion.order,
          totalQuestions: followUpQuestions.length,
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

  const handleNextQuestion = (openVictoryImmediately = false, overridePass = false) => {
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
    recordedAudioUrlRef.current = null;
    setRecordedAudioUrl(null);
    setRecordedBlob(null);
    setCurrentResult(null);
    setShowTurnFullAssessment(false);
    setGradingDone(false);
    setRecordElapsed(0);
    setErrorMessage(null);
    setErrorDetails(null);

    if (questionIndex < followUpQuestions.length - 1) {
      setQuestionIndex((prev) => prev + 1);
      setQaPhase('ready');
    } else {
      const avg =
        Math.round((nextTurns.reduce((sum, t) => sum + t.result.overallScore, 0) / nextTurns.length) * 10) / 10;
      if (avg >= 5 || overridePass) {
        lockCompletedRef.current = true;
        setLockCompletedNow(true);
        setQaPhase('ready');
        onLock4Complete(
          room.id,
          avg,
          nextTurns.map((t) => ({ ...t, audioUrl: null })),
        );
        if (openVictoryImmediately) {
          onOpenVictoryCertificate();
        }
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
      {/* Top Bar: Examiner Progress + Voice Picker + Show/Hide Text + Presentation Summary Peek */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-sky-700">
                Lock 4 · Examiner Follow-Up on Presentation
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {lockCompletedNow
                  ? `All ${followUpQuestions.length} follow-up questions completed`
                  : `Question ${questionIndex + 1} of ${followUpQuestions.length}`}
              </span>
            </div>
            <h2 className="mt-1 font-display text-xl sm:text-2xl font-bold text-slate-900">
              Discuss Your Presentation with the Examiner
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              {room.level === 'P1'
                ? 'Answer 2 friendly follow-up questions about your Show-and-Tell in 1–2 short sentences.'
                : room.level === 'P2'
                  ? 'Answer 2 connected follow-up questions about your 4-panel story in 1–2 clear sentences.'
                  : room.level === 'P6'
                    ? 'Answer 3 S1-interview critical-thinking follow-up questions with clear reasons and examples (up to 45s each).'
                    : 'Answer the examiner\u0027s follow-up questions in full sentences with reasons (up to 45s each).'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="inline-flex items-center gap-1.5">
              <label htmlFor="lock4-voice-select" className="text-xs font-medium text-slate-600">
                Examiner Voice:
              </label>
              <select
                id="lock4-voice-select"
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
              onClick={() => setShowTopicSummary((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
              <span>{showTopicSummary ? 'Hide Presentation Notes' : 'Show Presentation Notes'}</span>
              {showTopicSummary ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Warm Examiner Intro referencing spokenSummary */}
        <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-4 flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-bold text-emerald-800">
              Examiner Greeting · Thank you for your presentation!
            </p>
            <p className="text-sm text-slate-700 leading-relaxed">{spokenSummary}</p>
          </div>
        </div>

        {showTopicSummary && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
            <p className="text-xs font-semibold text-sky-800">
              Lock 3 Topic · {room.presentationTopic.title}
            </p>
            <ul className="space-y-1 text-xs text-slate-700 list-disc pl-5">
              {room.presentationTopic.bullets.map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Completed Turns History */}
      {completedTurns.length > 0 && (
        <section className="space-y-3" aria-label="Completed follow-up turns">
          {completedTurns.map((turn, idx) => (
            <div
              key={turn.questionId}
              className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <p className="text-xs font-semibold text-sky-700">
                    Examiner · Follow-up {idx + 1}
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

      {/* Completion Card OR Active Examiner Turn */}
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
            const unlocked = avgScore >= 5 || alreadyEscaped;

            return (
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="space-y-2 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-3">
                    <span
                      className={`inline-flex items-center gap-1.5 text-sm font-bold ${
                        unlocked ? 'text-emerald-800' : 'text-amber-900'
                      }`}
                    >
                      {unlocked ? '🔓 Room Escaped!' : '🔒 Almost There — Try Again'}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="font-display text-lg font-bold text-slate-900 tabular-nums">
                      {avgScore}/10
                    </span>
                    <StarRating stars={avgStars} size="md" />
                  </div>
                  <p className="text-sm text-slate-700">
                    {unlocked
                      ? `Fantastic follow-up answers! You solved all 4 locks in ${room.title}.`
                      : `Your average follow-up score was ${avgScore}/10. Score 5/10+ or use Teacher Override to claim your Escape Certificate.`}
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
                  {unlocked ? (
                    <button
                      type="button"
                      onClick={onOpenVictoryCertificate}
                      className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Award className="h-4 w-4" aria-hidden="true" />
                      <span>🎉 View Escape Certificate →</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onLock4Complete(room.id, avgScore, completedTurns);
                        onOpenVictoryCertificate();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <ShieldCheck className="h-4 w-4 text-sky-600" aria-hidden="true" />
                      Teacher Override
                    </button>
                  )}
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
                    Follow-Up Question {questionIndex + 1} of {followUpQuestions.length}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Based on Your Presentation</span>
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
                const isLastQuestion = questionIndex >= followUpQuestions.length - 1;
                const turnPassed = currentResult.overallScore >= 5;
                const resultStars = Math.round((currentResult.overallScore / 2) * 2) / 2;
                const projectedAllTurns = [
                  ...completedTurns,
                  {
                    questionId: currentQuestion.id,
                    question: currentQuestion.question,
                    audioUrl: recordedAudioUrl,
                    result: currentResult,
                  },
                ];
                const projectedAvg =
                  Math.round(
                    (projectedAllTurns.reduce((sum, t) => sum + t.result.overallScore, 0) /
                      projectedAllTurns.length) *
                      10,
                  ) / 10;

                return (
                  <div className="space-y-5 border-t border-slate-100 pt-5">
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

                          {isLastQuestion && projectedAvg < 5 ? (
                            <button
                              type="button"
                              onClick={() => handleNextQuestion(true, true)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <ShieldCheck className="h-4 w-4 text-sky-600" aria-hidden="true" />
                              Teacher Override: Escape
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleNextQuestion(isLastQuestion, false)}
                              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <span>{isLastQuestion ? '🎉 Escape Room →' : 'Next Question'}</span>
                              {!isLastQuestion && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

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
                              ? 'Reply in 2–4 thoughtful sentences with a reason and real-life example.'
                              : 'Reply in 2–3 clear sentences and add a reason or example.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void startRecording()}
                      className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-sky-700 whitespace-nowrap shrink-0 cursor-pointer"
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
                            {formatSeconds(recordElapsed)} / {formatSeconds(MAX_FOLLOWUP_RECORD_SECONDS)} max
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={stopRecording}
                        className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 whitespace-nowrap shrink-0 cursor-pointer"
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
                        promptLabel="Lock 4 · Follow-Up PEEL Self-Check (Zero AI)"
                        band2Example="I think it is good because it helps us."
                        band4Example="I agree with that idea because it helps us learn from real life. For example, at school my group practised giving clear reasons and polite answers. Therefore, I feel more confident speaking English."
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

            {alreadyEscaped && !currentResult && qaPhase === 'ready' && (
              <div className="border-t border-slate-100 pt-4 flex items-center justify-between text-xs text-emerald-800">
                <span>You have already escaped this room!</span>
                <button
                  type="button"
                  onClick={onOpenVictoryCertificate}
                  className="font-semibold underline cursor-pointer"
                >
                  View Escape Certificate
                </button>
              </div>
            )}
          </section>
        )
      )}
    </div>
  );
}
