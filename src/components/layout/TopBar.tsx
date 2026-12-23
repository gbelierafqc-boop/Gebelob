import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Bell,
  Check,
  Info,
  Loader2,
  Menu,
  Search,
  Sparkles,
  UserCircle2,
} from 'lucide-react';
import { NAVIGATION_ITEMS } from '../../config/navigation';
import {
  AutosaveStatus,
  ExperienceProfileMode,
  LanguageCode,
  NavigationSectionId,
  UserProfileMode,
  WorkspaceGuidanceMode,
} from '../../types/gelob';

export interface TopBarNotification {
  id: string;
  severity: 'info' | 'warning' | 'error';
  title: string;
  description: string;
  targetSection: NavigationSectionId;
}

interface TopBarProps {
  activeSection: NavigationSectionId;
  profileMode: UserProfileMode;
  experienceProfile?: ExperienceProfileMode;
  guidanceMode?: WorkspaceGuidanceMode;
  activeProjectTitle?: string | null;
  autosaveStatus?: AutosaveStatus;
  language?: LanguageCode;
  userEmail?: string | null;
  notifications?: TopBarNotification[];
  onOpenMobileMenu: () => void;
  onQuickAssistant: () => void;
  onOpenGlobalSearch?: () => void;
  onNavigateSection?: (section: NavigationSectionId) => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeSection,
  profileMode,
  experienceProfile = profileMode,
  guidanceMode = 'guiado',
  activeProjectTitle = null,
  autosaveStatus = 'idle',
  userEmail = null,
  notifications = [],
  onOpenMobileMenu,
  onQuickAssistant,
  onOpenGlobalSearch,
  onNavigateSection,
}) => {
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!notifOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [notifOpen]);

  const currentItem = NAVIGATION_ITEMS.find((item) => item.id === activeSection);
  const currentTitle =
    experienceProfile === 'inversor' && currentItem?.id === 'oportunidades'
      ? 'Explorar oportunidades'
      : currentItem?.id === 'estudio-publicitario'
        ? 'Creative Studio'
        : currentItem?.label ?? 'Inicio';

  const urgentCount = notifications.filter((n) => n.severity !== 'info').length;
  const totalCount = notifications.length;

  return (
    <header className="h-16 bg-white/95 dark:bg-[#0e1629]/95 backdrop-blur-md border-b border-slate-200 dark:border-[#1e2d4a] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 sticky top-0 z-30">
      {/* Left: Mobile Menu + Breadcrumb */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Abrir menú de navegación"
          className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2 text-sm min-w-0">
          <span className="font-display font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
            GELOB
          </span>
          <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
            /
          </span>
          <span className="text-slate-700 dark:text-slate-200 font-medium truncate">
            {currentTitle}
          </span>
          {activeProjectTitle && (
            <>
              <span className="hidden xl:inline text-slate-300 dark:text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="hidden xl:inline text-xs text-slate-500 dark:text-slate-400 truncate max-w-[180px]">
                {activeProjectTitle}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Center / Search trigger on md+ */}
      {onOpenGlobalSearch && (
        <button
          type="button"
          onClick={onOpenGlobalSearch}
          className="hidden md:flex items-center gap-2.5 flex-1 max-w-sm h-9 px-3 rounded-xl border border-slate-200 dark:border-[#1e2d4a] bg-slate-50 hover:bg-slate-100 dark:bg-[#070d1b] dark:hover:bg-[#131e36] text-xs text-slate-500 dark:text-slate-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          aria-label="Abrir buscador global"
        >
          <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span className="truncate flex-1 text-left">Buscar campañas, leads, productos…</span>
          <kbd className="font-mono-tabular text-[10px] px-1.5 py-0.5 rounded bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] text-slate-400 shrink-0">
            ⌘K
          </kbd>
        </button>
      )}

      {/* Right: Autosave + Mobile Search + Notifications + AI + Profile */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {autosaveStatus !== 'idle' && (
          <span
            className={`hidden sm:inline-flex items-center gap-1.5 text-xs whitespace-nowrap shrink-0 mr-1 ${
              autosaveStatus === 'error'
                ? 'text-rose-600 dark:text-rose-400'
                : autosaveStatus === 'guardando' || autosaveStatus === 'pendiente'
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-slate-500 dark:text-slate-400'
            }`}
            aria-live="polite"
          >
            {autosaveStatus === 'guardando' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : autosaveStatus === 'error' ? (
              <AlertCircle className="h-3.5 w-3.5" />
            ) : autosaveStatus === 'guardado' ? (
              <Check className="h-3.5 w-3.5 text-emerald-500" />
            ) : null}
            <span className="hidden lg:inline">
              {autosaveStatus === 'guardando'
                ? 'Guardando…'
                : autosaveStatus === 'guardado'
                  ? 'Guardado'
                  : autosaveStatus === 'pendiente'
                    ? 'Pendiente'
                    : 'Error'}
            </span>
          </span>
        )}

        {onOpenGlobalSearch && (
          <button
            type="button"
            onClick={onOpenGlobalSearch}
            aria-label="Buscar en GELOB"
            className="md:hidden h-9 w-9 inline-flex items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-[#131e36] transition-colors"
          >
            <Search className="h-4 w-4" />
          </button>
        )}

        {/* Real Notifications Popover */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            aria-label="Notificaciones y alertas"
            aria-expanded={notifOpen}
            className="relative h-9 w-9 inline-flex items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-[#131e36] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <Bell className="h-4 w-4" />
            {totalCount > 0 && (
              <span
                className={`absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full text-[10px] font-semibold flex items-center justify-center text-white font-mono-tabular ${
                  urgentCount > 0 ? 'bg-amber-500' : 'bg-blue-600'
                }`}
              >
                {totalCount > 9 ? '9+' : totalCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div
              role="menu"
              aria-label="Centro de notificaciones"
              className="fixed sm:absolute right-4 sm:right-0 top-[68px] sm:top-full sm:mt-2 w-[calc(100vw-2rem)] sm:w-80 rounded-2xl border border-slate-200 dark:border-[#1e2d4a] bg-white dark:bg-[#0e1629] shadow-xl overflow-hidden z-50 gelob-enter"
            >
              <div className="px-4 py-3 border-b border-slate-100 dark:border-[#1e2d4a] flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900 dark:text-white">
                  Alertas y recomendaciones
                </span>
                <span className="text-[11px] font-mono-tabular text-slate-400">
                  {totalCount} activa{totalCount === 1 ? '' : 's'}
                </span>
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-[#1e2d4a]/70">
                {notifications.length === 0 ? (
                  <div className="px-4 py-8 text-center space-y-1.5">
                    <Check className="h-5 w-5 text-emerald-500 mx-auto" />
                    <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                      Todo al día
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      No hay alertas pendientes en tu espacio.
                    </p>
                  </div>
                ) : (
                  notifications.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        onNavigateSection?.(item.targetSection);
                      }}
                      className="w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-[#131e36] transition-colors flex items-start gap-2.5 group"
                    >
                      {item.severity === 'error' ? (
                        <AlertCircle className="h-4 w-4 text-rose-500 shrink-0 mt-0.5" />
                      ) : item.severity === 'warning' ? (
                        <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                      ) : (
                        <Info className="h-4 w-4 text-blue-500 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="text-xs font-medium text-slate-900 dark:text-white leading-snug">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                          {item.description}
                        </div>
                      </div>
                      <ArrowRight className="h-3.5 w-3.5 text-slate-400 opacity-0 group-hover:opacity-100 shrink-0 mt-0.5 transition-opacity" />
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* AI Assistant Trigger */}
        <button
          type="button"
          onClick={onQuickAssistant}
          className="inline-flex items-center gap-1.5 h-9 px-3 sm:px-3.5 text-xs sm:text-sm font-medium rounded-xl bg-blue-600 hover:bg-blue-700 text-white transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0e1629]"
        >
          <Sparkles className="h-4 w-4 shrink-0" />
          <span className="hidden sm:inline">
            {guidanceMode === 'guiado' ? 'Asistente IA' : 'Copiloto IA'}
          </span>
          <span className="sm:hidden">IA</span>
        </button>

        {/* Profile / Settings button */}
        <button
          type="button"
          onClick={() => onNavigateSection?.('organizacion-saas')}
          title={userEmail ? `Cuenta: ${userEmail}` : 'Configuración y cuenta'}
          aria-label="Abrir configuración y cuenta"
          className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-[#1e2d4a] bg-slate-50 hover:bg-slate-100 dark:bg-[#070d1b] dark:hover:bg-[#131e36] text-slate-700 dark:text-slate-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          {userEmail ? (
            <span className="text-xs font-semibold text-blue-600 dark:text-blue-400 uppercase">
              {userEmail[0]}
            </span>
          ) : (
            <UserCircle2 className="h-4 w-4" />
          )}
        </button>
      </div>
    </header>
  );
};
