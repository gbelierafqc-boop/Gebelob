import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  Building2,
  ClipboardList,
  Compass,
  Database,
  FileSearch,
  Globe,
  Inbox,
  Layers,
  LayoutDashboard,
  Megaphone,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PenTool,
  Plug,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Target,
  TrendingUp,
  UserCheck,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import { INTERFACE_TRANSLATIONS, NAVIGATION_ITEMS } from '../../config/navigation';
import {
  ExperienceProfileMode,
  LanguageCode,
  NavigationItem,
  NavigationSectionId,
  OpportunityRecord,
  ThemeMode,
  UserProfileMode,
  WorkspaceGuidanceMode,
} from '../../types/gelob';
import { GelobWordmark } from '../brand/GelobLogo';

interface SidebarProps {
  activeSection: NavigationSectionId;
  onSelectSection: (section: NavigationSectionId) => void;
  profileMode: UserProfileMode;
  experienceProfile?: ExperienceProfileMode;
  guidanceMode?: WorkspaceGuidanceMode;
  onChangeGuidanceMode?: (mode: WorkspaceGuidanceMode) => void;
  opportunities?: OpportunityRecord[];
  activeProjectId?: string;
  onSelectProject?: (projectId: string) => void;
  language?: LanguageCode;
  theme: ThemeMode;
  onToggleTheme: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  userEmail: string | null;
  activeOrgName: string | null;
}

const ICON_MAP: Record<NavigationItem['iconName'], React.ComponentType<{ className?: string }>> = {
  LayoutDashboard,
  Sparkles,
  Briefcase,
  Search,
  Layers,
  Database,
  UserCheck,
  PenTool,
  Megaphone,
  Inbox,
  ClipboardList,
  Users,
  TrendingUp,
  Workflow,
  Plug,
  Building2,
  Compass,
  FileSearch,
  Target,
  Globe,
  Settings,
};

interface SidebarCategory {
  key: string;
  label: string;
  ids: NavigationSectionId[];
}

const SIDEBAR_CATEGORIES: SidebarCategory[] = [
  {
    key: 'centro',
    label: 'Centro de trabajo',
    ids: ['panel-principal', 'oportunidades', 'mis-campanas'],
  },
  {
    key: 'campanas',
    label: 'Campañas y publicidad',
    ids: ['meta-ads-central', 'google-ads', 'audiencias', 'centro-captacion'],
  },
  {
    key: 'creativo',
    label: 'Estudio creativo',
    ids: ['estudio-publicitario'],
  },
  {
    key: 'comercial',
    label: 'Gestión comercial',
    ids: ['crm', 'automatizaciones'],
  },
  {
    key: 'analisis',
    label: 'Análisis',
    ids: ['rentabilidad'],
  },
  {
    key: 'admin',
    label: 'Administración',
    ids: ['integraciones', 'organizacion-saas'],
  },
];

const SUBSECTION_PARENT_MAP: Partial<Record<NavigationSectionId, NavigationSectionId>> = {
  'lector-documentos': 'oportunidades',
  'motor-rubros': 'oportunidades',
  'investigacion-mercado': 'mis-campanas',
  'hacelo-por-mi': 'mis-campanas',
  'director-publicitario': 'meta-ads-central',
  'calificacion-leads': 'audiencias',
  'base-inteligente': 'audiencias',
  formularios: 'centro-captacion',
};

const INVESTOR_SECTIONS = new Set<NavigationSectionId>([
  'panel-principal',
  'oportunidades',
  'mis-campanas',
  'centro-captacion',
  'organizacion-saas',
]);

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  onSelectSection,
  profileMode,
  experienceProfile = profileMode,
  guidanceMode = 'guiado',
  onChangeGuidanceMode,
  opportunities = [],
  activeProjectId = 'all',
  onSelectProject,
  language = 'es',
  theme,
  onToggleTheme,
  mobileOpen,
  onCloseMobile,
  collapsed = false,
  onToggleCollapse,
  userEmail,
  activeOrgName,
}) => {
  const t = INTERFACE_TRANSLATIONS[language] ?? INTERFACE_TRANSLATIONS.es;
  const [navSearch, setNavSearch] = useState('');

  const highlightedSection = SUBSECTION_PARENT_MAP[activeSection] ?? activeSection;

  const navItemById = useMemo(() => {
    const map = new Map<NavigationSectionId, NavigationItem>();
    NAVIGATION_ITEMS.forEach((item) => {
      if (item.showInPrimaryNav !== false) {
        map.set(item.id, item);
      }
    });
    return map;
  }, []);

  const handleNavigate = (id: NavigationSectionId) => {
    onSelectSection(id);
    onCloseMobile();
  };

  const getDisplayLabel = (item: NavigationItem) => {
    if (experienceProfile === 'inversor' && item.id === 'oportunidades') {
      return 'Explorar oportunidades';
    }
    if (experienceProfile === 'agencia' && item.id === 'organizacion-saas') {
      return 'Cuentas y equipo';
    }
    if (item.id === 'estudio-publicitario') {
      return 'Creative Studio';
    }
    return item.label;
  };

  const renderSidebarContent = (isCompact: boolean) => {
    const normalizedQuery = navSearch.trim().toLowerCase();

    return (
      <div className="flex h-full flex-col bg-white dark:bg-[#0e1629] border-r border-slate-200 dark:border-[#1e2d4a] transition-colors">
        {/* Brand Header */}
        <div
          className={`flex h-16 items-center border-b border-slate-200 dark:border-[#1e2d4a] shrink-0 ${
            isCompact ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <button
            type="button"
            onClick={() => handleNavigate('panel-principal')}
            title="GELOB — Inicio"
            className="flex items-center text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-lg min-w-0"
          >
            {isCompact ? (
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white font-display font-bold text-base shadow-sm">
                G
              </span>
            ) : (
              <GelobWordmark />
            )}
          </button>

          {!isCompact && onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Contraer menú lateral"
              aria-label="Contraer menú lateral"
              className="hidden lg:inline-flex p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-[#131e36] transition-colors"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Cerrar menú lateral"
            className="lg:hidden p-2 -mr-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Expand button when compact */}
        {isCompact && onToggleCollapse && (
          <div className="px-2 pt-3 pb-1 flex justify-center shrink-0">
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Expandir menú lateral"
              aria-label="Expandir menú lateral"
              className="p-2 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-[#131e36] transition-colors"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Quick Search, Mode Switch & Project Context (Expanded only) */}
        {!isCompact && (
          <div className="px-3 pt-3 pb-3 space-y-2.5 border-b border-slate-100 dark:border-[#1e2d4a]/80 shrink-0">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={navSearch}
                onChange={(e) => setNavSearch(e.target.value)}
                placeholder="Filtrar herramientas..."
                aria-label="Filtrar herramientas del menú"
                className="w-full h-8 pl-8 pr-2.5 text-xs rounded-lg border border-slate-200 dark:border-[#1e2d4a] bg-slate-50 dark:bg-[#070d1b] text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              />
            </div>

            {onChangeGuidanceMode && (
              <div
                className="grid grid-cols-2 p-0.5 rounded-lg bg-slate-100 dark:bg-[#070d1b] border border-slate-200/70 dark:border-[#1e2d4a]"
                role="group"
                aria-label="Modalidad de uso"
              >
                <button
                  type="button"
                  onClick={() => onChangeGuidanceMode('guiado')}
                  className={`flex items-center justify-center gap-1.5 py-1.5 px-2 text-xs font-medium rounded-md transition-all whitespace-nowrap ${
                    guidanceMode === 'guiado'
                      ? 'bg-white dark:bg-[#131e36] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                  <span>Guiado</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeGuidanceMode('avanzado')}
                  className={`flex items-center justify-center gap-1.5 py-1.5 px-2 text-xs font-medium rounded-md transition-all whitespace-nowrap ${
                    guidanceMode === 'avanzado'
                      ? 'bg-white dark:bg-[#131e36] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
                  <span>Avanzado</span>
                </button>
              </div>
            )}

            {onSelectProject && (
              <div>
                <label htmlFor="gelob-project-selector" className="sr-only">
                  Proyecto o producto activo
                </label>
                <select
                  id="gelob-project-selector"
                  value={activeProjectId}
                  onChange={(e) => onSelectProject(e.target.value)}
                  className="w-full h-8 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-[#1e2d4a] bg-slate-50 dark:bg-[#070d1b] text-slate-800 dark:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 truncate"
                >
                  <option value="all">Espacio: Todos los proyectos</option>
                  {opportunities.map((opp) => (
                    <option key={opp.id} value={opp.id}>
                      Proyecto: {opp.title}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        {/* Categorized Navigation */}
        <nav
          aria-label="Navegación principal de GELOB"
          className={`flex-1 overflow-y-auto py-3 space-y-4 ${isCompact ? 'px-2' : 'px-3'}`}
        >
          {SIDEBAR_CATEGORIES.map((category) => {
            const items = category.ids
              .map((id) => navItemById.get(id))
              .filter((item): item is NavigationItem => {
                if (!item) return false;
                if (experienceProfile === 'inversor' && !INVESTOR_SECTIONS.has(item.id)) {
                  return false;
                }
                if (normalizedQuery && !isCompact) {
                  const label = getDisplayLabel(item).toLowerCase();
                  return (
                    label.includes(normalizedQuery) ||
                    item.shortDescription.toLowerCase().includes(normalizedQuery)
                  );
                }
                return true;
              });

            if (items.length === 0) return null;

            return (
              <div key={category.key}>
                {!isCompact && (
                  <div className="px-2.5 mb-1.5 text-[10px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                    {category.label}
                  </div>
                )}
                <ul className="space-y-0.5">
                  {items.map((item) => {
                    const Icon = ICON_MAP[item.iconName];
                    const isActive = highlightedSection === item.id;
                    const displayLabel = getDisplayLabel(item);

                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => handleNavigate(item.id)}
                          title={isCompact ? displayLabel : undefined}
                          aria-label={isCompact ? displayLabel : undefined}
                          className={`w-full flex items-center rounded-xl transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                            isCompact
                              ? 'justify-center h-10 w-10 mx-auto'
                              : 'gap-2.5 px-2.5 py-2 text-sm min-h-[38px]'
                          } ${
                            isActive
                              ? 'bg-blue-600 text-white font-medium shadow-xs'
                              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-[#131e36] dark:hover:text-white'
                          }`}
                        >
                          <Icon
                            className={`h-4 w-4 shrink-0 ${
                              isActive ? 'text-white' : 'text-slate-400 dark:text-slate-500'
                            }`}
                          />
                          {!isCompact && (
                            <span className="truncate whitespace-nowrap">{displayLabel}</span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}

          {normalizedQuery &&
            !isCompact &&
            SIDEBAR_CATEGORIES.every((cat) =>
              cat.ids.every((id) => {
                const item = navItemById.get(id);
                if (!item) return true;
                return (
                  !getDisplayLabel(item).toLowerCase().includes(normalizedQuery) &&
                  !item.shortDescription.toLowerCase().includes(normalizedQuery)
                );
              }),
            ) && (
              <p className="px-3 py-4 text-xs text-slate-500 dark:text-slate-400 text-center">
                Sin coincidencias para &ldquo;{navSearch}&rdquo;.
              </p>
            )}
        </nav>

        {/* Bottom Workspace Controls */}
        <div
          className={`border-t border-slate-200 dark:border-[#1e2d4a] shrink-0 space-y-2.5 ${
            isCompact ? 'p-2 flex flex-col items-center' : 'p-3'
          }`}
        >
          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'dark' ? t.themeLight : t.themeDark}
            aria-label={theme === 'dark' ? t.themeLight : t.themeDark}
            className={`flex items-center rounded-xl border border-slate-200 dark:border-[#1e2d4a] bg-slate-50 hover:bg-slate-100 text-slate-700 dark:bg-[#070d1b] dark:hover:bg-[#131e36] dark:text-slate-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
              isCompact ? 'justify-center h-10 w-10' : 'w-full justify-between px-3 py-2 text-xs font-medium'
            }`}
          >
            <span className="flex items-center gap-2 whitespace-nowrap">
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400 shrink-0" />
              ) : (
                <Moon className="h-4 w-4 text-slate-600 shrink-0" />
              )}
              {!isCompact && <span>{theme === 'dark' ? t.themeLight : t.themeDark}</span>}
            </span>
            {!isCompact && (
              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                {theme === 'dark' ? 'Noche' : 'Claro'}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => handleNavigate('organizacion-saas')}
            title={userEmail ?? 'Configuración de cuenta'}
            className={`rounded-xl hover:bg-slate-50 dark:hover:bg-[#131e36] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
              isCompact ? 'h-10 w-10 flex items-center justify-center' : 'w-full text-left px-2.5 py-2'
            }`}
          >
            {isCompact ? (
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-600/15 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400 text-xs font-semibold uppercase">
                {(userEmail?.[0] ?? 'G').toUpperCase()}
              </span>
            ) : (
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600/15 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400 text-xs font-semibold uppercase">
                  {(userEmail?.[0] ?? 'G').toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                    {userEmail ?? 'Sesión no iniciada'}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {activeOrgName
                      ? `${activeOrgName} · ${guidanceMode === 'guiado' ? 'Guiado' : 'Avanzado'}`
                      : 'Ingresar y configurar'}
                  </div>
                </div>
              </div>
            )}
          </button>
        </div>
      </div>
    );
  };

  return (
    <>
      <aside
        className={`hidden lg:block shrink-0 h-screen sticky top-0 transition-[width] duration-200 ease-out ${
          collapsed ? 'w-[72px]' : 'w-[264px]'
        }`}
      >
        {renderSidebarContent(collapsed)}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/65 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-[280px] max-w-[85vw] h-full z-10 gelob-enter">
            {renderSidebarContent(false)}
          </div>
        </div>
      )}
    </>
  );
};
