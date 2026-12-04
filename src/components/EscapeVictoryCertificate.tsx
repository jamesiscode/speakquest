import { useState } from 'react';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Sparkles,
  Trophy,
} from 'lucide-react';
import type { EscapeRoom, EscapeRoomLockNumber, EscapeRoomProgress } from '../types/escapeRoom';
import { StarRating } from './StarRating';

interface EscapeVictoryCertificateProps {
  room: EscapeRoom;
  progress: EscapeRoomProgress;
  onBackToHub: () => void;
  onReviewLock: (lockNum: EscapeRoomLockNumber) => void;
}

export function EscapeVictoryCertificate({
  room,
  progress,
  onBackToHub,
  onReviewLock,
}: EscapeVictoryCertificateProps) {
  const [showFullReport, setShowFullReport] = useState<boolean>(false);

  const lockScores = [
    {
      num: 1 as const,
      label: 'Lock 1 · Read Aloud',
      score: progress.lock1BestScore,
      passed: progress.lock1Passed,
      override: progress.lock1TeacherOverride,
    },
    {
      num: 2 as const,
      label: 'Lock 2 · Teacher Q&A',
      score: progress.lock2BestScore,
      passed: progress.lock2Passed,
      override: false,
    },
    {
      num: 3 as const,
      label: 'Lock 3 · Presentation',
      score: progress.lock3BestScore,
      passed: progress.lock3Passed,
      override: progress.lock3TeacherOverride,
    },
    {
      num: 4 as const,
      label: 'Lock 4 · Follow-Up Q&A',
      score: progress.lock4BestScore,
      passed: progress.lock4Passed,
      override: false,
    },
  ];

  const numericScores = lockScores
    .map((l) => l.score)
    .filter((s): s is number => typeof s === 'number' && Number.isFinite(s));
  const missionAverage =
    numericScores.length > 0
      ? Math.round((numericScores.reduce((a, b) => a + b, 0) / numericScores.length) * 10) / 10
      : null;
  const missionStars =
    missionAverage !== null ? Math.round((missionAverage / 2) * 2) / 2 : null;

  const parsedEscapedDate = progress.escapedAt ? new Date(progress.escapedAt) : null;
  const formattedDate =
    parsedEscapedDate && !Number.isNaN(parsedEscapedDate.getTime())
      ? parsedEscapedDate.toLocaleDateString('en-HK', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        })
      : 'Today';

  return (
    <div className="space-y-6">
      {/* Celebratory Certificate Card */}
      <section className="relative overflow-hidden rounded-3xl border-2 border-amber-300 bg-gradient-to-br from-amber-50 via-white to-emerald-50 p-6 sm:p-10 shadow-md space-y-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-100/80 px-3.5 py-1 text-xs font-bold text-emerald-800">
              <span>Escaped ✅</span>
              <span aria-hidden="true">·</span>
              <span>{room.level} · {room.locationLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{formattedDate}</span>
            </div>

            <h2 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 text-balance">
              🎉 Room Escaped!
            </h2>
            <p className="text-base font-semibold text-sky-800">
              Official HarbourRead Escape Certificate · {room.title}
            </p>
            <p className="text-sm leading-relaxed text-slate-700">
              Congratulations! You solved all 4 speaking locks and completed the mission:{' '}
              <strong className="font-semibold text-slate-900">{room.escapeGoal}</strong>
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {missionAverage !== null && missionStars !== null ? (
                <>
                  <StarRating stars={missionStars} size="lg" showLabel />
                  <span className="text-sm font-semibold text-slate-700 tabular-nums">
                    Mission Average: {missionAverage}/10
                  </span>
                </>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-white/80 px-3 py-1 text-xs font-semibold text-emerald-800">
                  Cleared via Teacher Override
                </span>
              )}
            </div>
          </div>

          {/* Earned Badge Showcase */}
          <div className="rounded-2xl border-2 border-amber-200 bg-white/95 p-5 sm:p-6 shadow-sm flex flex-col items-center text-center gap-2.5 shrink-0 sm:min-w-[230px]">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-100 to-amber-200 border border-amber-300 text-amber-700 shadow-xs">
              <Trophy className="h-8 w-8" aria-hidden="true" />
            </div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
              Badge Earned
            </span>
            <p className="font-display text-lg font-bold text-slate-900 leading-snug">
              {room.badgeTitle}
            </p>
            <p className="text-xs text-slate-600 flex items-center gap-1">
              <Sparkles className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
              {room.badgeSubtitle}
            </p>
          </div>
        </div>

        {/* 4-Lock Score Summary Strip */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 border-t border-amber-200/80 pt-6">
          {lockScores.map((lock) => (
            <button
              key={lock.num}
              type="button"
              onClick={() => onReviewLock(lock.num)}
              className="rounded-xl border border-emerald-200 bg-white/90 p-4 text-left transition-colors hover:bg-emerald-50/60 cursor-pointer space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">{lock.label}</span>
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-display text-2xl font-bold text-slate-900 tabular-nums">
                  {lock.score !== null ? `${lock.score}/10` : 'Cleared'}
                </span>
                <span className="text-[11px] font-medium text-emerald-700">
                  {lock.override && lock.score === null ? 'Override' : 'Review →'}
                </span>
              </div>
            </button>
          ))}
        </div>

        {/* Certificate Action Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-amber-200/80 pt-5">
          <button
            type="button"
            onClick={() => setShowFullReport((prev) => !prev)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            <Award className="h-4 w-4 text-sky-600" aria-hidden="true" />
            <span>{showFullReport ? 'Hide Full 4-Lock Report' : 'Expand Full 4-Lock Report'}</span>
            {showFullReport ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onBackToHub}
            className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Escape Room Hub
          </button>
        </div>
      </section>

      {/* Expanded Full 4-Lock Report */}
      {showFullReport && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-6">
          <div className="border-b border-slate-100 pb-4">
            <h3 className="font-display text-xl font-bold text-slate-900">
              Full 4-Lock Speaking Report
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Complete record across Read Aloud, Teacher Q&amp;A, Presentation, and Follow-Up Q&amp;A.
            </p>
          </div>

          {/* Lock 1 Summary */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-display text-sm font-bold text-slate-900">
                Lock 1 · Read Aloud
              </span>
              <span className="text-sm font-bold text-sky-700 tabular-nums">
                {progress.lock1BestScore !== null ? `${progress.lock1BestScore}/10` : 'Unlocked'}
              </span>
            </div>
            <p className="text-xs text-slate-600">
              Focus Skill: {room.focusSkill}
              {progress.lock1TeacherOverride && !progress.lock1Passed ? ' (Teacher Override used)' : ''}
            </p>
          </div>

          {/* Lock 2 Summary */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-display text-sm font-bold text-slate-900">
                Lock 2 · Teacher Q&amp;A
              </span>
              <span className="text-sm font-bold text-sky-700 tabular-nums">
                {progress.lock2BestScore !== null ? `${progress.lock2BestScore}/10` : 'Completed'}
              </span>
            </div>
            {progress.lock2Turns.length > 0 ? (
              <div className="space-y-2">
                {progress.lock2Turns.map((turn, idx) => (
                  <div key={turn.questionId} className="rounded-lg border border-slate-200 bg-white p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800">
                        Q{idx + 1}: {turn.question}
                      </span>
                      <span className="font-bold text-emerald-700 tabular-nums shrink-0">
                        {turn.result.overallScore}/10
                      </span>
                    </div>
                    <p className="text-slate-600">{turn.result.feedback}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-600">All 3 Teacher Q&amp;A turns completed.</p>
            )}
          </div>

          {/* Lock 3 Summary */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-display text-sm font-bold text-slate-900">
                Lock 3 · Presentation ({room.presentationTopic.title})
              </span>
              <span className="text-sm font-bold text-sky-700 tabular-nums">
                {progress.lock3BestScore !== null ? `${progress.lock3BestScore}/10` : 'Unlocked'}
              </span>
            </div>

            {progress.lock3LastResult ? (
              <div className="space-y-3">
                <p className="text-xs text-slate-700 leading-relaxed">
                  <strong className="font-semibold text-slate-900">Presentation Summary: </strong>
                  {progress.lock3LastResult.spokenSummary}
                </p>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 text-xs">
                  <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                    <span className="text-slate-500 block">Content</span>
                    <strong className="text-slate-900 tabular-nums">{progress.lock3LastResult.contentScore}/10</strong>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                    <span className="text-slate-500 block">Structure</span>
                    <strong className="text-slate-900 tabular-nums">{progress.lock3LastResult.structureScore}/10</strong>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                    <span className="text-slate-500 block">Grammar</span>
                    <strong className="text-slate-900 tabular-nums">{progress.lock3LastResult.grammarScore}/10</strong>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                    <span className="text-slate-500 block">Fluency</span>
                    <strong className="text-slate-900 tabular-nums">{progress.lock3LastResult.fluencyScore}/10</strong>
                  </div>
                </div>

                <ul className="space-y-1.5 text-xs">
                  {progress.lock3LastResult.bulletChecklist.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-slate-700">
                      {item.covered ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                      ) : (
                        <Circle className="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                      )}
                      <span>{item.bullet}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-xs text-slate-600">
                Presentation cleared{progress.lock3TeacherOverride ? ' (via Teacher Override)' : ''}.
              </p>
            )}
          </div>

          {/* Lock 4 Summary */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-display text-sm font-bold text-slate-900">
                Lock 4 · Examiner Follow-Up Q&amp;A
              </span>
              <span className="text-sm font-bold text-sky-700 tabular-nums">
                {progress.lock4BestScore !== null ? `${progress.lock4BestScore}/10` : 'Completed'}
              </span>
            </div>
            {progress.lock4Turns.length > 0 ? (
              <div className="space-y-2">
                {progress.lock4Turns.map((turn, idx) => (
                  <div key={turn.questionId} className="rounded-lg border border-slate-200 bg-white p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800">
                        Q{idx + 1}: {turn.question}
                      </span>
                      <span className="font-bold text-emerald-700 tabular-nums shrink-0">
                        {turn.result.overallScore}/10
                      </span>
                    </div>
                    <p className="text-slate-600">
                      <strong>You said:</strong> {turn.result.transcriptSummary}
                    </p>
                    <p className="text-slate-600">{turn.result.feedback}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-600">All follow-up questions completed.</p>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
