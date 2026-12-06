import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Pause, Play, Square, Volume2 } from 'lucide-react';
import type { VoiceOption } from '../types/readAloud';
import {
  DEFAULT_VOICE_OPTIONS,
  fetchAiTtsClip,
  getSpeechEpoch,
  registerAudioStopper,
  speakText,
  stopSpeaking,
} from '../utils/speech';

interface ModelReadingPlayerProps {
  text: string;
  buttonLabel: string;
  helperTag?: string;
  voices?: VoiceOption[];
  selectedVoiceId?: string;
  onVoiceChange?: (voiceId: string) => void;
  disabled?: boolean;
  compact?: boolean;
}

export function ModelReadingPlayer({
  text,
  buttonLabel,
  helperTag,
  voices = DEFAULT_VOICE_OPTIONS,
  selectedVoiceId = DEFAULT_VOICE_OPTIONS[0].id,
  onVoiceChange,
  disabled = false,
  compact = false,
}: ModelReadingPlayerProps) {
  const [loading, setLoading] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [voiceSource, setVoiceSource] = useState<'ai' | 'fallback' | null>(null);
  const [modelUsed, setModelUsed] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const hasActivatedRef = useRef(false);
  const prevTextRef = useRef(text);
  const prevVoiceRef = useRef(selectedVoiceId);

  const selectedVoice =
    voices.find((v) => v.id === selectedVoiceId) ?? voices[0] ?? DEFAULT_VOICE_OPTIONS[0];

  useEffect(() => {
    const unregister = registerAudioStopper(() => {
      if (audioRef.current) {
        try {
          audioRef.current.pause();
          audioRef.current.currentTime = 0;
        } catch {
          // ignore
        }
      }
      setLoading(false);
      setIsPlaying(false);
    });
    return () => {
      unregister();
      if (audioRef.current) {
        try {
          audioRef.current.pause();
          audioRef.current.currentTime = 0;
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const triggerFallbackSpeech = useCallback((targetText: string, epoch: number) => {
    if (epoch !== getSpeechEpoch()) return;
    setAudioUrl(null);
    setVoiceSource('fallback');
    setModelUsed(null);
    speakText(targetText, {
      rate: 0.88,
      onStart: () => {
        if (epoch === getSpeechEpoch()) {
          setIsPlaying(true);
        } else {
          stopSpeaking();
        }
      },
      onEnd: () => {
        if (epoch === getSpeechEpoch()) {
          setIsPlaying(false);
        }
      },
      onError: () => {
        if (epoch === getSpeechEpoch()) {
          setIsPlaying(false);
        }
      },
    });
  }, []);

  const generateAndPlay = useCallback(
    async (targetText: string, voice: VoiceOption) => {
      stopSpeaking();
      const myEpoch = getSpeechEpoch();
      setLoading(true);
      setAudioUrl(null);
      setIsPlaying(false);

      try {
        const clip = await fetchAiTtsClip(targetText, voice.id, voice.voiceKind);
        if (myEpoch !== getSpeechEpoch()) return;
        setVoiceSource('ai');
        setModelUsed(clip.modelUsed);
        setAudioUrl(clip.dataUrl);
      } catch {
        triggerFallbackSpeech(targetText, myEpoch);
      } finally {
        if (myEpoch === getSpeechEpoch()) {
          setLoading(false);
        }
      }
    },
    [triggerFallbackSpeech],
  );

  // Reset when passage text changes
  useEffect(() => {
    if (prevTextRef.current === text) return;
    prevTextRef.current = text;
    hasActivatedRef.current = false;
    setLoading(false);
    setAudioUrl(null);
    setIsPlaying(false);
    setVoiceSource(null);
    setModelUsed(null);
  }, [text]);

  // When voice changes: if user already played/loaded audio, switch and play new accent immediately
  useEffect(() => {
    if (prevVoiceRef.current === selectedVoiceId) return;
    prevVoiceRef.current = selectedVoiceId;

    if (hasActivatedRef.current && !disabled) {
      void generateAndPlay(text, selectedVoice);
    } else {
      setAudioUrl(null);
      setIsPlaying(false);
      setVoiceSource(null);
      setModelUsed(null);
    }
  }, [selectedVoiceId, disabled, generateAndPlay, text, selectedVoice]);

  useEffect(() => {
    if (!audioUrl || !audioRef.current) return;
    const el = audioRef.current;
    el.currentTime = 0;
    void el.play().catch(() => {
      setIsPlaying(false);
    });
  }, [audioUrl]);

  const handleTrigger = async () => {
    if (disabled || loading) return;

    // Toggle play/pause if AI WAV audio is already loaded for this voice + text
    if (audioUrl && audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
        setIsPlaying(false);
      } else {
        stopSpeaking();
        void audioRef.current.play().catch(() => {
          setIsPlaying(false);
        });
      }
      return;
    }

    // Stop browser fallback if currently playing
    if (voiceSource === 'fallback' && isPlaying) {
      stopSpeaking();
      setIsPlaying(false);
      return;
    }

    hasActivatedRef.current = true;
    await generateAndPlay(text, selectedVoice);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          disabled={disabled || loading}
          onClick={() => void handleTrigger()}
          className={`inline-flex items-center gap-2 rounded-lg border font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
            compact ? 'px-3.5 py-2 text-xs' : 'px-4 py-2.5 text-sm'
          } ${
            isPlaying
              ? 'border-sky-600 bg-sky-600 text-white hover:bg-sky-700'
              : 'border-sky-200 bg-sky-50 text-sky-900 hover:bg-sky-100'
          }`}
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
          ) : audioUrl ? (
            isPlaying ? (
              <Pause className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4 shrink-0" aria-hidden="true" />
            )
          ) : voiceSource === 'fallback' && isPlaying ? (
            <Square className="h-3.5 w-3.5 fill-current shrink-0" aria-hidden="true" />
          ) : (
            <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}

          <span>
            {loading
              ? 'Loading teacher voice...'
              : audioUrl
                ? isPlaying
                  ? 'Pause Model Reading'
                  : 'Play Model Reading'
                : voiceSource === 'fallback' && isPlaying
                  ? 'Stop Model Reading'
                  : buttonLabel}
          </span>
        </button>

        {/* 5-Voice Selector */}
        <label className="inline-flex items-center gap-1.5">
          <span className="sr-only">Choose teacher voice</span>
          <select
            aria-label="Choose teacher voice accent and gender"
            disabled={disabled}
            value={selectedVoice.id}
            onChange={(e) => {
              onVoiceChange?.(e.target.value);
            }}
            className={`rounded-lg border border-slate-200 bg-white font-medium text-slate-700 shadow-2xs transition-colors hover:border-slate-300 focus-visible:outline-2 focus-visible:outline-sky-600 cursor-pointer disabled:opacity-55 ${
              compact ? 'px-2.5 py-2 text-xs' : 'px-3 py-2.5 text-xs sm:text-sm'
            }`}
          >
            {voices.map((voice) => (
              <option key={voice.id} value={voice.id}>
                {voice.label}
              </option>
            ))}
          </select>
        </label>

        {helperTag && (
          <span className="text-xs font-medium text-slate-500">
            ({helperTag})
          </span>
        )}

        {voiceSource && !loading && (
          <span
            title={
              voiceSource === 'ai'
                ? `Generated by ${modelUsed ?? 'gemini-3.8-flash-lite-tts'} (${selectedVoice.label})`
                : 'Played using built-in browser voice because AI TTS was unavailable'
            }
            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
              voiceSource === 'ai'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-amber-200 bg-amber-50 text-amber-800'
            }`}
          >
            {voiceSource === 'ai' ? 'AI Teacher Voice' : 'Browser Fallback'}
          </span>
        )}
      </div>

      {audioUrl && (
        <div className="rounded-xl border border-sky-100 bg-sky-50/70 px-3 py-2 flex flex-col sm:flex-row sm:items-center gap-2">
          <audio
            ref={audioRef}
            controls
            src={audioUrl}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onEnded={() => setIsPlaying(false)}
            onError={() => {
              stopSpeaking();
              triggerFallbackSpeech(text, getSpeechEpoch());
            }}
            className="h-9 w-full"
          />
        </div>
      )}
    </div>
  );
}
