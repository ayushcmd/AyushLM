import React from 'react';
import { useTheme } from '../../context/ThemeContext';

/**
 * Subtle layered SVG glass waves and specular edge highlights rendered inside
 * the `/embed` outer curved glass frame, replicating the Cyan Glass identity.
 */
export const EmbedGlassBackground: React.FC = () => {
  const { effectiveTheme, animatedBackground } = useTheme();
  const isDark = effectiveTheme === 'dark';

  const waveGroupClass = animatedBackground ? 'embed-wave-animated' : '';

  return (
    <div
      aria-hidden="true"
      data-embed-glass-bg=""
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
      style={{ zIndex: 0 }}
    >
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
        className={`w-full h-full ${waveGroupClass}`}
      >
        <defs>
          <linearGradient id="ayush-cyan-edge-left" x1="0%" y1="50%" x2="100%" y2="50%">
            <stop offset="0%" stopColor={isDark ? '#98dce4' : '#2c747e'} stopOpacity={isDark ? '0.52' : '0.32'} />
            <stop offset="55%" stopColor={isDark ? '#78b8c0' : '#4a939e'} stopOpacity={isDark ? '0.22' : '0.14'} />
            <stop offset="100%" stopColor={isDark ? '#78b8c0' : '#4a939e'} stopOpacity="0" />
          </linearGradient>
          <linearGradient id="ayush-cyan-edge-right" x1="100%" y1="50%" x2="0%" y2="50%">
            <stop offset="0%" stopColor={isDark ? '#98dce4' : '#2c747e'} stopOpacity={isDark ? '0.54' : '0.32'} />
            <stop offset="55%" stopColor={isDark ? '#78b8c0' : '#4a939e'} stopOpacity={isDark ? '0.24' : '0.14'} />
            <stop offset="100%" stopColor={isDark ? '#78b8c0' : '#4a939e'} stopOpacity="0" />
          </linearGradient>
          <linearGradient id="ayush-cyan-veil-top" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={isDark ? '#78b8c0' : '#58a3ad'} stopOpacity={isDark ? '0.11' : '0.12'} />
            <stop offset="60%" stopColor={isDark ? '#0d191d' : '#ffffff'} stopOpacity="0.02" />
            <stop offset="100%" stopColor={isDark ? '#050d10' : '#eaf2f3'} stopOpacity="0" />
          </linearGradient>
          <linearGradient id="ayush-cyan-veil-mid" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={isDark ? '#78b8c0' : '#468e98'} stopOpacity={isDark ? '0.10' : '0.11'} />
            <stop offset="100%" stopColor={isDark ? '#050d10' : '#eaf2f3'} stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Upper-left sweeping glass sheet */}
        <path
          d="M-40,140 C190,115 380,195 610,335 L-40,390 Z"
          fill="url(#ayush-cyan-veil-top)"
          opacity="0.72"
        />
        <path
          d="M-40,140 C190,115 380,195 610,335"
          fill="none"
          stroke="url(#ayush-cyan-edge-left)"
          strokeWidth="1.2"
        />

        {/* Upper-right sweeping glass fold */}
        <path
          d="M1480,75 C1215,90 1055,175 885,305 L1480,320 Z"
          fill="url(#ayush-cyan-veil-top)"
          opacity="0.78"
        />
        <path
          d="M1480,75 C1215,90 1055,175 885,305"
          fill="none"
          stroke="url(#ayush-cyan-edge-right)"
          strokeWidth="1.25"
        />

        {/* Secondary upper-left diagonal shimmer leading in toward frame */}
        <path
          d="M-30,368 C115,280 265,248 450,276"
          fill="none"
          stroke="url(#ayush-cyan-edge-left)"
          strokeWidth="1.1"
          opacity="0.85"
        />

        {/* Mid-horizon left and right liquid glass ribbons converging subtly behind the orb */}
        <path
          d="M-40,352 C175,342 300,282 462,282 C618,282 652,366 720,366 C788,366 842,272 1035,272 C1215,272 1320,335 1480,342 L1480,520 L-40,520 Z"
          fill="url(#ayush-cyan-veil-mid)"
          opacity="0.55"
        />
        <path
          d="M-40,352 C175,342 300,282 462,282 C618,282 652,366 720,366 C788,366 842,272 1035,272 C1215,272 1320,335 1480,342"
          fill="none"
          stroke={isDark ? 'rgba(136, 204, 212, 0.24)' : 'rgba(44, 116, 126, 0.22)'}
          strokeWidth="1.25"
        />

        {/* Twin lower intersecting horizon crest */}
        <path
          d="M-40,315 C140,382 325,408 535,345 C655,309 790,328 965,372 C1150,418 1315,355 1480,295"
          fill="none"
          stroke={isDark ? 'rgba(120, 184, 192, 0.16)' : 'rgba(44, 116, 126, 0.15)'}
          strokeWidth="1.05"
        />

        {/* Bottom subtle corner framing arcs */}
        <path
          d="M-40,710 C130,735 280,805 460,920 L-40,920 Z"
          fill="url(#ayush-cyan-veil-mid)"
          opacity="0.4"
        />
        <path
          d="M1480,700 C1290,725 1135,795 975,920 L1480,920 Z"
          fill="url(#ayush-cyan-veil-mid)"
          opacity="0.45"
        />
        <path
          d="M1480,700 C1290,725 1135,795 975,920"
          fill="none"
          stroke="url(#ayush-cyan-edge-right)"
          strokeWidth="1.0"
          opacity="0.6"
        />
      </svg>
    </div>
  );
};
