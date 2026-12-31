import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

interface AudioPipeline {
  ctx: AudioContext;
  source: MediaElementAudioSourceNode;
  highpass: BiquadFilterNode;
  analyser: AnalyserNode;
  silentGain: GainNode;
  disposeTimer: number | null;
}

/**
 * Module-level cache keyed by the actual <video> element. A media element can
 * only ever have one MediaElementAudioSourceNode, so React StrictMode remounts
 * must reuse the same pipeline until the element is truly disposed.
 */
const pipelineCache = new WeakMap<HTMLVideoElement, AudioPipeline>();

type AudioContextCtor = typeof AudioContext;

function resolveAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const candidate =
    window.AudioContext ??
    (window as typeof window & { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
  return candidate ?? null;
}

function getOrCreatePipeline(video: HTMLVideoElement): AudioPipeline | null {
  const cached = pipelineCache.get(video);
  if (cached) {
    if (cached.disposeTimer !== null) {
      window.clearTimeout(cached.disposeTimer);
      cached.disposeTimer = null;
    }
    return cached;
  }

  const Ctor = resolveAudioContextCtor();
  if (!Ctor) {
    return null;
  }

  try {
    const ctx = new Ctor();
    const source = ctx.createMediaElementSource(video);
    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 120;
    highpass.Q.value = 0.707;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.1;

    const silentGain = ctx.createGain();
    silentGain.gain.value = 0;

    // Clean speaker path stays unaltered; analysis branch runs on the side-chain.
    source.connect(ctx.destination);
    source.connect(highpass);
    highpass.connect(analyser);
    analyser.connect(silentGain);
    silentGain.connect(ctx.destination);

    const pipeline: AudioPipeline = {
      ctx,
      source,
      highpass,
      analyser,
      silentGain,
      disposeTimer: null,
    };
    pipelineCache.set(video, pipeline);
    return pipeline;
  } catch {
    return null;
  }
}

function schedulePipelineDisposal(video: HTMLVideoElement) {
  const pipeline = pipelineCache.get(video);
  if (!pipeline) {
    return;
  }
  if (pipeline.disposeTimer !== null) {
    window.clearTimeout(pipeline.disposeTimer);
  }
  // Deferring one tick lets React StrictMode's immediate re-mount cancel the
  // close before it runs, while a true unmount still closes the AudioContext.
  pipeline.disposeTimer = window.setTimeout(() => {
    pipeline.disposeTimer = null;
    if (pipelineCache.get(video) !== pipeline) {
      return;
    }
    pipelineCache.delete(video);
    try {
      void pipeline.ctx.close().catch(() => undefined);
    } catch {
      // Context already closed.
    }
  }, 0);
}

export interface UseSilenceSkipperOptions {
  videoRef: RefObject<HTMLVideoElement | null>;
  enabled: boolean;
  skipSpeed: number;
  thresholdDb: number;
  minSilenceMs: number;
  baseSpeed: number;
}

export interface SilenceSkipperApi {
  isSkipping: boolean;
  sessionSavedSec: number;
  getLiveDb: () => number;
  consumeUnsavedDeltaSec: () => number;
}

const TICK_MS = 50;
const FFT_SIZE = 1024;
const MAX_SAVED_DT_SEC = 0.2;

function clampSpeed(value: number): number {
  return Math.min(4, Math.max(0.25, value));
}

function applyPitchPreservedRate(video: HTMLVideoElement, rate: number) {
  try {
    video.playbackRate = rate;
    video.preservesPitch = true;
    const legacy = video as HTMLVideoElement & {
      webkitPreservesPitch?: boolean;
      mozPreservesPitch?: boolean;
    };
    legacy.webkitPreservesPitch = true;
    legacy.mozPreservesPitch = true;
  } catch {
    // Ignore rate changes before media metadata is available.
  }
}

export function useSilenceSkipper({
  videoRef,
  enabled,
  skipSpeed,
  thresholdDb,
  minSilenceMs,
  baseSpeed,
}: UseSilenceSkipperOptions): SilenceSkipperApi {
  const baseSpeedRef = useRef(baseSpeed);
  baseSpeedRef.current = baseSpeed;
  const skipSpeedRef = useRef(skipSpeed);
  skipSpeedRef.current = skipSpeed;
  const thresholdDbRef = useRef(thresholdDb);
  thresholdDbRef.current = thresholdDb;
  const minSilenceMsRef = useRef(minSilenceMs);
  minSilenceMsRef.current = minSilenceMs;

  const isSkippingRef = useRef(false);
  const silentMsRef = useRef(0);
  const liveDbRef = useRef(-100);
  const sessionSavedRef = useRef(0);
  const unsentSavedRef = useRef(0);
  const reportedSecondRef = useRef(0);

  const [isSkipping, setIsSkipping] = useState(false);
  const [sessionSavedSec, setSessionSavedSec] = useState(0);

  // Lazy AudioContext initialization only after the user enables the feature.
  useEffect(() => {
    if (!enabled) {
      return;
    }
    const video = videoRef.current;
    if (!video) {
      return;
    }
    const pipeline = getOrCreatePipeline(video);
    if (pipeline && pipeline.ctx.state === 'suspended') {
      void pipeline.ctx.resume().catch(() => undefined);
    }
  }, [enabled, videoRef]);

  // Browsers may suspend the context; resume it whenever playback starts.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) {
      return;
    }
    const handlePlay = () => {
      const pipeline = pipelineCache.get(video);
      if (pipeline && pipeline.ctx.state === 'suspended') {
        void pipeline.ctx.resume().catch(() => undefined);
      }
    };
    video.addEventListener('play', handlePlay);
    return () => video.removeEventListener('play', handlePlay);
  }, [videoRef]);

  // True unmount cleanup: restore base speed and close the AudioContext.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) {
      return;
    }
    return () => {
      try {
        video.playbackRate = baseSpeedRef.current;
      } catch {
        // Video element already detached.
      }
      schedulePipelineDisposal(video);
    };
  }, [videoRef]);

  // 20 Hz RMS analysis loop with hysteresis and exact wall-clock savings math.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) {
      return;
    }

    if (!enabled) {
      if (isSkippingRef.current) {
        isSkippingRef.current = false;
        setIsSkipping(false);
      }
      silentMsRef.current = 0;
      liveDbRef.current = -100;
      applyPitchPreservedRate(video, clampSpeed(baseSpeedRef.current));
      return;
    }

    const pipeline = getOrCreatePipeline(video);
    if (pipeline && pipeline.ctx.state === 'suspended') {
      void pipeline.ctx.resume().catch(() => undefined);
    }

    const samples = new Float32Array(FFT_SIZE);
    let lastTickAt = performance.now();

    const tick = () => {
      const now = performance.now();
      const deltaMs = Math.max(0, now - lastTickAt);
      lastTickAt = now;

      const base = clampSpeed(baseSpeedRef.current);
      const activePipeline = pipelineCache.get(video);
      const threshold = thresholdDbRef.current;
      const effectiveSkipSpeed = Math.min(4, Math.max(skipSpeedRef.current, base));
      const recoveryDb = threshold + 3;

      // Mandatory bypass guards: hold at base speed whenever analysis is invalid.
      const bypass =
        !activePipeline ||
        activePipeline.ctx.state !== 'running' ||
        video.paused ||
        video.ended ||
        video.seeking ||
        video.readyState < 3 ||
        video.muted ||
        video.volume === 0;

      if (bypass) {
        if (isSkippingRef.current) {
          isSkippingRef.current = false;
          setIsSkipping(false);
        }
        silentMsRef.current = 0;
        liveDbRef.current = -100;
        if (Math.abs(video.playbackRate - base) > 0.001) {
          applyPitchPreservedRate(video, base);
        }
        return;
      }

      activePipeline.analyser.getFloatTimeDomainData(samples);
      let sumSquares = 0;
      for (let index = 0; index < samples.length; index += 1) {
        const sample = samples[index] ?? 0;
        sumSquares += sample * sample;
      }
      const rms = Math.sqrt(sumSquares / samples.length);
      const db = rms > 1e-7 ? 20 * Math.log10(rms) : -100;
      liveDbRef.current = db;

      if (!isSkippingRef.current) {
        if (db < threshold) {
          silentMsRef.current += deltaMs;
          if (silentMsRef.current >= minSilenceMsRef.current) {
            isSkippingRef.current = true;
            setIsSkipping(true);
            applyPitchPreservedRate(video, effectiveSkipSpeed);
            return;
          }
        } else {
          silentMsRef.current = 0;
        }
        if (Math.abs(video.playbackRate - base) > 0.001) {
          applyPitchPreservedRate(video, base);
        }
        return;
      }

      // Instant speech recovery with +3 dB hysteresis (zero clipped syllables).
      if (db >= recoveryDb) {
        isSkippingRef.current = false;
        setIsSkipping(false);
        silentMsRef.current = 0;
        applyPitchPreservedRate(video, base);
        return;
      }

      if (Math.abs(video.playbackRate - effectiveSkipSpeed) > 0.001) {
        applyPitchPreservedRate(video, effectiveSkipSpeed);
      }

      const dtSec = Math.min(MAX_SAVED_DT_SEC, deltaMs / 1000);
      if (effectiveSkipSpeed > base && base > 0) {
        const savedSec = dtSec * (effectiveSkipSpeed / base - 1);
        if (savedSec > 0) {
          sessionSavedRef.current += savedSec;
          unsentSavedRef.current += savedSec;
          const wholeSecond = Math.floor(sessionSavedRef.current);
          if (wholeSecond !== reportedSecondRef.current) {
            reportedSecondRef.current = wholeSecond;
            setSessionSavedSec(sessionSavedRef.current);
          }
        }
      }
    };

    const intervalId = window.setInterval(tick, TICK_MS);
    return () => window.clearInterval(intervalId);
  }, [enabled, videoRef]);

  const getLiveDb = useCallback(() => liveDbRef.current, []);

  const consumeUnsavedDeltaSec = useCallback(() => {
    const value = unsentSavedRef.current;
    unsentSavedRef.current = 0;
    return value;
  }, []);

  return {
    isSkipping,
    sessionSavedSec,
    getLiveDb,
    consumeUnsavedDeltaSec,
  };
}
