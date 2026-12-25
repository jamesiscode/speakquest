import type { VoiceOption } from '../types/readAloud';
import { UnauthorizedAccessError, apiFetch, isSpeakQuestZeroAiActive } from './accessCode';

let activeAudio: HTMLAudioElement | null = null;
let speechEpoch = 0;
let activeTtsFetchController: AbortController | null = null;
let pendingSpeechSynthesisTimer: number | null = null;
let sharedAudioCtx: AudioContext | null = null;
let apiTtsUnavailable = false;
let staticManifestPromise: Promise<Record<string, string> | null> | null = null;
let staticManifestCache: Record<string, string> | null | undefined = undefined;
const externalStopCallbacks = new Set<() => void>();

export function resetTtsAvailabilityForTesting(): void {
  apiTtsUnavailable = false;
}

/**
 * Deterministic 64-bit-ish FNV-1a hex hash used to key optional pre-baked static audio clips
 * under `/assets/speakquest/audio/manifest.json` without async crypto overhead.
 */
export function computeStaticAudioKeyHash(voice: string, rate: number | string, text: string): string {
  const normVoice = String(voice || 'Aoede').trim().toLowerCase();
  const normRate = typeof rate === 'number' ? rate.toFixed(2) : String(rate || '1.00').trim();
  const normText = String(text || '').replace(/\s+/g, ' ').trim();
  const input = `${normVoice}::${normRate}::${normText}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${part1}${part2}`;
}

async function loadStaticAudioManifest(): Promise<Record<string, string> | null> {
  if (staticManifestCache !== undefined) {
    return staticManifestCache;
  }
  if (staticManifestPromise) {
    return staticManifestPromise;
  }
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    staticManifestCache = null;
    return null;
  }
  staticManifestPromise = (async () => {
    try {
      const res = await fetch('/assets/speakquest/audio/manifest.json', { cache: 'force-cache' });
      if (!res.ok) {
        staticManifestCache = null;
        return null;
      }
      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.includes('application/json')) {
        staticManifestCache = null;
        return null;
      }
      const json = (await res.json()) as unknown;
      if (!json || typeof json !== 'object' || Array.isArray(json)) {
        staticManifestCache = null;
        return null;
      }
      const map: Record<string, string> = {};
      for (const [k, v] of Object.entries(json as Record<string, unknown>)) {
        if (typeof v === 'string' && v.trim()) {
          map[k] = v.trim();
        }
      }
      staticManifestCache = map;
      return map;
    } catch {
      staticManifestCache = null;
      return null;
    } finally {
      staticManifestPromise = null;
    }
  })();
  return staticManifestPromise;
}

export async function lookupStaticAudioClipUrl(
  text: string,
  voiceId: string,
  paceOrRate: 'normal' | 'slow' | number,
): Promise<string | null> {
  const manifest = await loadStaticAudioManifest();
  if (!manifest) return null;
  const rateNum =
    typeof paceOrRate === 'number'
      ? paceOrRate
      : paceOrRate === 'slow'
        ? 0.8
        : 1.0;
  const normVoice = String(voiceId || 'Aoede').trim().toLowerCase();
  const normText = String(text || '').replace(/\s+/g, ' ').trim();
  const rawKey = `${normVoice}::${rateNum.toFixed(2)}::${normText}`;
  const hashKey = computeStaticAudioKeyHash(normVoice, rateNum, normText);
  return manifest[hashKey] ?? manifest[rawKey] ?? null;
}

export function getSpeechEpoch(): number {
  return speechEpoch;
}

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const win = window as Window & { webkitAudioContext?: typeof AudioContext };
  return window.AudioContext ?? win.webkitAudioContext ?? null;
}

function primeAudioHardwareOnGesture(): void {
  const AudioCtx = getAudioContextConstructor();
  if (!AudioCtx) return;
  try {
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => {
        // ignore autoplay restrictions
      });
    }
  } catch {
    // ignore
  }
}

async function wakeAudioHardware(expectedEpoch: number): Promise<void> {
  if (expectedEpoch !== speechEpoch) return;
  const AudioCtx = getAudioContextConstructor();
  if (!AudioCtx) return;

  try {
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new AudioCtx();
    }
    const ctx = sharedAudioCtx;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (expectedEpoch !== speechEpoch || ctx.state !== 'running') return;

    const sampleRate = ctx.sampleRate || 44100;
    const frameCount = Math.max(1, Math.floor(sampleRate * 0.25));
    const silentBuffer = ctx.createBuffer(1, frameCount, sampleRate);
    const source = ctx.createBufferSource();
    source.buffer = silentBuffer;
    source.connect(ctx.destination);

    await new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(safetyTimer);
        source.onended = null;
        try {
          source.disconnect();
        } catch {
          // ignore
        }
        resolve();
      };
      const safetyTimer = window.setTimeout(done, 300);
      source.onended = done;
      source.start();
    });
  } catch {
    // Ignore hardware wake-up errors and proceed with playback
  }
}

function waitForAudioReady(audio: HTMLAudioElement, expectedEpoch: number): Promise<void> {
  if (expectedEpoch !== speechEpoch || audio.readyState >= 4) {
    return Promise.resolve();
  }

  return new Promise<void>((resolve) => {
    let settled = false;
    const cleanup = () => {
      audio.removeEventListener('canplaythrough', onReady);
      audio.removeEventListener('error', onReady);
      window.clearTimeout(fallbackTimer);
    };
    const onReady = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };
    const fallbackTimer = window.setTimeout(onReady, 2000);
    audio.addEventListener('canplaythrough', onReady, { once: true });
    audio.addEventListener('error', onReady, { once: true });
    try {
      audio.preload = 'auto';
      audio.load();
    } catch {
      onReady();
    }
  });
}

export interface CachedClientTts {
  dataUrl: string;
  modelUsed: string;
  voiceId: string;
}

export const DEFAULT_VOICE_OPTIONS: VoiceOption[] = [
  {
    id: 'Aoede',
    label: '🇬🇧 British Female (Aoede)',
    shortLabel: '🇬🇧 British Female',
    accent: 'British',
    gender: 'female',
    voiceKind: 'prebuilt',
  },
  {
    id: 'Charon',
    label: '🇬🇧 British Male (Charon)',
    shortLabel: '🇬🇧 British Male',
    accent: 'British',
    gender: 'male',
    voiceKind: 'prebuilt',
  },
  {
    id: 'Kore',
    label: '🇺🇸 American Female (Kore)',
    shortLabel: '🇺🇸 American Female',
    accent: 'American',
    gender: 'female',
    voiceKind: 'prebuilt',
  },
  {
    id: 'Puck',
    label: '🇺🇸 American Male (Puck)',
    shortLabel: '🇺🇸 American Male',
    accent: 'American',
    gender: 'male',
    voiceKind: 'prebuilt',
  },
  {
    id: 'Orus',
    label: '🇦🇺 Australian (Orus)',
    shortLabel: '🇦🇺 Australian',
    accent: 'Australian',
    gender: 'male',
    voiceKind: 'prebuilt',
  },
];

const clientTtsCache = new Map<string, CachedClientTts>();

export function registerAudioStopper(cb: () => void): () => void {
  externalStopCallbacks.add(cb);
  return () => {
    externalStopCallbacks.delete(cb);
  };
}

export function speakText(
  text: string,
  options?: {
    rate?: number;
    pace?: 'normal' | 'slow';
    onStart?: () => void;
    onEnd?: () => void;
    onError?: () => void;
  },
): void {
  const myEpoch = speechEpoch;
  const cleanText = text.trim();
  if (!cleanText) {
    if (myEpoch === speechEpoch) options?.onError?.();
    return;
  }

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    if (myEpoch === speechEpoch) options?.onError?.();
    return;
  }

  if (pendingSpeechSynthesisTimer !== null) {
    window.clearTimeout(pendingSpeechSynthesisTimer);
    pendingSpeechSynthesisTimer = null;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(cleanText);
    const voices = window.speechSynthesis.getVoices();

    const preferredVoice =
      voices.find((v) => v.lang === 'en-GB' && v.localService) ??
      voices.find((v) => v.lang === 'en-GB') ??
      voices.find((v) => v.lang === 'en-US' && v.localService) ??
      voices.find((v) => v.lang === 'en-US') ??
      voices.find((v) => v.lang.startsWith('en-')) ??
      null;

    if (preferredVoice) {
      utterance.voice = preferredVoice;
    }
    utterance.lang = preferredVoice?.lang ?? 'en-GB';
    const defaultRate = options?.pace === 'slow' ? 0.78 : 0.88;
    utterance.rate = options?.rate ?? defaultRate;
    utterance.pitch = 1.02;

    utterance.onstart = () => {
      if (myEpoch === speechEpoch) {
        options?.onStart?.();
      } else {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
    };
    utterance.onend = () => {
      if (myEpoch === speechEpoch) options?.onEnd?.();
    };
    utterance.onerror = () => {
      if (myEpoch === speechEpoch) options?.onError?.();
    };

    pendingSpeechSynthesisTimer = window.setTimeout(() => {
      pendingSpeechSynthesisTimer = null;
      if (myEpoch !== speechEpoch) return;
      try {
        window.speechSynthesis.speak(utterance);
      } catch {
        if (myEpoch === speechEpoch) options?.onError?.();
      }
    }, 100);
  } catch {
    if (myEpoch === speechEpoch) options?.onError?.();
  }
}

export function stopSpeaking(): void {
  speechEpoch += 1;

  if (pendingSpeechSynthesisTimer !== null) {
    window.clearTimeout(pendingSpeechSynthesisTimer);
    pendingSpeechSynthesisTimer = null;
  }

  if (activeTtsFetchController) {
    try {
      activeTtsFetchController.abort();
    } catch {
      // ignore
    }
    activeTtsFetchController = null;
  }

  if (activeAudio) {
    try {
      activeAudio.onended = null;
      activeAudio.onerror = null;
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudio = null;
  }

  externalStopCallbacks.forEach((cb) => {
    try {
      cb();
    } catch {
      // ignore
    }
  });

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

async function requestAiTtsClip(
  text: string,
  voiceId: string,
  voiceKind: 'prebuilt' | 'library',
  externalSignal: AbortSignal | undefined,
  pace: 'normal' | 'slow',
  trackAsForeground: boolean,
): Promise<CachedClientTts> {
  const cleanText = text.trim();
  const resolvedPace: 'normal' | 'slow' = pace === 'slow' ? 'slow' : 'normal';
  const cacheKey = `${voiceKind}:${voiceId}:${resolvedPace}:${cleanText}`;
  const existing = clientTtsCache.get(cacheKey);
  if (existing) {
    clientTtsCache.delete(cacheKey);
    clientTtsCache.set(cacheKey, existing);
    return existing;
  }

  if (trackAsForeground && activeTtsFetchController) {
    try {
      activeTtsFetchController.abort();
    } catch {
      // ignore
    }
    activeTtsFetchController = null;
  }

  const controller = new AbortController();
  if (trackAsForeground) {
    activeTtsFetchController = controller;
  }
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  if (isSpeakQuestZeroAiActive() || apiTtsUnavailable) {
    const staticUrl = await lookupStaticAudioClipUrl(cleanText, voiceId, resolvedPace);
    if (staticUrl) {
      return {
        dataUrl: staticUrl,
        modelUsed: 'static-manifest',
        voiceId,
      };
    }
    throw new UnauthorizedAccessError('Offline / Safe Classroom Mode uses local speech.');
  }

  const staticUrl = await lookupStaticAudioClipUrl(cleanText, voiceId, resolvedPace);
  if (staticUrl) {
    const entry: CachedClientTts = {
      dataUrl: staticUrl,
      modelUsed: 'static-manifest',
      voiceId,
    };
    clientTtsCache.set(cacheKey, entry);
    return entry;
  }

  const timer = window.setTimeout(() => {
    controller.abort(new Error('Teacher voice generation timed out.'));
  }, 26_000);

  try {
    const res = await apiFetch('/api/tts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      signal: controller.signal,
      body: JSON.stringify({
        text: cleanText,
        voiceId,
        voiceKind,
        pace: resolvedPace,
      }),
    });

    if (res.status === 401 || res.status === 403) {
      apiTtsUnavailable = true;
      throw new UnauthorizedAccessError();
    }

    const contentType = res.headers.get('content-type') ?? '';
    if (!res.ok || !contentType.includes('application/json')) {
      throw new Error(`TTS endpoint failed (HTTP ${res.status})`);
    }

    const payload = (await res.json()) as {
      ok?: boolean;
      audioBase64?: string;
      mimeType?: string;
      modelUsed?: string;
      voiceId?: string;
    };

    if (!payload.ok || !payload.audioBase64) {
      throw new Error('TTS endpoint returned empty audio data.');
    }

    const mimeType = payload.mimeType || 'audio/wav';
    const dataUrl = `data:${mimeType};base64,${payload.audioBase64}`;
    const entry: CachedClientTts = {
      dataUrl,
      modelUsed: payload.modelUsed ?? 'gemini-3.8-flash-lite-tts',
      voiceId: payload.voiceId ?? voiceId,
    };

    if (clientTtsCache.size >= 80) {
      const oldestKey = clientTtsCache.keys().next().value;
      if (oldestKey) clientTtsCache.delete(oldestKey);
    }
    clientTtsCache.set(cacheKey, entry);

    return entry;
  } finally {
    window.clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
    if (trackAsForeground && activeTtsFetchController === controller) {
      activeTtsFetchController = null;
    }
  }
}

export async function fetchAiTtsClip(
  text: string,
  voiceId = 'Aoede',
  voiceKind: 'prebuilt' | 'library' = 'prebuilt',
  externalSignal?: AbortSignal,
  pace: 'normal' | 'slow' = 'normal',
): Promise<CachedClientTts> {
  return requestAiTtsClip(text, voiceId, voiceKind, externalSignal, pace, true);
}

export async function prefetchAiTtsClip(
  text: string,
  voiceId = 'Aoede',
  voiceKind: 'prebuilt' | 'library' = 'prebuilt',
  externalSignal?: AbortSignal,
  pace: 'normal' | 'slow' = 'normal',
): Promise<void> {
  const cleanText = text.trim();
  if (!cleanText) return;
  try {
    await requestAiTtsClip(cleanText, voiceId, voiceKind, externalSignal, pace, false);
  } catch {
    // Background prefetch fails silently without interrupting active playback
  }
}

export async function speakWithAiTts(
  text: string,
  options?: {
    voiceId?: string;
    voiceKind?: 'prebuilt' | 'library';
    pace?: 'normal' | 'slow';
    fallbackRate?: number;
    onLoading?: () => void;
    onStart?: (meta: { audioDataUrl?: string; modelUsed?: string; usedFallback: boolean }) => void;
    onEnd?: () => void;
    onError?: () => void;
  },
): Promise<void> {
  const cleanText = text.trim();
  if (!cleanText) {
    options?.onError?.();
    return;
  }

  stopSpeaking();
  primeAudioHardwareOnGesture();
  const myEpoch = speechEpoch;
  const voiceId = options?.voiceId ?? 'Aoede';
  const voiceKind = options?.voiceKind ?? 'prebuilt';
  const pace: 'normal' | 'slow' = options?.pace === 'slow' ? 'slow' : 'normal';
  const cacheKey = `${voiceKind}:${voiceId}:${pace}:${cleanText}`;

  const runBrowserFallback = () => {
    if (myEpoch !== speechEpoch) return;
    speakText(cleanText, {
      pace,
      rate: options?.fallbackRate ?? (pace === 'slow' ? 0.78 : 0.86),
      onStart: () => {
        if (myEpoch === speechEpoch) {
          options?.onStart?.({ usedFallback: true });
        } else {
          stopSpeaking();
        }
      },
      onEnd: () => {
        if (myEpoch === speechEpoch) options?.onEnd?.();
      },
      onError: () => {
        if (myEpoch === speechEpoch) options?.onError?.();
      },
    });
  };

  const playEntry = async (entry: CachedClientTts) => {
    if (myEpoch !== speechEpoch) return;

    const audio = new Audio(entry.dataUrl);
    audio.preload = 'auto';
    activeAudio = audio;
    audio.onended = () => {
      if (activeAudio === audio) {
        activeAudio = null;
      }
      if (myEpoch === speechEpoch) {
        options?.onEnd?.();
      }
    };
    audio.onerror = () => {
      if (activeAudio === audio) {
        activeAudio = null;
      }
      runBrowserFallback();
    };

    // Wake speaker hardware with ~250ms digital silence & ensure audio is ready before playing
    await Promise.all([wakeAudioHardware(myEpoch), waitForAudioReady(audio, myEpoch)]);

    if (myEpoch !== speechEpoch || activeAudio !== audio) {
      audio.onended = null;
      audio.onerror = null;
      if (activeAudio === audio) {
        activeAudio = null;
      }
      return;
    }

    await audio.play();
    if (myEpoch !== speechEpoch) {
      try {
        audio.onended = null;
        audio.onerror = null;
        audio.pause();
        audio.currentTime = 0;
      } catch {
        // ignore
      }
      if (activeAudio === audio) {
        activeAudio = null;
      }
      return;
    }

    options?.onStart?.({
      audioDataUrl: entry.dataUrl,
      modelUsed: entry.modelUsed,
      usedFallback: false,
    });
  };

  const cached = clientTtsCache.get(cacheKey);
  if (cached) {
    clientTtsCache.delete(cacheKey);
    clientTtsCache.set(cacheKey, cached);
    try {
      await playEntry(cached);
    } catch {
      if (activeAudio) {
        try {
          activeAudio.onended = null;
          activeAudio.onerror = null;
          activeAudio.pause();
        } catch {
          // ignore
        }
        activeAudio = null;
      }
      runBrowserFallback();
    }
    return;
  }

  const staticUrl =
    (await lookupStaticAudioClipUrl(cleanText, voiceId, pace)) ??
    (options?.fallbackRate !== undefined
      ? await lookupStaticAudioClipUrl(cleanText, voiceId, options.fallbackRate)
      : null);
  if (myEpoch !== speechEpoch) return;
  if (staticUrl) {
    try {
      await playEntry({
        dataUrl: staticUrl,
        modelUsed: 'static-manifest',
        voiceId,
      });
      return;
    } catch {
      if (activeAudio) {
        try {
          activeAudio.onended = null;
          activeAudio.onerror = null;
          activeAudio.pause();
        } catch {
          // ignore
        }
        activeAudio = null;
      }
      runBrowserFallback();
      return;
    }
  }

  if (isSpeakQuestZeroAiActive() || apiTtsUnavailable) {
    runBrowserFallback();
    return;
  }

  options?.onLoading?.();

  try {
    const entry = await fetchAiTtsClip(cleanText, voiceId, voiceKind, undefined, pace);
    if (myEpoch !== speechEpoch) return;
    await playEntry(entry);
  } catch (err) {
    if (myEpoch !== speechEpoch) return;
    if (err instanceof UnauthorizedAccessError) {
      runBrowserFallback();
      return;
    }
    if (activeAudio) {
      try {
        activeAudio.onended = null;
        activeAudio.onerror = null;
        activeAudio.pause();
      } catch {
        // ignore
      }
      activeAudio = null;
    }
    runBrowserFallback();
  }
}

/**
 * Splits text into short natural dictation chunks (by punctuation or ~5 words)
 * and reads them sequentially via local speechSynthesis with authentic pauses.
 */
export function speakPhrasedChunks(
  text: string,
  options?: {
    rate?: number;
    pauseMs?: number;
    onChunkChange?: (index: number, chunk: string, total: number) => void;
    onEnd?: () => void;
    onError?: () => void;
  },
): void {
  const cleanText = text.trim();
  if (!cleanText) {
    options?.onError?.();
    return;
  }
  stopSpeaking();
  const myEpoch = speechEpoch;
  const rawSegments = cleanText
    .split(/(?<=[.,!?;:])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const chunks: string[] = [];
  for (const seg of rawSegments) {
    const words = seg.split(/\s+/).filter(Boolean);
    if (words.length <= 6) {
      chunks.push(seg);
    } else {
      for (let i = 0; i < words.length; i += 5) {
        chunks.push(words.slice(i, i + 5).join(' '));
      }
    }
  }
  if (chunks.length === 0) {
    options?.onError?.();
    return;
  }
  const rate = options?.rate ?? 0.9;
  const pauseMs = options?.pauseMs ?? 900;

  const playIdx = (idx: number) => {
    if (myEpoch !== speechEpoch) return;
    if (idx >= chunks.length) {
      options?.onEnd?.();
      return;
    }
    const chunk = chunks[idx];
    options?.onChunkChange?.(idx, chunk, chunks.length);
    speakText(chunk, {
      rate,
      onEnd: () => {
        if (myEpoch !== speechEpoch) return;
        pendingSpeechSynthesisTimer = window.setTimeout(() => {
          pendingSpeechSynthesisTimer = null;
          playIdx(idx + 1);
        }, pauseMs);
      },
      onError: () => {
        if (myEpoch !== speechEpoch) return;
        options?.onError?.();
      },
    });
  };

  playIdx(0);
}
