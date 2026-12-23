import React from 'react';

interface GelobMarkProps {
  size?: number;
  className?: string;
}

export const GelobAppIcon: React.FC<GelobMarkProps> = ({ size = 32, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 36 36"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className={className}
  >
    <rect
      width="36"
      height="36"
      rx="9"
      className="fill-slate-900 dark:fill-blue-600"
    />
    {/* Precision orbital / commercial radar geometry forming an open G vector */}
    <path
      d="M25.5 13.25C23.9 10.65 21.1 9 17.9 9C12.98 9 9 13.03 9 18C9 22.97 12.98 27 17.9 27C22.42 27 26.15 23.62 26.72 19.2H18.4"
      stroke="#FFFFFF"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M22.2 19.2L26.72 19.2"
      stroke="#93C5FD"
      strokeWidth="2.6"
      strokeLinecap="round"
    />
    <circle cx="18" cy="18" r="2.2" fill="#60A5FA" />
  </svg>
);

export const GelobWordmark: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <div className="flex items-center gap-3 min-w-0">
    <GelobAppIcon size={32} className="shrink-0" />
    {!compact && (
      <span className="flex flex-col whitespace-nowrap">
        <span className="font-display text-lg leading-tight font-bold tracking-tight text-slate-900 dark:text-slate-50">
          GELOB
        </span>
        <span className="text-xs leading-tight font-medium text-slate-600 dark:text-slate-300">
          by <span className="font-semibold text-red-600 dark:text-red-400">RED LEAD</span>
        </span>
      </span>
    )}
  </div>
);
