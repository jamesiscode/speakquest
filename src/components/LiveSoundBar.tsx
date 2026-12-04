import { useEffect, useRef, useState } from 'react';

interface LiveSoundBarProps {
  stream: MediaStream | null;
  isRecording: boolean;
}

const BAR_COUNT = 22;

export function LiveSoundBar({ stream, isRecording }: LiveSoundBarProps) {
  const [levels, setLevels] = useState<number[]>(() => Array(BAR_COUNT).fill(0.12));
  const [hasAudioSignal, setHasAudioSignal] = useState(false);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!stream || !isRecording) {
      setLevels(Array(BAR_COUNT).fill(0.12));
      setHasAudioSignal(false);
      return;
    }

    let audioContext: AudioContext | null = null;
    let source: MediaStreamAudioSourceNode | null = null;

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioContext = new AudioCtx();
      if (audioContext.state === 'suspended') {
        void audioContext.resume().catch(() => undefined);
      }
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.72;

      source = audioContext.createMediaStreamSource(stream);
      source.connect(analyser);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        analyser.getByteFrequencyData(dataArray);

        let peak = 0;
        const nextLevels: number[] = [];
        const step = Math.max(1, Math.floor(dataArray.length / BAR_COUNT));

        for (let i = 0; i < BAR_COUNT; i++) {
          const idx = Math.min(dataArray.length - 1, i * step);
          const raw = dataArray[idx] ?? 0;
          if (raw > peak) peak = raw;
          const normalized = Math.max(0.12, Math.min(1, raw / 180));
          nextLevels.push(normalized);
        }

        setLevels(nextLevels);
        if (peak > 14) {
          setHasAudioSignal(true);
        }

        rafRef.current = requestAnimationFrame(tick);
      };

      rafRef.current = requestAnimationFrame(tick);
    } catch {
      // Fallback if Web Audio API cannot attach
      setLevels(Array(BAR_COUNT).fill(0.25));
    }

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
      if (source) {
        try {
          source.disconnect();
        } catch {
          // ignore disconnect errors
        }
      }
      if (audioContext && audioContext.state !== 'closed') {
        void audioContext.close().catch(() => undefined);
      }
    };
  }, [stream, isRecording]);

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
      <div className="mb-2 flex items-center justify-between text-xs font-medium text-slate-600">
        <span>Live Microphone Sound Bar</span>
        <span className={hasAudioSignal ? 'text-emerald-700' : 'text-slate-500'}>
          {hasAudioSignal ? 'Voice detected' : 'Speak clearly into your mic'}
        </span>
      </div>
      <div
        className="flex h-12 items-end justify-between gap-1.5"
        role="img"
        aria-label="Live microphone sound level visualizer"
      >
        {levels.map((level, index) => (
          <div
            key={index}
            className="h-full flex-1 flex items-end"
          >
            <div
              className={`w-full rounded-sm transition-transform duration-75 origin-bottom ${
                level > 0.55
                  ? 'bg-emerald-500'
                  : level > 0.25
                    ? 'bg-sky-500'
                    : 'bg-sky-300'
              }`}
              style={{
                height: '100%',
                transform: `scaleY(${level.toFixed(2)})`,
              }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
