import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Briefcase,
  Building2,
  Check,
  FileText,
  Layers,
  Plug,
  RotateCcw,
  Send,
  Sparkles,
  Target,
  User,
  Users,
  Wand2,
} from 'lucide-react';
import {
  INITIAL_INDUSTRY_SECTORS,
  INTERFACE_TRANSLATIONS,
} from '../../config/navigation';
import {
  AdCampaignRecord,
  CaptureEntryRecord,
  CommercialGoalDraft,
  DirectorPlaybookRecord,
  ExperienceProfileMode,
  ExperienceSessionRecord,
  GovernanceSettingsRecord,
  LanguageCode,
  NavigationSectionId,
  OpportunityRecord,
  OrganizationLeadRecord,
  OrganizationMemberRecord,
  SectorConfigRecord,
  SmartFormRecord,
  UserProfileMode,
} from '../../types/gelob';
import {
  CampaignBlueprint,
  evaluateBlueprintStages,
} from '../../utils/campaignBlueprint';
import {
  detectLostSalesAndOpportunities,
  evaluateCampaignTrafficLights,
} from '../../utils/commercialHealth';
import { detectOutdatedConfigsForOpportunities } from '../../utils/operationalMemorySync';

interface MainDashboardPanelProps {
  profileMode: UserProfileMode;
  experienceProfile?: ExperienceProfileMode;
  language?: LanguageCode;
  onChangeProfileMode: (mode: UserProfileMode) => void;
  onChangeExperienceProfile?: (mode: ExperienceProfileMode) => void;
  goalDraft: CommercialGoalDraft;
  onUpdateGoalDraft: (draft: CommercialGoalDraft) => void;
  onPersistGoalDraft: (draft: CommercialGoalDraft) => Promise<void>;
  onResetGoalDraft: () => void;
  onNavigateSection: (section: NavigationSectionId) => void;
  sectorConfigs?: SectorConfigRecord[];
  opportunities?: OpportunityRecord[];
  campaigns?: AdCampaignRecord[];
  leads?: OrganizationLeadRecord[];
  captures?: CaptureEntryRecord[];
  smartForms?: SmartFormRecord[];
  experienceSessions?: ExperienceSessionRecord[];
  directorPlaybooks?: DirectorPlaybookRecord[];
  governanceSettings?: GovernanceSettingsRecord | null;
  members?: OrganizationMemberRecord[];
  activeOrgName: string | null;
  activeOrgMembersCount: number;
  activeCampaignsCount: number;
  leadsCount: number;
  qualifiedLeadsCount: number;
  dossiersCount: number;
  isSignedIn: boolean;
  canEditBrief: boolean;
  savingBrief: boolean;
  blueprints?: CampaignBlueprint[];
  onCreateNewCampaign?: () => void;
  onContinueBlueprint?: (id: string) => void;
  onOpenAssistant?: () => void;
}

const parseNumericInput = (raw: string): number | null => {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const digitsOnly = trimmed.replace(/[^\d]/g, '');
  if (!digitsOnly) return null;
  const parsed = Number(digitsOnly);
  return Number.isFinite(parsed) ? parsed : null;
};

export const MainDashboardPanel: React.FC<MainDashboardPanelProps> = ({
  profileMode,
  experienceProfile = profileMode,
  language = 'es',
  onChangeProfileMode,
  onChangeExperienceProfile,
  goalDraft,
  onUpdateGoalDraft,
  onPersistGoalDraft,
  onResetGoalDraft,
  onNavigateSection,
  sectorConfigs = [],
  opportunities = [],
  campaigns = [],
  leads = [],
  captures = [],
  smartForms = [],
  experienceSessions = [],
  directorPlaybooks = [],
  governanceSettings = null,
  members = [],
  activeOrgName,
  activeOrgMembersCount,
  activeCampaignsCount,
  leadsCount,
  qualifiedLeadsCount,
  dossiersCount,
  isSignedIn,
  canEditBrief,
  savingBrief,
  blueprints = [],
  onCreateNewCampaign,
  onContinueBlueprint,
  onOpenAssistant,
}) => {
  const t = INTERFACE_TRANSLATIONS[language] ?? INTERFACE_TRANSLATIONS.es;
  const [assistantPrompt, setAssistantPrompt] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);
  const [rangeError, setRangeError] = useState<string | null>(null);
  const [investorCapitalFilter, setInvestorCapitalFilter] = useState<string>('');
  const [dashFilterSector, setDashFilterSector] = useState<string>('todos');
  const [dashFilterOpp, setDashFilterOpp] = useState<string>('todas');
  const [dashFilterChannel, setDashFilterChannel] = useState<string>('todos');
  const [dashFilterOwner, setDashFilterOwner] = useState<string>('todos');
  const [dashFilterDays, setDashFilterDays] = useState<'all' | '7' | '30' | '90'>('all');

  const customSector = sectorConfigs.find((s) => s.id === goalDraft.sectorId) ?? null;

  const selectedSector =
    INITIAL_INDUSTRY_SECTORS.find((s) => s.id === goalDraft.sectorId) ??
    INITIAL_INDUSTRY_SECTORS[0];

  const isFranchise =
    goalDraft.sectorId === 'franquicias' ||
    Boolean(customSector?.category.toLowerCase().includes('franquicia'));
  const isRangeMode =
    isFranchise || Boolean(customSector?.useBudgetRange) || goalDraft.useBudgetRange;

  const validateRange = (minRaw: string, maxRaw: string): string | null => {
    const minVal = parseNumericInput(minRaw);
    const maxVal = parseNumericInput(maxRaw);
    if (minVal !== null && maxVal !== null && minVal > maxVal) {
      return 'El valor mínimo no puede superar al valor máximo.';
    }
    return null;
  };

  const handleSaveBrief = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditBrief) return;
    if (isRangeMode) {
      const error = validateRange(goalDraft.budgetMin, goalDraft.budgetMax);
      if (error) {
        setRangeError(error);
        setSavedNotice(false);
        return;
      }
    }
    setRangeError(null);
    const updatedDraft: CommercialGoalDraft = {
      ...goalDraft,
      updatedAt: new Date().toISOString(),
    };
    await onPersistGoalDraft(updatedDraft);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2400);
  };

  const isEntrepreneur = experienceProfile === 'emprendedor';
  const isAgency = experienceProfile === 'agencia';
  const isInvestor = experienceProfile === 'inversor';

  const activeOpportunitiesForInvestor = useMemo(() => {
    const activeOnly = opportunities.filter((o) => o.status === 'activa');
    const capNum = parseNumericInput(investorCapitalFilter);
    if (capNum === null) return activeOnly;
    return activeOnly.filter((o) => o.mandatoryMinimumCapital <= capNum);
  }, [investorCapitalFilter, opportunities]);

  const hasCustomFilter =
    dashFilterSector !== 'todos' ||
    dashFilterOpp !== 'todas' ||
    dashFilterChannel !== 'todos' ||
    dashFilterOwner !== 'todos' ||
    dashFilterDays !== 'all';

  const filteredCampaigns = useMemo(() => {
    return campaigns.filter((c) => {
      if (dashFilterOpp !== 'todas' && c.linkedOpportunityId !== dashFilterOpp) return false;
      if (dashFilterChannel !== 'todos') {
        const ch = c.channel;
        if (dashFilterChannel === 'manual') return false;
        if (dashFilterChannel === 'whatsapp' && !ch.includes('whatsapp')) return false;
        if (dashFilterChannel === 'instagram' && ch !== 'meta_instagram') return false;
        if (dashFilterChannel === 'facebook' && ch !== 'meta_facebook') return false;
        if (dashFilterChannel === 'formulario' && ch !== 'formulario_web') return false;
        if (dashFilterChannel === 'google' && !ch.startsWith('google_')) return false;
        if (dashFilterChannel === 'tiktok_ads' && ch !== 'tiktok_ads') return false;
        if (dashFilterChannel === 'linkedin_ads' && ch !== 'linkedin_ads') return false;
      }
      return true;
    });
  }, [campaigns, dashFilterChannel, dashFilterOpp]);

  const filteredLeads = useMemo(() => {
    const cutoffMs =
      dashFilterDays === 'all'
        ? 0
        : Date.now() - Number(dashFilterDays) * 24 * 60 * 60 * 1000;
    const adPlatformFilters = new Set(['google', 'tiktok_ads', 'linkedin_ads']);
    const matchingCampaignIds = new Set(filteredCampaigns.map((c) => c.id));
    return leads.filter((l) => {
      if (dashFilterSector !== 'todos' && l.sectorId !== dashFilterSector) return false;
      if (dashFilterOpp !== 'todas' && l.linkedOpportunityId !== dashFilterOpp) return false;
      if (dashFilterChannel !== 'todos') {
        if (adPlatformFilters.has(dashFilterChannel)) {
          if (!l.campaignId || !matchingCampaignIds.has(l.campaignId)) return false;
        } else if (l.originChannel !== dashFilterChannel) {
          return false;
        }
      }
      if (
        dashFilterOwner !== 'todos' &&
        ((l.assignedToEmail || '').trim() || 'sin_asignar') !== dashFilterOwner
      ) {
        return false;
      }
      if (cutoffMs > 0) {
        const ts = Date.parse(l.createdAt || l.updatedAt || '');
        if (!Number.isNaN(ts) && ts < cutoffMs) return false;
      }
      return true;
    });
  }, [
    dashFilterChannel,
    dashFilterDays,
    dashFilterOpp,
    dashFilterOwner,
    dashFilterSector,
    filteredCampaigns,
    leads,
  ]);

  const displayCampaignsCount = hasCustomFilter
    ? filteredCampaigns.length
    : activeCampaignsCount;
  const displayLeadsCount = hasCustomFilter ? filteredLeads.length : leadsCount;
  const displayQualifiedCount = hasCustomFilter
    ? filteredLeads.filter((l) => l.score >= 55).length
    : qualifiedLeadsCount;

  const trafficLights = useMemo(
    () =>
      evaluateCampaignTrafficLights({
        campaigns: filteredCampaigns,
        leads: filteredLeads,
        governanceSettings,
      }),
    [filteredCampaigns, filteredLeads, governanceSettings],
  );

  const lostSalesAlerts = useMemo(
    () =>
      detectLostSalesAndOpportunities({
        leads: filteredLeads,
        captures,
        campaigns: filteredCampaigns,
        opportunities,
      }),
    [captures, filteredCampaigns, filteredLeads, opportunities],
  );

  const driftAlerts = useMemo(
    () =>
      detectOutdatedConfigsForOpportunities({
        opportunities,
        smartForms,
        campaigns,
        experienceSessions,
        directorPlaybooks,
      }),
    [campaigns, directorPlaybooks, experienceSessions, opportunities, smartForms],
  );

  const ownerOptions = useMemo(() => {
    const emails = new Set<string>();
    members.forEach((m) => {
      if (m.email) emails.add(m.email);
    });
    leads.forEach((l) => {
      if (l.assignedToEmail) emails.add(l.assignedToEmail);
    });
    return Array.from(emails);
  }, [leads, members]);

  const handleSelectProfile = (mode: ExperienceProfileMode) => {
    if (onChangeExperienceProfile) {
      onChangeExperienceProfile(mode);
    } else if (mode === 'emprendedor' || mode === 'empresa') {
      onChangeProfileMode(mode);
    }
  };

  const totalAssignedDailyBudget = useMemo(() => {
    const active = filteredCampaigns.filter((c) => c.status !== 'pausada');
    return active.reduce((acc, c) => acc + (Number.isFinite(c.dailyBudget) ? c.dailyBudget : 0), 0);
  }, [filteredCampaigns]);

  const budgetCurrency = filteredCampaigns[0]?.currency || goalDraft.currency || 'USD';
  const totalAlertsCount =
    trafficLights.filter((tl) => tl.color === 'rojo' || tl.color === 'amarillo').length +
    lostSalesAlerts.length +
    driftAlerts.length;

  const prioritizedAlerts = useMemo(() => {
    const items: Array<{
      id: string;
      severity: 'error' | 'warning';
      title: string;
      description: string;
      targetSection: NavigationSectionId;
      cta: string;
    }> = [];

    trafficLights
      .filter((tl) => tl.color === 'rojo' || tl.color === 'amarillo')
      .slice(0, 2)
      .forEach((tl) => {
        items.push({
          id: `tl_${tl.campaignId}`,
          severity: tl.color === 'rojo' ? 'error' : 'warning',
          title: tl.campaignName,
          description: tl.reason,
          targetSection: 'rentabilidad',
          cta: 'Ver analítica',
        });
      });

    lostSalesAlerts.slice(0, 2).forEach((al) => {
      items.push({
        id: `ls_${al.id}`,
        severity: 'warning',
        title: al.title,
        description: al.recommendedAction || al.detail || al.title,
        targetSection: al.targetSection || 'crm',
        cta: 'Resolver',
      });
    });

    driftAlerts.slice(0, 2).forEach((dr) => {
      items.push({
        id: `dr_${dr.id}`,
        severity: 'warning',
        title: `Sincronización pendiente: ${dr.opportunityTitle}`,
        description: dr.driftReason,
        targetSection: 'oportunidades',
        cta: 'Revisar',
      });
    });

    return items.slice(0, 4);
  }, [driftAlerts, lostSalesAlerts, trafficLights]);

  const handleAssistantPromptSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = assistantPrompt.trim().toLowerCase();
    if (!raw) {
      if (onOpenAssistant) onOpenAssistant();
      else onNavigateSection('hacelo-por-mi');
      return;
    }

    if (
      raw.includes('creativ') ||
      raw.includes('diseñ') ||
      raw.includes('video') ||
      raw.includes('foto') ||
      raw.includes('imagen') ||
      raw.includes('banner') ||
      raw.includes('logo')
    ) {
      onNavigateSection('estudio-publicitario');
    } else if (
      raw.includes('dossier') ||
      raw.includes('archivo') ||
      raw.includes('pdf') ||
      raw.includes('excel') ||
      raw.includes('word')
    ) {
      onNavigateSection('lector-documentos');
    } else if (
      raw.includes('franquicia') ||
      raw.includes('producto') ||
      raw.includes('servicio') ||
      raw.includes('oferta')
    ) {
      onNavigateSection('oportunidades');
    } else if (raw.includes('lead') || raw.includes('cliente') || raw.includes('crm') || raw.includes('prospecto')) {
      onNavigateSection('crm');
    } else if (raw.includes('google') || raw.includes('busqueda') || raw.includes('búsqueda') || raw.includes('youtube')) {
      onNavigateSection('google-ads');
    } else if (raw.includes('meta') || raw.includes('facebook') || raw.includes('instagram') || raw.includes('whatsapp')) {
      onNavigateSection('meta-ads-central');
    } else if (raw.includes('analític') || raw.includes('analitic') || raw.includes('resultado') || raw.includes('roi') || raw.includes('gasto')) {
      onNavigateSection('rentabilidad');
    } else if (raw.includes('conectar') || raw.includes('integraci') || raw.includes('pixel')) {
      onNavigateSection('integraciones');
    } else if (raw.includes('campaña') || raw.includes('campana') || raw.includes('lanzar') || raw.includes('publicidad')) {
      if (onCreateNewCampaign) onCreateNewCampaign();
      else onNavigateSection('mis-campanas');
    } else if (onOpenAssistant) {
      onOpenAssistant();
    } else {
      onNavigateSection('hacelo-por-mi');
    }
    setAssistantPrompt('');
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 sm:space-y-8 gelob-enter">
      {/* Inicio SaaS Command Center */}
      <section className="rounded-2xl border border-slate-200 dark:border-[#1e2d4a] bg-white dark:bg-[#0e1629] p-5 sm:p-7 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
              {activeOrgName ? `${activeOrgName} · Centro de comando` : 'GELOB · Centro de comando'}
            </div>
            <h1
              className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white"
              style={{ textWrap: 'balance' }}
            >
              Hola, ¿qué vamos a hacer hoy?
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Escribí lo que necesitás en tus palabras o elegí un acceso rápido para avanzar sin perder tiempo.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateSection('estudio-publicitario')}
              className="inline-flex items-center gap-2 h-10 px-4 text-xs sm:text-sm font-medium rounded-xl border border-slate-200 dark:border-[#1e2d4a] bg-slate-50 hover:bg-slate-100 dark:bg-[#131e36] dark:hover:bg-[#1a2847] text-slate-800 dark:text-slate-100 transition-colors whitespace-nowrap"
            >
              <Wand2 className="h-4 w-4 text-blue-500 shrink-0" />
              <span>Creative Studio</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onCreateNewCampaign ? onCreateNewCampaign() : onNavigateSection('mis-campanas')
              }
              className="inline-flex items-center gap-2 h-10 px-4 text-xs sm:text-sm font-semibold rounded-xl bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap"
            >
              <Target className="h-4 w-4 shrink-0" />
              <span>Nueva campaña</span>
            </button>
          </div>
        </div>

        {/* Natural-Language Asistente GELOB Bar */}
        <form onSubmit={handleAssistantPromptSubmit} className="space-y-2.5">
          <div className="flex items-center gap-2 rounded-2xl border border-slate-200 dark:border-[#1e2d4a] bg-slate-50 dark:bg-[#070d1b] p-2 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/20 transition-all">
            <Sparkles className="h-5 w-5 text-blue-500 ml-2 shrink-0" />
            <input
              type="text"
              value={assistantPrompt}
              onChange={(e) => setAssistantPrompt(e.target.value)}
              placeholder="Ej.: Quiero crear un video para Instagram, subir un PDF de franquicia o revisar mis leads…"
              aria-label="Asistente GELOB"
              className="flex-1 min-w-0 bg-transparent px-1 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors shrink-0"
            >
              <Send className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Ir</span>
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 px-1">
            <span>Sugerencias rápidas:</span>
            <button
              type="button"
              onClick={() => onNavigateSection('estudio-publicitario')}
              className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
            >
              Crear pieza o video gratis
            </button>
            <button
              type="button"
              onClick={() => onNavigateSection('lector-documentos')}
              className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
            >
              Subir dossier PDF
            </button>
            <button
              type="button"
              onClick={() => onNavigateSection('meta-ads-central')}
              className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
            >
              Configurar Meta Ads
            </button>
            <button
              type="button"
              onClick={() => onNavigateSection('google-ads')}
              className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
            >
              Configurar Google Ads
            </button>
          </div>
        </form>

        {/* 6 Visual Quick-Action Cards */}
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
          {[
            {
              key: 'new-campaign',
              title: 'Nueva campaña',
              desc: 'Paso a paso guiado',
              icon: Target,
              accent: 'text-blue-500',
              onClick: () =>
                onCreateNewCampaign ? onCreateNewCampaign() : onNavigateSection('mis-campanas'),
            },
            {
              key: 'studio',
              title: 'Crear contenido',
              desc: 'Diseño, foto y video',
              icon: Wand2,
              accent: 'text-indigo-500',
              onClick: () => onNavigateSection('estudio-publicitario'),
            },
            {
              key: 'products',
              title: 'Mis productos',
              desc: 'Catálogo y archivos',
              icon: Briefcase,
              accent: 'text-emerald-500',
              onClick: () => onNavigateSection('oportunidades'),
            },
            {
              key: 'leads',
              title: 'Mis leads',
              desc: 'Pipeline y scoring',
              icon: Users,
              accent: 'text-sky-500',
              onClick: () => onNavigateSection('crm'),
            },
            {
              key: 'analytics',
              title: 'Analizar resultados',
              desc: 'ROI y conversiones',
              icon: BarChart3,
              accent: 'text-amber-500',
              onClick: () => onNavigateSection('rentabilidad'),
            },
            {
              key: 'integrations',
              title: 'Conectar cuentas',
              desc: 'Meta, Google y más',
              icon: Plug,
              accent: 'text-slate-400',
              onClick: () => onNavigateSection('integraciones'),
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.key}
                type="button"
                onClick={card.onClick}
                className="group text-left rounded-xl border border-slate-200 dark:border-[#1e2d4a] bg-slate-50/70 hover:bg-white hover:border-blue-400 dark:bg-[#131e36]/70 dark:hover:bg-[#131e36] dark:hover:border-blue-500/70 p-3.5 transition-all space-y-2.5 min-h-[96px]"
              >
                <Icon className={`h-5 w-5 ${card.accent}`} />
                <div>
                  <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                    {card.title}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {card.desc}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Honest Real-Activity KPI Strip */}
      <section
        aria-label="Resumen real de actividad"
        className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3"
      >
        {[
          {
            label: 'Campañas activas',
            value: String(displayCampaignsCount),
            hint: `${dossiersCount} dossier${dossiersCount === 1 ? '' : 's'}`,
          },
          {
            label: 'En preparación',
            value: String(blueprints.length),
            hint: blueprints.length > 0 ? 'Borradores guiados' : 'Sin borradores',
          },
          {
            label: 'Leads recibidos',
            value: String(displayLeadsCount),
            hint: 'Capa B privada',
          },
          {
            label: 'Leads calificados',
            value: String(displayQualifiedCount),
            hint: 'Puntaje ≥ 55 pts',
            accent: 'text-emerald-600 dark:text-emerald-400',
          },
          {
            label: 'Presupuesto diario',
            value:
              totalAssignedDailyBudget > 0
                ? `${budgetCurrency} ${totalAssignedDailyBudget.toLocaleString('es-AR')}`
                : '—',
            hint: totalAssignedDailyBudget > 0 ? 'Asignado en activas' : 'Sin pauta activa',
          },
          {
            label: 'Alertas pendientes',
            value: String(totalAlertsCount),
            hint: totalAlertsCount > 0 ? 'Requieren revisión' : 'Todo en orden',
            accent:
              totalAlertsCount > 0
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-slate-900 dark:text-white',
          },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-2xl border border-slate-200 dark:border-[#1e2d4a] bg-white dark:bg-[#0e1629] p-4 space-y-1.5"
          >
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
              {kpi.label}
            </div>
            <div
              className={`font-mono-tabular text-xl sm:text-2xl font-semibold truncate ${
                kpi.accent ?? 'text-slate-900 dark:text-white'
              }`}
            >
              {kpi.value}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {kpi.hint}
            </div>
          </div>
        ))}
      </section>

      {/* Recent Campaigns (with progress bars) + Prioritized Alerts */}
      {(blueprints.length > 0 || campaigns.length > 0 || prioritizedAlerts.length > 0) && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-[#1e2d4a] bg-white dark:bg-[#0e1629] p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Campañas recientes y progreso
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Retomá un borrador o revisá tus campañas cargadas.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateSection('mis-campanas')}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                Ver todas →
              </button>
            </div>

            {blueprints.length === 0 && campaigns.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                Todavía no creaste campañas en este espacio.
              </div>
            ) : (
              <div className="space-y-2.5">
                {blueprints.slice(0, 3).map((bp) => {
                  const ev = evaluateBlueprintStages(bp);
                  return (
                    <button
                      key={bp.id}
                      type="button"
                      onClick={() =>
                        onContinueBlueprint
                          ? onContinueBlueprint(bp.id)
                          : onNavigateSection('mis-campanas')
                      }
                      className="w-full text-left rounded-xl border border-slate-200 dark:border-[#1e2d4a] bg-slate-50/70 hover:border-blue-400 dark:bg-[#131e36]/60 dark:hover:border-blue-500/70 p-3.5 transition-colors space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-slate-900 dark:text-white truncate">
                          {bp.title}
                        </span>
                        <span className="font-mono-tabular text-xs font-semibold text-blue-600 dark:text-blue-400 shrink-0">
                          {ev.overallPct}%
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-200 dark:bg-[#070d1b] overflow-hidden">
                        <div
                          className="h-full bg-blue-600 rounded-full transition-all duration-300"
                          style={{ width: `${ev.overallPct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                        <span>
                          {bp.strategy.channelChoice === 'combinada'
                            ? 'Meta + Google'
                            : bp.strategy.channelChoice === 'meta'
                              ? 'Meta Ads'
                              : 'Google Ads'}{' '}
                          · Borrador guiado
                        </span>
                        <span className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-medium">
                          Continuar <ArrowRight className="h-3 w-3" />
                        </span>
                      </div>
                    </button>
                  );
                })}

                {campaigns.slice(0, Math.max(0, 3 - blueprints.length)).map((cmp) => (
                  <button
                    key={cmp.id}
                    type="button"
                    onClick={() =>
                      onNavigateSection(
                        cmp.channel.startsWith('google_') ? 'google-ads' : 'meta-ads-central',
                      )
                    }
                    className="w-full text-left rounded-xl border border-slate-200 dark:border-[#1e2d4a] bg-slate-50/70 hover:border-blue-400 dark:bg-[#131e36]/60 dark:hover:border-blue-500/70 p-3.5 transition-colors flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {cmp.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {cmp.channel} · {cmp.status.replace(/_/g, ' ')} · {cmp.currency}{' '}
                        {cmp.dailyBudget.toLocaleString('es-AR')}/día
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-[#1e2d4a] bg-white dark:bg-[#0e1629] p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Alertas y recomendaciones
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Acciones priorizadas según datos reales.
                </p>
              </div>
              <span className="font-mono-tabular text-xs text-slate-400">
                {prioritizedAlerts.length}
              </span>
            </div>

            {prioritizedAlerts.length === 0 ? (
              <div className="py-8 text-center space-y-1.5">
                <Check className="h-5 w-5 text-emerald-500 mx-auto" />
                <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  Sin alertas críticas ahora mismo
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Tu catálogo, formularios y campañas están sincronizados.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-[#1e2d4a]">
                {prioritizedAlerts.map((al) => (
                  <div key={al.id} className="py-3 first:pt-0 last:pb-0 flex items-start gap-2.5">
                    {al.severity === 'error' ? (
                      <AlertCircle className="h-4 w-4 text-rose-500 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {al.title}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                        {al.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigateSection(al.targetSection)}
                      className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 mt-0.5"
                    >
                      {al.cta}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Workspace Header & Adaptive 4-Profile Toolbar */}
      <section className="flex flex-col xl:flex-row xl:items-end justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            GELOB · {t.dashboardTagline}
          </div>
          <h2
            className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50"
            style={{ textWrap: 'balance' }}
          >
            {isEntrepreneur
              ? 'Contanos qué necesitás vender y prepará tu estrategia sin conocimientos técnicos.'
              : isAgency
                ? 'Consola avanzada multi-cuenta, atribución, filtros y reglas de automatización.'
                : isInvestor
                  ? 'Explorá oportunidades activas compatibles con tu capital y condiciones.'
                  : 'Inteligencia comercial, captación y calificación de compradores para tu organización.'}
          </h2>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
            {isEntrepreneur
              ? 'Experiencia guiada para emprendedores, comercios y profesionales independientes. Definí tu oferta y visualizá los criterios con los que GELOB filtrará compradores reales.'
              : isAgency
                ? 'Control técnico completo para equipos de marketing y agencias: segmentación granular, costo por comprador calificado, reglas de agentes y gestión multi-marca.'
                : isInvestor
                  ? 'Evaluá franquicias, negocios y proyectos publicados respetando requisitos obligatorios, inversión mínima y disponibilidad real.'
                  : 'Entorno escalable para pymes, cadenas y franquicias con aislamiento por organización, múltiples rubros y control previo de autorizaciones.'}
          </p>
        </div>

        {/* 4-Profile Segmented Switcher */}
        <div className="shrink-0">
          <div className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">
            Experiencia de plataforma (4 perfiles)
          </div>
          <div
            role="group"
            aria-label="Seleccionar perfil de experiencia"
            className="inline-flex flex-wrap items-center p-1 rounded-lg bg-slate-200/70 dark:bg-[#131e36] border border-slate-200 dark:border-[#273859]"
          >
            <button
              type="button"
              onClick={() => handleSelectProfile('emprendedor')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                experienceProfile === 'emprendedor'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-[#0e1629] dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <User className="h-3.5 w-3.5 shrink-0" />
              <span>Emprendedores</span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectProfile('empresa')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                experienceProfile === 'empresa'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-[#0e1629] dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <Building2 className="h-3.5 w-3.5 shrink-0" />
              <span>Empresas</span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectProfile('agencia')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                experienceProfile === 'agencia'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-[#0e1629] dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <Layers className="h-3.5 w-3.5 shrink-0" />
              <span>Agencias</span>
            </button>
            <button
              type="button"
              onClick={() => handleSelectProfile('inversor')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                experienceProfile === 'inversor'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-[#0e1629] dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <Briefcase className="h-3.5 w-3.5 shrink-0" />
              <span>Inversor / Comprador</span>
            </button>
          </div>
        </div>
      </section>

      {isInvestor && (
        <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
                Modo Inversor / Comprador · Exploración transparente
              </div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                Oportunidades activas compatibles con tu capital
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                inputMode="numeric"
                value={investorCapitalFilter}
                onChange={(e) => setInvestorCapitalFilter(e.target.value)}
                placeholder="Tu capital disponible (ej. 50000)"
                className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-1.5 text-xs font-mono-tabular"
              />
              <button
                type="button"
                onClick={() => onNavigateSection('oportunidades')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
              >
                <span>Abrir explorador completo</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {activeOpportunitiesForInvestor.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No hay oportunidades activas que coincidan con el capital ingresado en este momento.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {activeOpportunitiesForInvestor.slice(0, 6).map((opp) => (
                <div
                  key={opp.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-[#1e2d4a] bg-slate-50/50 dark:bg-[#070d1b]/40 space-y-2 text-xs"
                >
                  <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {opp.title}
                  </div>
                  <div className="text-slate-500 dark:text-slate-400">
                    {opp.opportunityType} · {opp.locationScope || 'Cobertura abierta'}
                  </div>
                  <div className="font-mono-tabular font-semibold text-blue-600 dark:text-blue-400">
                    Capital mín.: {opp.currency} {opp.mandatoryMinimumCapital.toLocaleString('es-AR')}
                  </div>
                  <div className="text-slate-600 dark:text-slate-400">
                    {opp.financingAvailable ? 'Acepta financiación' : 'Sin financiación'} ·{' '}
                    {opp.mandatoryRequirements.length} requisitos obligatorios
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Cross-Module Global Filter Bar (only shown for active workspace data) */}
      {(opportunities.length > 0 || leads.length > 0 || campaigns.length > 0) && (
        <section
          aria-label="Filtros transversales del tablero"
          className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-4 flex flex-wrap items-center gap-2.5 text-xs"
        >
          <span className="font-medium text-slate-500 dark:text-slate-400 mr-1">
            Filtrar tablero:
          </span>
          <select
            aria-label="Filtrar por período"
            value={dashFilterDays}
            onChange={(e) => setDashFilterDays(e.target.value as 'all' | '7' | '30' | '90')}
            className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
          >
            <option value="all">Todo el período</option>
            <option value="7">Últimos 7 días</option>
            <option value="30">Últimos 30 días</option>
            <option value="90">Últimos 90 días</option>
          </select>
          <select
            aria-label="Filtrar por rubro"
            value={dashFilterSector}
            onChange={(e) => setDashFilterSector(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
          >
            <option value="todos">Todos los rubros</option>
            {INITIAL_INDUSTRY_SECTORS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
            {sectorConfigs.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filtrar por oportunidad"
            value={dashFilterOpp}
            onChange={(e) => setDashFilterOpp(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 max-w-[200px]"
          >
            <option value="todas">Todas las oportunidades</option>
            {opportunities.map((o) => (
              <option key={o.id} value={o.id}>
                {o.title}
              </option>
            ))}
          </select>
          <select
            aria-label="Filtrar por canal"
            value={dashFilterChannel}
            onChange={(e) => setDashFilterChannel(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
          >
            <option value="todos">Todos los canales</option>
            <option value="whatsapp">WhatsApp</option>
            <option value="instagram">Instagram</option>
            <option value="facebook">Facebook</option>
            <option value="google">Google Ads</option>
            <option value="tiktok_ads">TikTok Ads</option>
            <option value="linkedin_ads">LinkedIn Ads</option>
            <option value="formulario">Formulario</option>
            <option value="manual">Manual</option>
          </select>
          <select
            aria-label="Filtrar por responsable"
            value={dashFilterOwner}
            onChange={(e) => setDashFilterOwner(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 max-w-[180px]"
          >
            <option value="todos">Todos los responsables</option>
            <option value="sin_asignar">Sin asignar</option>
            {ownerOptions.map((email) => (
              <option key={email} value={email}>
                {email}
              </option>
            ))}
          </select>
          {hasCustomFilter && (
            <button
              type="button"
              onClick={() => {
                setDashFilterSector('todos');
                setDashFilterOpp('todas');
                setDashFilterChannel('todos');
                setDashFilterOwner('todos');
                setDashFilterDays('all');
              }}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline ml-auto"
            >
              Limpiar filtros
            </button>
          )}
        </section>
      )}

      {/* Honest Live Strip (4-column KPI Row from real organization state) */}
      <section
        aria-label="Estado real de la plataforma"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-[#1e2d4a]"
      >
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Campañas y dossiers
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-slate-50">
            {displayCampaignsCount}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {dossiersCount} dossier{dossiersCount === 1 ? '' : 's'} de franquicia analizado{dossiersCount === 1 ? '' : 's'}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Leads privados (Capa B)
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-slate-50">
            {displayLeadsCount}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {displayQualifiedCount} calificado{displayQualifiedCount === 1 ? '' : 's'} (≥ 55 pts)
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Organización y equipo
          </div>
          <div className="mt-2 font-display text-lg font-semibold text-slate-900 dark:text-slate-50 truncate">
            {isSignedIn && activeOrgName
              ? activeOrgName
              : isSignedIn
                ? 'Sesión activa'
                : 'Modo local'}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {activeOrgName
              ? `${activeOrgMembersCount} miembro${activeOrgMembersCount === 1 ? '' : 's'} · Aislado de BELIRA`
              : 'Entorno aislado de BELIRA'}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Oportunidades activas
          </div>
          <div className="mt-2 font-mono-tabular text-2xl font-semibold text-blue-600 dark:text-blue-400">
            {opportunities.filter((o) => o.status === 'activa').length}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {smartForms.filter((f) => f.active).length} formulario{smartForms.filter((f) => f.active).length === 1 ? '' : 's'} de filtro activo{smartForms.filter((f) => f.active).length === 1 ? '' : 's'}
          </div>
        </div>
      </section>

      {/* Operational Health Summary: Traffic Light + Lost Sales + Reactive Memory */}
      {(trafficLights.length > 0 || lostSalesAlerts.length > 0 || driftAlerts.length > 0) && (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                Semáforo de campañas
              </span>
              <button
                type="button"
                onClick={() => onNavigateSection('rentabilidad')}
                className="text-blue-600 dark:text-blue-400 font-medium hover:underline"
              >
                Ver detalle →
              </button>
            </div>
            <div className="flex items-center gap-4 text-xs font-mono-tabular pt-1">
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                Verde: {trafficLights.filter((t) => t.color === 'verde').length}
              </span>
              <span className="text-amber-700 dark:text-amber-400 font-semibold">
                Amarillo: {trafficLights.filter((t) => t.color === 'amarillo').length}
              </span>
              <span className="text-red-700 dark:text-red-400 font-semibold">
                Rojo: {trafficLights.filter((t) => t.color === 'rojo').length}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {trafficLights[0]?.reason || 'Evaluación continua según leads calificados y gasto real.'}
            </p>
          </div>

          <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                Detector de ventas perdidas
              </span>
              <button
                type="button"
                onClick={() =>
                  onNavigateSection(lostSalesAlerts[0]?.targetSection || 'rentabilidad')
                }
                className="text-blue-600 dark:text-blue-400 font-medium hover:underline"
              >
                Atender →
              </button>
            </div>
            <div className="font-mono-tabular text-lg font-semibold text-slate-900 dark:text-slate-100">
              {lostSalesAlerts.length} alerta{lostSalesAlerts.length === 1 ? '' : 's'}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {lostSalesAlerts[0]?.title ||
                'Sin consultas sin responder ni seguimientos vencidos en este corte.'}
            </p>
          </div>

          <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                Memoria operativa reactiva
              </span>
              <button
                type="button"
                onClick={() => onNavigateSection('oportunidades')}
                className="text-blue-600 dark:text-blue-400 font-medium hover:underline"
              >
                Sincronizar →
              </button>
            </div>
            <div className="font-mono-tabular text-lg font-semibold text-slate-900 dark:text-slate-100">
              {driftAlerts.length} desactualización{driftAlerts.length === 1 ? '' : 'es'}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {driftAlerts[0]?.driftReason ||
                'Oportunidades, formularios, campañas y playbooks sincronizados.'}
            </p>
          </div>
        </section>
      )}

      {/* Dominant Focal Anchor: HACÉLO POR MÍ Commercial Brief Workspace */}
      <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl overflow-hidden">
        <div className="p-6 sm:p-8 border-b border-slate-200 dark:border-[#1e2d4a] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
              Entrada principal · Asistente IA disponible
            </div>
            <h2 className="mt-1 font-display text-xl font-semibold text-slate-900 dark:text-slate-50">
              Espacio de trabajo: Hacélo por mí
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {isEntrepreneur
                ? 'Escribí con tus propias palabras qué ofrecés, guardá el borrador y abrí el asistente para que prepare tu estrategia con aprobaciones previas.'
                : 'Configurá el objetivo comercial inicial de la unidad de negocio y ejecutá el asistente IA para estructurar campaña, perfil de comprador y aprobaciones.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateSection('lector-documentos')}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36] transition-colors whitespace-nowrap"
            >
              <FileText className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>Subir archivos (PDF/Office/Fotos)</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateSection('estudio-publicitario')}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36] transition-colors whitespace-nowrap"
            >
              <FileText className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>Cargar dossier de franquicia</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateSection('hacelo-por-mi')}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>Abrir Hacélo por mí</span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-[#1e2d4a]">
          {/* Left Column: Brief Form */}
          <form onSubmit={handleSaveBrief} className="lg:col-span-7 p-6 sm:p-8 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="sector-select"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  {isEntrepreneur ? '¿A qué rubro pertenece?' : 'Rubro o vertical comercial'}
                </label>
                <select
                  id="sector-select"
                  value={goalDraft.sectorId}
                  onChange={(e) => {
                    const nextSectorId = e.target.value;
                    const matchedCustom = sectorConfigs.find((s) => s.id === nextSectorId);
                    setRangeError(null);
                    onUpdateGoalDraft({
                      ...goalDraft,
                      sectorId: nextSectorId,
                      useBudgetRange:
                        nextSectorId === 'franquicias' || Boolean(matchedCustom?.useBudgetRange)
                          ? true
                          : goalDraft.useBudgetRange,
                      budgetMin:
                        matchedCustom?.useBudgetRange &&
                        matchedCustom.minBudget &&
                        !goalDraft.budgetMin.trim()
                          ? matchedCustom.minBudget
                          : goalDraft.budgetMin,
                      budgetMax:
                        matchedCustom?.useBudgetRange &&
                        matchedCustom.maxBudget &&
                        !goalDraft.budgetMax.trim()
                          ? matchedCustom.maxBudget
                          : goalDraft.budgetMax,
                    });
                  }}
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <optgroup label="Rubros base">
                    {INITIAL_INDUSTRY_SECTORS.map((sector) => (
                      <option key={sector.id} value={sector.id}>
                        {sector.name}
                      </option>
                    ))}
                  </optgroup>
                  {sectorConfigs.length > 0 && (
                    <optgroup label="Rubros configurados">
                      {sectorConfigs.map((sector) => (
                        <option key={sector.id} value={sector.id}>
                          {sector.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>

              <div>
                <label
                  htmlFor="location-input"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  {isEntrepreneur ? '¿Dónde querés vender?' : 'Mercados / plazas objetivo'}
                </label>
                <input
                  id="location-input"
                  type="text"
                  value={goalDraft.locationScope}
                  onChange={(e) =>
                    onUpdateGoalDraft({ ...goalDraft, locationScope: e.target.value })
                  }
                  placeholder="Ej.: Buenos Aires, Córdoba o todo el país"
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            {goalDraft.sectorId === 'personalizado' && (
              <div>
                <label
                  htmlFor="custom-sector-input"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Nombre del nuevo rubro configurable
                </label>
                <input
                  id="custom-sector-input"
                  type="text"
                  value={goalDraft.customSectorName}
                  onChange={(e) =>
                    onUpdateGoalDraft({ ...goalDraft, customSectorName: e.target.value })
                  }
                  placeholder="Ej.: Energía solar industrial, Equipamiento médico"
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label
                  htmlFor="offering-input"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  {isEntrepreneur ? 'Producto o servicio principal' : 'Oferta comercial / unidad'}
                </label>
                <input
                  id="offering-input"
                  type="text"
                  value={goalDraft.offeringName}
                  onChange={(e) =>
                    onUpdateGoalDraft({ ...goalDraft, offeringName: e.target.value })
                  }
                  placeholder={
                    isFranchise
                      ? 'Ej.: Franquicia gastronómica / Tienda de especialidad'
                      : 'Ej.: Departamento 3 ambientes / Servicio corporativo'
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor={isRangeMode ? 'budget-min-input' : 'ticket-input'}
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    {isFranchise
                      ? 'Valor de franquicia · Capital que tiene la persona (mínimo y máximo)'
                      : isRangeMode
                        ? 'Rango de valor o presupuesto (mínimo y máximo)'
                        : 'Valor / Inversión'}
                  </label>
                  {!isFranchise && (
                    <button
                      type="button"
                      onClick={() => {
                        setRangeError(null);
                        onUpdateGoalDraft({
                          ...goalDraft,
                          useBudgetRange: !goalDraft.useBudgetRange,
                        });
                      }}
                      className="text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                    >
                      {isRangeMode ? 'Usar valor único' : 'Definir mínimo y máximo'}
                    </button>
                  )}
                </div>

                {isRangeMode ? (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-3">
                      <label htmlFor="currency-select" className="sr-only">
                        Moneda
                      </label>
                      <select
                        id="currency-select"
                        aria-label="Moneda"
                        value={goalDraft.currency}
                        onChange={(e) =>
                          onUpdateGoalDraft({
                            ...goalDraft,
                            currency: e.target.value as CommercialGoalDraft['currency'],
                          })
                        }
                        className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-slate-50 dark:bg-[#131e36] px-3 py-2 text-sm font-mono-tabular text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      >
                        <option value="USD">USD</option>
                        <option value="ARS">ARS</option>
                        <option value="EUR">EUR</option>
                        <option value="MXN">MXN</option>
                        <option value="BRL">BRL</option>
                      </select>
                    </div>

                    <div className="sm:col-span-4">
                      <div className="relative">
                        <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs text-slate-400 dark:text-slate-500">
                          Mín.
                        </span>
                        <input
                          id="budget-min-input"
                          type="text"
                          inputMode="numeric"
                          value={goalDraft.budgetMin}
                          onChange={(e) => {
                            const nextMin = e.target.value;
                            setRangeError(validateRange(nextMin, goalDraft.budgetMax));
                            onUpdateGoalDraft({ ...goalDraft, budgetMin: nextMin });
                          }}
                          placeholder="50.000"
                          className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] pl-11 pr-3 py-2 text-sm font-mono-tabular text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                    </div>

                    <div className="sm:col-span-5">
                      <div className="relative">
                        <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs text-slate-400 dark:text-slate-500">
                          Máx.
                        </span>
                        <input
                          id="budget-max-input"
                          type="text"
                          inputMode="numeric"
                          value={goalDraft.budgetMax}
                          onChange={(e) => {
                            const nextMax = e.target.value;
                            setRangeError(validateRange(goalDraft.budgetMin, nextMax));
                            onUpdateGoalDraft({ ...goalDraft, budgetMax: nextMax });
                          }}
                          placeholder="120.000"
                          className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] pl-12 pr-3 py-2 text-sm font-mono-tabular text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex max-w-xs">
                    <select
                      aria-label="Moneda"
                      value={goalDraft.currency}
                      onChange={(e) =>
                        onUpdateGoalDraft({
                          ...goalDraft,
                          currency: e.target.value as CommercialGoalDraft['currency'],
                        })
                      }
                      className="rounded-l-lg border border-r-0 border-slate-300 dark:border-[#273859] bg-slate-50 dark:bg-[#131e36] px-2.5 py-2 text-xs font-mono-tabular text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      <option value="USD">USD</option>
                      <option value="ARS">ARS</option>
                      <option value="EUR">EUR</option>
                      <option value="MXN">MXN</option>
                      <option value="BRL">BRL</option>
                    </select>
                    <input
                      id="ticket-input"
                      type="text"
                      value={goalDraft.estimatedTicket}
                      onChange={(e) =>
                        onUpdateGoalDraft({ ...goalDraft, estimatedTicket: e.target.value })
                      }
                      placeholder="80.000"
                      className="w-full min-w-0 rounded-r-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm font-mono-tabular text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                )}

                {rangeError && (
                  <p role="alert" className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400">
                    {rangeError}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="objective-textarea"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                {isEntrepreneur
                  ? 'Explicanos en lenguaje cotidiano qué querés lograr'
                  : 'Descripción comercial y requisitos del comprador ideal'}
              </label>
              <textarea
                id="objective-textarea"
                rows={3}
                value={goalDraft.commercialObjective}
                onChange={(e) =>
                  onUpdateGoalDraft({
                    ...goalDraft,
                    commercialObjective: e.target.value,
                  })
                }
                placeholder="Ej.: Quiero conseguir interesados con capital real disponible para abrir una franquicia en el interior del país."
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  disabled={!canEditBrief || savingBrief}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 hover:bg-slate-800 text-white dark:bg-blue-600 dark:hover:bg-blue-700 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-50"
                >
                  <Sparkles className="h-4 w-4 shrink-0" />
                  <span>
                    {savingBrief
                      ? 'Guardando...'
                      : activeOrgName
                        ? 'Guardar en organización'
                        : 'Guardar borrador local'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={!canEditBrief || savingBrief}
                  onClick={onResetGoalDraft}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-[#131e36] transition-colors whitespace-nowrap disabled:opacity-50"
                >
                  <RotateCcw className="h-4 w-4 shrink-0" />
                  <span>Limpiar</span>
                </button>
              </div>

              {!canEditBrief ? (
                <span className="text-xs text-amber-700 dark:text-amber-400">
                  Tu rol Lector es de solo lectura en esta organización.
                </span>
              ) : savedNotice ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  <Check className="h-3.5 w-3.5" />
                  <span>
                    {activeOrgName
                      ? `Borrador guardado en ${activeOrgName}`
                      : 'Borrador guardado en este navegador'}
                  </span>
                </span>
              ) : null}
            </div>
          </form>

          {/* Right Column: Live Sector Engine Adaptation Preview (no fake metrics) */}
          <div className="lg:col-span-5 p-6 sm:p-8 bg-slate-50/70 dark:bg-[#0e1629]/50 space-y-6">
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Vista previa del Motor de Rubros
              </div>
              <h3 className="mt-1 font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                {customSector
                  ? customSector.name
                  : goalDraft.sectorId === 'personalizado' && goalDraft.customSectorName.trim()
                    ? goalDraft.customSectorName
                    : selectedSector.name}
              </h3>
              <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {customSector ? customSector.category : selectedSector.category}
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Criterios de calificación sugeridos para este sector
              </div>
              <ul className="divide-y divide-slate-200 dark:divide-[#1e2d4a] border-y border-slate-200 dark:border-[#1e2d4a]">
                {(customSector
                  ? customSector.qualificationAxes
                  : selectedSector.suggestedQualificationAxes
                ).map((axis, idx) => (
                  <li
                    key={`${axis}-${idx}`}
                    className="py-2.5 flex items-center justify-between gap-3 text-sm text-slate-700 dark:text-slate-300"
                  >
                    <span>{axis}</span>
                    <span className="text-xs font-mono-tabular text-slate-400 dark:text-slate-500">
                      0{idx + 1}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {isRangeMode && (
              <div className="border-t border-slate-200 dark:border-[#1e2d4a] pt-4 space-y-1">
                <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {isFranchise
                    ? 'Filtro de capital del candidato'
                    : 'Rango económico configurado'}
                </div>
                <div className="text-sm font-mono-tabular text-slate-900 dark:text-slate-100">
                  {(() => {
                    const effectiveMin =
                      goalDraft.budgetMin.trim() || customSector?.minBudget?.trim() || '';
                    const effectiveMax =
                      goalDraft.budgetMax.trim() || customSector?.maxBudget?.trim() || '';
                    if (effectiveMin && effectiveMax) {
                      return `${goalDraft.currency} ${effectiveMin} – ${goalDraft.currency} ${effectiveMax}`;
                    }
                    if (effectiveMin) {
                      return `Desde ${goalDraft.currency} ${effectiveMin}`;
                    }
                    if (effectiveMax) {
                      return `Hasta ${goalDraft.currency} ${effectiveMax}`;
                    }
                    return `Sin definir · Ingresá mínimo y máximo en ${goalDraft.currency}`;
                  })()}
                </div>
              </div>
            )}

            <div className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {activeOrgName
                ? `Los cambios guardados se almacenan aislados en la organización "${activeOrgName}" dentro de Firestore GELOB.`
                : 'Iniciá sesión y creá tu organización en Cuenta y Plan para persistir este borrador en la base aislada de GELOB.'}
            </div>
          </div>
        </div>
      </section>

      {/* Profile-Adaptive Guidance & 10-Phase Architecture Table */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Profile-Specific Structure */}
        <div className="lg:col-span-5 bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-5">
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {isEntrepreneur ? 'Modo Emprendedores' : 'Modo Empresas'}
            </div>
            <h2 className="mt-1 font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
              {isEntrepreneur
                ? 'Cómo trabajará GELOB para vos'
                : 'Capacidades corporativas y control multi-equipo'}
            </h2>
          </div>

          {isEntrepreneur ? (
            <ol className="divide-y divide-slate-200 dark:divide-[#1e2d4a]">
              <li className="py-3.5 first:pt-0">
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  01. Explicás tu negocio sin tecnicismos
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  GELOB detecta qué información falta sobre tu producto, precio y zona para no desperdiciar presupuesto.
                </p>
              </li>
              <li className="py-3.5">
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  02. Filtramos por capacidad económica real
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Las preguntas y el puntaje 0–100 priorizan personas con presupuesto compatible con lo que ofrecés.
                </p>
              </li>
              <li className="py-3.5 last:pb-0">
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  03. Aprobás antes de publicar o invertir
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Nada se publica ni genera gastos sin tu confirmación explícita.
                </p>
              </li>
            </ol>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-[#1e2d4a]">
              <div className="py-3.5 first:pt-0">
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Aislamiento multi-organización e independencia de BELIRA
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Base de datos propia, credenciales independientes y trazabilidad por organización, marca y sucursal.
                </p>
              </div>
              <div className="py-3.5">
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Gobernanza de cuentas Meta Ads y equipos
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Roles diferenciados, límites de aprobación de pauta y distribución de leads por sede o vendedor.
                </p>
              </div>
              <div className="py-3.5 last:pb-0">
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Capa A (Mercado) + Capa B (Datos privados)
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Inteligencia sectorial compartida separada de los contactos, conversaciones y ventas privadas de cada empresa.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Right: Commercial Workflow Quick Access */}
        <div className="lg:col-span-7 bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-[#1e2d4a] flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                Flujo comercial y accesos directos
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Entrá directo a cada herramienta según lo que necesites gestionar hoy
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-[#1e2d4a]">
            {[
              {
                section: 'lector-documentos' as NavigationSectionId,
                title: 'Lector Inteligente IA de archivos',
                desc: 'Subí PDFs, Word, Excel, PowerPoint o fotos para armar ficha, economía y formulario automático.',
                meta: 'Lectura documental',
              },
              {
                section: 'oportunidades' as NavigationSectionId,
                title: 'Oportunidades y ofertas comerciales',
                desc: 'Definí precios, inversión mínima obligatoria, financiación y requisitos de compra.',
                meta: `${opportunities.length} registrada${opportunities.length === 1 ? '' : 's'}`,
              },
              {
                section: 'formularios' as NavigationSectionId,
                title: 'Formularios inteligentes de filtro',
                desc: 'Preguntas condicionales por capital disponible y validación anti-spam de interesados.',
                meta: `${smartForms.length} formulario${smartForms.length === 1 ? '' : 's'}`,
              },
              {
                section: 'director-publicitario' as NavigationSectionId,
                title: 'Director Publicitario IA',
                desc: 'Diagnóstico previo, recomendación de canales, auditoría QA y control de presupuesto.',
                meta: `${directorPlaybooks.length} plan${directorPlaybooks.length === 1 ? '' : 'es'}`,
              },
              {
                section: 'calificacion-leads' as NavigationSectionId,
                title: 'Calificación de compradores y CRM',
                desc: 'Ranking 0–100 de prospectos reales, historial de seguimiento y ventas atribuidas.',
                meta: `${leads.length} contacto${leads.length === 1 ? '' : 's'}`,
              },
            ].map((row) => (
              <button
                key={row.section}
                type="button"
                onClick={() => onNavigateSection(row.section)}
                className="w-full text-left px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-[#131e36]/40 transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {row.title}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {row.desc}
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 shrink-0 whitespace-nowrap">
                  <span>{row.meta}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
