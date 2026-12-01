import React, { useEffect, useRef } from 'react';
import { useTheme } from '../../context/ThemeContext';

interface Particle {
  u: number; v: number; clustered: boolean;
  x: number; y: number; vx: number; vy: number;
  size: number; opacity: number; phase: number; color: number;
}

export const AmbientParticles: React.FC<{
  anchorRef: React.RefObject<HTMLImageElement | null>;
  palette?: 'blue' | 'cyan' | 'green' | 'red' | 'times';
  density?: 'normal' | 'sparse';
}> = ({ anchorRef, palette = 'blue', density = 'normal' }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { effectiveTheme } = useTheme();

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    const anchor = anchorRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !host || !anchor || !context) return;

    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const colors =
      palette === 'cyan'
        ? effectiveTheme === 'dark'
          ? ['#3a737c', '#5697a1', '#78b8c0', '#a8d8df', '#d9eff2']
          : ['#2c747e', '#3d8892', '#569ba4', '#78b8c0', '#1e545c']
        : palette === 'green'
          ? ['#18683f', '#209457', '#2cd47e', '#6ee8a8', '#dff7ea']
          : palette === 'red'
            ? ['#6d1820', '#a4222e', '#e03e4c', '#f07c86', '#fbe3e6']
            : palette === 'times'
              ? ['#8b8170', '#696052', '#4a4339', '#2c2823', '#5c5448']
              : effectiveTheme === 'dark'
                ? ['#365779', '#6093c4', '#93bde9', '#b6d2eb', '#d6e7f8']
                : ['#365779', '#426a90', '#507da5', '#6093c4', '#365779'];
    let particles: Particle[] = [];
    let width = 0;
    let height = 0;
    let centerX = 0;
    let centerY = 0;
    let frame = 0;
    let previous = 0;
    let elapsed = 0;
    let pointer: { x: number; y: number; touch: boolean } | null = null;

    const target = (p: Particle) => ({
      x: p.clustered ? centerX + p.u * Math.min(width * .24, 220) : p.u * width,
      y: p.clustered ? centerY + p.v * Math.min(height * .22, 130) : p.v * height,
    });
    const resize = () => {
      const bounds = host.getBoundingClientRect();
      const logo = anchor.getBoundingClientRect();
      centerX = logo.left + logo.width / 2 - bounds.left;
      centerY = logo.top + logo.height / 2 - bounds.top + host.scrollTop;
      width = host.clientWidth;
      height = host.clientHeight;
      const ratio = Math.min(devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      const baseCount = innerWidth < 640 ? 60 : innerWidth < 1024 ? 100 : 200;
      const count = density === 'sparse' ? Math.round(baseCount * 0.42) : baseCount;
      particles = particles.slice(0, count);
      while (particles.length < count) {
        const clustered = Math.random() < .78;
        // Sum of uniforms approximates a soft bell-shaped distribution.
        const gaussian = () => Math.random() + Math.random() + Math.random() - 1.5;
        const p: Particle = {
          u: clustered ? gaussian() : Math.random(), v: clustered ? gaussian() : Math.random(),
          clustered, x: 0, y: 0, vx: 0, vy: 0, size: .8 + Math.random() * 1.7,
          opacity: .20 + Math.random() * .3, phase: Math.random() * Math.PI * 2,
          color: Math.min(4, Math.floor(Math.random() ** 1.5 * 5)),
        };
        Object.assign(p, target(p));
        particles.push(p);
      }
    };
    const clearPointer = () => { pointer = null; };
    const observePointer = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' && event.type === 'pointermove' && !event.buttons) return;
      const bounds = host.getBoundingClientRect();
      pointer = { x: event.clientX - bounds.left, y: event.clientY - bounds.top + host.scrollTop, touch: event.pointerType !== 'mouse' };
    };
    const draw = (time: number) => {
      frame = 0;
      const dt = previous ? Math.min((time - previous) / 1000, .032) : 1 / 60;
      previous = time;
      elapsed += dt;
      context.clearRect(0, 0, width, height);
      const step = dt * 60;
      for (const p of particles) {
        const homeX = p.clustered ? centerX + p.u * Math.min(width * .24, 220) : p.u * width;
        const homeY = p.clustered ? centerY + p.v * Math.min(height * .22, 130) : p.v * height;
        const tx = homeX + Math.sin(elapsed * .3 + p.phase) * 4;
        const ty = homeY + Math.cos(elapsed * .25 + p.phase) * 3;
        p.vx += (tx - p.x) * .012 * step;
        p.vy += (ty - p.y) * .012 * step;
        if (pointer) {
          const dx = p.x - pointer.x;
          const dy = p.y - pointer.y;
          const distance = Math.hypot(dx, dy);
          const radius = pointer.touch ? 75 : 120;
          if (distance < radius) {
            const force = (1 - distance / radius) ** 2 * (pointer.touch ? .45 : .65) * step;
            p.vx += (distance > .01 ? dx / distance : Math.cos(p.phase)) * force;
            p.vy += (distance > .01 ? dy / distance : Math.sin(p.phase)) * force;
          }
        }
        const damping = Math.pow(.86, step);
        p.vx *= damping;
        p.vy *= damping;
        p.x += p.vx * step;
        p.y += p.vy * step;
        context.globalAlpha = p.opacity;
        context.fillStyle = colors[p.color];
        context.beginPath();
        context.arc(p.x, p.y, p.size / 2, 0, Math.PI * 2);
        context.fill();
      }
      frame = requestAnimationFrame(draw);
    };
    const sync = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      previous = 0;
      clearPointer();
      canvas.hidden = motion.matches;
      context.clearRect(0, 0, width, height);
      if (!motion.matches && !document.hidden) frame = requestAnimationFrame(draw);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    observer.observe(anchor);
    resize();
    sync();
    host.addEventListener('pointerdown', observePointer, { passive: true });
    host.addEventListener('pointermove', observePointer, { passive: true });
    host.addEventListener('pointerup', clearPointer, { passive: true });
    host.addEventListener('pointercancel', clearPointer, { passive: true });
    host.addEventListener('pointerleave', clearPointer, { passive: true });
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', sync);
    motion.addEventListener('change', sync);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      host.removeEventListener('pointerdown', observePointer);
      host.removeEventListener('pointermove', observePointer);
      host.removeEventListener('pointerup', clearPointer);
      host.removeEventListener('pointercancel', clearPointer);
      host.removeEventListener('pointerleave', clearPointer);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', sync);
      motion.removeEventListener('change', sync);
    };
  }, [anchorRef, density, effectiveTheme, palette]);

  return <canvas ref={canvasRef} aria-hidden="true" data-ambient-particles=""
    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 0 }} />;
};
