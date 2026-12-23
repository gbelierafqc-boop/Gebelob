import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  ClipboardList,
  Compass,
  Megaphone,
  Search,
  Target,
  Users,
  X,
} from 'lucide-react';
import { NAVIGATION_ITEMS } from '../../config/navigation';
import {
  AdCampaignRecord,
  NavigationSectionId,
  OpportunityRecord,
  OrganizationLeadRecord,
  SmartFormRecord,
} from '../../types/gelob';
import { CampaignBlueprint } from '../../utils/campaignBlueprint';

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
  opportunities: OpportunityRecord[];
  campaigns: AdCampaignRecord[];
  blueprints: CampaignBlueprint[];
  leads: OrganizationLeadRecord[];
  smartForms: SmartFormRecord[];
  onNavigateSection: (section: NavigationSectionId) => void;
  onSelectProject?: (projectId: string) => void;
  onContinueBlueprint?: (blueprintId: string) => void;
}

interface SearchEntry {
  id: string;
  category: 'Herramientas' | 'Productos y servicios' | 'Campañas' | 'Leads' | 'Formularios';
  title: string;
  subtitle: string;
  action: () => void;
}

const CATEGORY_ICON: Record<SearchEntry['category'], React.ComponentType<{ className?: string }>> = {
  Herramientas: Compass,
  'Productos y servicios': Briefcase,
  Campañas: Target,
  Leads: Users,
  Formularios: ClipboardList,
};

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  open,
  onClose,
  opportunities,
  campaigns,
  blueprints,
  leads,
  smartForms,
  onNavigateSection,
  onSelectProject,
  onContinueBlueprint,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    const t = window.setTimeout(() => inputRef.current?.focus(), 40);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const allEntries = useMemo<SearchEntry[]>(() => {
    const entries: SearchEntry[] = [];

    NAVIGATION_ITEMS.filter((i) => i.showInPrimaryNav !== false).forEach((item) => {
      entries.push({
        id: `nav_${item.id}`,
        category: 'Herramientas',
        title: item.label,
        subtitle: item.shortDescription,
        action: () => {
          onNavigateSection(item.id);
          onClose();
        },
      });
    });

    opportunities.forEach((o) => {
      entries.push({
        id: `opp_${o.id}`,
        category: 'Productos y servicios',
        title: o.title,
        subtitle: `${o.opportunityType} · ${o.subSector || o.sectorId}`,
        action: () => {
          onSelectProject?.(o.id);
          onNavigateSection('oportunidades');
          onClose();
        },
      });
    });

    blueprints.forEach((bp) => {
      entries.push({
        id: `bp_${bp.id}`,
        category: 'Campañas',
        title: bp.title,
        subtitle: `Borrador guiado · ${bp.strategy.channelChoice}`,
        action: () => {
          if (onContinueBlueprint) onContinueBlueprint(bp.id);
          else onNavigateSection('mis-campanas');
          onClose();
        },
      });
    });

    campaigns.forEach((c) => {
      entries.push({
        id: `cmp_${c.id}`,
        category: 'Campañas',
        title: c.name,
        subtitle: `${c.channel} · ${c.status}`,
        action: () => {
          onNavigateSection(c.channel.startsWith('google_') ? 'google-ads' : 'meta-ads-central');
          onClose();
        },
      });
    });

    leads.slice(0, 80).forEach((l) => {
      entries.push({
        id: `lead_${l.id}`,
        category: 'Leads',
        title: l.fullName,
        subtitle: `${l.email || l.phone || 'Sin contacto'} · ${l.pipelineStage}`,
        action: () => {
          onNavigateSection('crm');
          onClose();
        },
      });
    });

    smartForms.forEach((f) => {
      entries.push({
        id: `form_${f.id}`,
        category: 'Formularios',
        title: f.title,
        subtitle: f.active ? 'Activo' : 'Pausado',
        action: () => {
          onNavigateSection('formularios');
          onClose();
        },
      });
    });

    return entries;
  }, [
    blueprints,
    campaigns,
    leads,
    onClose,
    onContinueBlueprint,
    onNavigateSection,
    onSelectProject,
    opportunities,
    smartForms,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? allEntries.filter((e) => `${e.title} ${e.subtitle} ${e.category}`.toLowerCase().includes(q))
      : allEntries.slice(0, 12);
    const grouped = new Map<SearchEntry['category'], SearchEntry[]>();
    for (const item of list.slice(0, 28)) {
      const arr = grouped.get(item.category) ?? [];
      arr.push(item);
      grouped.set(item.category, arr);
    }
    return Array.from(grouped.entries());
  }, [allEntries, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-16 sm:pt-24 bg-slate-950/65 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Buscador global de GELOB"
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-[#1e2d4a] bg-white dark:bg-[#0e1629] shadow-2xl overflow-hidden gelob-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200 dark:border-[#1e2d4a]">
          <Search className="h-4 w-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar productos, campañas, leads, formularios o herramientas..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar buscador"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-[#131e36]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-3 space-y-4">
          {filtered.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <Megaphone className="h-6 w-6 text-slate-400 mx-auto" />
              <p className="text-sm text-slate-600 dark:text-slate-300">
                No se encontraron resultados para &ldquo;{query}&rdquo;.
              </p>
              <p className="text-xs text-slate-400">
                Probá buscando por nombre de producto, campaña, cliente o sección.
              </p>
            </div>
          ) : (
            filtered.map(([category, items]) => {
              const Icon = CATEGORY_ICON[category];
              return (
                <div key={category} className="space-y-1">
                  <div className="px-2.5 py-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    <Icon className="h-3 w-3" />
                    <span>{category}</span>
                  </div>
                  <div className="space-y-0.5">
                    {items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={item.action}
                        className="w-full flex items-center justify-between gap-3 px-3 py-2.5 text-left rounded-xl hover:bg-slate-100 dark:hover:bg-[#131e36] transition-colors group"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                            {item.title}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {item.subtitle}
                          </div>
                        </div>
                        <ArrowRight className="h-3.5 w-3.5 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-slate-100 dark:border-[#1e2d4a] flex items-center justify-between text-[11px] text-slate-400">
          <span>Atajo: Ctrl+K / ⌘K</span>
          <span>Esc para cerrar</span>
        </div>
      </div>
    </div>
  );
};
