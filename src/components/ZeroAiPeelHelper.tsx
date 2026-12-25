import { useState } from 'react';
import { CheckCircle2, Sparkles, Volume2 } from 'lucide-react';
import { speakWithAiTts, stopSpeaking } from '../utils/speech';

export interface ZeroAiPeelHelperProps {
  promptLabel: string;
  stanceOptions?: Array<{ id: string; label: string; reply: string }>;
  band2Example: string;
  band4Example: string;
  onCompleteSelfCheck?: () => void;
  completeButtonLabel?: string;
}

const DEFAULT_STANCES = [
  {
    id: 'agree',
    label: 'I agree (Yes)',
    reply:
      'Interesting point! Can you give one real-life example from school or home to make your reason stronger?',
  },
  {
    id: 'disagree',
    label: 'I disagree (No)',
    reply:
      'Good contrast! Try using "However," or "Even though..." and explain what you would suggest instead.',
  },
  {
    id: 'both',
    label: 'Both sides matter',
    reply:
      'Balanced answer! Remember to end with a clear conclusion using "Therefore, I think..." so the examiner knows your final view.',
  },
];

const PEEL_FRAMES = [
  { key: 'P', title: 'Point', frame: 'I think / believe that ... because ...' },
  { key: 'E', title: 'Reason', frame: 'First, ... / The main reason is that ...' },
  { key: 'E', title: 'Example', frame: 'For example, at school / at home ...' },
  { key: 'L', title: 'Link', frame: 'Therefore, ... / That is why I feel ...' },
];

export function ZeroAiPeelHelper({
  promptLabel,
  stanceOptions = DEFAULT_STANCES,
  band2Example,
  band4Example,
  onCompleteSelfCheck,
  completeButtonLabel = 'Save Self-Check & Continue',
}: ZeroAiPeelHelperProps) {
  const [selectedStanceId, setSelectedStanceId] = useState<string>(stanceOptions[0]?.id ?? 'agree');
  const [showLevelUp, setShowLevelUp] = useState<boolean>(false);
  const [checks, setChecks] = useState({
    endings: false,
    pauses: false,
    intonation: false,
    fullSentence: false,
  });

  const activeStance =
    stanceOptions.find((s) => s.id === selectedStanceId) ?? stanceOptions[0];
  const allChecked = checks.endings && checks.pauses && checks.intonation && checks.fullSentence;

  const handlePlayReply = (text: string) => {
    stopSpeaking();
    void speakWithAiTts(text, {
      voiceId: 'Aoede',
      pace: 'normal',
      fallbackRate: 0.9,
    });
  };

  return (
    <div
      data-testid="zero-ai-peel-helper"
      className="rounded-2xl border border-emerald-200 bg-emerald-50/45 p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-800">
            Safe Classroom Mode · Guided Speaking Builder (Zero AI)
          </p>
          <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 mt-0.5">
            {promptLabel}
          </h3>
        </div>
        <button
          type="button"
          onClick={() => setShowLevelUp((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-white px-3 py-1.5 text-xs font-bold text-indigo-800 hover:bg-indigo-50 cursor-pointer"
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{showLevelUp ? 'Hide Model Compare' : 'Level Up My Answer'}</span>
        </button>
      </div>

      {/* PEEL Sentence Frame Builder */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {PEEL_FRAMES.map((step, idx) => (
          <div
            key={`${step.key}-${idx}`}
            className="rounded-xl border border-emerald-200/80 bg-white p-2.5 space-y-1"
          >
            <div className="flex items-center gap-1.5">
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-emerald-600 text-[11px] font-extrabold text-white">
                {step.key}
              </span>
              <span className="text-xs font-bold text-slate-900">{step.title}</span>
            </div>
            <p className="text-[11px] leading-snug text-slate-600">{step.frame}</p>
          </div>
        ))}
      </div>

      {/* Deterministic Branching Examiner / Opponent Follow-Up */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5">
        <p className="text-xs font-bold text-slate-800">
          Choose your stance to hear a pre-authored follow-up question:
        </p>
        <div className="flex flex-wrap gap-2">
          {stanceOptions.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => setSelectedStanceId(option.id)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                selectedStanceId === option.id
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
        {activeStance && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2.5 text-xs text-sky-950">
            <span className="leading-relaxed">{activeStance.reply}</span>
            <button
              type="button"
              onClick={() => handlePlayReply(activeStance.reply)}
              className="inline-flex items-center gap-1 rounded-lg border border-sky-300 bg-white px-2.5 py-1 text-[11px] font-bold text-sky-900 hover:bg-sky-100 shrink-0 cursor-pointer"
            >
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              Hear Prompt
            </button>
          </div>
        )}
      </div>

      {/* Level Up My Answer: Band 2 vs Band 4 */}
      {showLevelUp && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 space-y-1">
            <p className="text-[11px] font-extrabold uppercase tracking-wide text-amber-900">
              Band 2 · Simple Answer
            </p>
            <p className="text-xs leading-relaxed text-slate-700">{band2Example}</p>
          </div>
          <div className="rounded-xl border border-emerald-300 bg-white p-3 space-y-1 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-extrabold uppercase tracking-wide text-emerald-800">
                Band 4 · Levelled-Up Model
              </p>
              <button
                type="button"
                onClick={() => handlePlayReply(band4Example)}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 hover:bg-emerald-50 cursor-pointer"
              >
                <Volume2 className="h-3 w-3" aria-hidden="true" />
                Listen
              </button>
            </div>
            <p className="text-xs leading-relaxed text-slate-800">{band4Example}</p>
          </div>
        </div>
      )}

      {/* Guided TSA Self-Check Ticks */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5">
        <p className="text-xs font-bold text-slate-900">
          TSA Self-Check (listen to your local recording, then tick):
        </p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs text-slate-700">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={checks.endings}
              onChange={(e) => setChecks((c) => ({ ...c, endings: e.target.checked }))}
              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span>I sounded out final <strong>-s / -ed</strong> endings</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={checks.pauses}
              onChange={(e) => setChecks((c) => ({ ...c, pauses: e.target.checked }))}
              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span>I paused at commas and full stops</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={checks.intonation}
              onChange={(e) => setChecks((c) => ({ ...c, intonation: e.target.checked }))}
              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span>I used clear, lively intonation</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={checks.fullSentence}
              onChange={(e) => setChecks((c) => ({ ...c, fullSentence: e.target.checked }))}
              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span>I answered in full sentences</span>
          </label>
        </div>

        {onCompleteSelfCheck && (
          <div className="pt-1 flex justify-end">
            <button
              type="button"
              disabled={!allChecked}
              onClick={onCompleteSelfCheck}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-2xs hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{completeButtonLabel}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
