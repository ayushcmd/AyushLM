import React from 'react';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
}

export const Card: React.FC<CardProps> = ({ children, className = '', ...props }) => {
  return (
    <div
      className={`bg-[var(--bg-surface)] border border-[var(--border-glass)] rounded-2xl p-5 shadow-sm hover:border-[var(--border-glass-hover)] transition-all ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};
