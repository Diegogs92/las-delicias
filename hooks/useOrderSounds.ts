'use client';

import { useCallback, useEffect, useRef } from 'react';

type TonePulse = {
  frequency: number;
  duration?: number;
  offset?: number;
  type?: OscillatorType;
  volume?: number;
  attack?: number;
  release?: number;
};

const ENTER_SEQUENCE: TonePulse[] = [
  { frequency: 659.25, duration: 0.32, offset: 0, type: 'sine', volume: 0.035, attack: 0.035, release: 0.18 },
  { frequency: 880, duration: 0.28, offset: 0.2, type: 'sine', volume: 0.032, attack: 0.03, release: 0.16 },
  { frequency: 1046.5, duration: 0.26, offset: 0.38, type: 'sine', volume: 0.028, attack: 0.02, release: 0.14 },
];

const EXIT_SEQUENCE: TonePulse[] = [
  { frequency: 587.33, duration: 0.34, offset: 0, type: 'sine', volume: 0.03, attack: 0.04, release: 0.22 },
  { frequency: 440, duration: 0.3, offset: 0.2, type: 'sine', volume: 0.028, attack: 0.03, release: 0.18 },
  { frequency: 329.63, duration: 0.24, offset: 0.38, type: 'sine', volume: 0.025, attack: 0.02, release: 0.13 },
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
        const {
          frequency,
          duration = 0.3,
          offset = 0,
          type = 'sine',
          volume = 0.035,
          attack = 0.02,
          release = 0.14,
        } = tone;
        if (frequency <= 0) return;

        const oscillator = ctx.createOscillator();
        const gainNode = ctx.createGain();
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(4200, baseTime + offset);
        filter.Q.setValueAtTime(0.8, baseTime + offset);
        oscillator.type = type;
        oscillator.frequency.setValueAtTime(frequency, baseTime + offset);

        const startTime = baseTime + offset;
        const stopTime = startTime + duration;
        const sustainEnd = Math.max(startTime + attack, stopTime - release);

        gainNode.gain.setValueAtTime(0.0001, startTime);
        gainNode.gain.linearRampToValueAtTime(volume, startTime + attack);
        gainNode.gain.setValueAtTime(volume, sustainEnd);
        gainNode.gain.exponentialRampToValueAtTime(0.0001, stopTime);

        oscillator.connect(gainNode).connect(filter).connect(ctx.destination);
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
