import { parseMoneyInput } from '../../utils/moneyParsing';
import React, { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Globe,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  AdCampaignRecord,
  CampaignChannel,
  CurrencyCode,
  IntegrationConnectionRecord,
  LandingPageRecord,
  NavigationSectionId,
  OpportunityRecord,
  OrganizationLeadRecord,
  OrganizationRecord,
  WorkspaceGuidanceMode,
} from '../../types/gelob';
import { generateGoogleOfflineConversionsCsv } from '../../utils/attributionAndConversions';
import {
  CampaignBlueprint,
  createEmptyBlueprint,
  GOOGLE_CAMPAIGN_COMPATIBLE_BIDDING,
  GOOGLE_CAMPAIGN_TYPES,
  GoogleAdsWorkspaceConfig,
} from '../../utils/campaignBlueprint';

type GoogleTabId =
  | 'objetivo'
  | 'tipo'
  | 'palabras'
  | 'audiencias'
  | 'presupuesto'
  | 'anuncios'
  | 'landing'
  | 'conversiones'
  | 'revision'
  | 'resultados';

const GOOGLE_TABS: Array<{ id: GoogleTabId; label: string }> = [
  { id: 'objetivo', label: '1. Objetivo' },
  { id: 'tipo', label: '2. Tipo' },
  { id: 'palabras', label: '3. Palabras clave' },
  { id: 'audiencias', label: '4. Audiencias' },
  { id: 'presupuesto', label: '5. Presupuesto y pujas' },
  { id: 'anuncios', label: '6. Anuncios' },
  { id: 'landing', label: '7. Landing pages' },
  { id: 'conversiones', label: '8. Conversiones' },
  { id: 'revision', label: '9. Revisión' },
  { id: 'resultados', label: '10. Resultados' },
];

interface GoogleAdsWorkspaceViewProps {
  user: User | null;
  onSignIn: () => Promise<void>;
  guidanceMode: WorkspaceGuidanceMode;
  activeOrg: OrganizationRecord | null;
  opportunities: OpportunityRecord[];
  campaigns: AdCampaignRecord[];
  leads: OrganizationLeadRecord[];
  landingPages: LandingPageRecord[];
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
  }) => Promise<string | null>;
  onOpenAssistant: () => void;
  onNavigateSection: (section: NavigationSectionId) => void;
}

export const GoogleAdsWorkspaceView: React.FC<GoogleAdsWorkspaceViewProps> = ({
  user,
  onSignIn,
  guidanceMode,
  activeOrg,
  opportunities,
  campaigns,
  leads,
  landingPages,
  integrations,
  activeBlueprint,
  onUpsertBlueprint,
  onCreateCampaign,
  onOpenAssistant,
  onNavigateSection,
}) => {
  const [activeTab, setActiveTab] = useState<GoogleTabId>('objetivo');
  const [kwInput, setKwInput] = useState('');
  const [negInput, setNegInput] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const googleIntegration = integrations.find(
    (i) =>
      i.serviceId === 'google_ads' ||
      i.serviceId === 'google_analytics_4' ||
      i.serviceId === 'google_tag_manager',
  );
  const isGoogleConnected = googleIntegration?.status === 'conectado';

  const ensureBlueprint = (): CampaignBlueprint => {
    if (activeBlueprint) return activeBlueprint;
    const created = createEmptyBlueprint({
      orgId: activeOrg?.id || 'local',
      opportunity: opportunities[0] ?? null,
    });
    onUpsertBlueprint(created);
    return created;
  };

  const config: GoogleAdsWorkspaceConfig = activeBlueprint?.googleAds ?? {
    objective: 'clientes_potenciales',
    campaignType: 'search',
    campaignName: 'GADS · Nueva campaña',
    googleAdsCustomerId: '',
    highIntentKeywords: [],
    negativeKeywords: ['gratis', 'empleo', 'trabajo', 'curso'],
    matchTypeFocus: 'exacta_y_frase',
    thematicGroups: ['Intención directa'],
    keywordSource: 'estimacion_ia',
    locations: '',
    languages: 'Español',
    audienceSignals: '',
    exclusions: '',
    dailyBudget: '',
    biddingStrategy: 'maximizar_conversiones',
    targetCpaOrRoas: '',
    headlines: ['', '', ''],
    descriptions: ['', ''],
    extensions: ['Enlaces de sitio', 'Textos destacados'],
    finalUrl: '',
    linkedLandingId: '',
    landingAudit: {
      fastLoad: false,
      mobileReady: false,
      clearOffer: false,
      workingForm: false,
      strongCta: false,
      goodUx: false,
    },
    ga4PropertyId: '',
    googleTagId: '',
    conversionEvents: ['generate_lead', 'qualified_lead_gelob'],
    offlineImportReady: false,
    explicitPublishConfirmed: false,
    needsReviewDueToUpstreamChange: false,
  };

  const updateGoogle = (patch: Partial<GoogleAdsWorkspaceConfig>) => {
    const bp = ensureBlueprint();
    onUpsertBlueprint({
      ...bp,
      googleAds: {
        ...bp.googleAds,
        ...patch,
        needsReviewDueToUpstreamChange: false,
      },
      updatedAt: new Date().toISOString(),
    });
  };

  const compatibleBidding = GOOGLE_CAMPAIGN_COMPATIBLE_BIDDING[config.campaignType];

  const handleGenerateKeywords = async () => {
    setAiError(null);
    if (!user) {
      setAiError('Iniciá sesión para generar el plan de palabras clave con IA.');
      return;
    }
    const offering = activeBlueprint?.product.offeringName || config.campaignName;
    if (!offering.trim()) {
      setAiError('Definí primero el nombre de tu oferta o producto.');
      return;
    }
    setAiLoading(true);
    try {
      const token = await user.getIdToken();
      const resp = await fetch('/api/ads/keywords', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          offeringName: offering,
          sectorName: activeBlueprint?.product.sectorId || 'Comercial',
          locationScope: config.locations || activeBlueprint?.product.locationScope || 'Regional',
          currency: activeBlueprint?.product.currency || 'USD',
          mandatoryMinimumCapital: parseMoneyInput(activeBlueprint?.product.minimumCapital ?? ''),
          commercialObjective: activeBlueprint?.product.description || 'Captar compradores calificados',
        }),
      });
      const data = (await resp.json()) as {
        plan?: {
          highIntentKeywords: string[];
          negativeKeywords: string[];
          adExtensions: string[];
        };
        error?: string;
      };
      if (!resp.ok || !data.plan) {
        throw new Error(data.error || 'No se pudieron generar palabras clave.');
      }
      updateGoogle({
        highIntentKeywords: Array.from(new Set([...config.highIntentKeywords, ...data.plan.highIntentKeywords])),
        negativeKeywords: Array.from(new Set([...config.negativeKeywords, ...data.plan.negativeKeywords])),
        extensions: data.plan.adExtensions.length > 0 ? data.plan.adExtensions : config.extensions,
        keywordSource: 'estimacion_ia',
      });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Error al generar palabras clave.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleExportOfflineCsv = () => {
    const csv = generateGoogleOfflineConversionsCsv(leads);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gelob_google_offline_conversions_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const googleCampaigns = useMemo(
    () =>
      campaigns.filter(
        (c) =>
          c.channel === 'google_search' ||
          c.channel === 'google_display' ||
          c.channel === 'google_youtube' ||
          c.channel === 'google_pmax' ||
          c.channel === 'google_shopping',
      ),
    [campaigns],
  );
  const totalSpend = googleCampaigns.reduce((s, c) => s + (c.recordedSpend || 0), 0);
  const totalClicks = googleCampaigns.reduce((s, c) => s + (c.recordedClicks || 0), 0);
  const totalImpressions = googleCampaigns.reduce((s, c) => s + (c.recordedImpressions || 0), 0);
  const googleLeads = leads.filter((l) => googleCampaigns.some((c) => c.id === l.campaignId));
  const googleQualified = googleLeads.filter((l) => l.score >= 55).length;

  const checklist = [
    { label: 'Nombre de campaña definido', ok: config.campaignName.trim().length >= 3 },
    { label: 'Ubicación geográfica definida', ok: config.locations.trim().length >= 2 },
    { label: 'Presupuesto diario mayor a 0', ok: parseMoneyInput(config.dailyBudget) > 0 },
    {
      label: 'Palabras clave listas (requerido en Búsqueda/Shopping)',
      ok:
        config.campaignType === 'pmax' ||
        config.campaignType === 'display' ||
        config.campaignType === 'youtube' ||
        config.highIntentKeywords.length >= 3,
    },
    { label: 'Al menos 2 títulos de anuncio', ok: config.headlines.filter((h) => h.trim().length >= 3).length >= 2 },
    { label: 'Google Tag / GA4 configurado', ok: Boolean(config.googleTagId || config.ga4PropertyId), warning: true },
  ];
  const requiredMissing = checklist.filter((c) => !c.ok && !c.warning);

  const handleSaveDraft = async () => {
    setFeedback(null);
    if (!user || !activeOrg) {
      setFeedback('Iniciá sesión y elegí una organización para guardar el borrador.');
      return;
    }
    if (!config.explicitPublishConfirmed) {
      setFeedback('Confirmá explícitamente la revisión antes de guardar.');
      return;
    }
    setSavingDraft(true);
    try {
      const channelMap: Record<GoogleAdsWorkspaceConfig['campaignType'], CampaignChannel> = {
        search: 'google_search',
        display: 'google_display',
        youtube: 'google_youtube',
        shopping: 'google_shopping',
        pmax: 'google_pmax',
        app: 'google_pmax',
      };
      const id = await onCreateCampaign({
        name: config.campaignName,
        channel: channelMap[config.campaignType],
        metaAccountId: config.googleAdsCustomerId || 'pendiente_conexion',
        creativeId: '',
        dailyBudget: parseMoneyInput(config.dailyBudget),
        currency: activeBlueprint?.product.currency ?? 'USD',
        linkedOpportunityId: activeBlueprint?.product.linkedOpportunityId || undefined,
        targetKeywords: config.highIntentKeywords,
        negativeKeywords: config.negativeKeywords,
        pixelOrConversionId: config.googleTagId || config.ga4PropertyId || undefined,
      });
      if (id) {
        updateGoogle({ linkedCampaignId: id });
        setFeedback('Borrador de Google Ads guardado correctamente (pendiente de aprobación y publicación real).');
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Error al guardar el borrador.');
    } finally {
      setSavingDraft(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 dark:border-[#1e2d4a] pb-5">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1">
            <Globe className="h-3.5 w-3.5" />
            <span>
              Espacio exclusivo Google Ads · {isGoogleConnected ? 'Conexión verificada' : 'Sin conexión API en vivo'}
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Google Ads
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Configuración separada para Búsqueda, Display, YouTube, Shopping y Performance Max ({guidanceMode === 'guiado' ? 'Modo guiado' : 'Modo avanzado'}).
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAssistant}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 whitespace-nowrap shrink-0"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>Ayuda IA</span>
        </button>
      </div>

      {/* 10 Tabs */}
      <nav
        aria-label="Solapas de Google Ads"
        className="flex items-center gap-1 overflow-x-auto border-b border-slate-200 dark:border-[#1e2d4a] pb-px"
      >
        {GOOGLE_TABS.map((tab) => {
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

      <div className="rounded-2xl border border-slate-200 dark:border-[#1e2d4a] bg-white dark:bg-[#0e1629] p-5 sm:p-6 space-y-5">
        {activeTab === 'objetivo' && (
          <div className="space-y-4">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Objetivo de la campaña
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {([
                { id: 'clientes_potenciales', label: 'Clientes potenciales', desc: 'Ideal para formularios calificados y consultas comerciales.' },
                { id: 'ventas', label: 'Ventas', desc: 'Cuando podés atribuir el cierre real al clic.' },
                { id: 'trafico_web', label: 'Tráfico al sitio web', desc: 'Útil para llevar demanda hacia tu página de producto.' },
                { id: 'notoriedad', label: 'Notoriedad de marca', desc: 'Campañas de Display o YouTube para posicionamiento.' },
                { id: 'descargas_app', label: 'Descargas de app', desc: 'Para instalaciones móviles.' },
              ] as const).map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => updateGoogle({ objective: o.id })}
                  className={`text-left p-4 rounded-lg border ${
                    config.objective === o.id
                      ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
                      : 'border-slate-200 dark:border-[#1e2d4a]'
                  }`}
                >
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">{o.label}</div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{o.desc}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'tipo' && (
          <div className="space-y-4">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Tipo de campaña en Google Ads
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {GOOGLE_CAMPAIGN_TYPES.map((t) => {
                const selected = config.campaignType === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      const nextCompatible = GOOGLE_CAMPAIGN_COMPATIBLE_BIDDING[t.id];
                      updateGoogle({
                        campaignType: t.id,
                        biddingStrategy: nextCompatible.some((b) => b.id === config.biddingStrategy)
                          ? config.biddingStrategy
                          : nextCompatible[0].id,
                      });
                    }}
                    className={`text-left p-4 rounded-lg border ${
                      selected
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
                        : 'border-slate-200 dark:border-[#1e2d4a]'
                    }`}
                  >
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">{t.label}</div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t.bestFor}</p>
                  </button>
                );
              })}
            </div>
            <label className="block max-w-md space-y-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Nombre de campaña</span>
              <input
                type="text"
                value={config.campaignName}
                onChange={(e) => updateGoogle({ campaignName: e.target.value })}
                className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
              />
            </label>
          </div>
        )}

        {activeTab === 'palabras' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Palabras clave y exclusiones negativas
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Origen actual: {config.keywordSource === 'estimacion_ia' ? 'Estimaciones IA (verificar volumen en Planificador de Google)' : config.keywordSource === 'dato_verificado' ? 'Dato verificado' : 'Carga manual'}.
                </p>
              </div>
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => void handleGenerateKeywords()}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white shrink-0"
              >
                {aiLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                <span>{aiLoading ? 'Generando…' : 'Sugerir con IA'}</span>
              </button>
            </div>

            {aiError && (
              <div className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between">
                <span>{aiError}</span>
                {!user && (
                  <button type="button" onClick={() => void onSignIn()} className="underline font-medium">
                    Iniciar sesión
                  </button>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-3">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Alta intención comercial ({config.highIntentKeywords.length})
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={kwInput}
                    onChange={(e) => setKwInput(e.target.value)}
                    placeholder='Ej: [comprar franquicia cafe]'
                    className="flex-1 h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!kwInput.trim()) return;
                      updateGoogle({ highIntentKeywords: [...config.highIntentKeywords, kwInput.trim()], keywordSource: 'manual' });
                      setKwInput('');
                    }}
                    className="h-9 px-3 rounded-lg border border-slate-200 dark:border-[#273859] text-xs font-medium inline-flex items-center gap-1"
                  >
                    <Plus className="h-3.5 w-3.5" /> Agregar
                  </button>
                </div>
                <ul className="space-y-1.5 max-h-60 overflow-y-auto">
                  {config.highIntentKeywords.map((kw, idx) => (
                    <li
                      key={`${kw}-${idx}`}
                      className="flex items-center justify-between px-3 py-1.5 rounded-md bg-slate-50 dark:bg-[#131e36]/60 text-xs text-slate-800 dark:text-slate-200"
                    >
                      <span>{kw}</span>
                      <button
                        type="button"
                        onClick={() => updateGoogle({ highIntentKeywords: config.highIntentKeywords.filter((_, i) => i !== idx) })}
                        className="text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-3">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Palabras clave negativas ({config.negativeKeywords.length})
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={negInput}
                    onChange={(e) => setNegInput(e.target.value)}
                    placeholder="Ej: gratis, trabajo, sueldo"
                    className="flex-1 h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!negInput.trim()) return;
                      updateGoogle({ negativeKeywords: [...config.negativeKeywords, negInput.trim()] });
                      setNegInput('');
                    }}
                    className="h-9 px-3 rounded-lg border border-slate-200 dark:border-[#273859] text-xs font-medium inline-flex items-center gap-1"
                  >
                    <Plus className="h-3.5 w-3.5" /> Agregar
                  </button>
                </div>
                <ul className="space-y-1.5 max-h-60 overflow-y-auto">
                  {config.negativeKeywords.map((kw, idx) => (
                    <li
                      key={`${kw}-${idx}`}
                      className="flex items-center justify-between px-3 py-1.5 rounded-md bg-slate-50 dark:bg-[#131e36]/60 text-xs text-slate-600 dark:text-slate-300"
                    >
                      <span>− {kw}</span>
                      <button
                        type="button"
                        onClick={() => updateGoogle({ negativeKeywords: config.negativeKeywords.filter((_, i) => i !== idx) })}
                        className="text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'audiencias' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Ubicaciones</span>
              <input
                type="text"
                value={config.locations}
                onChange={(e) => updateGoogle({ locations: e.target.value })}
                placeholder="Ej: Argentina — CABA, GBA, Córdoba"
                className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Idiomas</span>
              <input
                type="text"
                value={config.languages}
                onChange={(e) => updateGoogle({ languages: e.target.value })}
                className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
              />
            </label>
            <label className="space-y-1.5 md:col-span-2">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Señales de audiencia / observación</span>
              <textarea
                rows={2}
                value={config.audienceSignals}
                onChange={(e) => updateGoogle({ audienceSignals: e.target.value })}
                placeholder="Ej: Usuarios interesados en negocios, franquicias o inversiones comerciales."
                className="w-full p-3 text-sm rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
              />
            </label>
          </div>
        )}

        {activeTab === 'presupuesto' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Presupuesto diario ({activeBlueprint?.product.currency ?? 'USD'})
                </span>
                <input
                  type="text"
                    inputMode="decimal"
                  value={config.dailyBudget}
                  onChange={(e) => updateGoogle({ dailyBudget: e.target.value })}
                  placeholder="Ej: 20"
                  className="w-full h-10 px-3 text-sm font-mono-tabular rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Estrategia de puja compatible con {GOOGLE_CAMPAIGN_TYPES.find((t) => t.id === config.campaignType)?.label}
                </span>
                <select
                  value={config.biddingStrategy}
                  onChange={(e) =>
                    updateGoogle({ biddingStrategy: e.target.value as GoogleAdsWorkspaceConfig['biddingStrategy'] })
                  }
                  className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                >
                  {compatibleBidding.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {compatibleBidding.find((b) => b.id === config.biddingStrategy)?.hint}
            </p>
          </div>
        )}

        {activeTab === 'anuncios' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-3">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">Títulos (máx. 30 caracteres)</div>
              {config.headlines.map((h, i) => (
                <input
                  key={i}
                  type="text"
                  maxLength={30}
                  value={h}
                  onChange={(e) => {
                    const next = [...config.headlines];
                    next[i] = e.target.value;
                    updateGoogle({ headlines: next });
                  }}
                  placeholder={`Título ${i + 1}`}
                  className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                />
              ))}
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 pt-2">Descripciones (máx. 90 caracteres)</div>
              {config.descriptions.map((d, i) => (
                <textarea
                  key={i}
                  rows={2}
                  maxLength={90}
                  value={d}
                  onChange={(e) => {
                    const next = [...config.descriptions];
                    next[i] = e.target.value;
                    updateGoogle({ descriptions: next });
                  }}
                  placeholder={`Descripción ${i + 1}`}
                  className="w-full p-2.5 text-sm rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                />
              ))}
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-[#1e2d4a] bg-slate-50 dark:bg-[#070d1b] p-4 space-y-2 h-fit">
              <div className="text-[11px] uppercase tracking-wider text-slate-400">Vista previa de Búsqueda</div>
              <div className="text-xs text-slate-500">Patrocinado · {config.finalUrl || 'https://tu-sitio.com'}</div>
              <div className="text-base font-medium text-blue-700 dark:text-blue-400">
                {config.headlines.filter(Boolean).join(' | ') || 'Tus títulos aparecerán acá'}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {config.descriptions.filter(Boolean).join(' ') || 'Tu descripción comercial aparecerá acá.'}
              </p>
              <div className="text-xs text-slate-500 pt-2">
                Recursos: {config.extensions.join(' · ')}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'landing' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">URL final de destino</span>
                <input
                  type="url"
                  value={config.finalUrl}
                  onChange={(e) => updateGoogle({ finalUrl: e.target.value })}
                  placeholder="https://..."
                  className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                />
              </label>
              {landingPages.length > 0 && (
                <label className="space-y-1.5">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Vincular landing creada en GELOB</span>
                  <select
                    value={config.linkedLandingId}
                    onChange={(e) => updateGoogle({ linkedLandingId: e.target.value })}
                    className="w-full h-10 px-3 text-sm rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                  >
                    <option value="">Seleccionar landing…</option>
                    {landingPages.map((lp) => (
                      <option key={lp.id} value={lp.id}>
                        {lp.title}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>

            <div className="pt-2 space-y-2">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Checklist de calidad de landing page
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {([
                  { key: 'fastLoad', label: 'Carga rápida (< 3 segundos)' },
                  { key: 'mobileReady', label: 'Adaptada 100% a celulares' },
                  { key: 'clearOffer', label: 'Oferta y filtro de inversión claros' },
                  { key: 'workingForm', label: 'Formulario probado y funcionando' },
                  { key: 'strongCta', label: 'Llamado a la acción visible' },
                  { key: 'goodUx', label: 'Navegación simple sin distracciones' },
                ] as const).map((item) => (
                  <label
                    key={item.key}
                    className="flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#1e2d4a] text-sm cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={config.landingAudit[item.key]}
                      onChange={(e) =>
                        updateGoogle({
                          landingAudit: { ...config.landingAudit, [item.key]: e.target.checked },
                        })
                      }
                      className="accent-blue-600"
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'conversiones' && (
          <div className="space-y-4">
            <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Estado real Google Ads / GA4: <strong>{isGoogleConnected ? 'Conectado' : 'Sin credenciales verificadas'}</strong>. Podés exportar conversiones calificadas offline en CSV para subirlas manualmente a Google Ads.
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">ID de cliente Google Ads</span>
                <input
                  type="text"
                  value={config.googleAdsCustomerId}
                  onChange={(e) => updateGoogle({ googleAdsCustomerId: e.target.value })}
                  placeholder="Ej: 123-456-7890"
                  className="w-full h-10 px-3 text-sm font-mono-tabular rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">ID Google Tag (AW-…)</span>
                <input
                  type="text"
                  value={config.googleTagId}
                  onChange={(e) => updateGoogle({ googleTagId: e.target.value })}
                  placeholder="AW-123456789"
                  className="w-full h-10 px-3 text-sm font-mono-tabular rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Propiedad GA4 (G-…)</span>
                <input
                  type="text"
                  value={config.ga4PropertyId}
                  onChange={(e) => updateGoogle({ ga4PropertyId: e.target.value })}
                  placeholder="G-XXXXXXXXXX"
                  className="w-full h-10 px-3 text-sm font-mono-tabular rounded-lg border border-slate-200 dark:border-[#273859] bg-white dark:bg-[#070d1b]"
                />
              </label>
            </div>
            <button
              type="button"
              onClick={handleExportOfflineCsv}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#273859] hover:bg-slate-50 dark:hover:bg-[#131e36] text-slate-700 dark:text-slate-200"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Exportar conversiones offline CSV (con gclid)</span>
            </button>
          </div>
        )}

        {activeTab === 'revision' && (
          <div className="space-y-4">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Revisión final antes de guardar borrador
            </h2>
            <ul className="space-y-2">
              {checklist.map((item) => (
                <li key={item.label} className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200">
                  {item.ok ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertTriangle className={`h-4 w-4 shrink-0 ${item.warning ? 'text-amber-500' : 'text-rose-500'}`} />
                  )}
                  <span>{item.label}</span>
                </li>
              ))}
            </ul>
            <label className="flex items-start gap-2.5 pt-2 text-xs text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={config.explicitPublishConfirmed}
                onChange={(e) => updateGoogle({ explicitPublishConfirmed: e.target.checked })}
                className="accent-blue-600 mt-0.5"
              />
              <span>
                Confirmo que revisé la configuración de Google Ads y autorizo guardar el borrador en mi organización (sin publicación automática ni cargo real hasta vincular y aprobar).
              </span>
            </label>
            {feedback && (
              <p className="text-xs text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-lg p-3">
                {feedback}
              </p>
            )}
            <button
              type="button"
              disabled={savingDraft || requiredMissing.length > 0 || !config.explicitPublishConfirmed}
              onClick={() => void handleSaveDraft()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white"
            >
              {savingDraft && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Guardar borrador en Google Ads</span>
            </button>
          </div>
        )}

        {activeTab === 'resultados' && (
          <div className="space-y-4">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Resultados reales registrados en Google Ads
            </h2>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: 'Inversión registrada', val: `${activeBlueprint?.product.currency ?? 'USD'} ${totalSpend.toLocaleString('es-AR')}` },
                { label: 'Impresiones', val: totalImpressions.toLocaleString('es-AR') },
                { label: 'Clics', val: totalClicks.toLocaleString('es-AR') },
                { label: 'Leads calificados', val: `${googleQualified} / ${googleLeads.length}` },
              ].map((kpi) => (
                <div key={kpi.label} className="rounded-lg border border-slate-200 dark:border-[#1e2d4a] p-4">
                  <div className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</div>
                  <div className="font-mono-tabular text-xl font-semibold text-slate-900 dark:text-white mt-1">
                    {kpi.val}
                  </div>
                </div>
              ))}
            </div>
            {googleCampaigns.length === 0 && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Aún no hay campañas de Google Ads registradas con datos reales. No se inventan métricas ni conversiones.
              </p>
            )}
            <button
              type="button"
              onClick={() => onNavigateSection('rentabilidad')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              Ver comparativa completa Meta Ads vs Google Ads →
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
