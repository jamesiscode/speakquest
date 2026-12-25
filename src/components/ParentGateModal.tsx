import React, { useEffect, useState } from 'react';
import { AlertCircle, Eye, EyeOff, KeyRound, Loader2, ShieldCheck, X } from 'lucide-react';
import type { VoiceOption } from '../types/readAloud';
import {
  clearLocalParentPin,
  generateAdultConfirmationChallenge,
  hasLocalParentPin,
  setLocalParentPin,
  verifyLocalParentPin,
  type AdultConfirmationChallenge,
} from '../utils/parentHomePin';

interface ParentGateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdultUnlocked: (payload: { token: string; expiresAt: number; voices?: VoiceOption[] }) => void;
  initialNotice?: string | null;
}

export const ParentGateModal: React.FC<ParentGateModalProps> = ({
  isOpen,
  onClose,
  onAdultUnlocked,
  initialNotice,
}) => {
  const [pin, setPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [challenge, setChallenge] = useState<AdultConfirmationChallenge>(() =>
    generateAdultConfirmationChallenge(),
  );
  const [challengeAnswer, setChallengeAnswer] = useState('');
  const [accessCode, setAccessCode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pinExists, setPinExists] = useState<boolean>(() => hasLocalParentPin());
  const [mode, setMode] = useState<'pin' | 'confirm'>(() =>
    hasLocalParentPin() ? 'pin' : 'confirm',
  );

  useEffect(() => {
    if (!isOpen) return;
    const exists = hasLocalParentPin();
    setPinExists(exists);
    setMode(exists ? 'pin' : 'confirm');
    setChallenge(generateAdultConfirmationChallenge());
    setPin('');
    setNewPin('');
    setChallengeAnswer('');
    setAccessCode('');
    setShowCode(false);
    setSubmitting(false);
    setErrorMsg(null);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (mode === 'confirm') {
      if (challengeAnswer.trim() !== String(challenge.expected)) {
        setErrorMsg('Incorrect adult confirmation answer. Please try again.');
        setChallenge(generateAdultConfirmationChallenge());
        setChallengeAnswer('');
        return;
      }
      if (newPin.trim()) {
        const saved = setLocalParentPin(newPin.trim());
        if (!saved.ok) {
          setErrorMsg(saved.error || 'Choose a 4–6 digit Parent Home PIN.');
          return;
        }
        setPinExists(true);
      } else if (pinExists) {
        clearLocalParentPin();
        setPinExists(false);
      }
    } else {
      if (!verifyLocalParentPin(pin)) {
        setErrorMsg('Incorrect local Parent Home PIN.');
        setPin('');
        return;
      }
    }

    const candidateCode = accessCode.trim();
    if (!candidateCode) {
      setErrorMsg('Please enter the Adult / Class Access Code to unlock parent prep tools.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/adult-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accessCode: candidateCode,
          adultConfirmed: true,
        }),
      });

      const contentType = res.headers.get('content-type') ?? '';
      const data = contentType.includes('application/json')
        ? ((await res.json()) as {
            ok?: boolean;
            token?: string;
            expiresAt?: number;
            voices?: VoiceOption[];
            error?: string;
          })
        : null;

      if (res.status === 401) {
        setErrorMsg(data?.error || 'That access code does not match. Please try again.');
        return;
      }
      if (res.status === 503) {
        setErrorMsg(
          data?.error ||
            'CLASS_ACCESS_CODE is not configured on the server yet. Child Safe Mode remains active.',
        );
        return;
      }
      if (!res.ok || !data?.ok || !data.token) {
        setErrorMsg(data?.error || 'Could not verify adult session right now. Please try again.');
        return;
      }

      onAdultUnlocked({
        token: data.token,
        expiresAt: typeof data.expiresAt === 'number' ? data.expiresAt : Date.now() + 12 * 60 * 60 * 1000,
        voices: Array.isArray(data.voices) && data.voices.length > 0 ? data.voices : undefined,
      });
      onClose();
    } catch {
      setErrorMsg('Could not reach the server to verify adult access. Child Safe Mode remains active.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="parent-gate-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-3xl max-w-md w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl border-2 border-amber-300 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-100 text-amber-800 rounded-2xl shrink-0">
              <ShieldCheck className="w-7 h-7" aria-hidden="true" />
            </div>
            <div>
              <h3 id="parent-gate-title" className="font-display text-xl font-bold text-slate-900">
                Parent / Adult Gate
              </h3>
              <p className="text-xs text-slate-500 font-medium">
                Unlocks worksheet scanning &amp; live prep tools for this session only.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Parent Gate"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-950 leading-relaxed">
          Children learn safely in <strong>Zero-AI Safe Mode</strong> by default with 511 offline audio clips. Unlock Adult Mode only when a parent or teacher is preparing worksheets or reviewing practice.
        </div>

        {initialNotice && !errorMsg && (
          <div
            role="status"
            className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 flex items-start gap-2 text-xs text-amber-900"
          >
            <AlertCircle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{initialNotice}</span>
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
          {mode === 'confirm' ? (
            <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5">
              <div className="text-center">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block mb-0.5">
                  Step 1 · Adult Confirmation
                </span>
                <span className="text-2xl font-extrabold text-sky-700 tracking-widest font-mono">
                  {challenge.prompt}
                </span>
              </div>
              <input
                type="number"
                inputMode="numeric"
                placeholder="Enter answer"
                value={challengeAnswer}
                onChange={(e) => {
                  setErrorMsg(null);
                  setChallengeAnswer(e.target.value);
                }}
                autoFocus
                className="w-full px-4 py-2 text-center text-lg font-bold tracking-widest border border-slate-300 bg-white rounded-xl focus:border-sky-500 focus:outline-none"
              />
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Optional: Save a local Parent Home PIN (4–6 digits)
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="Optional local PIN"
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value)}
                  className="w-full px-4 py-1.5 text-center text-sm font-bold tracking-widest border border-slate-300 bg-white rounded-xl focus:border-sky-500 focus:outline-none"
                />
              </div>
              {pinExists && (
                <button
                  type="button"
                  onClick={() => setMode('pin')}
                  className="w-full text-center text-xs text-sky-700 font-bold hover:underline cursor-pointer"
                >
                  Or use your saved Parent Home PIN
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5">
              <div className="text-center">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                  Step 1 · Enter Local Parent Home PIN
                </span>
                <span className="text-[11px] text-slate-400">Stored locally on this device only</span>
              </div>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                placeholder="••••"
                value={pin}
                onChange={(e) => {
                  setErrorMsg(null);
                  setPin(e.target.value);
                }}
                autoFocus
                className="w-full px-4 py-2 text-center text-xl font-bold tracking-widest border border-slate-300 bg-white rounded-xl focus:border-sky-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  setMode('confirm');
                  setChallenge(generateAdultConfirmationChallenge());
                  setErrorMsg(null);
                }}
                className="w-full text-center text-xs text-sky-700 font-bold hover:underline cursor-pointer"
              >
                Forgot / reset via Adult Confirmation
              </button>
            </div>
          )}

          <div className="space-y-1.5 rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5">
            <label
              htmlFor="adult-access-code-input"
              className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600"
            >
              <KeyRound className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
              <span>Step 2 · Adult / Class Access Code</span>
            </label>
            <div className="relative">
              <input
                id="adult-access-code-input"
                type={showCode ? 'text' : 'password'}
                value={accessCode}
                onChange={(e) => {
                  setAccessCode(e.target.value);
                  setErrorMsg(null);
                }}
                placeholder="Enter CLASS_ACCESS_CODE"
                autoComplete="off"
                disabled={submitting}
                className="w-full rounded-xl border border-slate-300 bg-white pl-3.5 pr-10 py-2 text-sm font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:border-sky-500 focus:outline-none disabled:bg-slate-100"
              />
              <button
                type="button"
                onClick={() => setShowCode((prev) => !prev)}
                aria-label={showCode ? 'Hide access code' : 'Show access code'}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                {showCode ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
              </button>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 flex items-start gap-2 text-xs text-rose-900 font-semibold"
            >
              <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold text-sm cursor-pointer"
            >
              Stay in Safe Mode
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold text-sm shadow-sm inline-flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Verifying...</span>
                </>
              ) : (
                <span>Unlock Adult Mode</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
