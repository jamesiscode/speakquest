import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Image as ImageIcon,
  Lightbulb,
  Loader2,
  Mic,
  PauseCircle,
  RotateCcw,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { countWords } from '../data/passages';
import type {
  EvaluationResult,
  Passage,
  SuperWinWord,
  VoiceOption,
  WordIssue,
  WordIssueCategory,
} from '../types/readAloud';
import {
  DEFAULT_VOICE_OPTIONS,
  registerAudioStopper,
  speakWithAiTts,
  stopSpeaking,
} from '../utils/speech';
import { ModelReadingPlayer } from './ModelReadingPlayer';
import { LevelRubricBadge } from './SpokenFeedbackExtras';
import { StarRating } from './StarRating';
import { SummaryCardModal, type SummaryCardData } from './SummaryCardModal';

interface ResultsViewProps {
  passage: Passage;
  result: EvaluationResult;
  recordedAudioUrl: string | null;
  voices: VoiceOption[];
  selectedVoiceId: string;
  onVoiceChange: (voiceId: string) => void;
  onRetrySamePassage: () => void;
  onBackToSelection: () => void;
  streakDays?: number;
}

const CATEGORY_META: Record<
  WordIssueCategory,
  {
    label: string;
    skillGroup: string;
    dotClass: string;
    badgeClass: string;
    cardBorderClass: string;
    cardActiveClass: string;
    legendLabel: string;
    swatchClass: string;
  }
> = {
  pronunciation: {
    label: 'Pronunciation',
    skillGroup: 'Pronunciation',
    dotClass: 'bg-rose-500',
    badgeClass: 'border-rose-200 bg-rose-50 text-rose-800',
    cardBorderClass: 'border-rose-200 bg-rose-50/30 hover:border-rose-300',
    cardActiveClass: 'border-rose-500 bg-rose-50 ring-2 ring-rose-400/70 shadow-sm',
    legendLabel: 'Pronunciation error',
    swatchClass: 'bg-rose-200 border border-rose-500',
  },
  punctuation: {
    label: 'Punctuation',
    skillGroup: 'Punctuation',
    dotClass: 'bg-orange-500',
    badgeClass: 'border-orange-200 bg-orange-50 text-orange-800',
    cardBorderClass: 'border-orange-200 bg-orange-50/30 hover:border-orange-300',
    cardActiveClass: 'border-orange-500 bg-orange-50 ring-2 ring-orange-400/70 shadow-sm',
    legendLabel: 'Missed punctuation pause',
    swatchClass: 'bg-orange-200 border border-orange-500',
  },
  intonation: {
    label: 'Intonation',
    skillGroup: 'Intonation',
    dotClass: 'bg-purple-500',
    badgeClass: 'border-purple-200 bg-purple-50 text-purple-800',
    cardBorderClass: 'border-purple-200 bg-purple-50/30 hover:border-purple-300',
    cardActiveClass: 'border-purple-500 bg-purple-50 ring-2 ring-purple-400/70 shadow-sm',
    legendLabel: 'Intonation / pitch / stress',
    swatchClass: 'bg-purple-200 border border-purple-500',
  },
  skipped: {
    label: 'Skipped',
    skillGroup: 'Skipped / Unread',
    dotClass: 'bg-slate-400',
    badgeClass: 'border-slate-300 bg-slate-100 text-slate-700 border-dashed',
    cardBorderClass: 'border-slate-300 border-dashed bg-slate-50/60 hover:border-slate-400',
    cardActiveClass: 'border-slate-500 border-dashed bg-slate-100 ring-2 ring-slate-400/70 shadow-sm',
    legendLabel: 'Skipped / unread word',
    swatchClass: 'bg-slate-100 border border-dashed border-slate-500',
  },
};

const SKILL_GROUP_ORDER: WordIssueCategory[] = [
  'pronunciation',
  'punctuation',
  'intonation',
  'skipped',
];

function makeIssueKey(issue: Pick<WordIssue, 'wordIndex' | 'category'>): string {
  return `${issue.wordIndex}-${issue.category}`;
}

function splitTokenParts(token: string): { prefix: string; core: string; suffix: string } {
  const match = token.match(/^([^A-Za-z0-9'’‘]*)([A-Za-z0-9'’‘-]+)([^A-Za-z0-9'’‘]*)$/);
  if (!match) {
    return { prefix: '', core: token, suffix: '' };
  }
  return {
    prefix: match[1] ?? '',
    core: match[2] ?? token,
    suffix: match[3] ?? '',
  };
}

export function ResultsView({
  passage,
  result,
  recordedAudioUrl,
  voices,
  selectedVoiceId,
  onVoiceChange,
  onRetrySamePassage,
  onBackToSelection,
  streakDays = 1,
}: ResultsViewProps) {
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);
  const [loadingTtsKey, setLoadingTtsKey] = useState<string | null>(null);
  const [wordVoiceSource, setWordVoiceSource] = useState<'ai' | 'fallback' | null>(null);
  const [wordModelUsed, setWordModelUsed] = useState<string | null>(null);
  const [activeWordIndex, setActiveWordIndex] = useState<number | null>(null);
  const [activeIssueKey, setActiveIssueKey] = useState<string | null>(null);
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<WordIssueCategory | 'all'>('all');
  const [summaryCardOpen, setSummaryCardOpen] = useState<boolean>(false);

  const passageSectionRef = useRef<HTMLDivElement | null>(null);
  const tokenRefs = useRef<Map<number, HTMLButtonElement>>(new Map());
  const issueCardRefs = useRef<Map<string, HTMLLIElement>>(new Map());
  const superWinCardRefs = useRef<Map<number, HTMLLIElement>>(new Map());

  const selectedVoice = useMemo(
    () => voices.find((v) => v.id === selectedVoiceId) ?? voices[0] ?? DEFAULT_VOICE_OPTIONS[0],
    [voices, selectedVoiceId],
  );

  useEffect(() => {
    const unregister = registerAudioStopper(() => {
      setSpeakingKey(null);
      setLoadingTtsKey(null);
    });
    return () => {
      unregister();
      stopSpeaking();
    };
  }, []);

  const indexedTokens = useMemo(() => {
    if (Array.isArray(result.indexedTokens) && result.indexedTokens.length > 0) {
      return result.indexedTokens;
    }
    return passage.text
      .trim()
      .split(/\s+/)
      .filter((t) => t.length > 0);
  }, [result.indexedTokens, passage.text]);

  const sortedWordIssues = useMemo(() => {
    const rawIssues = Array.isArray(result.wordIssues) ? result.wordIssues : [];
    if (rawIssues.length > 0) {
      return [...rawIssues].sort((a, b) => {
        if (a.wordIndex !== b.wordIndex) return a.wordIndex - b.wordIndex;
        return SKILL_GROUP_ORDER.indexOf(a.category) - SKILL_GROUP_ORDER.indexOf(b.category);
      });
    }

    // Graceful fallback if an evaluation lacks indexed wordIssues
    const synthesized: WordIssue[] = [];
    const seen = new Set<string>();
    const lowerCores = indexedTokens.map((t) => splitTokenParts(t).core.toLowerCase());

    for (const item of result.wordsToPractice ?? []) {
      const target = splitTokenParts(item.word).core.toLowerCase();
      const idx = lowerCores.findIndex((c) => c === target);
      if (idx !== -1 && !seen.has(`${idx}-pronunciation`)) {
        seen.add(`${idx}-pronunciation`);
        synthesized.push({
          wordIndex: idx,
          word: indexedTokens[idx],
          category: 'pronunciation',
          whatWasHeard: item.reason,
          howToFix: 'Say each syllable and final consonant sound cleanly.',
        });
      }
    }
    for (const word of result.skippedWords ?? []) {
      const target = splitTokenParts(word).core.toLowerCase();
      const idx = lowerCores.findIndex((c) => c === target);
      if (idx !== -1 && !seen.has(`${idx}-skipped`) && !seen.has(`${idx}-pronunciation`)) {
        seen.add(`${idx}-skipped`);
        synthesized.push({
          wordIndex: idx,
          word: indexedTokens[idx],
          category: 'skipped',
          whatWasHeard: 'This word was missed or left unread.',
          howToFix: 'Follow each line with your finger and read every word.',
        });
      }
    }
    return synthesized.sort((a, b) => a.wordIndex - b.wordIndex);
  }, [result.wordIssues, result.wordsToPractice, result.skippedWords, indexedTokens]);

  const issuesByIndex = useMemo(() => {
    const map = new Map<number, WordIssue[]>();
    for (const issue of sortedWordIssues) {
      const existing = map.get(issue.wordIndex) ?? [];
      existing.push(issue);
      map.set(issue.wordIndex, existing);
    }
    return map;
  }, [sortedWordIssues]);

  const issuesByCategory = useMemo(() => {
    const grouped: Record<WordIssueCategory, WordIssue[]> = {
      pronunciation: [],
      punctuation: [],
      intonation: [],
      skipped: [],
    };
    for (const issue of sortedWordIssues) {
      grouped[issue.category].push(issue);
    }
    return grouped;
  }, [sortedWordIssues]);

  const superWinsList = useMemo<SuperWinWord[]>(() => {
    const rawWins = Array.isArray(result.superWins) ? result.superWins : [];
    const seenIndices = new Set<number>();
    const filtered: SuperWinWord[] = [];
    for (const win of rawWins) {
      if (
        typeof win.wordIndex === 'number' &&
        win.wordIndex >= 0 &&
        win.wordIndex < indexedTokens.length &&
        !issuesByIndex.has(win.wordIndex) &&
        !seenIndices.has(win.wordIndex)
      ) {
        seenIndices.add(win.wordIndex);
        filtered.push(win);
      }
    }
    return filtered.sort((a, b) => a.wordIndex - b.wordIndex);
  }, [result.superWins, indexedTokens.length, issuesByIndex]);

  const superWinByIndex = useMemo(() => {
    const map = new Map<number, SuperWinWord>();
    for (const win of superWinsList) {
      map.set(win.wordIndex, win);
    }
    return map;
  }, [superWinsList]);

  const handleListenWord = async (rawTokenOrWord: string, key: string) => {
    if (speakingKey === key) {
      stopSpeaking();
      setSpeakingKey(null);
      setLoadingTtsKey(null);
      return;
    }

    const { core } = splitTokenParts(rawTokenOrWord);
    const spokenText = core || rawTokenOrWord;

    await speakWithAiTts(spokenText, {
      voiceId: selectedVoice.id,
      voiceKind: selectedVoice.voiceKind,
      fallbackRate: 0.78,
      onLoading: () => setLoadingTtsKey(key),
      onStart: ({ usedFallback, modelUsed }) => {
        setLoadingTtsKey(null);
        setSpeakingKey(key);
        setWordVoiceSource(usedFallback ? 'fallback' : 'ai');
        setWordModelUsed(modelUsed ?? null);
      },
      onEnd: () => {
        setLoadingTtsKey(null);
        setSpeakingKey((curr) => (curr === key ? null : curr));
      },
      onError: () => {
        setLoadingTtsKey(null);
        setSpeakingKey((curr) => (curr === key ? null : curr));
      },
    });
  };

  const handlePassageTokenClick = (tokenIndex: number) => {
    const tokenIssues = issuesByIndex.get(tokenIndex);
    if (tokenIssues && tokenIssues.length > 0) {
      const primaryIssue = tokenIssues[0];
      const issueKey = makeIssueKey(primaryIssue);
      setActiveWordIndex(tokenIndex);
      setActiveIssueKey(issueKey);
      setActiveCategoryFilter('all');

      requestAnimationFrame(() => {
        const cardEl = issueCardRefs.current.get(issueKey);
        if (cardEl) {
          cardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      });
      return;
    }

    const tokenWin = superWinByIndex.get(tokenIndex);
    if (tokenWin) {
      setActiveWordIndex(tokenIndex);
      setActiveIssueKey(`win-${tokenIndex}`);

      requestAnimationFrame(() => {
        const winCardEl = superWinCardRefs.current.get(tokenIndex);
        if (winCardEl) {
          winCardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      });
    }
  };

  const handleFeedbackCardClick = (issue: WordIssue) => {
    const issueKey = makeIssueKey(issue);
    setActiveWordIndex(issue.wordIndex);
    setActiveIssueKey(issueKey);

    requestAnimationFrame(() => {
      const tokenBtn = tokenRefs.current.get(issue.wordIndex);
      if (tokenBtn) {
        tokenBtn.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        passageSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  };

  const handleSuperWinCardClick = (win: SuperWinWord) => {
    setActiveWordIndex(win.wordIndex);
    setActiveIssueKey(`win-${win.wordIndex}`);

    requestAnimationFrame(() => {
      const tokenBtn = tokenRefs.current.get(win.wordIndex);
      if (tokenBtn) {
        tokenBtn.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        passageSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  };

  const completionPercent = Math.min(100, Math.max(0, Math.round(result.completionPercent ?? 100)));
  const isPartialReading = completionPercent < 90;
  const coverageStyle =
    completionPercent >= 90
      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
      : completionPercent >= 50
        ? 'border-amber-200 bg-amber-50 text-amber-900'
        : 'border-rose-200 bg-rose-50 text-rose-900';

  const skills = [
    {
      title: 'Pronunciation',
      subtitle: 'Final consonants & clarity',
      score: result.pronunciationScore,
      feedback: result.pronunciationFeedback,
    },
    {
      title: 'Intonation & Expression',
      subtitle: 'Tone, pitch & word stress',
      score: result.intonationScore,
      feedback: result.intonationFeedback,
    },
    {
      title: 'Punctuation & Pacing',
      subtitle: 'Pauses at commas & full stops',
      score: result.punctuationScore,
      feedback: result.punctuationFeedback,
    },
  ];

  const hasAnyIssues = sortedWordIssues.length > 0;
  const overallFeedbackText = result.overallFeedback?.trim() || '';
  const showSeparateOverallFeedback =
    overallFeedbackText.length > 0 && overallFeedbackText !== result.summaryPraise.trim();

  return (
    <div className="space-y-8">
      {/* Overall Summary Header */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 md:p-8 shadow-sm">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-3 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
              <span>{passage.level} Read Aloud Report</span>
              <span aria-hidden="true">·</span>
              <span>{passage.title}</span>
              <span aria-hidden="true">·</span>
              <span>{passage.topic}</span>
              <LevelRubricBadge level={passage.level} rubricLabel={result.rubricLabel} />
            </div>

            <h2 className="font-display text-2xl md:text-3xl font-bold text-slate-900 text-balance">
              {result.summaryPraise}
            </h2>

            {showSeparateOverallFeedback && (
              <p className="text-sm md:text-base leading-relaxed text-slate-700 rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3">
                {overallFeedbackText}
              </p>
            )}

            <div className="pt-1 flex flex-wrap items-center gap-3.5">
              <StarRating stars={result.overallStars} size="lg" showLabel />
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold tabular-nums ${coverageStyle}`}
              >
                Passage Coverage: {completionPercent}%
              </span>
              <span className="text-sm text-slate-500">
                Overall:{' '}
                <strong className="font-semibold text-slate-800 tabular-nums">
                  {result.overallScore}/10
                </strong>{' '}
                <span className="text-slate-400 tabular-nums">
                  ({result.pronunciationScore + result.intonationScore + result.punctuationScore}/30)
                </span>
              </span>
            </div>

            {isPartialReading && (
              <div className="mt-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900 flex items-start gap-2">
                <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Only <strong>{completionPercent}%</strong> of the passage was read aloud, so scores were capped fairly. Try reading every sentence all the way to the final full stop!
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setSummaryCardOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-900 transition-colors hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ImageIcon className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              Save Summary Card for Google Classroom
            </button>
            <button
              type="button"
              onClick={onRetrySamePassage}
              className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Practice Again
            </button>
            <button
              type="button"
              onClick={onBackToSelection}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-400 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Try Another Passage
            </button>
          </div>
        </div>

        {recordedAudioUrl && (
          <div className="mt-6 flex flex-col sm:flex-row sm:items-center gap-3 border-t border-slate-100 pt-5">
            <div className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 shrink-0">
              <Mic className="h-4 w-4 text-sky-600" aria-hidden="true" />
              <span>Your Recording</span>
            </div>
            <audio controls src={recordedAudioUrl} className="h-10 w-full max-w-md" />
          </div>
        )}
      </section>

      {/* 3 Graded Skills Grid */}
      <section aria-labelledby="skills-heading">
        <h3 id="skills-heading" className="font-display text-lg font-semibold text-slate-900 mb-4">
          Skill Breakdown
        </h3>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {skills.map((skill) => {
            const starEquiv = Math.round((skill.score / 2) * 2) / 2;
            const scoreColor =
              skill.score >= 8
                ? 'text-emerald-700'
                : skill.score >= 6
                  ? 'text-sky-700'
                  : 'text-amber-700';
            return (
              <div
                key={skill.title}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h4 className="font-display text-base font-semibold text-slate-900">
                        {skill.title}
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5">{skill.subtitle}</p>
                    </div>
                    <span className={`font-display text-2xl font-bold tabular-nums shrink-0 ${scoreColor}`}>
                      {skill.score}
                      <span className="text-sm font-medium text-slate-400">/10</span>
                    </span>
                  </div>
                  <div className="mt-3">
                    <StarRating stars={starEquiv} size="sm" />
                  </div>
                </div>
                <p className="text-sm leading-relaxed text-slate-600 border-t border-slate-100 pt-3">
                  {skill.feedback}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Interactive Color-Coded Passage Review */}
      <section
        ref={passageSectionRef}
        aria-labelledby="passage-review-heading"
        className="rounded-2xl border border-slate-200 bg-white p-6 md:p-7 shadow-sm space-y-5"
      >
        <div className="space-y-3 border-b border-slate-100 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 id="passage-review-heading" className="font-display text-lg font-semibold text-slate-900">
                Passage Review
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {hasAnyIssues
                  ? 'Tap any colored word or punctuation mark to jump straight to its feedback card below.'
                  : 'Every word and pause sounded clear! Listen to the model teacher reading below.'}
              </p>
            </div>
            {hasAnyIssues && (
              <span className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700 tabular-nums">
                {sortedWordIssues.length} {sortedWordIssues.length === 1 ? 'spot flagged' : 'spots flagged'}
              </span>
            )}
          </div>

          <ModelReadingPlayer
            text={passage.text}
            buttonLabel="🔊 Listen to Model Reading"
            voices={voices}
            selectedVoiceId={selectedVoiceId}
            onVoiceChange={onVoiceChange}
          />
        </div>

        {/* 5-Color Legend */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 border-b border-slate-100 pb-3">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-3.5 w-3.5 rounded bg-emerald-200 border border-emerald-500" />
              <span className="font-medium text-emerald-800">Super win (clear sound)</span>
            </span>
            {SKILL_GROUP_ORDER.map((category) => (
              <span key={category} className="inline-flex items-center gap-1.5">
                <span className={`inline-block h-3.5 w-3.5 rounded ${CATEGORY_META[category].swatchClass}`} />
                <span className="font-medium text-slate-700">{CATEGORY_META[category].legendLabel}</span>
              </span>
            ))}
          </div>

          {loadingTtsKey && (
            <span className="inline-flex items-center gap-1.5 text-sky-700 font-medium">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              Loading teacher voice...
            </span>
          )}
          {!loadingTtsKey && wordVoiceSource && (
            <span
              title={
                wordVoiceSource === 'ai'
                  ? `Word played via ${wordModelUsed ?? 'gemini-3.8-flash-lite-tts'}`
                  : 'Word played via browser fallback voice'
              }
              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                wordVoiceSource === 'ai'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-amber-200 bg-amber-50 text-amber-800'
              }`}
            >
              Word: {wordVoiceSource === 'ai' ? 'AI Teacher Voice' : 'Browser Fallback'}
            </span>
          )}
        </div>

        {/* Indexed Tokens Passage Display */}
        <p className="text-lg md:text-xl leading-loose text-slate-800 flex flex-wrap items-baseline gap-x-1.5 gap-y-2">
          {indexedTokens.map((token, idx) => {
            const tokenIssues = issuesByIndex.get(idx) ?? [];
            const tokenWin = superWinByIndex.get(idx);
            if (tokenIssues.length === 0 && !tokenWin) {
              return <span key={idx}>{token}</span>;
            }

            if (tokenIssues.length === 0 && tokenWin) {
              const { prefix, core, suffix } = splitTokenParts(token);
              const isActiveToken = activeWordIndex === idx;
              return (
                <button
                  key={idx}
                  ref={(el) => {
                    if (el) {
                      tokenRefs.current.set(idx, el);
                    } else {
                      tokenRefs.current.delete(idx);
                    }
                  }}
                  type="button"
                  onClick={() => handlePassageTokenClick(idx)}
                  title={`Super Win (${tokenWin.skill}): ${tokenWin.praise}`}
                  className={`inline-flex items-baseline rounded transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-600 ${
                    isActiveToken ? 'ring-2 ring-emerald-600 ring-offset-2 bg-emerald-50/50' : ''
                  }`}
                >
                  {prefix && <span className="text-slate-700">{prefix}</span>}
                  <span className="rounded border border-emerald-300 bg-emerald-100 px-1.5 py-0.5 font-semibold text-emerald-950 underline decoration-emerald-500 decoration-2 underline-offset-4 hover:bg-emerald-200">
                    {core}
                  </span>
                  {suffix && <span className="text-slate-700">{suffix}</span>}
                </button>
              );
            }

            const { prefix, core, suffix } = splitTokenParts(token);
            const hasSkipped = tokenIssues.some((i) => i.category === 'skipped');
            const hasPronunciation = tokenIssues.some((i) => i.category === 'pronunciation');
            const hasPunctuation = tokenIssues.some((i) => i.category === 'punctuation');
            const hasIntonation = tokenIssues.some((i) => i.category === 'intonation');
            const isActiveToken = activeWordIndex === idx;

            let wordSpanClass = '';
            if (hasSkipped) {
              wordSpanClass =
                'rounded border border-dashed border-slate-400 bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700 underline decoration-slate-400 decoration-dashed decoration-2 underline-offset-4 hover:bg-slate-200';
            } else if (hasPronunciation) {
              wordSpanClass =
                'rounded border border-rose-300 bg-rose-100 px-1.5 py-0.5 font-semibold text-rose-950 underline decoration-rose-500 decoration-2 underline-offset-4 hover:bg-rose-200';
            } else if (hasIntonation) {
              wordSpanClass =
                'rounded border border-purple-300 bg-purple-100 px-1.5 py-0.5 font-semibold text-purple-950 underline decoration-purple-500 decoration-2 underline-offset-4 hover:bg-purple-200';
            } else if (hasPunctuation) {
              wordSpanClass = suffix
                ? 'rounded-l bg-orange-50 px-1 py-0.5 font-medium text-orange-950 underline decoration-orange-300 decoration-2 underline-offset-4 hover:bg-orange-100'
                : 'rounded border border-orange-300 bg-orange-100 px-1.5 py-0.5 font-semibold text-orange-950 underline decoration-orange-500 decoration-2 underline-offset-4 hover:bg-orange-200';
            }

            const tooltipText = tokenIssues
              .map((issue) => `${CATEGORY_META[issue.category].label}: ${issue.whatWasHeard}`)
              .join(' | ');

            return (
              <button
                key={idx}
                ref={(el) => {
                  if (el) {
                    tokenRefs.current.set(idx, el);
                  } else {
                    tokenRefs.current.delete(idx);
                  }
                }}
                type="button"
                onClick={() => handlePassageTokenClick(idx)}
                title={tooltipText}
                className={`inline-flex items-baseline rounded transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-600 ${
                  isActiveToken ? 'ring-2 ring-sky-600 ring-offset-2 bg-sky-50/40' : ''
                }`}
              >
                {prefix && <span className="text-slate-700">{prefix}</span>}
                <span className={wordSpanClass}>{core}</span>
                {suffix && (
                  <span
                    className={
                      hasPunctuation
                        ? 'rounded-r border border-orange-400 bg-orange-200 px-1 py-0.5 font-bold text-orange-950 shadow-2xs'
                        : 'text-slate-700'
                    }
                  >
                    {suffix}
                  </span>
                )}
              </button>
            );
          })}
        </p>
      </section>

      {/* 🌟 Super Wins Highlight Cards */}
      {superWinsList.length > 0 && (
        <section
          aria-labelledby="super-wins-heading"
          className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-6 md:p-7 shadow-sm space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200/70 pb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-emerald-700" aria-hidden="true" />
              <div>
                <h3 id="super-wins-heading" className="font-display text-lg font-semibold text-emerald-950">
                  🌟 Super Wins — Clear Sounds &amp; Expression
                </h3>
                <p className="text-xs text-emerald-800 mt-0.5">
                  Words and endings that sounded crisp in your recording — tap any card to spotlight it above.
                </p>
              </div>
            </div>
            <span className="text-xs font-semibold text-emerald-800 tabular-nums">
              {superWinsList.length} {superWinsList.length === 1 ? 'win' : 'wins'}
            </span>
          </div>

          <ul className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {superWinsList.map((win) => {
              const winKey = `win-${win.wordIndex}`;
              const isCardActive = activeIssueKey === winKey;
              const listenKey = `superwin-${win.wordIndex}`;
              const isSpeaking = speakingKey === listenKey;
              const isLoading = loadingTtsKey === listenKey;

              return (
                <li
                  key={winKey}
                  ref={(el) => {
                    if (el) {
                      superWinCardRefs.current.set(win.wordIndex, el);
                    } else {
                      superWinCardRefs.current.delete(win.wordIndex);
                    }
                  }}
                  onClick={() => handleSuperWinCardClick(win)}
                  className={`rounded-xl border p-4 transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                    isCardActive
                      ? 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-400/70 shadow-sm'
                      : 'border-emerald-200 bg-white hover:border-emerald-300'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span className="font-display text-base font-bold text-slate-900">
                          {win.word}
                        </span>
                        <span className="text-[11px] font-medium text-slate-400 tabular-nums">
                          #{win.wordIndex + 1}
                        </span>
                        <span className="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                          {win.skill}
                        </span>
                      </div>

                      <button
                        type="button"
                        disabled={isLoading}
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveWordIndex(win.wordIndex);
                          setActiveIssueKey(winKey);
                          void handleListenWord(win.word, listenKey);
                        }}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          isSpeaking
                            ? 'bg-emerald-600 text-white'
                            : 'border border-slate-200 bg-white text-slate-700 hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-200'
                        }`}
                      >
                        {isLoading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {isLoading ? 'Loading...' : isSpeaking ? 'Playing' : 'Hear Word'}
                      </button>
                    </div>

                    <p className="text-xs leading-relaxed text-slate-700">{win.praise}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Word-by-Word Breakdown Linked to Passage Highlights */}
      <section aria-labelledby="word-breakdown-heading" className="rounded-2xl border border-slate-200 bg-white p-6 md:p-7 shadow-sm space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4">
          <div>
            <h3 id="word-breakdown-heading" className="font-display text-lg font-semibold text-slate-900">
              Word-by-Word Breakdown
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Click any card to spotlight that exact word in the passage above, or press Hear Word to listen.
            </p>
          </div>

          {hasAnyIssues && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setActiveCategoryFilter('all')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  activeCategoryFilter === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                All ({sortedWordIssues.length})
              </button>
              {SKILL_GROUP_ORDER.map((category) => {
                const count = issuesByCategory[category].length;
                if (count === 0) return null;
                const active = activeCategoryFilter === category;
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => setActiveCategoryFilter(category)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-sky-600 text-white'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        active ? 'bg-white' : CATEGORY_META[category].dotClass
                      }`}
                    />
                    {CATEGORY_META[category].label} ({count})
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {!hasAnyIssues ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 flex items-start gap-3">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-sm text-emerald-900">
              <p className="font-semibold">
                {isPartialReading
                  ? 'Everything you read so far sounded clear!'
                  : 'All words, pauses, and intonation sounded crisp!'}
              </p>
              <p className="mt-1 text-emerald-800">
                {isPartialReading
                  ? 'Read through the rest of the passage next time so every single word can be checked.'
                  : 'No mispronounced words, rushed punctuation pauses, or flat spots stood out this time.'}
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {SKILL_GROUP_ORDER.filter(
              (category) =>
                issuesByCategory[category].length > 0 &&
                (activeCategoryFilter === 'all' || activeCategoryFilter === category),
            ).map((category) => {
              const items = issuesByCategory[category];
              const meta = CATEGORY_META[category];

              return (
                <div key={category} className="space-y-3">
                  <div className="flex items-center gap-2">
                    <span className={`inline-block h-2.5 w-2.5 rounded-full ${meta.dotClass}`} />
                    <h4 className="font-display text-sm font-bold uppercase tracking-wide text-slate-700">
                      {meta.skillGroup}
                    </h4>
                    <span className="text-xs font-medium text-slate-400 tabular-nums">
                      ({items.length})
                    </span>
                  </div>

                  <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {items.map((issue) => {
                      const issueKey = makeIssueKey(issue);
                      const isCardActive = activeIssueKey === issueKey;
                      const listenKey = `breakdown-${issueKey}`;
                      const isSpeaking = speakingKey === listenKey;
                      const isLoading = loadingTtsKey === listenKey;

                      return (
                        <li
                          key={issueKey}
                          ref={(el) => {
                            if (el) {
                              issueCardRefs.current.set(issueKey, el);
                            } else {
                              issueCardRefs.current.delete(issueKey);
                            }
                          }}
                          onClick={() => handleFeedbackCardClick(issue)}
                          className={`rounded-xl border p-4 transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                            isCardActive ? meta.cardActiveClass : meta.cardBorderClass
                          }`}
                        >
                          <div className="space-y-2.5">
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex flex-wrap items-center gap-2 min-w-0">
                                <span className="font-display text-base font-bold text-slate-900">
                                  {issue.word}
                                </span>
                                <span className="text-[11px] font-medium text-slate-400 tabular-nums">
                                  #{issue.wordIndex + 1}
                                </span>
                                <span
                                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
                                >
                                  {meta.label}
                                </span>
                              </div>

                              <button
                                type="button"
                                disabled={isLoading}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActiveWordIndex(issue.wordIndex);
                                  setActiveIssueKey(issueKey);
                                  void handleListenWord(issue.word, listenKey);
                                }}
                                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
                                  isSpeaking
                                    ? 'bg-sky-600 text-white'
                                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-sky-50 hover:text-sky-700 hover:border-sky-200'
                                }`}
                              >
                                {isLoading ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                ) : (
                                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                                {isLoading ? 'Loading...' : isSpeaking ? 'Playing' : 'Hear Word'}
                              </button>
                            </div>

                            <div className="space-y-1.5 text-xs leading-relaxed text-slate-700">
                              <p>
                                <span className="font-semibold text-slate-900">What we heard: </span>
                                {issue.whatWasHeard}
                              </p>
                              <p>
                                <span className="font-semibold text-slate-900">How to fix: </span>
                                {issue.howToFix}
                              </p>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Punctuation Rushed + 2 Encouraging Tips */}
      <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-1">
            <PauseCircle className="h-5 w-5 text-sky-600" aria-hidden="true" />
            <h3 className="font-display text-lg font-semibold text-slate-900">
              Punctuation Check
            </h3>
          </div>
          <p className="text-xs text-slate-500 mb-4">
            Commas take a short 1-beat pause; full stops take a calm 2-beat breath.
          </p>

          {(result.rushedPunctuation ?? []).length === 0 ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex items-start gap-3">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="text-sm text-emerald-900">
                <p className="font-semibold">Great pausing at punctuation!</p>
                <p className="mt-1 text-emerald-800">
                  You did not rush past any commas, full stops, or ending marks.
                </p>
              </div>
            </div>
          ) : (
            <ul className="space-y-3">
              {(result.rushedPunctuation ?? []).map((item, idx) => (
                <li
                  key={idx}
                  className="rounded-xl border border-orange-200 bg-orange-50/70 p-3.5 flex items-start gap-3"
                >
                  <AlertCircle className="h-4 w-4 text-orange-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="text-sm">
                    <p className="font-semibold text-slate-900">
                      {item.mark} <span className="font-normal text-slate-600">in &ldquo;{item.context}&rdquo;</span>
                    </p>
                    <p className="text-xs text-slate-700 mt-1">{item.tip}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-1">
            <Lightbulb className="h-5 w-5 text-amber-500" aria-hidden="true" />
            <h3 className="font-display text-lg font-semibold text-slate-900">
              Two Tips for Next Time
            </h3>
          </div>
          <p className="text-xs text-slate-500 mb-4">
            Focus on these two quick habits on your next read-through.
          </p>

          <ol className="space-y-3">
            {(result.encouragingTips ?? []).slice(0, 2).map((tip, idx) => (
              <li
                key={idx}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex items-start gap-3.5"
              >
                <span className="font-display text-sm font-bold text-sky-700 tabular-nums shrink-0 mt-0.5">
                  0{idx + 1}.
                </span>
                <p className="text-sm leading-relaxed text-slate-700">{tip}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {result.modelUsed && (
        <p className="text-right text-xs text-slate-400">
          Graded by {result.modelUsed}
        </p>
      )}

      <SummaryCardModal
        open={summaryCardOpen}
        onClose={() => setSummaryCardOpen(false)}
        summary={{
          activityLabel: 'Read Aloud Studio',
          level: passage.level,
          title: passage.title,
          scoreText: `${result.overallScore}/10 (${result.overallStars}/5 Stars)`,
          starsEarned: 10,
          streakDays: Math.max(1, streakDays),
          correctionsStatus: `${countWords(passage.text)} words practiced · ${completionPercent}% passage coverage`,
          highlightLine:
            superWinsList.length > 0
              ? `Super Win: "${superWinsList[0].word}" — ${superWinsList[0].praise}`
              : result.summaryPraise,
        } satisfies SummaryCardData}
      />
    </div>
  );
}
