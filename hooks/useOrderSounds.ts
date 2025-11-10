'use client';

import { useCallback, useEffect, useRef } from 'react';

type TonePulse = {
  frequency: number;
  duration?: number;
  offset?: number;
  type?: OscillatorType;
  volume?: number;
};

const ENTER_SEQUENCE: TonePulse[] = [
  { frequency: 880, duration: 0.18, offset: 0, type: 'triangle', volume: 0.06 },
  { frequency: 1040, duration: 0.16, offset: 0.19, type: 'triangle', volume: 0.05 },
];

const EXIT_SEQUENCE: TonePulse[] = [
  { frequency: 520, duration: 0.25, offset: 0, type: 'sawtooth', volume: 0.05 },
  { frequency: 360, duration: 0.3, offset: 0.18, type: 'sawtooth', volume: 0.045 },
];

const getAudioContextClass = () => {
  if (typeof window === 'undefined') return null;
  const anyWindow = window as typeof window & {
    webkitAudioContext?: typeof AudioContext;
  };
  return window.AudioContext ?? anyWindow.webkitAudioContext ?? null;
};

export function useOrderSounds() {
  const audioContextRef = useRef<AudioContext | null>(null);

  const ensureContext = useCallback(() => {
    const AudioContextClass = getAudioContextClass();
    if (!AudioContextClass) return null;

    if (!audioContextRef.current) {
      audioContextRef.current = new AudioContextClass();
    }

    const ctx = audioContextRef.current;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    return ctx;
  }, []);

  const playSequence = useCallback(
    (sequence: TonePulse[]) => {
      if (sequence.length === 0) return;
      const ctx = ensureContext();
      if (!ctx) return;

      const baseTime = ctx.currentTime;
      sequence.forEach((tone) => {
        const { frequency, duration = 0.25, offset = 0, type = 'triangle', volume = 0.05 } = tone;
        if (frequency <= 0) return;

        const oscillator = ctx.createOscillator();
        const gainNode = ctx.createGain();
        oscillator.type = type;
        oscillator.frequency.setValueAtTime(frequency, baseTime + offset);

        const startTime = baseTime + offset;
        const stopTime = startTime + duration;
        gainNode.gain.setValueAtTime(volume, startTime);
        gainNode.gain.linearRampToValueAtTime(0.0001, stopTime);

        oscillator.connect(gainNode).connect(ctx.destination);
        oscillator.start(startTime);
        oscillator.stop(stopTime + 0.05);
      });
    },
    [ensureContext]
  );

  const playEnterSound = useCallback(() => {
    playSequence(ENTER_SEQUENCE);
  }, [playSequence]);

  const playExitSound = useCallback(() => {
    playSequence(EXIT_SEQUENCE);
  }, [playSequence]);

  useEffect(() => {
    return () => {
      if (audioContextRef.current) {
        void audioContextRef.current.close().catch(() => {});
        audioContextRef.current = null;
      }
    };
  }, []);

  return { playEnterSound, playExitSound };
}

