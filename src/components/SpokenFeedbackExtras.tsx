import { CheckCircle2, ShieldCheck, Sparkles, Volume2 } from 'lucide-react';
import type { SentenceStructureIssue, SpokenSuperWin } from '../types/escapeRoom';

const DEFAULT_LEVEL_RUBRIC_LABELS: Record<string, string> = {
  P1: 'P1 Encouragement Mode',
  P2: 'P2 Storyteller Encouragement',
  P3: 'P3 Lower KS2 TSA Standard',
  P4: 'P4 Lower KS2 TSA Standard',
  P5: 'P5 Upper KS2 TSA Standard',
  P6: 'P6 TSA & S1 Interview Standard',
};

export function getDefaultRubricLabel(level?: string, explicitLabel?: string): string {
  const trimmed = explicitLabel?.trim();
  if (trimmed) return trimmed;
  if (level && DEFAULT_LEVEL_RUBRIC_LABELS[level]) {
    return DEFAULT_LEVEL_RUBRIC_LABELS[level];
  }
  return 'HK Primary Oral Standard';
}

interface LevelRubricBadgeProps {
  level?: string;
  rubricLabel?: string;
}

export function LevelRubricBadge({ level, rubricLabel }: LevelRubricBadgeProps) {
  const label = getDefaultRubricLabel(level, rubricLabel);
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-800">
      <ShieldCheck className="h-3.5 w-3.5 text-indigo-600 shrink-0" aria-hidden="true" />
      <span>Graded at {label}</span>
    </span>
  );
}

interface EslDiagnosticsPanelProps {
  superWins?: SpokenSuperWin[];
  sentenceStructureIssues?: SentenceStructureIssue[];
  intonationFeedback?: string;
  compact?: boolean;
}

export function EslDiagnosticsPanel({
  superWins,
  sentenceStructureIssues,
  intonationFeedback,
  compact = false,
}: EslDiagnosticsPanelProps) {
  const safeWins = Array.isArray(superWins) ? superWins : [];
  const hasExplicitStructureArray = Array.isArray(sentenceStructureIssues);
  const safeStructureIssues = hasExplicitStructureArray ? sentenceStructureIssues : [];
  const safeIntonation = intonationFeedback?.trim() ?? '';

  if (safeWins.length === 0 && !hasExplicitStructureArray && !safeIntonation) {
    return null;
  }

  return (
    <div className={compact ? 'space-y-2.5' : 'space-y-4'}>
      {/* 🌟 Super Wins */}
      {safeWins.length > 0 && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2.5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
            <h4 className="font-display text-xs font-bold uppercase tracking-wide text-emerald-900">
              🌟 Super Wins — What You Did Well
            </h4>
          </div>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {safeWins.map((win, idx) => (
              <li
                key={`${win.label}-${idx}`}
                className="rounded-lg border border-emerald-200/80 bg-white/90 px-3 py-2 text-xs"
              >
                <p className="font-semibold text-emerald-900">{win.label}</p>
                <p className="text-slate-700 mt-0.5 leading-relaxed">{win.detail}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* 🔵 Sentence Structure & Grammar */}
      {hasExplicitStructureArray && (
        <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 space-y-2.5">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-sky-700 shrink-0" aria-hidden="true" />
            <h4 className="font-display text-xs font-bold uppercase tracking-wide text-sky-900">
              🔵 Sentence Structure &amp; Grammar Check
            </h4>
          </div>

          {safeStructureIssues.length === 0 ? (
            <p className="text-xs text-sky-900 leading-relaxed">
              Clear sentence patterns! No missing verbs, fragment slips, or awkward phrasing stood out.
            </p>
          ) : (
            <ul className="space-y-2">
              {safeStructureIssues.map((issue, idx) => (
                <li
                  key={`${issue.heard}-${idx}`}
                  className="rounded-lg border border-sky-200 bg-white px-3.5 py-2.5 text-xs space-y-1"
                >
                  <p className="text-slate-800 leading-relaxed">
                    <span className="font-semibold text-rose-700">You said:</span>{' '}
                    <span className="italic">&ldquo;{issue.heard}&rdquo;</span>{' '}
                    <span className="text-slate-400 mx-1" aria-hidden="true">→</span>
                    <span className="font-semibold text-emerald-800">Try:</span>{' '}
                    <span className="font-semibold text-slate-900">&ldquo;{issue.better}&rdquo;</span>
                  </p>
                  {issue.rule && (
                    <p className="text-slate-600 leading-relaxed">
                      <span className="font-semibold text-sky-800">Why: </span>
                      {issue.rule}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* 🟣 Intonation & Rhythm Feedback */}
      {safeIntonation && (
        <div className="rounded-xl border border-purple-200 bg-purple-50/70 px-4 py-3 flex items-start gap-2.5 text-xs">
          <Volume2 className="h-4 w-4 text-purple-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="min-w-0">
            <span className="font-bold text-purple-900">Intonation &amp; Rhythm: </span>
            <span className="text-slate-700 leading-relaxed">{safeIntonation}</span>
          </div>
        </div>
      )}
    </div>
  );
}
