import { parseMoneyInput } from '../../utils/moneyParsing';
import React, { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Layers,
  Loader2,
  Megaphone,
  Sparkles,
} from 'lucide-react';
import {
  AdCampaignRecord,
  AdCreativeRecord,
  CampaignChannel,
  CommercialGoalDraft,
  CurrencyCode,
  GovernanceSettingsRecord,
  IntegrationConnectionRecord,
  LandingPageRecord,
  NavigationSectionId,
  OpportunityRecord,
  OrganizationLeadRecord,
  OrganizationMemberRecord,
  OrganizationRecord,
  SmartFormRecord,
  UserProfileMode,
  WorkspaceGuidanceMode,
} from '../../types/gelob';
import {
  CampaignBlueprint,
  createEmptyBlueprint,
  MetaAdsWorkspaceConfig,
} from '../../utils/campaignBlueprint';
import { MetaAdsCentralView } from './MetaAdsCentralView';

type MetaTabId =
  | 'objetivo'
  | 'estructura'
  | 'audiencias'
  | 'presupuesto'
  | 'ubicaciones'
  | 'creatividades'
  | 'formularios'
  | 'medicion'
  | 'revision'
  | 'resultados';

const META_TABS: Array<{ id: MetaTabId; label: string }> = [
  { id: 'objetivo', label: '1. Objetivo' },
  { id: 'estructura', label: '2. Estructura' },
  { id: 'audiencias', label: '3. Audiencias' },
  { id: 'presupuesto', label: '4. Presupuesto' },
  { id: 'ubicaciones', label: '5. Ubicaciones' },
  { id: 'creatividades', label: '6. Creatividades' },
  { id: 'formularios', label: '7. Formularios' },
  { id: 'medicion', label: '8. Medición' },
  { id: 'revision', label: '9. Revisión' },
  { id: 'resultados', label: '10. Resultados' },
];

const PLACEMENTS_LIST = [
  'Instagram Feed',
  'Instagram Reels',
  'Instagram Stories',
  'Facebook Feed',
  'Facebook Reels',
  'Facebook Marketplace',
  'Audience Network',
];

interface MetaAdsWorkspaceViewProps {
  user: User | null;
  authReady: boolean;
  onSignIn: () => Promise<void>;
  profileMode: UserProfileMode;
  guidanceMode: WorkspaceGuidanceMode;
  activeOrg: OrganizationRecord | null;
  currentMember: OrganizationMemberRecord | null;
  canEdit: boolean;
  goalDraft: CommercialGoalDraft;
  opportunities: OpportunityRecord[];
  adCreatives: AdCreativeRecord[];
  campaigns: AdCampaignRecord[];
  leads: OrganizationLeadRecord[];
  landingPages: LandingPageRecord[];
  smartForms: SmartFormRecord[];
  governanceSettings: GovernanceSettingsRecord | null;
  integrations: IntegrationConnectionRecord[];
  activeBlueprint: CampaignBlueprint | null;
  onUpsertBlueprint: (bp: CampaignBlueprint) => void;
  onCreateCampaign: (campaign: {
    name: string;
    channel: CampaignChannel;
    metaAccountId: string;
    creativeId: string;
    dailyBudget: number;
    currency: CurrencyCode;
    linkedOpportunityId?: string;
    targetKeywords?: string[];
    negativeKeywords?: string[];
    pixelOrConversionId?: string;
    capiEnabled?: boolean;
  }) => Promise<string | null>;
  onUpdateCampaign: (params: {
    campaign: AdCampaignRecord;
    updates: Partial<
      Pick<
        AdCampaignRecord,
        | 'spendApproved'
        | 'status'
        | 'recordedSpend'
        | 'recordedClicks'
        | 'recordedImpressions'
        | 'dailyBudget'
        | 'linkedOpportunityId'
        | 'targetKeywords'
        | 'negativeKeywords'
        | 'pixelOrConversionId'
        | 'capiEnabled'
      >
    >;
    auditSummary: string;
  }) => Promise<void>;
  onOpenAssistant: () => void;
  onNavigateSection: (section: NavigationSectionId) => void;
}

export const MetaAdsWorkspaceView: React.FC<MetaAdsWorkspaceViewProps> = ({
  guidanceMode,
  activeBlueprint,
  onUpsertBlueprint,
  onOpenAssistant,
  ...legacyProps
}) => {
  const [surface, setSurface] = useState<'workspace' | 'operativa'>('workspace');
  const [activeTab, setActiveTab] = useState<MetaTabId>('objetivo');
  const [savingDraft, setSavingDraft] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const metaIntegration = legacyProps.integrations.find(
    (i) =>
      i.serviceId === 'meta_marketing' ||
      i.serviceId === 'meta_capi' ||
      i.serviceId === 'meta_pixel',
  );
  const isMetaConnected = metaIntegration?.status === 'conectado';

  const ensureBlueprint = (): CampaignBlueprint => {
    if (activeBlueprint) return activeBlueprint;
    const created = createEmptyBlueprint({
      orgId: legacyProps.activeOrg?.id || 'local',
      opportunity: legacyProps.opportunities[0] ?? null,
    });
    onUpsertBlueprint(created);
    return created;
  };

  const config: MetaAdsWorkspaceConfig = activeBlueprint?.metaAds ?? {
    objective: 'clientes_potenciales',
    campaignName: 'META · Nueva campaña',
    budgetMode: 'cbo',
    specialAdCategory: 'ninguna',
    adSetName: 'Conjunto Principal — Filtro Económico',
    audienceSummary: '',
    ageRange: '28 - 55',
    locations: legacyProps.goalDraft.locationScope || '',
    interestsOrLookalike: '',
    exclusions: 'Buscadores de empleo, curiosos sin capital',
    dailyBudget: '',
    startDate: '',
    endDate: '',
    bidStrategy: 'menor_costo',
    attributionWindow: '7d_click_1d_view',
    placementMode: 'advantage_plus',
    selectedPlacements: ['Instagram Feed', 'Instagram Reels', 'Facebook Feed'],
    creativeFormat: 'imagen_unica',
    headline: '',
    primaryText: '',
    ctaLabel: 'Solicitar información',
    leadCaptureType: 'landing_gelob',
    linkedFormId: '',
    linkedLandingId: '',
    pixelId: '',
    capiConfigured: false,
    domainVerified: false,
    trackingEvents: ['ViewContent', 'Lead', 'QualifiedLead_GELOB'],
    adAccountId: '',
    explicitPublishConfirmed: false,
    needsReviewDueToUpstreamChange: false,
  };

  const updateMeta = (patch: Partial<MetaAdsWorkspaceConfig>) => {
    const bp = ensureBlueprint();
    onUpsertBlueprint({
      ...bp,
      metaAds: {
        ...bp.metaAds,
        ...patch,
        needsReviewDueToUpstreamChange: false,
      },
      updatedAt: new Date().toISOString(),
    });
  };

  const metaCampaigns = useMemo(
    () =>
      legacyProps.campaigns.filter(
        (c) =>
          c.channel === 'meta_facebook' ||
          c.channel === 'meta_instagram' ||
          c.channel === 'meta_whatsapp',
      ),
    [legacyProps.campaigns],
  );

  const metaSpend = metaCampaigns.reduce((sum, c) => sum + (c.recordedSpend || 0), 0);
  const metaClicks = metaCampaigns.reduce((sum, c) => sum + (c.recordedClicks || 0), 0);
  const metaImpressions = metaCampaigns.reduce((sum, c) => sum + (c.recordedImpressions || 0), 0);
  const metaLeads = legacyProps.leads.filter((l) =>
    metaCampaigns.some((c) => c.id === l.campaignId),
  );
  const metaQualified = metaLeads.filter((l) => l.score >= 55).length;

  const checklist = [
    { label: 'Nombre de campaña definido', ok: config.campaignName.trim().length >= 3 },
    { label: 'Ubicación geográfica definida', ok: config.locations.trim().length >= 2 },
    { label: 'Presupuesto diario mayor a 0', ok: parseMoneyInput(config.dailyBudget) > 0 },
    { label: 'Título del anuncio cargado', ok: config.headline.trim().length >= 3 },
    { label: 'Método de captación elegido', ok: Boolean(config.leadCaptureType) },
    { label: 'Pixel o Conversions API verificado', ok: Boolean(config.pixelId) || config.capiConfigured, warning: true },
  ];

  const requiredMissing = checklist.filter((c) => !c.ok && !c.warning);

  const handleSaveCampaignDraft = async () => {
    setFeedback(null);
    if (!legacyProps.user || !legacyProps.activeOrg) {
      setFeedback('Iniciá sesión y seleccioná una organización para guardar el borrador en Firestore.');
      return;
    }
    if (!config.explicitPublishConfirmed) {
      setFeedback('Confirmá explícitamente la revisión antes de guardar el borrador.');
      return;
    }
    setSavingDraft(true);
    try {
      const channel: CampaignChannel =
        config.leadCaptureType === 'whatsapp' ? 'meta_whatsapp' : 'meta_instagram';
      const id = await legacyProps.onCreateCampaign({
        name: config.campaignName,
        channel,
        metaAccountId: config.adAccountId || 'pendiente_conexion',
        creativeId: legacyProps.adCreatives[0]?.id || '',
        dailyBudget: parseMoneyInput(config.dailyBudget),
        currency: activeBlueprint?.product.currency ?? 'USD',
        linkedOpportunityId: activeBlueprint?.product.linkedOpportunityId || undefined,
        pixelOrConversionId: config.pixelId || undefined,
        capiEnabled: config.capiConfigured,
      });
      if (id) {
        updateMeta({ linkedCampaignId: id });
        setFeedback('Borrador de Meta Ads guardado correctamente en tu organización (pendiente de aprobación de gasto y publicación real).');
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'No se pudo guardar el borrador.');
    } finally {
      setSavingDraft(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 dark:border-[#1e2d4a] pb-5">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1">
            <Megaphone className="h-3.5 w-3.5" />
            <span>
              Espacio exclusivo Meta Ads · {isMetaConnected ? 'Conexión verificada' : 'Sin conexión API en vivo'}
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Meta Ads
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Jerarquía real: Campaña → Conjunto de Anuncios → Anuncio ({guidanceMode === 'guiado' ? 'Modo guiado' : 'Modo avanzado'}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-[#131e36]">
            <button
              type="button"
              onClick={() => setSurface('workspace')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                surface === 'workspace'
                  ? 'bg-white dark:bg-[#0e1629] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Configurador (10 solapas)
            </button>
            <button
              type="button"
              onClick={() => setSurface('operativa')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                surface === 'operativa'
                  ? 'bg-white dark:bg-[#0e1629] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Operación y campañas ({legacyProps.campaigns.length})
            </button>
          </div>
          <button
            type="button"
            onClick={onOpenAssistant}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 whitespace-nowrap"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Ayuda IA</span>
          </button>
        </div>
      </div>

      {surface === 'operativa' ? (
        <MetaAdsCentralView {...legacyProps} />
      ) : (
        <>
          {/* 10 Internal Tabs */}
          <nav
            aria-label="Solapas de Meta Ads"
            className="flex items-center gap-1 overflow-x-auto border-b border-slate-200 dark:border-[#1e2d4a] pb-px"
          >
            {META_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-2.5 text-xs font-medium whitespace-nowrap border-b-2 transition-colors shrink-0 ${
                    active
                      ? 'border-blue-600 text-blue-600 dark:text-blue-400 dark:border-blue-400'
                      : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Tab Panel */}
          <div className="rounded-2xl border border-slate-200 dark:border-[#1e2d4a] bg-white dark:bg-[#0e1629] p-5 sm:p-6 space-y-5">
            {activeTab === 'objetivo' && (
              <div className="space-y-4">
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Objetivo de campaña en Meta Ads
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {([
                    { id: 'clientes_potenciales', label: 'Clientes potenciales', desc: 'Formularios instantáneos, landing o filtro de capital.' },
                    { id: 'mensajes', label: 'Mensajes (WhatsApp / IG / Messenger)', desc: 'Conversaciones directas calificadas.' },
                    { id: 'ventas', label: 'Ventas / Conversiones', desc: 'Requiere Pixel y evento de compra o lead calificado.' },
                    { id: 'trafico', label: 'Tráfico', desc: 'Llevar visitas calificadas a tu página web.' },
                    { id: 'interaccion', label: 'Interacción', desc: 'Reproducciones de video o respuestas en redes.' },
                    { id: 'reconocimiento', label: 'Reconocimiento', desc: 'Alcance masivo para marcas nuevas.' },
                  ] as const).map((o) => {
                    const selected = config.objective === o.id;
                    return (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => updateMeta({ objective: o.id })}
                        className={`text-left p-4 rounded-lg border transition-colors ${
                          selected
                            ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
                            : 'border-slate-200 dark:border-[#1e2d4a] hover:border-slate-300'
                        }`}
                      >
                        <div className="text-sm font-semibold text-slate-900 dark:text-white">{o.label}</div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{o.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTab === 'estructura' && (
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
                  <Layers className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  <span>Campaña → Conjunto de Anuncios → Anuncio</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <label className="space-y-1.5">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Nombre de campaña</span>
                    <input
                      type="text"
                      value={config.campaignName}
                      onChange={(e) => updateMeta({ campaignName: e.target.value })}
                      className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Nombre del conjunto de anuncios</span>
                    <input
                      type="text"
                      value={config.adSetName}
                      onChange={(e) => updateMeta({ adSetName: e.target.value })}
                      className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                    />
                  </label>

                  {guidanceMode === 'avanzado' && (
                    <>
                      <label className="space-y-1.5">
                        <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                          Distribución de presupuesto
                        </span>
                        <select
                          value={config.budgetMode}
                          onChange={(e) => updateMeta({ budgetMode: e.target.value as 'cbo' | 'abo' })}
                          className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                        >
                          <option value="cbo">Advantage+ (CBO — a nivel campaña)</option>
                          <option value="abo">ABO — presupuesto por conjunto de anuncios</option>
                        </select>
                      </label>
                      <label className="space-y-1.5">
                        <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                          Categoría de anuncio especial
                        </span>
                        <select
                          value={config.specialAdCategory}
                          onChange={(e) =>
                            updateMeta({
                              specialAdCategory: e.target.value as MetaAdsWorkspaceConfig['specialAdCategory'],
                            })
                          }
                          className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                        >
                          <option value="ninguna">Ninguna</option>
                          <option value="vivienda">Vivienda / Inmuebles</option>
                          <option value="empleo">Empleo</option>
                          <option value="credito">Crédito / Finanzas</option>
                        </select>
                      </label>
                    </>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'audiencias' && (
              <div className="space-y-4">
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Audiencias y exclusiones
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <label className="space-y-1.5">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Ubicaciones geográficas</span>
                    <input
                      type="text"
                      value={config.locations}
                      onChange={(e) => updateMeta({ locations: e.target.value })}
                      placeholder="Ej: CABA, GBA Norte, Córdoba Capital"
                      className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Rango etario sugerido</span>
                    <input
                      type="text"
                      value={config.ageRange}
                      onChange={(e) => updateMeta({ ageRange: e.target.value })}
                      className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                    />
                  </label>
                  <label className="space-y-1.5 md:col-span-2">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Intereses, públicos personalizados o similares (Lookalike)
                    </span>
                    <textarea
                      rows={2}
                      value={config.interestsOrLookalike}
                      onChange={(e) => updateMeta({ interestsOrLookalike: e.target.value })}
                      placeholder="Ej: Inversionistas, dueños de pymes, visitantes de los últimos 30 días…"
                      className="w-full p-3 text-sm rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                    />
                  </label>
                  <label className="space-y-1.5 md:col-span-2">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Exclusiones recomendadas (protege tu presupuesto)
                    </span>
                    <input
                      type="text"
                      value={config.exclusions}
                      onChange={(e) => updateMeta({ exclusions: e.target.value })}
                      className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                    />
                  </label>
                </div>
              </div>
            )}

            {activeTab === 'presupuesto' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="space-y-1.5">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Presupuesto diario ({activeBlueprint?.product.currency ?? 'USD'})
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={config.dailyBudget}
                    onChange={(e) => updateMeta({ dailyBudget: e.target.value })}
                    placeholder="Ej: 25"
                    className="w-full h-10 px-3 text-sm font-mono-tabular rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1.5">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Inicio</span>
                    <input
                      type="date"
                      value={config.startDate}
                      onChange={(e) => updateMeta({ startDate: e.target.value })}
                      className="w-full h-10 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Fin (opcional)</span>
                    <input
                      type="date"
                      value={config.endDate}
                      onChange={(e) => updateMeta({ endDate: e.target.value })}
                      className="w-full h-10 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                    />
                  </label>
                </div>

                {guidanceMode === 'avanzado' && (
                  <>
                    <label className="space-y-1.5">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Estrategia de puja</span>
                      <select
                        value={config.bidStrategy}
                        onChange={(e) => updateMeta({ bidStrategy: e.target.value as MetaAdsWorkspaceConfig['bidStrategy'] })}
                        className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                      >
                        <option value="menor_costo">Mayor volumen (menor costo)</option>
                        <option value="limite_costo">Límite de costo por resultado</option>
                        <option value="roas_objetivo">ROAS objetivo</option>
                      </select>
                    </label>
                    <label className="space-y-1.5">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Ventana de atribución</span>
                      <select
                        value={config.attributionWindow}
                        onChange={(e) => updateMeta({ attributionWindow: e.target.value as MetaAdsWorkspaceConfig['attributionWindow'] })}
                        className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                      >
                        <option value="7d_click_1d_view">7 días clic / 1 día vista</option>
                        <option value="7d_click">Solo 7 días clic</option>
                        <option value="1d_click">Solo 1 día clic</option>
                      </select>
                    </label>
                  </>
                )}
              </div>
            )}

            {activeTab === 'ubicaciones' && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => updateMeta({ placementMode: 'advantage_plus' })}
                    className={`px-4 py-3 rounded-lg border text-left ${
                      config.placementMode === 'advantage_plus'
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
                        : 'border-slate-200 dark:border-[#1e2d4a]'
                    }`}
                  >
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">Ubicaciones Advantage+</div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Meta optimiza automáticamente dónde mostrar cada anuncio.</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => updateMeta({ placementMode: 'manual' })}
                    className={`px-4 py-3 rounded-lg border text-left ${
                      config.placementMode === 'manual'
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
                        : 'border-slate-200 dark:border-[#1e2d4a]'
                    }`}
                  >
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">Ubicaciones manuales</div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Elegí manualmente feeds, reels o historias.</p>
                  </button>
                </div>

                {config.placementMode === 'manual' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                    {PLACEMENTS_LIST.map((pl) => {
                      const checked = config.selectedPlacements.includes(pl);
                      return (
                        <label
                          key={pl}
                          className="flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#1e2d4a] text-sm cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              const next = checked
                                ? config.selectedPlacements.filter((x) => x !== pl)
                                : [...config.selectedPlacements, pl];
                              updateMeta({ selectedPlacements: next });
                            }}
                            className="accent-blue-600"
                          />
                          <span>{pl}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'creatividades' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                    Anuncio y vista previa
                  </h2>
                  <button
                    type="button"
                    onClick={() => legacyProps.onNavigateSection('estudio-publicitario')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    <span>Abrir Estudio de Creatividades</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="space-y-3">
                    <label className="space-y-1.5 block">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Formato</span>
                      <select
                        value={config.creativeFormat}
                        onChange={(e) => updateMeta({ creativeFormat: e.target.value as MetaAdsWorkspaceConfig['creativeFormat'] })}
                        className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                      >
                        <option value="imagen_unica">Imagen única</option>
                        <option value="carrusel">Carrusel</option>
                        <option value="video_vertical">Video vertical (Reels / Stories)</option>
                        <option value="collection">Colección</option>
                      </select>
                    </label>
                    <label className="space-y-1.5 block">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Título del anuncio</span>
                      <input
                        type="text"
                        value={config.headline}
                        onChange={(e) => updateMeta({ headline: e.target.value })}
                        placeholder="Ej: Abrí tu franquicia con inversión controlada"
                        className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                      />
                    </label>
                    <label className="space-y-1.5 block">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Texto principal</span>
                      <textarea
                        rows={4}
                        value={config.primaryText}
                        onChange={(e) => updateMeta({ primaryText: e.target.value })}
                        placeholder="Explicá claramente la propuesta, el filtro económico y el llamado a la acción."
                        className="w-full p-3 text-sm rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                      />
                    </label>
                  </div>

                  {/* Clean preview */}
                  <div className="rounded-lg border border-slate-200 dark:border-[#1e2d4a] bg-slate-50 dark:bg-[#070d1b] p-4 space-y-3">
                    <div className="text-[11px] uppercase tracking-wider text-slate-400">
                      Vista previa orientativa · {config.creativeFormat.replace('_', ' ')}
                    </div>
                    <p className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap min-h-[56px]">
                      {config.primaryText || 'Tu texto principal aparecerá acá.'}
                    </p>
                    <div className="h-36 rounded-md border border-dashed border-slate-300 dark:border-[#273859] flex items-center justify-center text-xs text-slate-400">
                      Pieza visual ({legacyProps.adCreatives.length} disponible(s) en Creatividades)
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {config.headline || 'Título del anuncio'}
                      </span>
                      <span className="px-3 py-1.5 rounded-md bg-slate-900 text-white dark:bg-blue-600 text-xs font-medium shrink-0">
                        {config.ctaLabel}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'formularios' && (
              <div className="space-y-4">
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Destino de captación
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {([
                    { id: 'landing_gelob', label: 'Landing + Filtro GELOB', desc: 'Link público con atribución UTM y puntaje automático.' },
                    { id: 'instant_form', label: 'Formulario instantáneo Meta', desc: 'Dentro de Instagram/Facebook.' },
                    { id: 'whatsapp', label: 'WhatsApp Business', desc: 'Derivación directa al chat comercial.' },
                    { id: 'sitio_externo', label: 'Sitio web externo', desc: 'Requiere Pixel y evento Lead instalado.' },
                  ] as const).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => updateMeta({ leadCaptureType: d.id })}
                      className={`text-left p-4 rounded-lg border ${
                        config.leadCaptureType === d.id
                          ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
                          : 'border-slate-200 dark:border-[#1e2d4a]'
                      }`}
                    >
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">{d.label}</div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{d.desc}</p>
                    </button>
                  ))}
                </div>

                {legacyProps.smartForms.length > 0 && (
                  <label className="space-y-1.5 block max-w-md">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Vincular formulario inteligente existente
                    </span>
                    <select
                      value={config.linkedFormId}
                      onChange={(e) => updateMeta({ linkedFormId: e.target.value })}
                      className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                    >
                      <option value="">Seleccionar formulario…</option>
                      {legacyProps.smartForms.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.title}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            )}

            {activeTab === 'medicion' && (
              <div className="space-y-4">
                <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    Estado real de integración Meta: <strong>{isMetaConnected ? 'Conectada' : 'Sin credenciales verificadas'}</strong>. No se simula envío a Meta Ads hasta vincular cuenta publicitaria y token real en Integraciones.
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <label className="space-y-1.5">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">ID de Cuenta Publicitaria (act_…)</span>
                    <input
                      type="text"
                      value={config.adAccountId}
                      onChange={(e) => updateMeta({ adAccountId: e.target.value })}
                      placeholder="Ej: act_123456789"
                      className="w-full h-10 px-3 text-sm font-mono-tabular rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                    />
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Meta Pixel / Dataset ID</span>
                    <input
                      type="text"
                      value={config.pixelId}
                      onChange={(e) => updateMeta({ pixelId: e.target.value })}
                      placeholder="Ej: 987654321012345"
                      className="w-full h-10 px-3 text-sm font-mono-tabular rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={config.capiConfigured}
                      onChange={(e) => updateMeta({ capiConfigured: e.target.checked })}
                      className="accent-blue-600"
                    />
                    <span>Conversions API (CAPI) planificada / configurada</span>
                  </label>
                  <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={config.domainVerified}
                      onChange={(e) => updateMeta({ domainVerified: e.target.checked })}
                      className="accent-blue-600"
                    />
                    <span>Dominio verificado en Meta Business Manager</span>
                  </label>
                </div>
              </div>
            )}

            {activeTab === 'revision' && (
              <div className="space-y-4">
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Revisión final antes de guardar borrador
                </h2>
                <ul className="space-y-2">
                  {checklist.map((item) => (
                    <li
                      key={item.label}
                      className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200"
                    >
                      {item.ok ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      ) : (
                        <AlertTriangle
                          className={`h-4 w-4 shrink-0 ${item.warning ? 'text-amber-500' : 'text-rose-500'}`}
                        />
                      )}
                      <span>{item.label}</span>
                    </li>
                  ))}
                </ul>

                <label className="flex items-start gap-2.5 pt-2 text-xs text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={config.explicitPublishConfirmed}
                    onChange={(e) => updateMeta({ explicitPublishConfirmed: e.target.checked })}
                    className="accent-blue-600 mt-0.5"
                  />
                  <span>
                    Confirmo que revisé la estructura, el presupuesto y las advertencias. Autorizo guardar este borrador en mi organización (no se debitará dinero ni se publicará en Meta Ads sin aprobación posterior).
                  </span>
                </label>

                {feedback && (
                  <p className="text-xs text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-lg p-3">
                    {feedback}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    disabled={savingDraft || requiredMissing.length > 0 || !config.explicitPublishConfirmed}
                    onClick={() => void handleSaveCampaignDraft()}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white"
                  >
                    {savingDraft && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>Guardar borrador en Meta Ads</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSurface('operativa')}
                    className="text-sm font-medium text-slate-600 dark:text-slate-300 hover:underline"
                  >
                    Ver campañas y aprobaciones
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'resultados' && (
              <div className="space-y-4">
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Resultados reales registrados en Meta Ads
                </h2>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  {[
                    { label: 'Inversión registrada', val: `${activeBlueprint?.product.currency ?? 'USD'} ${metaSpend.toLocaleString('es-AR')}` },
                    { label: 'Impresiones', val: metaImpressions.toLocaleString('es-AR') },
                    { label: 'Clics', val: metaClicks.toLocaleString('es-AR') },
                    { label: 'Leads calificados', val: `${metaQualified} / ${metaLeads.length}` },
                  ].map((kpi) => (
                    <div key={kpi.label} className="rounded-lg border border-slate-200 dark:border-[#1e2d4a] p-4">
                      <div className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</div>
                      <div className="font-mono-tabular text-xl font-semibold text-slate-900 dark:text-white mt-1">
                        {kpi.val}
                      </div>
                    </div>
                  ))}
                </div>
                {metaCampaigns.length === 0 && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Todavía no hay campañas de Meta Ads registradas con datos reales. No se muestran métricas estimadas ni simuladas.
                  </p>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
