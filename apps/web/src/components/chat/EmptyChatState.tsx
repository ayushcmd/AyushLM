import React, { useRef } from 'react';
import { useTheme } from '../../context/ThemeContext';
import { AmbientParticles } from './AmbientParticles';
import { User, Cpu, Code2, Sparkles } from 'lucide-react';

interface EmptyChatStateProps {
  onSelectPrompt: (prompt: string) => void;
}

export const EmptyChatState: React.FC<EmptyChatStateProps> = ({ onSelectPrompt }) => {
  const logoRef = useRef<HTMLImageElement>(null);
  const { animatedBackground } = useTheme();
  const suggestions = [
    {
      category: 'Identity & Journey',
      icon: <User size={16} className="text-[var(--accent)]" />,
      text: 'Who is Ayush Raj and what is he studying at IIT Patna?',
    },
    {
      category: 'Projects Inventory',
      icon: <Cpu size={16} className="text-[var(--accent)]" />,
      text: 'Give me a detailed point-by-point summary of all his verified projects.',
    },
    {
      category: 'General & Technical',
      icon: <Code2 size={16} className="text-[var(--accent)]" />,
      text: 'Explain how transformer attention works and show a tiny Python snippet.',
    },
    {
      category: 'Creative & Casual',
      icon: <Sparkles size={16} className="text-[var(--accent)]" />,
      text: 'Imagine Ayush Raj builds a billion-dollar AI startup — pitch the story!',
    },
  ];

  return (
    <div className="welcome-scroll" style={{ position: "relative", isolation: "isolate" }}>
      {animatedBackground && <AmbientParticles anchorRef={logoRef} />}
      <div className="welcome-content" style={{ position: "relative", zIndex: 1 }}>
        <div className="space-y-3 flex flex-col items-center">
          <img
            ref={logoRef}
            src="/branding/logo.webp"
            alt="AyushLM"
            className="welcome-logo object-contain"
          />
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
            Ask AyushLM Anything
          </h1>
          <p className="text-sm sm:text-base text-[var(--text-secondary)] max-w-xl">
            Verified intelligence on Ayush Raj&apos;s work and portfolio, paired with natural general conversation, coding, and reasoning.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 w-full">
          {suggestions.map((s, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => onSelectPrompt(s.text)}
              className="glass-card suggestion flex flex-col text-left"
            >
              <div className="flex items-center gap-2.5 mb-1 text-sm font-semibold">
                {s.icon}
                <span>{s.category}</span>
              </div>
              <p className="text-sm sm:text-base text-[var(--text-primary)] leading-snug">
                "{s.text}"
              </p>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
