import { useEffect, useRef, useState } from 'react';
import './SplashScreen.css';
const key = 'ayushlm-intro-v1';
const base = (import.meta as any).env?.BASE_URL ? (import.meta as any).env.BASE_URL + 'branding/' : '/branding/';
function shouldShow() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  try { return sessionStorage.getItem(key) !== '1'; } catch { return true; }
}
export default function SplashScreen({ ready = true }: { ready?: boolean }) {
  const [visible, setVisible] = useState(shouldShow);
  const [leaving, setLeaving] = useState(false);
  const [ended, setEnded] = useState(false);
  const [failed, setFailed] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (!visible) return;
    const timeout = window.setTimeout(() => setLeaving(true), 4000);
    return () => window.clearTimeout(timeout);
  }, [visible]);
  useEffect(() => {
    if (!visible || !ready) return;
    if (ended || failed) { setLeaving(true); return; }
    // Do not hold a ready application for the entire branding clip.
    const timeout = window.setTimeout(() => setLeaving(true), 900);
    return () => window.clearTimeout(timeout);
  }, [visible, ready, ended, failed]);
  useEffect(() => {
    if (!leaving) return;
    try { sessionStorage.setItem(key, '1'); } catch { /* storage unavailable */ }
    const timeout = window.setTimeout(() => setVisible(false), 260);
    return () => window.clearTimeout(timeout);
  }, [leaving]);
  useEffect(() => {
    if (!visible) return;
    video.current?.play().catch(() => setFailed(true));
  }, [visible]);
  if (!visible) return null;
  return <div className={`ayush-splash ${leaving ? 'ayush-splash--out' : ''}`} role="status" aria-label="AyushLM starting">
    {failed ? <img src={base + 'logo.webp'} alt="" /> : <video ref={video} autoPlay muted playsInline preload="auto" poster={base + 'logo.webp'} onEnded={() => setEnded(true)} onError={() => setFailed(true)} aria-hidden="true">
      <source src={base + 'intro.webm'} type="video/webm" />
      <source src={base + 'intro.mp4'} type="video/mp4" />
    </video>}
    <button type="button" onClick={() => setLeaving(true)}>Skip intro</button>
  </div>;
}
