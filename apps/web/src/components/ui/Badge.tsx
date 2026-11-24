import React from 'react';

export interface BadgeProps {
  children: React.ReactNode;
  variant?: 'neutral' | 'success' | 'warning' | 'error' | 'outline';
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({ children, variant = 'neutral', className = '' }) => {
  const variants = {
    neutral: 'bg-neutral-800 text-neutral-300 border border-neutral-700/60',
    success: 'bg-emerald-950/40 text-emerald-300 border border-emerald-800/50',
    warning: 'bg-amber-950/40 text-amber-300 border border-amber-800/50',
    error: 'bg-red-950/40 text-red-300 border border-red-800/50',
    outline: 'border border-[var(--border-glass)] text-[var(--text-secondary)]',
  };

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${variants[variant]} ${className}`}
    >
      {children}
    </span>
  );
};
