import React, { useEffect, useRef } from 'react';
import { useTheme } from '../../context/ThemeContext';
import type { EmbedPaletteId } from '../../utils/embed';

export type VoiceSessionState =
  | 'idle'
  | 'requesting_permission'
  | 'connecting'
  | 'listening'
  | 'processing'
  | 'speaking'
  | 'muted'
  | 'disconnected'
  | 'error';

interface VoiceOrbProps {
  state: VoiceSessionState;
  audioLevel?: number;
  sizeClass?: string;
  variant?: 'blue-glass' | 'cyan-glass' | 'adaptive-glass';
}

interface DustParticle {
  angle: number;
  radius: number;
  size: number;
  speed: number;
  alpha: number;
}

interface AdaptiveOrbTheme {
  haloInner: (boost: number) => string;
  haloMid: string;
  dustRgba: (alpha: number) => string;
  sphereStops: [string, string, string, string];
  domeHighlight: string;
  rimRgba: (boost: number) => string;
  waveformClass: string;
}

const ADAPTIVE_ORB_THEMES: Record<EmbedPaletteId, AdaptiveOrbTheme> = {
  dark: {
    haloInner: (boost) => `rgba(120, 184, 192, ${0.22 + boost})`,
    haloMid: 'rgba(26, 62, 70, 0.12)',
    dustRgba: (alpha) => `rgba(176, 224, 230, ${alpha})`,
    sphereStops: [
      'rgba(165, 224, 232, 0.32)',
      'rgba(54, 108, 118, 0.46)',
      'rgba(13, 30, 35, 0.86)',
      'rgba(6, 15, 19, 0.95)',
    ],
    domeHighlight: 'rgba(198, 238, 243, 0.24)',
    rimRgba: (boost) => `rgba(150, 214, 222, ${0.46 + boost})`,
    waveformClass: 'text-[var(--text-primary)] opacity-90',
  },
  light: {
    haloInner: (boost) => `rgba(44, 116, 126, ${0.18 + boost})`,
    haloMid: 'rgba(120, 184, 192, 0.11)',
    dustRgba: (alpha) => `rgba(44, 116, 126, ${alpha})`,
    sphereStops: [
      'rgba(255, 255, 255, 0.95)',
      'rgba(176, 222, 228, 0.68)',
      'rgba(104, 172, 182, 0.44)',
      'rgba(62, 134, 144, 0.52)',
    ],
    domeHighlight: 'rgba(255, 255, 255, 0.8)',
    rimRgba: (boost) => `rgba(44, 116, 126, ${0.38 + boost})`,
    waveformClass: 'text-white opacity-95',
  },
  green: {
    haloInner: (boost) => `rgba(44, 212, 126, ${0.21 + boost})`,
    haloMid: 'rgba(12, 56, 33, 0.14)',
    dustRgba: (alpha) => `rgba(148, 242, 192, ${alpha})`,
    sphereStops: [
      'rgba(130, 242, 184, 0.30)',
      'rgba(24, 108, 64, 0.48)',
      'rgba(8, 28, 16, 0.88)',
      'rgba(3, 12, 7, 0.96)',
    ],
    domeHighlight: 'rgba(168, 248, 204, 0.22)',
    rimRgba: (boost) => `rgba(74, 226, 146, ${0.46 + boost})`,
    waveformClass: 'text-[var(--text-primary)] opacity-90',
  },
  red: {
    haloInner: (boost) => `rgba(224, 62, 76, ${0.22 + boost})`,
    haloMid: 'rgba(72, 14, 20, 0.14)',
    dustRgba: (alpha) => `rgba(245, 168, 176, ${alpha})`,
    sphereStops: [
      'rgba(246, 146, 156, 0.28)',
      'rgba(124, 26, 36, 0.48)',
      'rgba(30, 8, 12, 0.88)',
      'rgba(10, 4, 6, 0.96)',
    ],
    domeHighlight: 'rgba(255, 182, 190, 0.22)',
    rimRgba: (boost) => `rgba(236, 86, 100, ${0.46 + boost})`,
    waveformClass: 'text-[var(--text-primary)] opacity-90',
  },
  times: {
    haloInner: (boost) => `rgba(60, 54, 45, ${0.15 + boost})`,
    haloMid: 'rgba(130, 120, 104, 0.11)',
    dustRgba: (alpha) => `rgba(38, 35, 31, ${alpha})`,
    sphereStops: [
      'rgba(255, 251, 242, 0.94)',
      'rgba(226, 217, 199, 0.82)',
      'rgba(176, 166, 148, 0.62)',
      'rgba(116, 106, 92, 0.64)',
    ],
    domeHighlight: 'rgba(255, 253, 248, 0.82)',
    rimRgba: (boost) => `rgba(38, 35, 31, ${0.38 + boost})`,
    waveformClass: 'text-[var(--text-primary)] opacity-90',
  },
};

const WAVEFORM_WEIGHTS = [0.34, 0.56, 0.84, 1, 0.84, 0.56, 0.34];

export const VoiceOrb: React.FC<VoiceOrbProps> = ({
  state,
  audioLevel = 0,
  sizeClass = 'w-[clamp(140px,28dvh,240px)] h-[clamp(140px,28dvh,240px)] sm:w-[clamp(160px,32dvh,280px)] sm:h-[clamp(160px,32dvh,280px)]',
  variant = 'blue-glass',
}) => {
  const { effectiveTheme, embedPalette } = useTheme();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef(state);
  const levelRef = useRef(audioLevel);

  stateRef.current = state;
  levelRef.current = Math.max(0, Math.min(1, audioLevel));

  const isAdaptive = variant === 'cyan-glass' || variant === 'adaptive-glass';
  const adaptivePalette = ADAPTIVE_ORB_THEMES[embedPalette] ?? ADAPTIVE_ORB_THEMES.dark;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const isDark = effectiveTheme === 'dark';
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const size = 280;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const particles: DustParticle[] = Array.from({ length: isAdaptive ? 18 : 42 }, (_, i) => ({
      angle: (i / (isAdaptive ? 18 : 42)) * Math.PI * 2 + (i % 5) * 0.13,
      radius: 96 + (i % 7) * 7,
      size: 0.9 + (i % 3) * 0.45,
      speed: (i % 2 === 0 ? 1 : -1) * (0.002 + (i % 4) * 0.0008),
      alpha: isAdaptive ? 0.14 + (i % 4) * 0.08 : 0.25 + (i % 5) * 0.12,
    }));

    let rafId = 0;
    let t = 0;
    let smoothLevel = 0;

    const drawFrame = () => {
      const currentState = stateRef.current;
      const targetLevel =
        currentState === 'listening' || currentState === 'speaking' ? levelRef.current : 0;
      smoothLevel += (targetLevel - smoothLevel) * 0.22;

      ctx.clearRect(0, 0, size, size);
      const cx = size / 2;
      const cy = size / 2;

      const breath =
        currentState === 'connecting' || currentState === 'requesting_permission'
          ? Math.sin(t * 0.06) * 3.5
          : currentState === 'processing'
            ? Math.sin(t * 0.09) * 2.5
            : Math.sin(t * 0.025) * (isAdaptive ? 1.1 : 1.5);

      const activeScale =
        currentState === 'speaking'
          ? 1 + smoothLevel * 0.1
          : currentState === 'listening'
            ? 1 + smoothLevel * 0.06
            : 1;

      const baseRadius = ((isAdaptive ? 82 : 74) + breath) * activeScale;

      // 1. Subtle outer atmospheric halo
      const haloGrad = ctx.createRadialGradient(cx, cy, baseRadius * 0.65, cx, cy, baseRadius * 1.85);
      if (currentState === 'error') {
        haloGrad.addColorStop(0, isDark ? 'rgba(220, 90, 90, 0.18)' : 'rgba(185, 65, 65, 0.14)');
        haloGrad.addColorStop(1, 'rgba(9, 13, 18, 0)');
      } else if (currentState === 'muted') {
        haloGrad.addColorStop(0, isDark ? 'rgba(90, 115, 140, 0.12)' : 'rgba(90, 120, 145, 0.10)');
        haloGrad.addColorStop(1, 'rgba(9, 13, 18, 0)');
      } else if (isAdaptive) {
        const boost = smoothLevel * 0.16;
        haloGrad.addColorStop(0, adaptivePalette.haloInner(boost));
        haloGrad.addColorStop(0.58, adaptivePalette.haloMid);
        haloGrad.addColorStop(1, 'rgba(5, 13, 16, 0)');
      } else {
        const boost = smoothLevel * 0.16;
        haloGrad.addColorStop(0, isDark ? `rgba(57, 101, 138, ${0.28 + boost})` : `rgba(84, 129, 165, ${0.2 + boost})`);
        haloGrad.addColorStop(0.6, isDark ? 'rgba(20, 37, 54, 0.14)' : 'rgba(147, 189, 233, 0.12)');
        haloGrad.addColorStop(1, 'rgba(9, 13, 18, 0)');
      }
      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, baseRadius * 1.85, 0, Math.PI * 2);
      ctx.fill();

      // 2. Surrounding stardust (minimal in Adaptive Glass)
      const dustSpeedMul =
        currentState === 'processing' ? 2.4 : currentState === 'speaking' ? 1.8 : currentState === 'muted' ? 0.15 : 1;
      for (const p of particles) {
        if (!reducedMotion) {
          p.angle += p.speed * dustSpeedMul;
        }
        const r = p.radius + smoothLevel * 12;
        const px = cx + Math.cos(p.angle) * r;
        const py = cy + Math.sin(p.angle) * r;
        const alpha = currentState === 'muted' ? p.alpha * 0.35 : p.alpha + smoothLevel * 0.22;
        ctx.fillStyle = isAdaptive
          ? adaptivePalette.dustRgba(Math.min(isDark ? 0.7 : 0.55, alpha))
          : isDark
            ? `rgba(222, 234, 247, ${Math.min(0.9, alpha)})`
            : `rgba(54, 95, 128, ${Math.min(0.75, alpha)})`;
        ctx.beginPath();
        ctx.arc(px, py, p.size, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Translucent glass sphere
      const sphereGrad = ctx.createRadialGradient(
        cx - (isAdaptive ? baseRadius * 0.12 : baseRadius * 0.34),
        cy - (isAdaptive ? baseRadius * 0.42 : baseRadius * 0.36),
        baseRadius * 0.08,
        cx,
        cy,
        baseRadius
      );
      if (currentState === 'error') {
        sphereGrad.addColorStop(0, isDark ? 'rgba(235, 195, 195, 0.85)' : 'rgba(252, 232, 232, 0.92)');
        sphereGrad.addColorStop(0.45, isDark ? 'rgba(120, 60, 68, 0.82)' : 'rgba(185, 105, 110, 0.72)');
        sphereGrad.addColorStop(1, isDark ? 'rgba(22, 14, 18, 0.95)' : 'rgba(120, 65, 70, 0.85)');
      } else if (currentState === 'muted') {
        sphereGrad.addColorStop(0, isDark ? 'rgba(180, 198, 214, 0.48)' : 'rgba(235, 242, 248, 0.85)');
        sphereGrad.addColorStop(0.55, isDark ? 'rgba(42, 62, 82, 0.70)' : 'rgba(128, 152, 174, 0.65)');
        sphereGrad.addColorStop(1, isDark ? 'rgba(12, 18, 24, 0.94)' : 'rgba(72, 95, 116, 0.82)');
      } else if (isAdaptive) {
        sphereGrad.addColorStop(0, adaptivePalette.sphereStops[0]);
        sphereGrad.addColorStop(0.42, adaptivePalette.sphereStops[1]);
        sphereGrad.addColorStop(0.82, adaptivePalette.sphereStops[2]);
        sphereGrad.addColorStop(1, adaptivePalette.sphereStops[3]);
      } else {
        sphereGrad.addColorStop(0, isDark ? '#DEEAF7' : '#FFFFFF');
        sphereGrad.addColorStop(0.28, isDark ? '#93BDE9' : '#B7D6F2');
        sphereGrad.addColorStop(0.68, isDark ? '#39658A' : '#5886AD');
        sphereGrad.addColorStop(1, isDark ? '#142536' : '#264764');
      }

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, baseRadius, 0, Math.PI * 2);
      ctx.fillStyle = sphereGrad;
      ctx.fill();
      ctx.clip();

      if (isAdaptive) {
        // Soft internal specular reflection at upper dome
        const innerGlow = ctx.createRadialGradient(
          cx,
          cy - baseRadius * 0.56,
          baseRadius * 0.05,
          cx,
          cy - baseRadius * 0.36,
          baseRadius * 0.85
        );
        innerGlow.addColorStop(0, adaptivePalette.domeHighlight);
        innerGlow.addColorStop(1, 'rgba(120, 184, 192, 0)');
        ctx.fillStyle = innerGlow;
        ctx.beginPath();
        ctx.ellipse(cx, cy - baseRadius * 0.36, baseRadius * 0.72, baseRadius * 0.38, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // 4. Organic orbital wireframe rings inside Blue Glass sphere
        const ringSpeed =
          currentState === 'processing'
            ? 0.032
            : currentState === 'speaking'
              ? 0.022 + smoothLevel * 0.03
              : currentState === 'listening'
                ? 0.015 + smoothLevel * 0.02
                : currentState === 'muted'
                  ? 0.002
                  : 0.008;

        const rings = [
          { tilt: 0.35, phase: 0, rx: 0.96, ry: 0.34 },
          { tilt: -0.55, phase: 1.4, rx: 0.96, ry: 0.4 },
          { tilt: 1.05, phase: 2.7, rx: 0.94, ry: 0.3 },
        ];

        ctx.lineWidth = 1.1;
        for (let i = 0; i < rings.length; i++) {
          const ring = rings[i];
          const rot = ring.tilt + (reducedMotion ? 0 : Math.sin(t * ringSpeed + ring.phase) * 0.28);
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(rot);
          ctx.strokeStyle =
            currentState === 'error'
              ? 'rgba(255, 210, 210, 0.38)'
              : isDark
                ? `rgba(222, 234, 247, ${0.34 + smoothLevel * 0.3})`
                : `rgba(255, 255, 255, ${0.52 + smoothLevel * 0.25})`;
          ctx.beginPath();
          ctx.ellipse(0, 0, baseRadius * ring.rx, baseRadius * (ring.ry + smoothLevel * 0.12), 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      ctx.restore();

      // 5. Glass rim highlight
      ctx.strokeStyle =
        currentState === 'error'
          ? 'rgba(240, 130, 130, 0.65)'
          : isAdaptive
            ? adaptivePalette.rimRgba(smoothLevel * 0.3)
            : isDark
              ? `rgba(147, 189, 233, ${0.55 + smoothLevel * 0.3})`
              : `rgba(57, 101, 138, ${0.42 + smoothLevel * 0.25})`;
      ctx.lineWidth = isAdaptive ? 1.5 : 1.4;
      ctx.beginPath();
      ctx.arc(cx, cy, baseRadius, 0, Math.PI * 2);
      ctx.stroke();
    };

    const tick = () => {
      if (document.hidden) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      t += 1;
      drawFrame();
      if (!reducedMotion) {
        rafId = requestAnimationFrame(tick);
      }
    };

    drawFrame();
    if (!reducedMotion) {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [adaptivePalette, effectiveTheme, isAdaptive, state]);

  const clampedLevel = Math.max(0, Math.min(1, audioLevel));

  return (
    <div
      className="relative flex items-center justify-center select-none"
      data-voice-orb-state={state}
      data-voice-orb-variant={variant}
      data-voice-orb-palette={isAdaptive ? embedPalette : 'blue-glass'}
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className={sizeClass} />
      {isAdaptive && (
        <svg
          viewBox="0 0 44 28"
          className="pointer-events-none absolute w-[38%] h-[25%] overflow-visible"
        >
          {WAVEFORM_WEIGHTS.map((weight, idx) => {
            const x = 3 + idx * 6;
            const isActive = state === 'listening' || state === 'speaking';
            const factor =
              state === 'muted'
                ? 0.26
                : state === 'error'
                  ? 0.42
                  : state === 'connecting' || state === 'requesting_permission' || state === 'processing'
                    ? 0.55 + (idx % 2 === 0 ? 0.2 : 0)
                    : isActive
                      ? Math.min(1.15, weight * (0.68 + clampedLevel * 0.85))
                      : weight * 0.82;
            const barH = Math.max(4, Math.round(22 * factor));
            const y = (28 - barH) / 2;
            return (
              <rect
                key={idx}
                x={x}
                y={y}
                width="2.7"
                height={barH}
                rx="1.35"
                fill="currentColor"
                className={
                  state === 'error'
                    ? effectiveTheme === 'dark'
                      ? 'text-red-300 opacity-85'
                      : 'text-red-700 opacity-85'
                    : state === 'muted'
                      ? 'text-[var(--text-muted)] opacity-60'
                      : adaptivePalette.waveformClass
                }
                style={{ transition: 'height 110ms ease-out, y 110ms ease-out' }}
              />
            );
          })}
        </svg>
      )}
    </div>
  );
};
