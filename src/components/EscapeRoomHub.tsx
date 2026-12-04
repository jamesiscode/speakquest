import {
  Backpack,
  BookOpen,
  CheckCircle2,
  Coffee,
  Compass,
  Cpu,
  Download,
  GraduationCap,
  Heart,
  HeartHandshake,
  KeyRound,
  Leaf,
  Lock,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Sun,
  TrainFront,
  Trash2,
  Trees,
  Umbrella,
  Unlock,
  Utensils,
} from 'lucide-react';
import { ESCAPE_ROOMS, countEscapeWords } from '../data/escapeRooms';
import type { EscapeRoom, EscapeRoomProgressMap } from '../types/escapeRoom';
import type { Level } from '../types/readAloud';
import { getRoomProgress } from '../utils/escapeProgress';

interface EscapeRoomHubProps {
  selectedLevel: Level;
  progressMap: EscapeRoomProgressMap;
  onEnterRoom: (room: EscapeRoom) => void;
  onOpenPrivacyBackup: () => void;
  onRequestResetData: () => void;
  onStartPractice?: () => void;
  onSelectLevel?: (level: Level) => void;
}

const ACCENT_SURFACE: Record<
  EscapeRoom['accentTone'],
  {
    headerBg: string;
    iconBg: string;
    iconText: string;
    buttonBg: string;
  }
> = {
  sky: {
    headerBg: 'bg-gradient-to-br from-sky-50 via-white to-sky-100/70',
    iconBg: 'bg-sky-100 border-sky-200',
    iconText: 'text-sky-700',
    buttonBg: 'bg-sky-600 hover:bg-sky-700 focus-visible:outline-sky-600',
  },
  amber: {
    headerBg: 'bg-gradient-to-br from-amber-50 via-white to-orange-100/60',
    iconBg: 'bg-amber-100 border-amber-200',
    iconText: 'text-amber-700',
    buttonBg: 'bg-sky-600 hover:bg-sky-700 focus-visible:outline-sky-600',
  },
  emerald: {
    headerBg: 'bg-gradient-to-br from-emerald-50 via-white to-teal-100/60',
    iconBg: 'bg-emerald-100 border-emerald-200',
    iconText: 'text-emerald-700',
    buttonBg: 'bg-sky-600 hover:bg-sky-700 focus-visible:outline-sky-600',
  },
};

function RoomSceneGraphic({ room }: { room: EscapeRoom }) {
  const tone = ACCENT_SURFACE[room.accentTone];
  const Icon = (() => {
    switch (room.id) {
      case 'er-p1-1':
        return Heart;
      case 'er-p1-2':
        return Utensils;
      case 'er-p1-3':
        return BookOpen;
      case 'er-p2-1':
        return Sun;
      case 'er-p2-2':
        return Utensils;
      case 'er-p2-3':
        return ShoppingBag;
      case 'er-p3-1':
        return Backpack;
      case 'er-p3-2':
        return Coffee;
      case 'er-p3-3':
        return Umbrella;
      case 'er-p4-1':
        return Sparkles;
      case 'er-p4-2':
        return Trees;
      case 'er-p4-3':
        return TrainFront;
      case 'er-p5-1':
        return Cpu;
      case 'er-p5-2':
        return Compass;
      case 'er-p5-3':
        return Leaf;
      case 'er-p6-1':
        return ShieldCheck;
      case 'er-p6-2':
        return HeartHandshake;
      case 'er-p6-3':
        return GraduationCap;
      default:
        return Leaf;
    }
  })();

  return (
    <div className={`relative h-32 w-full border-b border-slate-200/80 px-5 py-4 flex items-center justify-between overflow-hidden ${tone.headerBg}`}>
      <div className="space-y-1 max-w-[70%] z-10">
        <p className="text-xs font-semibold text-slate-500">
          Room {room.number} · {room.locationLabel}
        </p>
        <p className="font-display text-lg font-bold text-slate-900 leading-snug">
          {room.title}
        </p>
      </div>

      <div
        className={`relative z-10 flex h-14 w-14 items-center justify-center rounded-2xl border shadow-2xs shrink-0 ${tone.iconBg}`}
        aria-hidden="true"
      >
        <Icon className={`h-7 w-7 ${tone.iconText}`} />
      </div>

      {/* Subtle architectural line pattern */}
      <svg
        className="pointer-events-none absolute right-0 top-0 h-full w-40 opacity-30 text-slate-300"
        viewBox="0 0 160 120"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="132" cy="60" r="54" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 4" />
        <circle cx="132" cy="60" r="38" stroke="currentColor" strokeWidth="1" />
      </svg>
    </div>
  );
}

const LEVEL_TITLES: Record<Level, string> = {
  P1: 'Primary 1 Mysteries',
  P2: 'Primary 2 Mysteries',
  P3: 'Primary 3 Mysteries',
  P4: 'Primary 4 Mysteries',
  P5: 'Primary 5 Mysteries',
  P6: 'Primary 6 Mysteries',
};

export function EscapeRoomHub({
  selectedLevel,
  progressMap,
  onEnterRoom,
  onOpenPrivacyBackup,
  onRequestResetData,
  onStartPractice,
  onSelectLevel,
}: EscapeRoomHubProps) {
  const rooms = ESCAPE_ROOMS.filter((r) => r.level === selectedLevel);
  const escapedCount = rooms.filter((r) => getRoomProgress(progressMap, r.id).escaped).length;

  return (
    <div className="space-y-6">
      {/* Header Summary for Selected Level */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1 max-w-2xl">
            <p className="text-xs font-bold text-amber-700">
              {LEVEL_TITLES[selectedLevel]} · {rooms.length} Themed Rooms
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 text-balance">
              Hong Kong Oral Escape Rooms
            </h1>
            <p className="text-sm text-slate-600">
              {selectedLevel === 'P1'
                ? 'Solve 4 gentle speaking locks to escape each room: Short Read Aloud, Personal Q&A, Show-and-Tell Picture Talk, and 2 Friendly Follow-Ups.'
                : selectedLevel === 'P2'
                  ? 'Solve 4 speaking locks to escape each room: Read Aloud, Linked Q&A, 4-Panel Story Talk, and 2 Connected Follow-Ups.'
                  : selectedLevel === 'P6'
                    ? 'Solve 4 TSA & S1 interview locks to escape each room: Read Aloud, Passage & Opinion Q&A, 2-Min Presentation, and S1 Critical-Thinking Follow-Up.'
                    : 'Solve 4 speaking locks to escape each Hong Kong story room: Read Aloud, Teacher Q&A, 1–2 Min Presentation, and Examiner Follow-Up.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="flex flex-col items-stretch gap-2">
              <button
                type="button"
                onClick={onOpenPrivacyBackup}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
                <span>Save / Restore Progress</span>
              </button>

              <button
                type="button"
                onClick={onRequestResetData}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50 hover:border-rose-300 whitespace-nowrap cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset All Data</span>
              </button>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-right shrink-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
                {selectedLevel} Progress
              </p>
              <p className="font-display text-xl font-bold text-emerald-900 tabular-nums leading-tight">
                {escapedCount} / {rooms.length} Escaped
              </p>
            </div>
          </div>
        </div>
      </section>

      {rooms.length === 0 ? (
        <section className="rounded-2xl border border-amber-200 bg-gradient-to-br from-white via-amber-50/40 to-sky-50/40 p-7 sm:p-10 shadow-sm text-center space-y-5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-200 bg-amber-100/80 text-amber-700">
            <KeyRound className="h-7 w-7" aria-hidden="true" />
          </div>
          <div className="mx-auto max-w-lg space-y-2">
            <h2 className="font-display text-2xl font-bold text-slate-900">
              No {selectedLevel} Escape Rooms Found
            </h2>
            <p className="text-sm leading-relaxed text-slate-600">
              Explore all 18 Hong Kong Escape Rooms across P1–P6 or practice Read Aloud in <strong>Practice Studio</strong>!
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            {onStartPractice && (
              <button
                type="button"
                onClick={onStartPractice}
                className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-700 cursor-pointer whitespace-nowrap"
              >
                Practice {selectedLevel} Read Aloud
              </button>
            )}
            {onSelectLevel &&
              (['P1', 'P2', 'P3', 'P4', 'P5', 'P6'] as Level[]).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => onSelectLevel(lvl)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-4 py-2.5 text-sm font-semibold text-amber-800 transition-colors hover:bg-amber-50 cursor-pointer whitespace-nowrap"
                >
                  Play {lvl} Rooms
                </button>
              ))}
          </div>
        </section>
      ) : (
      /* 3 Escape Room Cards for Selected Level */
      <section aria-label={`${selectedLevel} Escape Rooms`} className="grid grid-cols-1 gap-6 md:grid-cols-3">
        {rooms.map((room) => {
          const progress = getRoomProgress(progressMap, room.id);
          const wordCount = countEscapeWords(room.passageText);
          const unlockedCount =
            1 +
            (progress.lock2Unlocked ? 1 : 0) +
            (progress.lock3Unlocked ? 1 : 0) +
            (progress.lock4Unlocked ? 1 : 0);

          const locks = [
            {
              num: 1,
              label: 'Read',
              unlocked: true,
              completed: progress.lock1Passed,
            },
            {
              num: 2,
              label: 'Q&A',
              unlocked: progress.lock2Unlocked,
              completed: progress.lock2Passed,
            },
            {
              num: 3,
              label: 'Talk',
              unlocked: progress.lock3Unlocked,
              completed: progress.lock3Passed,
            },
            {
              num: 4,
              label: 'Follow',
              unlocked: progress.lock4Unlocked,
              completed: progress.lock4Passed,
            },
          ];

          return (
            <article
              key={room.id}
              className={`rounded-2xl border bg-white shadow-sm overflow-hidden flex flex-col justify-between transition-shadow hover:shadow-md ${
                progress.escaped ? 'border-emerald-300 ring-1 ring-emerald-200' : 'border-slate-200'
              }`}
            >
              <div>
                <RoomSceneGraphic room={room} />

                <div className="p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sky-700">{room.level}</span>
                      <span aria-hidden="true">·</span>
                      <span>{room.theme}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{wordCount} words</span>
                    </div>
                    {progress.escaped && (
                      <span className="font-bold text-emerald-700">Escaped ✅</span>
                    )}
                  </div>

                  <p className="text-sm leading-relaxed text-slate-600">
                    {room.storyIntro}
                  </p>

                  {/* 4-Padlock Progress Indicator */}
                  <div className="border-t border-slate-100 pt-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700">Room Padlocks</span>
                      <span className="font-medium text-slate-500 tabular-nums">
                        {progress.escaped ? 'All 4 cleared' : `${unlockedCount}/4 unlocked`}
                      </span>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5">
                      {locks.map((lock) => {
                        const statusStyle = lock.completed
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : lock.unlocked
                            ? 'border-sky-200 bg-sky-50 text-sky-800'
                            : 'border-slate-200 bg-slate-50 text-slate-400';

                        return (
                          <div
                            key={lock.num}
                            title={`Lock ${lock.num}: ${lock.label} (${
                              lock.completed ? 'Completed' : lock.unlocked ? 'Unlocked' : 'Locked'
                            })`}
                            className={`rounded-lg border px-1.5 py-2 flex flex-col items-center justify-center gap-1 text-center ${statusStyle}`}
                          >
                            {lock.completed ? (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                            ) : lock.unlocked ? (
                              <Unlock className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
                            ) : (
                              <Lock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                            )}
                            <span className="text-[11px] font-semibold tabular-nums leading-none">
                              {lock.num} {lock.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              <div className="px-5 pb-5 pt-1">
                <button
                  type="button"
                  onClick={() => onEnterRoom(room)}
                  className={`w-full inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 cursor-pointer ${
                    progress.escaped
                      ? 'bg-emerald-600 hover:bg-emerald-700 focus-visible:outline-emerald-600'
                      : 'bg-sky-600 hover:bg-sky-700 focus-visible:outline-sky-600'
                  }`}
                >
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                  {progress.escaped
                    ? 'Escaped ✅ · View Certificate'
                    : progress.lock4Unlocked
                      ? 'Continue to Lock 4'
                      : progress.lock3Unlocked
                        ? 'Continue to Lock 3'
                        : progress.lock2Unlocked
                          ? 'Continue to Lock 2'
                          : 'Enter Escape Room'}
                </button>
              </div>
            </article>
          );
        })}
      </section>
      )}
    </div>
  );
}
