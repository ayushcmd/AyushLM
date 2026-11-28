> Historical V1.0 source asset kit. The V1.5 production application uses direct startup and excludes the intro component and videos.

# AyushLM splash screen
Copy `public/branding` and `src/components/SplashScreen.*` into your React + TypeScript + Vite project. No additional packages needed.

In App.tsx:
```tsx
import SplashScreen from './components/SplashScreen';

export default function App() {
  return <>
    {/* Your existing application */}
    <SplashScreen ready={true} />
  </>;
}
```
Pass your actual app readiness flag instead of `true` if available. The app mounts behind the splash. The default exits shortly after readiness rather than forcing the whole video; to play the full clip, remove the 900 ms timer in the second effect, keeping the 4 second safety timeout and skip button. The video itself lasts 3.5 seconds. Session storage prevents replay on refresh in the same tab. Reduced-motion users skip it. To test again, run `sessionStorage.removeItem('ayushlm-intro-v1'); location.reload()` in the browser console.

The supplied animation uses the original logo image, eased image deformation and a crossfade to a gradient wordmark. It is a 2D approximation, not a ray-traced liquid-glass morph. No audio. Browser integration has not been tested in your actual application.
