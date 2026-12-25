import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  KeyRound,
  Lock,
  RotateCcw,
  Search,
  ShieldCheck,
  Unlock,
  ChevronUp,
} from 'lucide-react';
import type {
  EscapeRoom,
  EscapeRoomLockNumber,
  EscapeRoomProgress,
  PresentationEvaluationResult,
  QaTurnRecord,
} from '../types/escapeRoom';
import type { EvaluationResult, Passage, VoiceOption } from '../types/readAloud';
import { EscapeVictoryCertificate } from './EscapeVictoryCertificate';
import { Lock2ExaminerChat } from './Lock2ExaminerChat';
import { Lock3Presentation } from './Lock3Presentation';
import { Lock4ExaminerFollowUp } from './Lock4ExaminerFollowUp';
import { ReadAloudStudio } from './ReadAloudStudio';
import { StarRating } from './StarRating';

interface EscapeRoomMissionProps {
  room: EscapeRoom;
  progress: EscapeRoomProgress;
  serverStatus: 'warming' | 'ready' | 'error';
  onServerStatusChange: (status: 'warming' | 'ready' | 'error') => void;
  voices: VoiceOption[];
  selectedVoiceId: string;
  onVoiceChange: (voiceId: string) => void;
  onBackToHub: () => void;
  onLock1Evaluate: (roomId: string, result: EvaluationResult) => void;
  onTeacherOverrideLock2: (roomId: string) => void;
  onLock2Complete: (roomId: string, summary?: { avgScore: number; turns: QaTurnRecord[] }) => void;
  onLock3Evaluate: (roomId: string, result: PresentationEvaluationResult) => void;
  onTeacherOverrideLock4: (roomId: string) => void;
  onLock4Complete: (roomId: string, avgScore: number, turns: QaTurnRecord[]) => void;
  zeroAiMode?: boolean;
}

function resolveInitialLock(progress: EscapeRoomProgress): EscapeRoomLockNumber {
  if (progress.lock4Unlocked && !progress.lock4Passed) return 4;
  if (progress.lock3Unlocked && !progress.lock3Passed) return 3;
  if (progress.lock2Unlocked && !progress.lock2Passed) return 2;
  return 1;
}

export function EscapeRoomMission({
  room,
  progress,
  serverStatus,
  onServerStatusChange,
  voices,
  selectedVoiceId,
  onVoiceChange,
  onBackToHub,
  onLock1Evaluate,
  onTeacherOverrideLock2,
  onLock2Complete,
  onLock3Evaluate,
  onTeacherOverrideLock4,
  onLock4Complete,
  zeroAiMode = false,
}: EscapeRoomMissionProps) {
  const [activeLock, setActiveLock] = useState<EscapeRoomLockNumber>(() =>
    resolveInitialLock(progress),
  );
  const [showVictoryCertificate, setShowVictoryCertificate] = useState<boolean>(
    () => progress.escaped,
  );

  // Reset active lock cleanly if user switches rooms
  useEffect(() => {
    setActiveLock(resolveInitialLock(progress));
    setShowVictoryCertificate(progress.escaped);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.id]);

  // Never remain on a locked stage or certificate if progress changes externally
  useEffect(() => {
    if (activeLock === 4 && !progress.lock4Unlocked) {
      setActiveLock(resolveInitialLock(progress));
    } else if (activeLock === 3 && !progress.lock3Unlocked) {
      setActiveLock(resolveInitialLock(progress));
    } else if (activeLock === 2 && !progress.lock2Unlocked) {
      setActiveLock(1);
    }
    if (!progress.escaped && showVictoryCertificate) {
      setShowVictoryCertificate(false);
    }
  }, [activeLock, progress, showVictoryCertificate]);

  const roomPassage: Passage = useMemo(
    () => ({
      id: room.id,
      level: room.level,
      number: 1,
      title: room.title,
      topic: room.theme,
      focusSkill: room.focusSkill,
      text: room.passageText,
    }),
    [room],
  );

  const lockSteps: Array<{
    num: EscapeRoomLockNumber;
    title: string;
    subtitle: string;
    unlocked: boolean;
    completed: boolean;
  }> = [
    {
      num: 1,
      title: '1. Read Aloud',
      subtitle:
        progress.lock1BestScore !== null
          ? `${progress.lock1BestScore}/10`
          : 'Pass ≥ 6/10 & 80%+',
      unlocked: true,
      completed: progress.lock1Passed,
    },
    {
      num: 2,
      title: '2. Teacher Q&A',
      subtitle:
        progress.lock2BestScore !== null
          ? `${progress.lock2BestScore}/10`
          : '3 spoken questions',
      unlocked: progress.lock2Unlocked,
      completed: progress.lock2Passed,
    },
    {
      num: 3,
      title:
        room.level === 'P1'
          ? '3. Show & Tell'
          : room.level === 'P2'
            ? '3. Story Talk'
            : '3. Presentation',
      subtitle:
        progress.lock3BestScore !== null
          ? `${progress.lock3BestScore}/10`
          : progress.lock3Unlocked
            ? `Target ${room.presentationTopic.targetTimeLabel}`
            : 'Locked',
      unlocked: progress.lock3Unlocked,
      completed: progress.lock3Passed,
    },
    {
      num: 4,
      title: '4. Follow-Up Q&A',
      subtitle:
        progress.lock4BestScore !== null
          ? `${progress.lock4BestScore}/10`
          : progress.lock4Unlocked
            ? 'Examiner Q&A'
            : 'Locked',
      unlocked: progress.lock4Unlocked,
      completed: progress.lock4Passed,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Room Header & 4-Padlock Stepper */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1.5 max-w-3xl">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onBackToHub}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 hover:underline cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back to Escape Rooms
              </button>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="text-xs font-medium text-slate-500">
                {room.level} · {room.theme} · {room.locationLabel}
              </span>
              {progress.escaped && (
                <>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <span className="text-xs font-bold text-emerald-700">Escaped ✅</span>
                </>
              )}
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 text-balance">
              {room.title}
            </h1>
            <p className="text-sm leading-relaxed text-slate-600">{room.storyIntro}</p>
          </div>

          <div className="flex flex-col gap-2 shrink-0 sm:max-w-xs">
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700">
              <p className="font-semibold text-slate-900">Mission Goal</p>
              <p className="mt-1 leading-relaxed">{room.escapeGoal}</p>
            </div>
            {progress.escaped && (
              <button
                type="button"
                onClick={() => setShowVictoryCertificate((prev) => !prev)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                  showVictoryCertificate
                    ? 'border-amber-400 bg-amber-100 text-amber-900'
                    : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                }`}
              >
                <Award className="h-3.5 w-3.5" aria-hidden="true" />
                {showVictoryCertificate ? 'Viewing Escape Certificate' : '🎉 View Escape Certificate'}
              </button>
            )}
          </div>
        </div>

        {/* 4-Padlock Interactive Navigation */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 border-t border-slate-100 pt-4">
          {lockSteps.map((step) => {
            const isActive = !showVictoryCertificate && activeLock === step.num;
            const isClickable = step.unlocked;
            return (
              <button
                key={step.num}
                type="button"
                disabled={!isClickable}
                onClick={() => {
                  if (step.unlocked) {
                    setShowVictoryCertificate(false);
                    setActiveLock(step.num);
                  }
                }}
                className={`rounded-xl border p-3 text-left transition-colors flex items-start gap-2.5 ${
                  isActive
                    ? 'border-sky-600 bg-sky-50/80 ring-1 ring-sky-600'
                    : step.completed
                      ? 'border-emerald-200 bg-emerald-50/60 hover:bg-emerald-50'
                      : step.unlocked
                        ? 'border-slate-200 bg-white hover:bg-slate-50'
                        : 'border-slate-200 bg-slate-50/80 text-slate-400 opacity-80'
                } ${isClickable ? 'cursor-pointer' : 'cursor-not-allowed'}`}
              >
                <div className="mt-0.5 shrink-0">
                  {step.completed ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  ) : step.unlocked ? (
                    <Unlock className="h-4 w-4 text-sky-600" aria-hidden="true" />
                  ) : (
                    <Lock className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="font-display text-sm font-bold text-slate-900 truncate">
                    {step.title}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">{step.subtitle}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Final Escape Victory Certificate */}
      {showVictoryCertificate ? (
        <EscapeVictoryCertificate
          room={room}
          progress={progress}
          onBackToHub={onBackToHub}
          onReviewLock={(lockNum) => {
            setShowVictoryCertificate(false);
            setActiveLock(lockNum);
          }}
        />
      ) : (
        <>
          {/* Lock 1: Read Aloud */}
          {activeLock === 1 && (
            <ReadAloudStudio
              passage={roomPassage}
              serverStatus={serverStatus}
              onServerStatusChange={onServerStatusChange}
              voices={voices}
              selectedVoiceId={selectedVoiceId}
              onVoiceChange={onVoiceChange}
              showHarbourIllustration={false}
              collapseResultsByDefault={true}
              onEvaluationComplete={(result) => onLock1Evaluate(room.id, result)}
              asideTopContent={
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
                  <div className="flex items-start gap-3">
                    <KeyRound className="h-5 w-5 text-sky-600 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <h2 className="font-display text-base font-bold text-slate-900">
                        Lock 1 Pass Requirement
                      </h2>
                      <p className="text-xs leading-relaxed text-slate-600 mt-1">
                        Score at least <strong>6/10 overall</strong> and cover at least{' '}
                        <strong>80% of the passage</strong> to unlock Lock 2 (Teacher Q&amp;A).
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-slate-100 pt-3 flex flex-wrap items-center justify-between gap-2">
                    {progress.lock2Unlocked ? (
                      <>
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                          Lock 2 is unlocked
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveLock(2)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                        >
                          <span>Go to Lock 2</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onTeacherOverrideLock2(room.id);
                          setActiveLock(2);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <ShieldCheck className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
                        Teacher Override: Unlock Lock 2
                      </button>
                    )}
                  </div>
                </div>
              }
              renderResultsTopBanner={(result, retry, { showFullAssessment, toggleFullAssessment }) => {
                const passed = result.overallScore >= 6 && result.completionPercent >= 80;
                const lock2Ready = passed || progress.lock2Unlocked;

                return (
                  <section
                    className={`rounded-2xl border p-6 shadow-sm space-y-4 ${
                      lock2Ready
                        ? 'border-emerald-200 bg-emerald-50/70'
                        : 'border-amber-200 bg-amber-50/70'
                    }`}
                  >
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                      <div className="space-y-2 max-w-2xl">
                        <div className="flex flex-wrap items-center gap-3">
                          <span
                            className={`inline-flex items-center gap-1.5 text-sm font-bold ${
                              lock2Ready ? 'text-emerald-800' : 'text-amber-900'
                            }`}
                          >
                            {lock2Ready ? '🔓 Unlocked!' : '🔒 Try Again'}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <span className="font-display text-lg font-bold text-slate-900 tabular-nums">
                            {result.overallScore}/10
                          </span>
                          <StarRating stars={result.overallStars} size="md" />
                          <span className="text-xs font-semibold text-slate-600 tabular-nums">
                            Coverage: {result.completionPercent}%
                          </span>
                        </div>

                        <p className="text-sm leading-relaxed text-slate-700">
                          {result.summaryPraise}
                        </p>

                        {!lock2Ready && (
                          <p className="text-xs text-amber-900">
                            Unlock Lock 2 by scoring <strong>6/10+</strong> and reading at least{' '}
                            <strong>80%</strong> of the passage.
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                        <button
                          type="button"
                          onClick={toggleFullAssessment}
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

                        {lock2Ready ? (
                          <>
                            <button
                              type="button"
                              onClick={retry}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <RotateCcw className="h-4 w-4" aria-hidden="true" />
                              Retry
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveLock(2)}
                              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <span>Next Lock →</span>
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={retry}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <RotateCcw className="h-4 w-4" aria-hidden="true" />
                              Retry Lock 1
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onTeacherOverrideLock2(room.id);
                                setActiveLock(2);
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
                );
              }}
              zeroAiMode={zeroAiMode}
            />
          )}

          {/* Lock 2: Teacher Q&A */}
          {activeLock === 2 && progress.lock2Unlocked && (
            <Lock2ExaminerChat
              room={room}
              serverStatus={serverStatus}
              onServerStatusChange={onServerStatusChange}
              voices={voices}
              selectedVoiceId={selectedVoiceId}
              onVoiceChange={onVoiceChange}
              alreadyPassed={progress.lock2Passed}
              onAllQuestionsComplete={(summary) => onLock2Complete(room.id, summary)}
              onOpenLock3={() => setActiveLock(3)}
              zeroAiMode={zeroAiMode}
            />
          )}

          {/* Lock 3: 1–2 Minute Presentation */}
          {activeLock === 3 && progress.lock3Unlocked && (
            <Lock3Presentation
              room={room}
              serverStatus={serverStatus}
              onServerStatusChange={onServerStatusChange}
              savedResult={progress.lock3LastResult}
              lock4Unlocked={progress.lock4Unlocked}
              onPresentationEvaluated={onLock3Evaluate}
              onTeacherOverrideLock4={onTeacherOverrideLock4}
              onOpenLock4={() => setActiveLock(4)}
              zeroAiMode={zeroAiMode}
            />
          )}

          {/* Lock 4: Examiner Follow-Up on Presentation */}
          {activeLock === 4 && progress.lock4Unlocked && (
            <Lock4ExaminerFollowUp
              room={room}
              lock3Result={progress.lock3LastResult}
              serverStatus={serverStatus}
              onServerStatusChange={onServerStatusChange}
              voices={voices}
              selectedVoiceId={selectedVoiceId}
              onVoiceChange={onVoiceChange}
              alreadyEscaped={progress.escaped}
              onLock4Complete={onLock4Complete}
              onOpenVictoryCertificate={() => setShowVictoryCertificate(true)}
              zeroAiMode={zeroAiMode}
            />
          )}
        </>
      )}
    </div>
  );
}

