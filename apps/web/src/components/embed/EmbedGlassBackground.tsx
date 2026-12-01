import React from 'react';
import { useTheme } from '../../context/ThemeContext';
import type { EmbedPaletteId } from '../../utils/embed';

interface WavePalette {
  edgeStrong: string;
  edgeSoft: string;
  edgeOpacityStrong: number;
  edgeOpacitySoft: number;
  veilTop: string;
  veilTopOpacity: number;
  veilFade: string;
  horizonPrimary: string;
  horizonSecondary: string;
}

const WAVE_PALETTES: Record<EmbedPaletteId, WavePalette> = {
  dark: {
    edgeStrong: '#98dce4',
    edgeSoft: '#78b8c0',
    edgeOpacityStrong: 0.52,
    edgeOpacitySoft: 0.22,
    veilTop: '#78b8c0',
    veilTopOpacity: 0.11,
    veilFade: '#050d10',
    horizonPrimary: 'rgba(136, 204, 212, 0.24)',
    horizonSecondary: 'rgba(120, 184, 192, 0.16)',
  },
  light: {
    edgeStrong: '#2c747e',
    edgeSoft: '#4a939e',
    edgeOpacityStrong: 0.32,
    edgeOpacitySoft: 0.14,
    veilTop: '#58a3ad',
    veilTopOpacity: 0.12,
    veilFade: '#eaf2f3',
    horizonPrimary: 'rgba(44, 116, 126, 0.22)',
    horizonSecondary: 'rgba(44, 116, 126, 0.15)',
  },
  green: {
    edgeStrong: '#4ee896',
    edgeSoft: '#2cd47e',
    edgeOpacityStrong: 0.46,
    edgeOpacitySoft: 0.19,
    veilTop: '#2cd47e',
    veilTopOpacity: 0.1,
    veilFade: '#020805',
    horizonPrimary: 'rgba(78, 232, 150, 0.22)',
    horizonSecondary: 'rgba(44, 212, 126, 0.14)',
  },
  red: {
    edgeStrong: '#f26370',
    edgeSoft: '#dc2a3a',
    edgeOpacityStrong: 0.48,
    edgeOpacitySoft: 0.2,
    veilTop: '#e03e4c',
    veilTopOpacity: 0.1,
    veilFade: '#060304',
    horizonPrimary: 'rgba(242, 99, 112, 0.23)',
    horizonSecondary: 'rgba(220, 42, 58, 0.15)',
  },
  times: {
    edgeStrong: '#3b352d',
    edgeSoft: '#6a6052',
    edgeOpacityStrong: 0.24,
    edgeOpacitySoft: 0.11,
    veilTop: '#6b6154',
    veilTopOpacity: 0.08,
    veilFade: '#f4efe4',
    horizonPrimary: 'rgba(38, 35, 31, 0.19)',
    horizonSecondary: 'rgba(90, 80, 65, 0.13)',
  },
};

/**
 * Subtle layered SVG glass waves and specular edge highlights rendered inside
 * the `/embed` outer curved glass frame, adapting cleanly to all 5 shared palettes.
 */
export const EmbedGlassBackground: React.FC = () => {
  const { embedPalette, animatedBackground } = useTheme();
  const cfg = WAVE_PALETTES[embedPalette] ?? WAVE_PALETTES.dark;
  const waveGroupClass = animatedBackground ? 'embed-wave-animated' : '';

  return (
    <div
      aria-hidden="true"
      data-embed-glass-bg={embedPalette}
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
      style={{ zIndex: 0 }}
    >
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
        className={`w-full h-full ${waveGroupClass}`}
      >
        <defs>
          <linearGradient id="ayush-embed-edge-left" x1="0%" y1="50%" x2="100%" y2="50%">
            <stop offset="0%" stopColor={cfg.edgeStrong} stopOpacity={cfg.edgeOpacityStrong} />
            <stop offset="55%" stopColor={cfg.edgeSoft} stopOpacity={cfg.edgeOpacitySoft} />
            <stop offset="100%" stopColor={cfg.edgeSoft} stopOpacity="0" />
          </linearGradient>
          <linearGradient id="ayush-embed-edge-right" x1="100%" y1="50%" x2="0%" y2="50%">
            <stop offset="0%" stopColor={cfg.edgeStrong} stopOpacity={cfg.edgeOpacityStrong} />
            <stop offset="55%" stopColor={cfg.edgeSoft} stopOpacity={cfg.edgeOpacitySoft} />
            <stop offset="100%" stopColor={cfg.edgeSoft} stopOpacity="0" />
          </linearGradient>
          <linearGradient id="ayush-embed-veil-top" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={cfg.veilTop} stopOpacity={cfg.veilTopOpacity} />
            <stop offset="60%" stopColor={cfg.veilTop} stopOpacity="0.02" />
            <stop offset="100%" stopColor={cfg.veilFade} stopOpacity="0" />
          </linearGradient>
          <linearGradient id="ayush-embed-veil-mid" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={cfg.veilTop} stopOpacity={cfg.veilTopOpacity} />
            <stop offset="100%" stopColor={cfg.veilFade} stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Upper-left sweeping glass sheet */}
        <path
          d="M-40,140 C190,115 380,195 610,335 L-40,390 Z"
          fill="url(#ayush-embed-veil-top)"
          opacity="0.72"
        />
        <path
          d="M-40,140 C190,115 380,195 610,335"
          fill="none"
          stroke="url(#ayush-embed-edge-left)"
          strokeWidth="1.2"
        />

        {/* Upper-right sweeping glass fold */}
        <path
          d="M1480,75 C1215,90 1055,175 885,305 L1480,320 Z"
          fill="url(#ayush-embed-veil-top)"
          opacity="0.78"
        />
        <path
          d="M1480,75 C1215,90 1055,175 885,305"
          fill="none"
          stroke="url(#ayush-embed-edge-right)"
          strokeWidth="1.25"
        />

        {/* Secondary upper-left diagonal shimmer leading in toward frame */}
        <path
          d="M-30,368 C115,280 265,248 450,276"
          fill="none"
          stroke="url(#ayush-embed-edge-left)"
          strokeWidth="1.1"
          opacity="0.85"
        />

        {/* Mid-horizon left and right liquid glass ribbons converging subtly behind the orb */}
        <path
          d="M-40,352 C175,342 300,282 462,282 C618,282 652,366 720,366 C788,366 842,272 1035,272 C1215,272 1320,335 1480,342 L1480,520 L-40,520 Z"
          fill="url(#ayush-embed-veil-mid)"
          opacity="0.55"
        />
        <path
          d="M-40,352 C175,342 300,282 462,282 C618,282 652,366 720,366 C788,366 842,272 1035,272 C1215,272 1320,335 1480,342"
          fill="none"
          stroke={cfg.horizonPrimary}
          strokeWidth="1.25"
        />

        {/* Twin lower intersecting horizon crest */}
        <path
          d="M-40,315 C140,382 325,408 535,345 C655,309 790,328 965,372 C1150,418 1315,355 1480,295"
          fill="none"
          stroke={cfg.horizonSecondary}
          strokeWidth="1.05"
        />

        {/* Bottom subtle corner framing arcs */}
        <path
          d="M-40,710 C130,735 280,805 460,920 L-40,920 Z"
          fill="url(#ayush-embed-veil-mid)"
          opacity="0.4"
        />
        <path
          d="M1480,700 C1290,725 1135,795 975,920 L1480,920 Z"
          fill="url(#ayush-embed-veil-mid)"
          opacity="0.45"
        />
        <path
          d="M1480,700 C1290,725 1135,795 975,920"
          fill="none"
          stroke="url(#ayush-embed-edge-right)"
          strokeWidth="1.0"
          opacity="0.6"
        />
      </svg>
    </div>
  );
};
