import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';

export type SpeechAnalysisMode = 'read-aloud' | 'qa' | 'presentation';

interface SpeechAnalysisMeterProps {
  mode: SpeechAnalysisMode;
  statusHint?: string | null;
  completed?: boolean;
}

const MODE_CONTENT: Record<
  SpeechAnalysisMode,
  {
    title: string;
    subtitle: string;
    stages: Array<{ threshold: number; label: string; detail: string }>;
  }
> = {
  'read-aloud': {
    title: 'Analysing Your Read Aloud',
    subtitle: 'Checking word pronunciation, ending sounds, tone, and punctuation pauses.',
    stages: [
      { threshold: 0, label: 'Upload', detail: 'Preparing your voice recording...' },
      { threshold: 25, label: 'Listen', detail: 'Listening carefully word by word...' },
      { threshold: 55, label: 'Rubric', detail: 'Checking word endings, pauses & expression...' },
      { threshold: 82, label: 'Report', detail: 'Building your star score & coaching tips...' },
    ],
  },
  qa: {
    title: 'Analysing Your Spoken Answer',
    subtitle: 'Checking relevance, complete ideas, and elaboration under the HK TSA rubric.',
    stages: [
      { threshold: 0, label: 'Upload', detail: 'Preparing your spoken answer...' },
      { threshold: 26, label: 'Listen', detail: 'Listening to your sentences & ideas...' },
      { threshold: 58, label: 'TSA Check', detail: 'Checking relevance & reasons (because...)...' },
      { threshold: 84, label: 'Feedback', detail: 'Writing examiner feedback & tip...' },
    ],
  },
  presentation: {
    title: 'Analysing Your Presentation',
    subtitle: 'Checking guiding points, structure, clarity, and preparing Lock 4 follow-up questions.',
    stages: [
      { threshold: 0, label: 'Upload', detail: 'Preparing your presentation audio...' },
      { threshold: 24, label: 'Listen', detail: 'Listening to greeting, body & closing...' },
      { threshold: 54, label: 'Checklist', detail: 'Checking guiding questions & fluency...' },
      { threshold: 80, label: 'Lock 4 Qs', detail: 'Crafting personalized Lock 4 follow-ups...' },
    ],
  },
};

export function SpeechAnalysisMeter({
  mode,
  statusHint,
  completed = false,
}: SpeechAnalysisMeterProps) {
  const [percent, setPercent] = useState<number>(completed ? 100 : 4);

  useEffect(() => {
    if (completed) {
      setPercent(100);
      return;
    }

    const startTime = Date.now();
    setPercent(4);

    const timer = window.setInterval(() => {
      const elapsed = Date.now() - startTime;
      let next = 4;
      if (elapsed < 900) {
        next = 4 + (elapsed / 900) * 24;
      } else if (elapsed < 3800) {
        next = 28 + ((elapsed - 900) / 2900) * 40;
      } else if (elapsed < 8500) {
        next = 68 + ((elapsed - 3800) / 4700) * 20;
      } else {
        next = 88 + 8 * (1 - Math.exp(-(elapsed - 8500) / 11000));
      }
      setPercent(Math.min(96, Math.round(next)));
    }, 120);

    return () => window.clearInterval(timer);
  }, [completed, mode]);

  const config = MODE_CONTENT[mode];
  const currentStage =
    [...config.stages].reverse().find((s) => percent >= s.threshold) ?? config.stages[0];

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`${config.title}: ${percent} percent complete`}
      className="rounded-xl border border-sky-200 bg-sky-50/75 p-5 space-y-4"
    >
      {/* Top Row: Spinner + Stage Title + 0%-100% Numeric Meter */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          {percent >= 100 ? (
            <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
          ) : (
            <Loader2 className="h-6 w-6 animate-spin text-sky-600 shrink-0 mt-0.5" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <h3 className="font-display text-base font-bold text-slate-900">
              {statusHint || currentStage.detail}
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">{config.subtitle}</p>
          </div>
        </div>

        <div className="text-right shrink-0">
          <span
            className={`font-display text-2xl font-bold tabular-nums leading-none ${
              percent >= 100 ? 'text-emerald-700' : 'text-sky-700'
            }`}
          >
            {percent}%
          </span>
          <p className="text-[11px] font-medium text-slate-500 mt-0.5">Analysing</p>
        </div>
      </div>

      {/* 0%-100% Progress Bar + Scale Ticks */}
      <div className="space-y-1.5">
        <div
          className="h-3 w-full overflow-hidden rounded-full bg-white border border-sky-200/80 p-0.5"
          role="progressbar"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className={`h-full rounded-full transition-all duration-200 ease-out ${
              percent >= 100
                ? 'bg-emerald-500'
                : 'bg-gradient-to-r from-sky-500 via-sky-600 to-cyan-500'
            }`}
            style={{ width: `${percent}%` }}
          />
        </div>
        <div className="flex justify-between text-[11px] font-medium text-slate-500 tabular-nums">
          <span>0%</span>
          <span>25%</span>
          <span>50%</span>
          <span>75%</span>
          <span>100%</span>
        </div>
      </div>

      {/* 4 Interactive Stage Indicators */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {config.stages.map((stage, idx) => {
          const nextThreshold = config.stages[idx + 1]?.threshold ?? 100;
          const isDone = percent >= nextThreshold || percent >= 100;
          const isActive = !isDone && percent >= stage.threshold;
          return (
            <div
              key={stage.label}
              className={`rounded-lg border px-2.5 py-1.5 flex items-center gap-1.5 text-xs font-semibold transition-colors ${
                isDone
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : isActive
                    ? 'border-sky-300 bg-white text-sky-800 shadow-2xs'
                    : 'border-slate-200/80 bg-white/60 text-slate-400'
              }`}
            >
              {isDone ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
              ) : (
                <span className="tabular-nums text-[11px] shrink-0">0{idx + 1}.</span>
              )}
              <span className="truncate">{stage.label}</span>
            </div>
          );
        })}
      </div>

      {/* Zero-Retention Assurance Line */}
      <div className="flex items-center gap-1.5 text-[11px] text-slate-500 pt-0.5">
        <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
        <span>Processed transiently in memory — your voice recording is never saved on our server.</span>
      </div>
    </div>
  );
}
