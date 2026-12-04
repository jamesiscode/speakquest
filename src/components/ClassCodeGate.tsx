import { type FormEvent, useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, Eye, EyeOff, KeyRound, Loader2, ShieldCheck } from 'lucide-react';
import type { VoiceOption } from '../types/readAloud';
import { setAccessCode } from '../utils/accessCode';

interface ClassCodeGateProps {
  initialNotice?: string | null;
  checkingSavedCode?: boolean;
  serverStatus: 'warming' | 'ready' | 'error';
  serverStatusNote: string | null;
  onUnlocked: (loadedVoices?: VoiceOption[]) => void;
}

export function ClassCodeGate({
  initialNotice,
  checkingSavedCode = false,
  serverStatus,
  serverStatusNote,
  onUnlocked,
}: ClassCodeGateProps) {
  const [codeInput, setCodeInput] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const submitControllerRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      submitControllerRef.current?.abort();
      submitControllerRef.current = null;
    };
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const candidate = codeInput.trim();
    if (!candidate) {
      setErrorMsg('Please type your class access code first.');
      return;
    }

    submitControllerRef.current?.abort();
    const controller = new AbortController();
    submitControllerRef.current = controller;

    setErrorMsg(null);
    setSubmitting(true);

    try {
      const res = await fetch('/api/voices', {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal,
        headers: {
          'x-access-code': candidate,
        },
      });

      if (!mountedRef.current || controller.signal.aborted) return;
      const contentType = res.headers.get('content-type') ?? '';

      if (res.status === 401) {
        setErrorMsg('That class code does not match. Please check with your teacher and try again.');
        return;
      }

      if (res.status === 503) {
        let msg = 'Class access code is not configured on the server yet.';
        if (contentType.includes('application/json')) {
          try {
            const errBody = (await res.json()) as { error?: string };
            if (errBody.error) msg = errBody.error;
          } catch {
            // keep default message
          }
        }
        setErrorMsg(msg);
        return;
      }

      if (!res.ok || !contentType.includes('application/json')) {
        setErrorMsg(
          serverStatus === 'error' || res.status >= 500
            ? serverStatusNote || 'The speaking studio encountered a server error. Please check configuration and try again.'
            : 'The speaking studio is warming up right now. Please try again in a few seconds.',
        );
        return;
      }

      const data = (await res.json()) as { ok?: boolean; voices?: VoiceOption[] };
      if (!mountedRef.current || controller.signal.aborted) return;
      setAccessCode(candidate, rememberDevice);
      onUnlocked(Array.isArray(data.voices) && data.voices.length > 0 ? data.voices : undefined);
    } catch (err) {
      if (!mountedRef.current || (err instanceof DOMException && err.name === 'AbortError')) return;
      setErrorMsg('Could not reach the speaking studio right now. Please wait a moment and try again.');
    } finally {
      if (submitControllerRef.current === controller) {
        submitControllerRef.current = null;
      }
      if (mountedRef.current) {
        setSubmitting(false);
      }
    }
  };

  if (checkingSavedCode) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-4 py-10">
        <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-8 shadow-sm text-center space-y-3">
          <Loader2 className="mx-auto h-7 w-7 animate-spin text-sky-600" aria-hidden="true" />
          <h1 className="font-display text-xl font-bold text-slate-900">SpeakQuest HK</h1>
          <p className="text-sm text-slate-600">Checking your saved class access...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-sky-200 bg-sky-50 text-sky-700 shadow-xs">
            <KeyRound className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance">
            SpeakQuest HK
          </h1>
          <p className="text-sm font-medium text-slate-600">
            Hong Kong Primary (P1–P6) English Speaking Studio
          </p>
        </div>

        {/* Access Gate Card */}
        <section
          aria-labelledby="class-code-heading"
          className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-5"
        >
          <div className="space-y-1">
            <h2
              id="class-code-heading"
              className="font-display text-xl sm:text-2xl font-bold text-slate-900"
            >
              Enter Class Code
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Ask your teacher for your class access code to open Practice Studio and Escape Rooms.
            </p>
          </div>

          {initialNotice && !errorMsg && (
            <div
              role="status"
              className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex items-start gap-2.5 text-sm text-amber-900"
            >
              <AlertCircle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{initialNotice}</span>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 flex items-start gap-2.5 text-sm text-rose-900"
            >
              <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="class-access-code-input"
                className="block text-xs font-bold text-slate-700"
              >
                Class Access Code
              </label>
              <div className="relative">
                <input
                  id="class-access-code-input"
                  type={showCode ? 'text' : 'password'}
                  value={codeInput}
                  onChange={(e) => {
                    setCodeInput(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="Enter your class code"
                  autoComplete="off"
                  autoFocus
                  disabled={submitting}
                  className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white pl-4 pr-11 py-2.5 text-base font-semibold tracking-wider text-slate-900 placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400 focus:border-sky-500 focus:outline-2 focus:outline-sky-500/30 disabled:bg-slate-50"
                />
                <button
                  type="button"
                  onClick={() => setShowCode((prev) => !prev)}
                  aria-label={showCode ? 'Hide class code' : 'Show class code'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                >
                  {showCode ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberDevice}
                onChange={(e) => setRememberDevice(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500 cursor-pointer"
              />
              <span className="text-xs sm:text-sm text-slate-600 leading-snug">
                Remember this device so I do not need to enter the class code next time
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-5 py-3 text-sm font-bold text-white shadow-xs transition-colors hover:bg-sky-700 disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Checking Class Code...</span>
                </>
              ) : (
                <>
                  <span>Open Speaking Studio</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </button>
          </form>

          <div className="border-t border-slate-100 pt-4 flex items-start gap-2.5 text-xs text-slate-500">
            <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="leading-relaxed">
              Private class access · Voice recordings stay strictly in your browser and are never saved on our server.
            </p>
          </div>
        </section>

        {serverStatus !== 'ready' && (
          <p
            title={serverStatusNote ?? 'Speaking studio status'}
            className="text-center text-xs text-slate-500"
          >
            {serverStatus === 'warming'
              ? '🟡 Warming up your speaking studio...'
              : '🔴 Speaking studio is unavailable right now.'}
          </p>
        )}
      </div>
    </div>
  );
}
