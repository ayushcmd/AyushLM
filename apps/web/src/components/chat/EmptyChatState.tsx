import React from 'react';
import { User, Cpu, Code2, Sparkles } from 'lucide-react';

interface EmptyChatStateProps {
  onSelectPrompt: (prompt: string) => void;
}

export const EmptyChatState: React.FC<EmptyChatStateProps> = ({ onSelectPrompt }) => {
  const suggestions = [
    {
      category: 'Identity & Journey',
      icon: <User size={16} className="text-neutral-400" />,
      text: 'Who is Ayush Raj and what is he studying at IIT Patna?',
    },
    {
      category: 'Projects Inventory',
      icon: <Cpu size={16} className="text-neutral-400" />,
      text: 'Give me a detailed point-by-point summary of all his verified projects.',
    },
    {
      category: 'General & Technical',
      icon: <Code2 size={16} className="text-neutral-400" />,
      text: 'Explain how transformer attention works and show a tiny Python snippet.',
    },
    {
      category: 'Creative & Casual',
      icon: <Sparkles size={16} className="text-neutral-400" />,
      text: 'Imagine Ayush Raj builds a billion-dollar AI startup — pitch the story!',
    },
  ];

  return (
    <div className="flex-1 flex flex-col items-center justify-center p-6 text-center max-w-2xl mx-auto space-y-8 animate-in fade-in duration-200">
      <div className="space-y-3 flex flex-col items-center">
        <img
          src="/branding/logo.webp"
          alt="AyushLM"
          className="w-16 h-16 rounded-2xl object-contain shadow-md mb-1 border border-[var(--border-glass)]"
        />
        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          Ask AyushLM Anything
        </h1>
        <p className="text-sm text-[var(--text-secondary)] max-w-md">
          Verified intelligence on Ayush Raj&apos;s work and portfolio, paired with natural general conversation, coding, and reasoning.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
        {suggestions.map((s, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => onSelectPrompt(s.text)}
            className="flex flex-col text-left p-3.5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-glass)] hover:border-[var(--border-glass-hover)] hover:bg-[var(--bg-surface-hover)] transition-all group"
          >
            <div className="flex items-center gap-2 mb-1.5 text-xs font-medium text-[var(--text-secondary)]">
              {s.icon}
              <span>{s.category}</span>
            </div>
            <p className="text-xs text-[var(--text-primary)] leading-relaxed group-hover:text-white transition-colors">
              "{s.text}"
            </p>
          </button>
        ))}
      </div>
    </div>
  );
};
