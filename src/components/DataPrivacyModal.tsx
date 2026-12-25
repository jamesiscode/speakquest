import { type ChangeEvent, useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  HardDrive,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ESCAPE_ROOMS } from '../data/escapeRooms';
import type { EscapeRoomProgressMap } from '../types/escapeRoom';
import type { Level } from '../types/readAloud';
import {
  buildPortableBackup,
  downloadPortableBackup,
  getRoomProgress,
  parsePortableBackupFile,
} from '../utils/escapeProgress';
import type {
  PracticeAttempt,
  SavedDictation,
  SavedReadAloud,
  StudentGamificationState,
} from '../utils/studentProgress';

interface DataPrivacyModalProps {
  open: boolean;
  onClose: () => void;
  selectedLevel: Level;
  selectedVoiceId: string;
  escapeProgress: EscapeRoomProgressMap;
  savedDictations: SavedDictation[];
  savedReadAlouds: SavedReadAloud[];
  attemptHistory: PracticeAttempt[];
  gamification: StudentGamificationState;
  onImportBackup: (data: {
    selectedLevel: Level;
    selectedVoiceId: string | null;
    escapeProgress: EscapeRoomProgressMap;
    savedDictations?: SavedDictation[];
    savedReadAlouds?: SavedReadAloud[];
    attemptHistory?: PracticeAttempt[];
    gamification?: StudentGamificationState;
  }) => void;
  onClearAllData: () => void;
}

export function DataPrivacyModal({
  open,
  onClose,
  selectedLevel,
  selectedVoiceId,
  escapeProgress,
  savedDictations,
  savedReadAlouds,
  attemptHistory,
  gamification,
  onImportBackup,
  onClearAllData,
}: DataPrivacyModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [confirmClear, setConfirmClear] = useState<boolean>(false);

  const handleClose = useCallback(() => {
    setStatusMessage(null);
    setConfirmClear(false);
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!open) {
      setStatusMessage(null);
      setConfirmClear(false);
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, handleClose]);

  if (!open) return null;

  const escapedTotal = ESCAPE_ROOMS.filter(
    (room) => getRoomProgress(escapeProgress, room.id).escaped,
  ).length;
  const startedTotal = ESCAPE_ROOMS.filter((room) => {
    const p = getRoomProgress(escapeProgress, room.id);
    return p.lock1BestScore !== null || p.lock2Unlocked || p.escaped;
  }).length;

  const handleDownload = () => {
    try {
      const backup = buildPortableBackup({
        selectedLevel,
        selectedVoiceId,
        escapeProgress,
        savedDictations,
        savedReadAlouds,
        attemptHistory,
        gamification,
      });
      const filename = downloadPortableBackup(backup);
      setStatusMessage({
        type: 'success',
        text: `Downloaded "${filename}". Keep this file to restore your settings, saved lists & custom passages, stars & badges, practice history, and Escape Room progress on any browser.`,
      });
    } catch {
      setStatusMessage({
        type: 'error',
        text: 'Could not create the backup file in this browser.',
      });
    }
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const restored = parsePortableBackupFile(text);
      onImportBackup({
        selectedLevel: restored.selectedLevel,
        selectedVoiceId: restored.selectedVoiceId,
        escapeProgress: restored.escapeProgress,
        savedDictations: restored.savedDictations,
        savedReadAlouds: restored.savedReadAlouds,
        attemptHistory: restored.attemptHistory,
        gamification: restored.gamification,
      });
      const restoredEscaped = ESCAPE_ROOMS.filter(
        (room) => getRoomProgress(restored.escapeProgress, room.id).escaped,
      ).length;
      const listsPart =
        restored.savedDictations !== undefined
          ? `, ${restored.savedDictations.length} saved dictation list${restored.savedDictations.length === 1 ? '' : 's'}`
          : '';
      const passagesPart =
        restored.savedReadAlouds !== undefined
          ? `, ${restored.savedReadAlouds.length} custom passage${restored.savedReadAlouds.length === 1 ? '' : 's'}`
          : '';
      const historyPart =
        restored.attemptHistory !== undefined
          ? `, and ${restored.attemptHistory.length} practice record${restored.attemptHistory.length === 1 ? '' : 's'}`
          : '';
      setConfirmClear(false);
      setStatusMessage({
        type: 'success',
        text: `Restored settings (${restored.selectedLevel}), ${restoredEscaped}/${ESCAPE_ROOMS.length} escaped rooms${listsPart}${passagesPart}${historyPart} from your backup file.`,
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to read the backup file.',
      });
    }
  };

  const handleConfirmClear = () => {
    onClearAllData();
    setConfirmClear(false);
    setStatusMessage({
      type: 'success',
      text: 'All SpeakQuest HK settings and progress have been cleared from this browser.',
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          handleClose();
        }
      }}
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 md:p-7 shadow-xl space-y-5">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 shrink-0">
              <ShieldCheck className="h-5 w-5 text-emerald-700" aria-hidden="true" />
            </div>
            <div>
              <h2 id="privacy-modal-title" className="font-display text-xl font-bold text-slate-900">
                Your Privacy &amp; Portable Progress
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Zero server retention · Everything stays in your browser
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close privacy and backup dialog"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Industry-Standard Zero-Retention & Zero-AI Student Safety Disclosure */}
        <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-4 sm:p-5 space-y-3 text-sm text-slate-700">
          <h3 className="font-display text-sm font-bold text-emerald-950">
            What SpeakQuest Does vs. What Will NOT Occur (Child Safe Mode)
          </h3>
          <ul className="space-y-2 text-xs sm:text-sm leading-relaxed text-slate-700">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                <strong>On-device voice only — no off-device voice uploads:</strong> In Child Safe Mode, your voice recordings stay strictly inside your browser memory for Model-vs-Me playback and volume/pacing meters. Audio is <strong>never uploaded, stored, or AI-graded</strong>.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                <strong>No phoneme-level accent lab grading:</strong> SpeakQuest checks word spelling/dictation, microphone volume, speaking duration, pause counts, and guided TSA self-checks locally. It does <strong>not</strong> perform phoneme-level accent lab grading.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                <strong>No open AI chat with children:</strong> Prompts, sentence frames, and examiner/opponent replies are pre-authored deterministic branching guides—children never chat with live generative AI.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                <strong>No child photo or handwriting uploads:</strong> Children cannot scan or upload worksheet or handwriting photos. Worksheet OCR is restricted strictly to verified Parent / Adult Gate sessions.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <HardDrive className="h-4 w-4 text-sky-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                <strong>Stored only on this device&apos;s browser:</strong> Your chosen level, voice preference, and Escape Room badges live only inside your browser&apos;s local storage (no student accounts or tracking cookies).
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Download className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                <strong>Take your progress anywhere:</strong> Download a portable <code>.json</code> backup file anytime to restore your progress on another browser or device.
              </span>
            </li>
          </ul>
        </div>

        {/* Current Browser Snapshot */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="space-y-0.5">
            <p className="font-semibold text-slate-900">Saved in This Browser Right Now</p>
            <p className="text-slate-600 tabular-nums">
              Level: <strong>{selectedLevel}</strong> · Voice: <strong>{selectedVoiceId}</strong> ·{' '}
              <strong>{gamification.stars}</strong> Stars ·{' '}
              <strong>{gamification.badges.length}</strong> Badges ·{' '}
              <strong>{escapedTotal}/{ESCAPE_ROOMS.length}</strong> Rooms Escaped ({startedTotal} started) ·{' '}
              <strong>{savedDictations.length}</strong> Saved Lists ·{' '}
              <strong>{savedReadAlouds.length}</strong> Custom Passages ·{' '}
              <strong>{attemptHistory.length}</strong> Practice Records
            </p>
          </div>
        </div>

        {/* Feedback Banner */}
        {statusMessage && (
          <div
            role="status"
            className={`rounded-xl border p-3.5 flex items-start gap-2.5 text-xs sm:text-sm ${
              statusMessage.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-rose-200 bg-rose-50 text-rose-900'
            }`}
          >
            {statusMessage.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <span>{statusMessage.text}</span>
          </div>
        )}

        {/* Export / Import Actions */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={handleDownload}
            className="flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-sky-700 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-600"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Download Settings &amp; Progress (.json)</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-600"
          >
            <Upload className="h-4 w-4 text-sky-600 shrink-0" aria-hidden="true" />
            <span>Restore from Backup File</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />
        </div>

        {/* Erase Browser Data Row */}
        <div className="border-t border-slate-100 pt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 hover:text-rose-900 hover:underline cursor-pointer self-start"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Erase All Data in This Browser
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-rose-800">
                Clear all saved badges and settings from this browser?
              </span>
              <button
                type="button"
                onClick={handleConfirmClear}
                className="rounded-lg bg-rose-600 px-3 py-1.5 font-semibold text-white hover:bg-rose-700 cursor-pointer"
              >
                Yes, Erase Local Data
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer self-end sm:self-auto"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
