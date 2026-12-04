import type { VoiceOption } from '../types/readAloud';
import { UnauthorizedAccessError, apiFetch } from './accessCode';

let activeAudio: HTMLAudioElement | null = null;
let speechEpoch = 0;
let activeTtsFetchController: AbortController | null = null;
const externalStopCallbacks = new Set<() => void>();

export function getSpeechEpoch(): number {
  return speechEpoch;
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
    onStart?: () => void;
    onEnd?: () => void;
    onError?: () => void;
  },
): void {
  const myEpoch = speechEpoch;
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    if (myEpoch === speechEpoch) options?.onError?.();
    return;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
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
    utterance.rate = options?.rate ?? 0.88;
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

    window.speechSynthesis.speak(utterance);
  } catch {
    if (myEpoch === speechEpoch) options?.onError?.();
  }
}

export function stopSpeaking(): void {
  speechEpoch += 1;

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

export async function fetchAiTtsClip(
  text: string,
  voiceId = 'Aoede',
  voiceKind: 'prebuilt' | 'library' = 'prebuilt',
  externalSignal?: AbortSignal,
): Promise<CachedClientTts> {
  const cleanText = text.trim();
  const cacheKey = `${voiceKind}:${voiceId}:${cleanText}`;
  const existing = clientTtsCache.get(cacheKey);
  if (existing) {
    clientTtsCache.delete(cacheKey);
    clientTtsCache.set(cacheKey, existing);
    return existing;
  }

  if (activeTtsFetchController) {
    try {
      activeTtsFetchController.abort();
    } catch {
      // ignore
    }
    activeTtsFetchController = null;
  }

  const controller = new AbortController();
  activeTtsFetchController = controller;
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer = window.setTimeout(() => {
    controller.abort(new Error('Teacher voice generation timed out.'));
  }, 20_000);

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
      }),
    });

    if (res.status === 401) {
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
      modelUsed: payload.modelUsed ?? 'gemini-3.8-flash-tts',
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
    if (activeTtsFetchController === controller) {
      activeTtsFetchController = null;
    }
  }
}

export async function speakWithAiTts(
  text: string,
  options?: {
    voiceId?: string;
    voiceKind?: 'prebuilt' | 'library';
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
  const myEpoch = speechEpoch;
  const voiceId = options?.voiceId ?? 'Aoede';
  const voiceKind = options?.voiceKind ?? 'prebuilt';
  const cacheKey = `${voiceKind}:${voiceId}:${cleanText}`;

  const runBrowserFallback = () => {
    if (myEpoch !== speechEpoch) return;
    speakText(cleanText, {
      rate: options?.fallbackRate ?? 0.86,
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

    await audio.play();
    if (myEpoch !== speechEpoch) {
      try {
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

  options?.onLoading?.();

  try {
    const entry = await fetchAiTtsClip(cleanText, voiceId, voiceKind);
    if (myEpoch !== speechEpoch) return;
    await playEntry(entry);
  } catch (err) {
    if (myEpoch !== speechEpoch) return;
    if (err instanceof UnauthorizedAccessError) {
      options?.onError?.();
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
