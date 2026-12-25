import { useEffect, useState } from 'react';
import { X } from 'lucide-react';

interface PracticeGuideModalProps {
  open: boolean;
  onClose: () => void;
}

type GuideTab = 'dictation' | 'oral';

export function PracticeGuideModal({ open, onClose }: PracticeGuideModalProps) {
  const [activeTab, setActiveTab] = useState<GuideTab>('dictation');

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
      <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 md:p-7 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 id="guide-modal-title" className="font-display text-xl font-bold text-slate-900">
              Study &amp; Exam Tips
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Practical habits for HK Primary (P1–P6) Weekly Dictation &amp; Oral Exams
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close study and exam tips"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Section Tabs */}
        <div
          className="mt-4 inline-flex w-full rounded-xl bg-slate-100 p-1 gap-1"
          role="tablist"
          aria-label="Choose study tips category"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'dictation'}
            onClick={() => setActiveTab('dictation')}
            className={`flex-1 rounded-lg px-3 py-2 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'dictation'
                ? 'bg-white text-teal-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            ✍️ Weekly Dictation Tips
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'oral'}
            onClick={() => setActiveTab('oral')}
            className={`flex-1 rounded-lg px-3 py-2 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'oral'
                ? 'bg-white text-sky-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            🎤 Oral Exam Tips (Read Aloud &amp; TSA)
          </button>
        </div>

        {activeTab === 'dictation' ? (
          <div className="mt-5 space-y-3.5 text-sm text-slate-700">
            <div className="rounded-xl border border-teal-200/80 bg-teal-50/45 p-4">
              <h3 className="font-display font-semibold text-slate-900">
                01. Listen First in Pass 1 (Hands Off the Pen)
              </h3>
              <p className="mt-1 leading-relaxed text-slate-600">
                Play Pass 1 all the way through without writing yet. Understanding the whole story first helps you predict tricky words and verb tenses when Pass 2 slows down.
              </p>
            </div>

            <div className="rounded-xl border border-teal-200/80 bg-teal-50/45 p-4">
              <h3 className="font-display font-semibold text-slate-900">
                02. Catch -ed / -s Endings &amp; Spoken Punctuation
              </h3>
              <p className="mt-1 leading-relaxed text-slate-600">
                Listen closely for quiet endings like <strong>-ed, -s, -es,</strong> and <strong>-t</strong>, plus spoken marks like <em>“comma”</em>, <em>“full stop”</em>, or <em>“question mark”</em>. Remember to start new sentences with a capital letter!
              </p>
            </div>

            <div className="rounded-xl border border-teal-200/80 bg-teal-50/45 p-4">
              <h3 className="font-display font-semibold text-slate-900">
                03. Paper Photos (Parent / Adult Gate Only)
              </h3>
              <p className="mt-1 leading-relaxed text-slate-600">
                Child Safe Mode keeps all work on-device with no photo uploads. When a parent or adult unlocks <strong>Parent / Adult Mode</strong>, snap pages in bright light, lay them flat, and crop out names or faces before uploading.
              </p>
            </div>

            <div className="rounded-xl border border-teal-200/80 bg-teal-50/45 p-4">
              <h3 className="font-display font-semibold text-slate-900">
                04. Complete Your Corrections / Fix-It Loop
              </h3>
              <p className="mt-1 leading-relaxed text-slate-600">
                Tap <strong>Hear Word</strong> on every missed word, fix it in your Paper Exercise Book or on screen, and finish with the Bonus Read Aloud check so your ears and eyes lock in the correct spelling.
              </p>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-3.5 text-sm text-slate-700">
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
                04. Local Playback, Pacing &amp; Guided TSA Self-Checks
              </h3>
              <p className="mt-1 leading-relaxed text-slate-600">
                In Safe Classroom Mode, your voice stays 100% inside this device to check volume, speaking time, pauses, and guided TSA self-check ticks (not phoneme-level accent lab grading). In Escape Rooms and Debates, use the pre-authored sentence frames and full-sentence reasons (<em>“because...”</em>).
              </p>
            </div>
          </div>
        )}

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
