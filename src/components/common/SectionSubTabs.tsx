import React from 'react';
import { NavigationSectionId } from '../../types/gelob';

export interface SubTabItem {
  id: NavigationSectionId;
  label: string;
}

interface SectionSubTabsProps {
  tabs: SubTabItem[];
  activeSection: NavigationSectionId;
  onSelectSection: (section: NavigationSectionId) => void;
  ariaLabel: string;
}

export const SectionSubTabs: React.FC<SectionSubTabsProps> = ({
  tabs,
  activeSection,
  onSelectSection,
  ariaLabel,
}) => {
  return (
    <div className="bg-white dark:bg-[#0e1629] border-b border-slate-200 dark:border-[#1e2d4a]">
      <nav
        aria-label={ariaLabel}
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center gap-1 overflow-x-auto"
      >
        {tabs.map((tab) => {
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectSection(tab.id)}
              className={`px-3.5 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400 dark:border-blue-400'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
};
