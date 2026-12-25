import { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Download, LockOpen, ShieldCheck, UserPlus } from 'lucide-react';
import { DICTATION_SAMPLES } from '../data/dictationSamples';
import { ESCAPE_ROOMS } from '../data/escapeRooms';
import { LEVEL_INFO, PASSAGES } from '../data/passages';
import type { EscapeRoomProgressMap } from '../types/escapeRoom';
import type { Level } from '../types/readAloud';
import { getRoomProgress } from '../utils/escapeProgress';
import type {
  PracticeAttempt,
  SavedDictation,
  SavedReadAloud,
} from '../utils/studentProgress';

interface LandingHomeProps {
  selectedLevel: Level;
  onSelectLevel: (level: Level) => void;
  progressMap: EscapeRoomProgressMap;
  attemptHistory: PracticeAttempt[];
  savedDictations: SavedDictation[];
  savedReadAlouds: SavedReadAloud[];
  onStartPractice: () => void;
  onStartEscapeRooms: () => void;
  onStartDictation: () => void;
  onOpenGuide: () => void;
  onOpenPrivacyBackup: () => void;
  onRequestNextStudent: () => void;
  zeroAiMode?: boolean;
  onOpenParentGate?: () => void;
  onLockAdultMode?: () => void;
}

type ActivityMode = 'dictation' | 'practice' | 'escape-rooms';

interface LevelCardConfig {
  level: Level;
  title: string;
  accentCard: string;
  accentSelected: string;
  accentLabel: string;
  accentIconBg: string;
  ringColor: string;
}

const LEVEL_CARDS: LevelCardConfig[] = [
  {
    level: 'P1',
    title: 'Primary 1',
    accentCard: 'border-rose-200/80 bg-white/95 hover:border-rose-300 hover:shadow-md',
    accentSelected:
      'border-rose-500 bg-gradient-to-br from-rose-50/90 via-white to-orange-50/60 ring-2 ring-rose-500/25 shadow-md',
    accentLabel: 'text-rose-700',
    accentIconBg: 'bg-rose-100 text-rose-700',
    ringColor: 'focus-visible:outline-rose-600',
  },
  {
    level: 'P2',
    title: 'Primary 2',
    accentCard: 'border-teal-200/80 bg-white/95 hover:border-teal-300 hover:shadow-md',
    accentSelected:
      'border-teal-500 bg-gradient-to-br from-teal-50/90 via-white to-cyan-50/60 ring-2 ring-teal-500/25 shadow-md',
    accentLabel: 'text-teal-700',
    accentIconBg: 'bg-teal-100 text-teal-800',
    ringColor: 'focus-visible:outline-teal-600',
  },
  {
    level: 'P3',
    title: 'Primary 3',
    accentCard: 'border-sky-200/80 bg-white/95 hover:border-sky-300 hover:shadow-md',
    accentSelected:
      'border-sky-500 bg-gradient-to-br from-sky-50/90 via-white to-sky-100/60 ring-2 ring-sky-500/25 shadow-md',
    accentLabel: 'text-sky-700',
    accentIconBg: 'bg-sky-100 text-sky-700',
    ringColor: 'focus-visible:outline-sky-600',
  },
  {
    level: 'P4',
    title: 'Primary 4',
    accentCard: 'border-amber-200/80 bg-white/95 hover:border-amber-300 hover:shadow-md',
    accentSelected:
      'border-amber-500 bg-gradient-to-br from-amber-50/90 via-white to-orange-100/50 ring-2 ring-amber-500/25 shadow-md',
    accentLabel: 'text-amber-700',
    accentIconBg: 'bg-amber-100 text-amber-800',
    ringColor: 'focus-visible:outline-amber-600',
  },
  {
    level: 'P5',
    title: 'Primary 5',
    accentCard: 'border-emerald-200/80 bg-white/95 hover:border-emerald-300 hover:shadow-md',
    accentSelected:
      'border-emerald-500 bg-gradient-to-br from-emerald-50/90 via-white to-teal-100/50 ring-2 ring-emerald-500/25 shadow-md',
    accentLabel: 'text-emerald-700',
    accentIconBg: 'bg-emerald-100 text-emerald-700',
    ringColor: 'focus-visible:outline-emerald-600',
  },
  {
    level: 'P6',
    title: 'Primary 6',
    accentCard: 'border-indigo-200/80 bg-white/95 hover:border-indigo-300 hover:shadow-md',
    accentSelected:
      'border-indigo-500 bg-gradient-to-br from-indigo-50/90 via-white to-violet-100/50 ring-2 ring-indigo-500/25 shadow-md',
    accentLabel: 'text-indigo-700',
    accentIconBg: 'bg-indigo-100 text-indigo-700',
    ringColor: 'focus-visible:outline-indigo-600',
  },
];

function HarbourSkylineSvg() {
  return (
    <svg
      viewBox="0 0 640 220"
      fill="none"
      aria-hidden="true"
      className="pointer-events-none w-full h-full object-contain object-bottom select-none"
    >
      <defs>
        <linearGradient id="hkSunGlow" x1="510" y1="28" x2="510" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE68A" />
          <stop offset="100%" stopColor="#FDBA74" stopOpacity="0.45" />
        </linearGradient>
        <linearGradient id="hkWaterTop" x1="0" y1="162" x2="640" y2="220" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E0F2FE" />
          <stop offset="100%" stopColor="#BAE6FD" />
        </linearGradient>
      </defs>

      {/* Warm golden sun & soft halo */}
      <circle cx="515" cy="68" r="36" fill="url(#hkSunGlow)" />
      <circle
        cx="515"
        cy="68"
        r="52"
        stroke="#F59E0B"
        strokeWidth="1.5"
        strokeDasharray="4 6"
        opacity="0.35"
      />

      {/* Soft clouds */}
      <path
        d="M110 56 C110 49 116 44 123 44 C126 38 134 35 141 38 C148 36 155 41 156 48 C162 49 166 54 166 60 H110 Z"
        fill="#FFFFFF"
        opacity="0.85"
      />
      <path
        d="M368 42 C368 37 373 33 378 33 C381 28 388 26 393 29 C398 28 403 32 404 37 C408 38 411 41 411 45 H368 Z"
        fill="#FFFFFF"
        opacity="0.8"
      />

      {/* Victoria Peak ridge */}
      <path
        d="M0 156 Q92 98 206 136 Q326 92 454 132 Q552 106 640 136 L640 176 L0 176 Z"
        fill="#BAE6FD"
        opacity="0.55"
      />

      {/* Hong Kong harbour skyline silhouette */}
      <g fill="#7DD3FC" opacity="0.72">
        <rect x="42" y="102" width="28" height="64" rx="3" />
        <rect x="78" y="76" width="34" height="90" rx="3" />
        <rect x="120" y="106" width="26" height="60" rx="3" />

        {/* Two IFC inspired spire */}
        <rect x="172" y="46" width="34" height="120" rx="3" fill="#38BDF8" opacity="0.75" />
        <path d="M189 22 L189 46" stroke="#0284C7" strokeWidth="3" strokeLinecap="round" opacity="0.65" />
        <rect x="179" y="58" width="4" height="94" rx="2" fill="#E0F2FE" opacity="0.6" />
        <rect x="195" y="58" width="4" height="94" rx="2" fill="#E0F2FE" opacity="0.6" />

        <rect x="216" y="88" width="30" height="78" rx="3" />

        {/* Triangular geometric tower */}
        <path d="M272 166 L272 60 L292 34 L312 60 L312 166 Z" fill="#38BDF8" opacity="0.7" />
        <path d="M272 92 L312 118 M312 92 L272 118" stroke="#F0F9FF" strokeWidth="1.75" />

        <rect x="328" y="96" width="28" height="70" rx="3" />
        <rect x="366" y="70" width="34" height="96" rx="3" />
        <rect x="410" y="108" width="24" height="58" rx="3" />
        <rect x="446" y="84" width="32" height="82" rx="3" />
      </g>

      {/* Star Ferry crossing Victoria Harbour */}
      <g transform="translate(486, 138)">
        <path d="M8 16 L70 16 L63 25 L15 25 Z" fill="#047857" opacity="0.82" />
        <rect x="18" y="8" width="42" height="8" rx="2.5" fill="#FFFFFF" />
        <rect x="24" y="10.5" width="7" height="3.5" rx="1" fill="#38BDF8" opacity="0.7" />
        <rect x="35" y="10.5" width="7" height="3.5" rx="1" fill="#38BDF8" opacity="0.7" />
        <rect x="46" y="10.5" width="7" height="3.5" rx="1" fill="#38BDF8" opacity="0.7" />
        <rect x="33" y="2.5" width="12" height="5.5" rx="1.5" fill="#F59E0B" opacity="0.9" />
      </g>

      {/* Gentle Victoria Harbour waves */}
      <path
        d="M0 166 Q40 158 80 166 T160 166 T240 166 T320 166 T400 166 T480 166 T560 166 T640 166 L640 220 L0 220 Z"
        fill="url(#hkWaterTop)"
        opacity="0.9"
      />
      <path
        d="M0 184 Q50 177 100 184 T200 184 T300 184 T400 184 T500 184 T600 184 L640 184 L640 220 L0 220 Z"
        fill="#BAE6FD"
        opacity="0.65"
      />
    </svg>
  );
}

function MicrophoneSoundwavesSvg() {
  return (
    <svg viewBox="0 0 180 124" fill="none" aria-hidden="true" className="h-24 w-36 shrink-0">
      <circle cx="90" cy="60" r="48" fill="#E0F2FE" opacity="0.7" />

      {/* Crisp soundwave arcs */}
      <path d="M46 36 C34 50 34 74 46 88" stroke="#38BDF8" strokeWidth="4" strokeLinecap="round" />
      <path d="M32 24 C14 46 14 78 32 100" stroke="#7DD3FC" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M134 36 C146 50 146 74 134 88" stroke="#38BDF8" strokeWidth="4" strokeLinecap="round" />
      <path d="M148 24 C166 46 166 78 148 100" stroke="#7DD3FC" strokeWidth="3.5" strokeLinecap="round" />

      {/* Studio microphone */}
      <rect x="72" y="20" width="36" height="54" rx="18" fill="#0284C7" />
      <rect x="79" y="27" width="22" height="30" rx="11" fill="#38BDF8" opacity="0.45" />
      <path d="M78 40 H102 M78 49 H102" stroke="#E0F2FE" strokeWidth="2.2" strokeLinecap="round" />

      {/* Stand */}
      <path
        d="M62 56 C62 74 74 86 90 86 C106 86 118 74 118 56"
        stroke="#0369A1"
        strokeWidth="4.5"
        strokeLinecap="round"
      />
      <path d="M90 86 V105" stroke="#0369A1" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M72 105 H108" stroke="#0369A1" strokeWidth="4.5" strokeLinecap="round" />

      {/* Subtle accent dots */}
      <circle cx="127" cy="24" r="4" fill="#FBBF24" />
      <circle cx="53" cy="28" r="3.5" fill="#10B981" />
    </svg>
  );
}

function GoldenPadlockSvg() {
  return (
    <svg viewBox="0 0 180 124" fill="none" aria-hidden="true" className="h-24 w-36 shrink-0">
      <circle cx="90" cy="64" r="48" fill="#FEF3C7" opacity="0.85" />

      {/* Accent stars */}
      <circle cx="36" cy="40" r="4" fill="#F59E0B" opacity="0.75" />
      <circle cx="144" cy="36" r="3.5" fill="#10B981" opacity="0.75" />
      <circle cx="144" cy="88" r="4" fill="#0EA5E9" opacity="0.65" />

      {/* Shackle */}
      <path
        d="M66 54 V40 C66 25 76 16 90 16 C104 16 114 25 114 40 V54"
        stroke="#D97706"
        strokeWidth="8"
        strokeLinecap="round"
      />
      <path
        d="M66 54 V40 C66 25 76 16 90 16 C104 16 114 25 114 40 V54"
        stroke="#FCD34D"
        strokeWidth="3"
        strokeLinecap="round"
      />

      {/* Golden padlock body */}
      <rect x="52" y="50" width="76" height="54" rx="14" fill="#F59E0B" />
      <rect x="56" y="54" width="68" height="46" rx="11" fill="#FBBF24" />
      <rect x="61" y="58" width="58" height="9" rx="4.5" fill="#FDE68A" opacity="0.6" />

      {/* Keyhole */}
      <circle cx="90" cy="74" r="6.5" fill="#78350F" />
      <path d="M87 77 L85 90 H95 L93 77 Z" fill="#78350F" />

      {/* Golden key */}
      <g transform="translate(124, 62) rotate(-18)">
        <circle cx="12" cy="12" r="8" stroke="#B45309" strokeWidth="3.5" fill="#FDE68A" />
        <path
          d="M19 12 H36 M30 12 V18 M35 12 V17"
          stroke="#B45309"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}

function DictationNotebookSvg() {
  return (
    <svg viewBox="0 0 180 124" fill="none" aria-hidden="true" className="h-24 w-36 shrink-0">
      <circle cx="90" cy="62" r="48" fill="#CCFBF1" opacity="0.85" />

      {/* Accent dots */}
      <circle cx="38" cy="40" r="4" fill="#14B8A6" opacity="0.75" />
      <circle cx="144" cy="36" r="3.5" fill="#6366F1" opacity="0.75" />
      <circle cx="142" cy="88" r="4" fill="#0D9488" opacity="0.65" />

      {/* Dictation notebook */}
      <rect x="48" y="24" width="76" height="82" rx="10" fill="#FFFFFF" stroke="#0F766E" strokeWidth="3.5" />
      <rect x="48" y="24" width="16" height="82" rx="6" fill="#14B8A6" opacity="0.22" />
      <path d="M64 24 V106" stroke="#0F766E" strokeWidth="2.5" />

      {/* Ruled lines + checkmarks */}
      <path d="M74 44 H112" stroke="#99F6E4" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M74 58 H112" stroke="#99F6E4" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M74 72 H104" stroke="#C7D2FE" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M74 86 H100" stroke="#C7D2FE" strokeWidth="3.5" strokeLinecap="round" />

      {/* Pencil */}
      <g transform="translate(110, 48) rotate(28)">
        <rect x="0" y="0" width="13" height="44" rx="3" fill="#4F46E5" />
        <rect x="0" y="0" width="13" height="9" rx="2.5" fill="#F472B6" />
        <path d="M0 44 L6.5 55 L13 44 Z" fill="#FDE68A" />
        <path d="M4.5 51.5 L6.5 55 L8.5 51.5 Z" fill="#1E293B" />
      </g>
    </svg>
  );
}

export function LandingHome({
  selectedLevel,
  onSelectLevel,
  progressMap,
  attemptHistory,
  savedDictations,
  savedReadAlouds,
  onStartPractice,
  onStartEscapeRooms,
  onStartDictation,
  onOpenGuide,
  onOpenPrivacyBackup,
  onRequestNextStudent,
  zeroAiMode = true,
  onOpenParentGate,
  onLockAdultMode,
}: LandingHomeProps) {
  const [selectedMode, setSelectedMode] = useState<ActivityMode>('dictation');

  const getEscapedRoomsForLevel = (level: Level): number => {
    const rooms = ESCAPE_ROOMS.filter((r) => r.level === level);
    return rooms.filter((room) => getRoomProgress(progressMap, room.id).escaped).length;
  };

  const levelProgressSummary = useMemo(() => {
    const normalizeTitle = (title: string) => title.trim().replace(/\s+/g, ' ').toLowerCase();

    const completedDictationTitlesByLevel = new Map<Level, Set<string>>();
    const completedReadAloudTitlesByLevel = new Map<Level, Set<string>>();
    for (const attempt of attemptHistory) {
      const normalized = normalizeTitle(attempt.title);
      if (!normalized) continue;
      if (attempt.activity === 'dictation') {
        const set = completedDictationTitlesByLevel.get(attempt.level) ?? new Set<string>();
        set.add(normalized);
        completedDictationTitlesByLevel.set(attempt.level, set);
      } else if (attempt.activity === 'read-aloud') {
        const set = completedReadAloudTitlesByLevel.get(attempt.level) ?? new Set<string>();
        set.add(normalized);
        completedReadAloudTitlesByLevel.set(attempt.level, set);
      }
    }

    const map = {} as Record<
      Level,
      {
        escapeUnlocked: number;
        dictationCompleted: number;
        dictationTotal: number;
        readAloudCompleted: number;
        readAloudTotal: number;
      }
    >;

    const levels: Level[] = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'];
    for (const level of levels) {
      const escapeRooms = ESCAPE_ROOMS.filter((r) => r.level === level);
      const escapeUnlocked = escapeRooms.filter(
        (room) => getRoomProgress(progressMap, room.id).escaped,
      ).length;

      const builtInDictations = DICTATION_SAMPLES.filter((s) => s.level === level);
      const savedLevelDictations = savedDictations.filter((d) => d.level === level);
      const completedDictTitles = completedDictationTitlesByLevel.get(level) ?? new Set<string>();
      const builtInDictCompleted = builtInDictations.filter((s) =>
        completedDictTitles.has(normalizeTitle(s.title)),
      ).length;
      const savedDictCompleted = savedLevelDictations.filter(
        (d) => (d.attemptCount ?? 0) > 0,
      ).length;

      const builtInPassages = PASSAGES.filter((p) => p.level === level);
      const savedLevelPassages = savedReadAlouds.filter((p) => p.level === level);
      const completedRaTitles = completedReadAloudTitlesByLevel.get(level) ?? new Set<string>();
      const builtInRaCompleted = builtInPassages.filter((p) =>
        completedRaTitles.has(normalizeTitle(p.title)),
      ).length;
      const savedRaCompleted = savedLevelPassages.filter(
        (p) => (p.attemptCount ?? 0) > 0,
      ).length;

      map[level] = {
        escapeUnlocked,
        dictationCompleted: builtInDictCompleted + savedDictCompleted,
        dictationTotal: builtInDictations.length + savedLevelDictations.length,
        readAloudCompleted: builtInRaCompleted + savedRaCompleted,
        readAloudTotal: builtInPassages.length + savedLevelPassages.length,
      };
    }

    return map;
  }, [attemptHistory, progressMap, savedDictations, savedReadAlouds]);

  const selectedLevelHasRooms = ESCAPE_ROOMS.some((r) => r.level === selectedLevel);
  const selectedLevelEscaped = getEscapedRoomsForLevel(selectedLevel);
  const selectedLevelLabel = LEVEL_INFO[selectedLevel].fullName;

  const activeLaunchConfig =
    selectedMode === 'dictation'
      ? {
          modeLabel: 'Weekly Dictation Coach',
          buttonLabel: `Start ${selectedLevel} Dictation`,
          buttonClass: 'bg-teal-600 hover:bg-teal-700 focus-visible:outline-teal-600',
          barClass: 'border-teal-200 bg-teal-50/60',
          tagClass: 'text-teal-800',
          onLaunch: onStartDictation,
        }
      : selectedMode === 'practice'
        ? {
            modeLabel: 'Speaking Studio — Reading & Speaking Practice',
            buttonLabel: `Start ${selectedLevel} Speaking Studio`,
            buttonClass: 'bg-sky-600 hover:bg-sky-700 focus-visible:outline-sky-600',
            barClass: 'border-sky-200 bg-sky-50/60',
            tagClass: 'text-sky-800',
            onLaunch: onStartPractice,
          }
        : {
            modeLabel: 'Oral Exam: TSA Escape Rooms',
            buttonLabel: `Start ${selectedLevel} Escape Rooms`,
            buttonClass: 'bg-amber-600 hover:bg-amber-700 focus-visible:outline-amber-600',
            barClass: 'border-amber-200 bg-amber-50/60',
            tagClass: 'text-amber-800',
            onLaunch: onStartEscapeRooms,
          };

  const renderLevelCard = (card: LevelCardConfig) => {
    const isSelected = selectedLevel === card.level;
    const summary = levelProgressSummary[card.level];

    return (
      <button
        key={card.level}
        type="button"
        aria-pressed={isSelected}
        onClick={() => onSelectLevel(card.level)}
        className={`group w-full min-w-0 overflow-hidden text-left rounded-2xl border px-3 py-2.5 sm:px-3.5 sm:py-3 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.99] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 flex flex-col justify-between gap-1.5 ${card.ringColor} ${
          isSelected ? card.accentSelected : `${card.accentCard} shadow-sm`
        }`}
      >
        <div className="flex items-center justify-between gap-1.5 w-full min-w-0">
          <span
            className={`inline-flex h-6 min-w-7 px-1.5 items-center justify-center rounded-md text-xs font-bold shrink-0 transition-transform duration-200 group-hover:scale-105 ${card.accentIconBg}`}
          >
            {card.level}
          </span>

          {isSelected && (
            <CheckCircle2
              className={`h-4 w-4 shrink-0 ${card.accentLabel}`}
              aria-hidden="true"
            />
          )}
        </div>

        <span className="font-display text-sm font-bold text-slate-900 leading-tight truncate w-full">
          {card.title}
        </span>

        {selectedMode === 'escape-rooms' ? (
          <span className="inline-flex max-w-full items-center gap-1 text-[11px] font-semibold text-amber-700 tabular-nums pt-0.5">
            <LockOpen className="h-3 w-3 text-amber-600 shrink-0" aria-hidden="true" />
            <span className="truncate">Unlocked {summary.escapeUnlocked}/3</span>
          </span>
        ) : selectedMode === 'dictation' ? (
          <span className="inline-flex max-w-full items-center gap-1 text-[11px] font-semibold text-teal-700 tabular-nums pt-0.5">
            <span className="truncate">
              Completed {summary.dictationCompleted}/{summary.dictationTotal}
            </span>
          </span>
        ) : (
          <span className="inline-flex max-w-full items-center gap-1 text-[11px] font-semibold text-sky-700 tabular-nums pt-0.5">
            <span className="truncate">
              Completed {summary.readAloudCompleted}/{summary.readAloudTotal}
            </span>
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="space-y-6 pb-4">
      {/* Clean Hero Header */}
      <section className="relative overflow-hidden rounded-3xl border border-sky-200/80 bg-gradient-to-br from-white via-sky-50/80 to-amber-50/70 px-6 py-6 sm:px-8 sm:py-7 shadow-sm">
        <div className="relative z-10 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-2xl space-y-2.5">
            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 text-balance">
              SpeakQuest HK
            </h1>
            <p className="text-sm sm:text-base lg:text-lg font-semibold text-sky-800 max-w-xl">
              HK Primary (P1–P6) Weekly Dictation, Speaking Studio &amp; Oral Exam
            </p>
            <div className="pt-0.5">
              <button
                type="button"
                onClick={onOpenGuide}
                className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-sky-700 hover:text-sky-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Oral &amp; Dictation Tips</span>
                <span aria-hidden="true">→</span>
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onRequestNextStudent}
            title="Clear current student work for the next student"
            className="inline-flex items-center gap-1.5 self-start rounded-xl border border-amber-300/90 bg-white/95 px-3 py-1.5 text-xs font-bold text-amber-900 shadow-2xs transition-colors hover:bg-amber-50 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-600"
          >
            <UserPlus className="h-3.5 w-3.5 text-amber-700 shrink-0" aria-hidden="true" />
            <span>Next Student</span>
          </button>
        </div>

        {/* Clean HK Victoria Harbour Silhouette Artwork */}
        <div className="pointer-events-none mt-3 h-28 sm:mt-0 sm:absolute sm:right-0 sm:bottom-0 sm:h-40 sm:w-[52%] opacity-95">
          <HarbourSkylineSvg />
        </div>
      </section>

      {/* Step 1 — Choose Your Activity */}
      <section aria-labelledby="step-1-heading" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
          <h2 id="step-1-heading" className="font-display text-xl sm:text-2xl font-bold text-slate-900">
            Step 1 — Choose Your Activity
          </h2>
          <span className="text-xs sm:text-sm font-medium text-slate-500">
            Pick weekly dictation or oral exam practice
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {/* Activity 1: Weekly Dictation Coach */}
          <button
            type="button"
            aria-pressed={selectedMode === 'dictation'}
            onClick={() => setSelectedMode('dictation')}
            className={`group text-left rounded-3xl border p-5 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.99] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 flex flex-col justify-between gap-4 ${
              selectedMode === 'dictation'
                ? 'border-teal-500 bg-gradient-to-br from-teal-50/90 via-white to-indigo-50/70 ring-2 ring-teal-500/25 shadow-md'
                : 'border-teal-200/80 bg-white/95 shadow-sm hover:border-teal-300 hover:shadow-md'
            }`}
          >
            <div className="flex flex-col-reverse xl:flex-row xl:items-center xl:justify-between gap-3">
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[11px] font-bold text-teal-800">
                  ✍️ Spelling &amp; Listening
                </span>
                <h3 className="font-display text-xl font-bold text-slate-900 leading-snug">
                  Weekly Dictation Coach
                </h3>
                <p className="text-sm leading-relaxed text-slate-600">
                  For weekly dictation practice with a 3-pass reader, typing or paper photo check, and Corrections / Fix-It.
                </p>
              </div>
              <div className="self-start xl:self-center transition-transform duration-200 group-hover:scale-105">
                <DictationNotebookSvg />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-teal-200/60 pt-3">
              <span className="text-xs font-medium text-slate-500">
                Handout snap · 3 passes · Fix-It
              </span>
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-bold whitespace-nowrap shrink-0 ${
                  selectedMode === 'dictation' ? 'text-teal-700' : 'text-slate-500'
                }`}
              >
                {selectedMode === 'dictation' && (
                  <CheckCircle2 className="h-4 w-4 text-teal-600" aria-hidden="true" />
                )}
                <span>{selectedMode === 'dictation' ? 'Selected' : 'Choose'}</span>
              </span>
            </div>
          </button>

          {/* Activity 2: Speaking Studio */}
          <button
            type="button"
            aria-pressed={selectedMode === 'practice'}
            onClick={() => setSelectedMode('practice')}
            className={`group text-left rounded-3xl border p-5 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.99] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 flex flex-col justify-between gap-4 ${
              selectedMode === 'practice'
                ? 'border-sky-500 bg-gradient-to-br from-sky-50/90 via-white to-sky-100/60 ring-2 ring-sky-500/25 shadow-md'
                : 'border-sky-200/80 bg-white/95 shadow-sm hover:border-sky-300 hover:shadow-md'
            }`}
          >
            <div className="flex flex-col-reverse xl:flex-row xl:items-center xl:justify-between gap-3">
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-800">
                  🎙️ Reading &amp; Speaking Practice
                </span>
                <h3 className="font-display text-xl font-bold text-slate-900 leading-snug">
                  Speaking Studio
                </h3>
                <p className="text-sm leading-relaxed text-slate-600">
                  Read Aloud Stories, Tongue Twisters, Partner Dialogues &amp; KS2 Debate (P4–P6)
                </p>
              </div>
              <div className="self-start xl:self-center transition-transform duration-200 group-hover:scale-105">
                <MicrophoneSoundwavesSvg />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-sky-200/60 pt-3">
              <span className="text-xs font-medium text-slate-500">
                3 HK passages · Custom text
              </span>
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-bold whitespace-nowrap shrink-0 ${
                  selectedMode === 'practice' ? 'text-sky-700' : 'text-slate-500'
                }`}
              >
                {selectedMode === 'practice' && (
                  <CheckCircle2 className="h-4 w-4 text-sky-600" aria-hidden="true" />
                )}
                <span>{selectedMode === 'practice' ? 'Selected' : 'Choose'}</span>
              </span>
            </div>
          </button>

          {/* Activity 3: Oral Exam: TSA Escape Rooms */}
          <button
            type="button"
            aria-pressed={selectedMode === 'escape-rooms'}
            onClick={() => setSelectedMode('escape-rooms')}
            className={`group text-left rounded-3xl border p-5 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.99] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 flex flex-col justify-between gap-4 ${
              selectedMode === 'escape-rooms'
                ? 'border-amber-500 bg-gradient-to-br from-amber-50/90 via-white to-orange-100/55 ring-2 ring-amber-500/25 shadow-md'
                : 'border-amber-200/80 bg-white/95 shadow-sm hover:border-amber-300 hover:shadow-md'
            }`}
          >
            <div className="flex flex-col-reverse xl:flex-row xl:items-center xl:justify-between gap-3">
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                  🎤 Speaking Exam
                </span>
                <h3 className="font-display text-xl font-bold text-slate-900 leading-snug">
                  Oral Exam: TSA Escape Rooms
                </h3>
                <p className="text-sm leading-relaxed text-slate-600">
                  3 themed speaking adventures per level (Lock 1–4) for TSA picture talk, short presentations &amp; examiner Q&amp;A.
                </p>
              </div>
              <div className="self-start xl:self-center transition-transform duration-200 group-hover:scale-105">
                <GoldenPadlockSvg />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-amber-200/60 pt-3">
              <span className="text-xs font-medium text-slate-500 tabular-nums">
                {selectedLevelHasRooms
                  ? `${selectedLevelLabel} · ${selectedLevelEscaped}/3 Escaped`
                  : '3 themed adventures per level'}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-bold whitespace-nowrap shrink-0 ${
                  selectedMode === 'escape-rooms' ? 'text-amber-700' : 'text-slate-500'
                }`}
              >
                {selectedMode === 'escape-rooms' && (
                  <CheckCircle2 className="h-4 w-4 text-amber-600" aria-hidden="true" />
                )}
                <span>{selectedMode === 'escape-rooms' ? 'Selected' : 'Choose'}</span>
              </span>
            </div>
          </button>
        </div>
      </section>

      {/* Step 2 — Pick Your Primary Level (P1–P6) */}
      <section aria-labelledby="step-2-heading" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
          <h2 id="step-2-heading" className="font-display text-xl sm:text-2xl font-bold text-slate-900">
            Step 2 — Pick Your Primary Level (P1–P6)
          </h2>
          <span className="text-xs sm:text-sm font-semibold text-sky-700">
            Selected: {selectedLevel} • {selectedLevelLabel}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2.5 sm:gap-3 lg:grid-cols-6">
          {LEVEL_CARDS.map(renderLevelCard)}
        </div>

        {/* Clear Primary Launch Bar */}
        <div
          className={`rounded-2xl border px-5 py-3.5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between shadow-sm ${activeLaunchConfig.barClass}`}
        >
          <div className="space-y-0.5">
            <p className={`text-xs font-bold uppercase tracking-wide ${activeLaunchConfig.tagClass}`}>
              Ready to Begin · {selectedLevel} • {selectedLevelLabel}
            </p>
            <p className="font-display text-base sm:text-lg font-bold text-slate-900">
              {activeLaunchConfig.modeLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={activeLaunchConfig.onLaunch}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm sm:text-base font-bold text-white shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 ${activeLaunchConfig.buttonClass}`}
          >
            <span>{activeLaunchConfig.buttonLabel}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* Browser-Only Privacy & Portable Backup Strip */}
      <section
        aria-label="Privacy and portable browser storage"
        className="rounded-2xl border border-emerald-200/80 bg-emerald-50/55 px-5 py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex items-start gap-3">
          <ShieldCheck className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-0.5">
            <p className="text-sm font-bold text-slate-900">
              Privacy-First · Zero Server Retention
            </p>
            <p className="text-xs text-slate-600 leading-relaxed">
              Your voice recordings and progress are <strong>never saved on our server</strong>—everything stays only in this browser. Download a backup anytime to keep your progress across devices.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-center">
          {(onOpenParentGate || onLockAdultMode) && (
            <button
              type="button"
              onClick={() => (zeroAiMode ? onOpenParentGate?.() : onLockAdultMode?.())}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                zeroAiMode
                  ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                  : 'border-indigo-300 bg-indigo-50 text-indigo-900 hover:bg-indigo-100'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {zeroAiMode
                  ? 'Child Safe Mode (Zero AI) · Parent Gate'
                  : 'Adult Mode Unlocked · Return to Safe Mode'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenPrivacyBackup}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-4 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-50 whitespace-nowrap cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Save / Restore Progress</span>
          </button>
        </div>
      </section>
    </div>
  );
}
