import { useEffect } from 'react';
import { X } from 'lucide-react';

interface PracticeGuideModalProps {
  open: boolean;
  onClose: () => void;
}

export function PracticeGuideModal({ open, onClose }: PracticeGuideModalProps) {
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 md:p-7 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 id="guide-modal-title" className="font-display text-xl font-bold text-slate-900">
              HK Primary Read Aloud Tips
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Four simple habits that help P1–P6 students shine in oral exams
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reading tips"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-4 text-sm text-slate-700">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h3 className="font-display font-semibold text-slate-900">
              01. Sound Out Every Word Ending
            </h3>
            <p className="mt-1 leading-relaxed text-slate-600">
              Do not drop the final <strong>-t, -d, -s, -k,</strong> or <strong>-ed</strong>. In words like{' '}
              <em>tarts, climbed, cups,</em> and <em>boat</em>, touch your tongue or lips lightly to finish the word cleanly.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h3 className="font-display font-semibold text-slate-900">
              02. Pause at Every Comma and Full Stop
            </h3>
            <p className="mt-1 leading-relaxed text-slate-600">
              Think of a comma (<strong>,</strong>) as a short 1-second blink, and a full stop (<strong>.</strong>) as a calm 2-second breath.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h3 className="font-display font-semibold text-slate-900">
              03. Lift Your Voice on Questions and Exclamations
            </h3>
            <p className="mt-1 leading-relaxed text-slate-600">
              Show curiosity at a question mark (<strong>?</strong>) and happy energy at an exclamation mark (<strong>!</strong>).
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h3 className="font-display font-semibold text-slate-900">
              04. Use Your Silent Prep Time Wisely
            </h3>
            <p className="mt-1 leading-relaxed text-slate-600">
              Scan the passage quietly first to spot tricky words and ending marks, then read all the way to the last sentence.
            </p>
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-sky-600 px-5 py-2 text-sm font-semibold text-white hover:bg-sky-700 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-600"
          >
            Got It
          </button>
        </div>
      </div>
    </div>
  );
}
