import { useEffect, useState } from 'react';
import { ShieldCheck, UserPlus, X } from 'lucide-react';

interface NextStudentModalProps {
  open: boolean;
  savedDictationsCount: number;
  savedReadAloudsCount: number;
  onClose: () => void;
  onConfirmNextStudent: (keepCustomLists: boolean) => void;
}

export function NextStudentModal({
  open,
  savedDictationsCount,
  savedReadAloudsCount,
  onClose,
  onConfirmNextStudent,
}: NextStudentModalProps) {
  const [keepCustomLists, setKeepCustomLists] = useState<boolean>(true);

  useEffect(() => {
    if (!open) return;
    setKeepCustomLists(true);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const totalSavedLists = savedDictationsCount + savedReadAloudsCount;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="next-student-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 shrink-0">
              <UserPlus className="h-5 w-5 text-amber-700" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="next-student-modal-title"
                className="font-display text-lg font-bold text-slate-900"
              >
                Ready for the Next Student?
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Safe turn reset for shared classroom tablets &amp; Chromebooks
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Next Student dialog"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="text-sm leading-relaxed text-slate-600">
          This stops any audio playing, returns to the Home screen, and wipes the current student&apos;s typed work, recordings, photos, feedback, stars, streak, badges, practice history, Escape Room unlocks, and completed counts.
        </p>

        <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/75 p-3.5 cursor-pointer hover:bg-slate-100/70 transition-colors">
          <input
            type="checkbox"
            checked={keepCustomLists}
            onChange={(event) => setKeepCustomLists(event.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500 cursor-pointer shrink-0"
          />
          <span className="space-y-1 text-xs leading-relaxed">
            <span className="block font-bold text-slate-900">
              Keep teacher&apos;s saved custom dictation &amp; reading lists
            </span>
            <span className="block text-slate-600">
              {totalSavedLists > 0
                ? `${savedDictationsCount} dictation ${savedDictationsCount === 1 ? 'list' : 'lists'} and ${savedReadAloudsCount} reading ${savedReadAloudsCount === 1 ? 'passage' : 'passages'} will stay saved with previous scores cleared. Uncheck to remove them too.`
                : 'Any saved custom dictation lists or reading passages stay ready for the next student with previous scores cleared.'}
            </span>
          </span>
        </label>

        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900 leading-relaxed">
          <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            This device stays unlocked with the current Class Access Code so the next student can start right away.
          </span>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-600"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirmNextStudent(keepCustomLists)}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 cursor-pointer focus-visible:outline-2 focus-visible:outline-rose-600"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            <span>Clear Student Work &amp; Start Fresh</span>
          </button>
        </div>
      </div>
    </div>
  );
}
