import { useEffect } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';

interface ResetDataModalProps {
  open: boolean;
  onClose: () => void;
  onConfirmReset: () => void;
}

export function ResetDataModal({
  open,
  onClose,
  onConfirmReset,
}: ResetDataModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reset-data-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 shrink-0">
              <AlertTriangle className="h-5 w-5 text-rose-600" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="reset-data-modal-title"
                className="font-display text-lg font-bold text-slate-900"
              >
                Reset All Stored Data?
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Start fresh in this browser
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close reset confirmation dialog"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="text-sm leading-relaxed text-slate-600">
          This will erase all Escape Room progress, earned stars &amp; badges, saved dictation lists, custom reading passages, practice history, and level or voice settings from this browser.
        </p>

        <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900 leading-relaxed">
          If you want to keep a copy first, click <strong>Cancel</strong> and use <strong>Save / Restore Progress</strong> to download a backup file.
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
            onClick={() => {
              onConfirmReset();
              onClose();
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 cursor-pointer focus-visible:outline-2 focus-visible:outline-rose-600"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>Yes, Erase All Data</span>
          </button>
        </div>
      </div>
    </div>
  );
}
