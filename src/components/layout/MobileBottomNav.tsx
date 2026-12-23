import React, { useState } from 'react';
import {
  FileText,
  Home,
  Menu,
  Plus,
  Sparkles,
  Target,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import { NavigationSectionId } from '../../types/gelob';

interface MobileBottomNavProps {
  activeSection: NavigationSectionId;
  onSelectSection: (section: NavigationSectionId) => void;
  onOpenMoreMenu: () => void;
  onCreateNewCampaign: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeSection,
  onSelectSection,
  onOpenMoreMenu,
  onCreateNewCampaign,
}) => {
  const [createSheetOpen, setCreateSheetOpen] = useState(false);

  const isHome = activeSection === 'panel-principal';
  const isCampaigns =
    activeSection === 'mis-campanas' ||
    activeSection === 'meta-ads-central' ||
    activeSection === 'google-ads';
  const isLeads =
    activeSection === 'crm' ||
    activeSection === 'audiencias' ||
    activeSection === 'centro-captacion' ||
    activeSection === 'formularios';

  return (
    <>
      {createSheetOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex items-end bg-slate-950/65 backdrop-blur-[2px]"
          onClick={() => setCreateSheetOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Crear nuevo en GELOB"
        >
          <div
            className="w-full rounded-t-2xl border-t border-slate-200 dark:border-[#1e2d4a] bg-white dark:bg-[#0e1629] p-5 pb-8 space-y-3 gelob-enter"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  ¿Qué querés crear?
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Elegí un punto de partida guiado.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateSheetOpen(false)}
                aria-label="Cerrar menú crear"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-[#131e36]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setCreateSheetOpen(false);
                  onCreateNewCampaign();
                }}
                className="flex items-center gap-3 p-3.5 rounded-xl bg-blue-600 text-white text-left"
              >
                <Target className="h-5 w-5 shrink-0" />
                <div>
                  <div className="text-sm font-semibold">Nueva campaña publicitaria</div>
                  <div className="text-xs text-blue-100">Meta Ads, Google Ads o combinada paso a paso</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreateSheetOpen(false);
                  onSelectSection('estudio-publicitario');
                }}
                className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-[#1e2d4a] bg-slate-50 dark:bg-[#131e36] text-left"
              >
                <Wand2 className="h-5 w-5 text-blue-500 shrink-0" />
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    Abrir Creative Studio
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Piezas, ilustraciones gratis, foto y video WebM
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreateSheetOpen(false);
                  onSelectSection('lector-documentos');
                }}
                className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-[#1e2d4a] bg-slate-50 dark:bg-[#131e36] text-left"
              >
                <FileText className="h-5 w-5 text-emerald-500 shrink-0" />
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    Cargar producto o dossier con IA
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Subí PDF, Word, Excel o imágenes
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreateSheetOpen(false);
                  onSelectSection('hacelo-por-mi');
                }}
                className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-[#1e2d4a] bg-slate-50 dark:bg-[#131e36] text-left"
              >
                <Sparkles className="h-5 w-5 text-amber-500 shrink-0" />
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    Empezar conversando con IA
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Contanos tu objetivo en tus palabras
                  </div>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      <nav
        aria-label="Navegación inferior móvil"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-16 border-t border-slate-200 dark:border-[#1e2d4a] bg-white/95 dark:bg-[#0e1629]/95 backdrop-blur-md grid grid-cols-5 items-center px-1"
      >
        <button
          type="button"
          onClick={() => onSelectSection('panel-principal')}
          className={`flex flex-col items-center justify-center gap-0.5 h-12 rounded-xl text-[11px] font-medium transition-colors ${
            isHome
              ? 'text-blue-600 dark:text-blue-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Home className="h-5 w-5" />
          <span>Inicio</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectSection('mis-campanas')}
          className={`flex flex-col items-center justify-center gap-0.5 h-12 rounded-xl text-[11px] font-medium transition-colors ${
            isCampaigns
              ? 'text-blue-600 dark:text-blue-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Target className="h-5 w-5" />
          <span>Campañas</span>
        </button>

        <button
          type="button"
          onClick={() => setCreateSheetOpen(true)}
          aria-label="Crear nuevo"
          className="flex flex-col items-center justify-center gap-0.5 h-12 text-[11px] font-semibold text-blue-600 dark:text-blue-400"
        >
          <span className="flex h-8 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
            <Plus className="h-5 w-5" />
          </span>
          <span>Crear</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectSection('crm')}
          className={`flex flex-col items-center justify-center gap-0.5 h-12 rounded-xl text-[11px] font-medium transition-colors ${
            isLeads
              ? 'text-blue-600 dark:text-blue-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Users className="h-5 w-5" />
          <span>Leads</span>
        </button>

        <button
          type="button"
          onClick={onOpenMoreMenu}
          className="flex flex-col items-center justify-center gap-0.5 h-12 rounded-xl text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
        >
          <Menu className="h-5 w-5" />
          <span>Más</span>
        </button>
      </nav>
    </>
  );
};
