import React, { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  KeyRound,
  Link2,
  Lock,
  Megaphone,
  Pause,
  Play,
  Plus,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { INITIAL_INDUSTRY_SECTORS } from '../../config/navigation';
import { getPublicFunnelId } from '../../services/gelobStore';
import {
  AdCampaignRecord,
  AdCreativeRecord,
  CampaignChannel,
  CommercialGoalDraft,
  GovernanceSettingsRecord,
  IntegrationConnectionRecord,
  IntegrationServiceId,
  LandingPageRecord,
  NavigationSectionId,
  OpportunityRecord,
  OrganizationLeadRecord,
  OrganizationMemberRecord,
  OrganizationRecord,
  SmartFormRecord,
  UserProfileMode,
} from '../../types/gelob';
import {
  buildTrackedDestinationUrl,
  generateGoogleOfflineConversionsCsv,
} from '../../utils/attributionAndConversions';
import { evaluateCampaignTrafficLights } from '../../utils/commercialHealth';
import { parseNumericValue } from '../../utils/leadScoring';
import { OrgAccessGuard } from './OrgAccessGuard';

interface MetaAdsCentralViewProps {
  user: User | null;
  authReady: boolean;
  onSignIn: () => Promise<void>;
  profileMode: UserProfileMode;
  activeOrg: OrganizationRecord | null;
  currentMember: OrganizationMemberRecord | null;
  canEdit: boolean;
  goalDraft: CommercialGoalDraft;
  opportunities: OpportunityRecord[];
  adCreatives: AdCreativeRecord[];
  campaigns: AdCampaignRecord[];
  leads?: OrganizationLeadRecord[];
  landingPages?: LandingPageRecord[];
  smartForms?: SmartFormRecord[];
  governanceSettings: GovernanceSettingsRecord | null;
  integrations: IntegrationConnectionRecord[];
  onCreateCampaign: (campaign: {
    name: string;
    channel: CampaignChannel;
    metaAccountId: string;
    creativeId: string;
    dailyBudget: number;
    currency: OrganizationRecord['defaultCurrency'];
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
  onNavigateSection: (section: NavigationSectionId) => void;
}

const CHANNEL_TEXT: Record<CampaignChannel, string> = {
  meta_instagram: 'Meta Instagram',
  meta_facebook: 'Meta Facebook',
  meta_whatsapp: 'Meta Click a WhatsApp',
  formulario_web: 'Formulario Instantáneo / Web',
  google_search: 'Google Ads · Búsqueda',
  google_display: 'Google Ads · Display',
  google_youtube: 'Google Ads · YouTube',
  google_pmax: 'Google Ads · Performance Max',
  google_shopping: 'Google Ads · Shopping',
  tiktok_ads: 'TikTok Ads',
  linkedin_ads: 'LinkedIn Ads',
  email_marketing: 'Email Marketing / Nutrición',
};

const STATUS_TEXT: Record<AdCampaignRecord['status'], string> = {
  borrador: 'Borrador',
  pendiente_aprobacion: 'Pendiente de aprobación de gasto',
  lista_para_meta: 'Habilitada / Lista para ejecutar',
  pausada: 'Pausada',
};

const TRACKED_INTEGRATION_IDS: Array<{
  id: IntegrationServiceId;
  label: string;
  scopeNote: string;
}> = [
  { id: 'meta_marketing', label: 'Meta Marketing API', scopeNote: 'ads_management, ads_read' },
  { id: 'meta_pixel', label: 'Meta Pixel', scopeNote: 'Eventos web con consentimiento' },
  { id: 'meta_capi', label: 'Meta Conversions API (CAPI)', scopeNote: 'Deduplicación servidor' },
  { id: 'google_ads', label: 'Google Ads API', scopeNote: 'adwords (Búsqueda, PMax, YouTube)' },
  { id: 'google_analytics_4', label: 'Google Analytics 4', scopeNote: 'analytics.readonly' },
  { id: 'google_tag_manager', label: 'Google Tag Manager', scopeNote: 'Contenedor y triggers' },
  { id: 'tiktok_ads', label: 'TikTok Ads API', scopeNote: 'Opcional según rubro' },
  { id: 'linkedin_ads', label: 'LinkedIn Ads', scopeNote: 'B2B / Franquicias corporativas' },
  { id: 'email_marketing', label: 'Email Marketing', scopeNote: 'Secuencias y remarketing' },
];

interface KeywordPlanResult {
  highIntentKeywords: string[];
  negativeKeywords: string[];
  matchTypeGuidance: string;
  biddingStrategy: string;
  adExtensions: string[];
  trackingPlan: string[];
}

export const MetaAdsCentralView: React.FC<MetaAdsCentralViewProps> = ({
  user,
  authReady,
  onSignIn,
  profileMode,
  activeOrg,
  currentMember,
  canEdit,
  goalDraft,
  opportunities,
  adCreatives,
  campaigns,
  leads = [],
  landingPages = [],
  smartForms = [],
  governanceSettings,
  integrations,
  onCreateCampaign,
  onUpdateCampaign,
  onNavigateSection,
}) => {
  const [activeTab, setActiveTab] = useState<'campanas' | 'keywords' | 'tracking'>('campanas');
  const [selectedFunnelByCampaign, setSelectedFunnelByCampaign] = useState<Record<string, string>>({});
  const [copiedCampaignId, setCopiedCampaignId] = useState<string | null>(null);

  // Campaign creation state
  const [name, setName] = useState('');
  const [channel, setChannel] = useState<CampaignChannel>('meta_instagram');
  const [linkedOpportunityId, setLinkedOpportunityId] = useState('');
  const [metaAccountId, setMetaAccountId] = useState('');
  const [creativeId, setCreativeId] = useState('');
  const [dailyBudget, setDailyBudget] = useState('25');
  const [pixelOrConversionId, setPixelOrConversionId] = useState('');
  const [capiEnabled, setCapiEnabled] = useState(true);
  const [targetKeywordsInput, setTargetKeywordsInput] = useState('');
  const [negativeKeywordsInput, setNegativeKeywordsInput] = useState('');

  // Verified metrics editing
  const [editingMetricsId, setEditingMetricsId] = useState<string | null>(null);
  const [spendInput, setSpendInput] = useState('');
  const [clicksInput, setClicksInput] = useState('');
  const [impressionsInput, setImpressionsInput] = useState('');

  // Google Ads keyword planner state
  const [kwOpportunityId, setKwOpportunityId] = useState('');
  const [kwOffering, setKwOffering] = useState(goalDraft.offeringName);
  const [kwSector, setKwSector] = useState(
    INITIAL_INDUSTRY_SECTORS.find((s) => s.id === goalDraft.sectorId)?.name || 'Comercial',
  );
  const [kwLocation, setKwLocation] = useState(goalDraft.locationScope);
  const [kwMinCapital, setKwMinCapital] = useState('');
  const [kwObjective, setKwObjective] = useState(goalDraft.commercialObjective);
  const [planningKeywords, setPlanningKeywords] = useState(false);
  const [keywordPlan, setKeywordPlan] = useState<KeywordPlanResult | null>(null);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const integrationMap = useMemo(() => {
    const map = new Map<IntegrationServiceId, IntegrationConnectionRecord>();
    integrations.forEach((item) => map.set(item.serviceId, item));
    return map;
  }, [integrations]);

  if (!authReady || !user || !activeOrg) {
    return (
      <OrgAccessGuard
        user={user}
        authReady={authReady}
        activeOrg={activeOrg}
        modulePhaseLabel="Fase 7 · Central Publicitaria Multicanal"
        moduleTitle="Central Publicitaria Multicanal"
        moduleDescription="Administrá campañas en Meta Ads, Google Ads, TikTok y LinkedIn con aprobación explícita de gasto, palabras clave negativas y métricas reales."
        onSignIn={onSignIn}
        onNavigateSection={onNavigateSection}
      />
    );
  }

  const approvedCreatives = adCreatives.filter((c) => c.approvalStatus === 'aprobado');
  const canApproveSpend = Boolean(currentMember?.canApproveSpend);
  const emergencyPaused = Boolean(governanceSettings?.globalEmergencyPause);
  const dailySpendCap = governanceSettings?.dailySpendLimit ?? 0;

  const totalApprovedDailyBudget = campaigns
    .filter((c) => c.status === 'lista_para_meta')
    .reduce((sum, c) => sum + (c.dailyBudget || 0), 0);

  const connectedAdsCount = TRACKED_INTEGRATION_IDS.filter(
    (item) => integrationMap.get(item.id)?.status === 'conectado',
  ).length;

  const isGoogleOrSearchChannel =
    channel === 'google_search' ||
    channel === 'google_pmax' ||
    channel === 'google_shopping' ||
    channel === 'google_display' ||
    channel === 'google_youtube';

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) {
      setErrorMsg('Tu rol Lector no permite crear campañas.');
      return;
    }
    if (!name.trim()) {
      setErrorMsg('Indicá el nombre de la campaña.');
      return;
    }
    setBusyId('create');
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const targetKeywords = targetKeywordsInput
        .split(/[\n,]/)
        .map((s) => s.trim())
        .filter(Boolean);
      const negativeKeywords = negativeKeywordsInput
        .split(/[\n,]/)
        .map((s) => s.trim())
        .filter(Boolean);

      await onCreateCampaign({
        name: name.trim(),
        channel,
        metaAccountId: metaAccountId.trim(),
        creativeId: creativeId || approvedCreatives[0]?.id || '',
        dailyBudget: Math.max(0, parseNumericValue(dailyBudget)),
        currency: activeOrg.defaultCurrency,
        linkedOpportunityId: linkedOpportunityId || undefined,
        targetKeywords: targetKeywords.length > 0 ? targetKeywords : undefined,
        negativeKeywords: negativeKeywords.length > 0 ? negativeKeywords : undefined,
        pixelOrConversionId: pixelOrConversionId.trim() || undefined,
        capiEnabled,
      });
      setName('');
      setTargetKeywordsInput('');
      setNegativeKeywordsInput('');
      setStatusMsg('Borrador de campaña creado. Requiere aprobación explícita de gasto antes de habilitar.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo crear la campaña.');
    } finally {
      setBusyId(null);
    }
  };

  const handleApproveBudget = async (cmp: AdCampaignRecord) => {
    if (!canApproveSpend) {
      setErrorMsg('Tu usuario no tiene el permiso "Aprobar gastos" en esta organización.');
      return;
    }
    if (emergencyPaused) {
      setErrorMsg(
        'Pausa Global de Emergencia activa en Agentes y Gobernanza. Desactivala antes de habilitar presupuestos.',
      );
      return;
    }
    if (dailySpendCap > 0 && cmp.dailyBudget > dailySpendCap) {
      setErrorMsg(
        `El presupuesto diario (${cmp.currency} ${cmp.dailyBudget}) supera el tope configurado en Gobernanza (${governanceSettings?.currency || cmp.currency} ${dailySpendCap}/día).`,
      );
      return;
    }
    setBusyId(cmp.id);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await onUpdateCampaign({
        campaign: cmp,
        updates: {
          spendApproved: true,
          status: 'lista_para_meta',
        },
        auditSummary: `Presupuesto diario aprobado (${cmp.currency} ${cmp.dailyBudget}/día).`,
      });
      setStatusMsg(`Presupuesto aprobado para "${cmp.name}".`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo aprobar el presupuesto.');
    } finally {
      setBusyId(null);
    }
  };

  const handleTogglePause = async (cmp: AdCampaignRecord) => {
    if (!canEdit) return;
    const nextStatus = cmp.status === 'pausada' ? 'lista_para_meta' : 'pausada';
    if (nextStatus === 'lista_para_meta') {
      if (emergencyPaused) {
        setErrorMsg('No se puede reanudar campañas mientras esté activa la Pausa Global de Emergencia.');
        return;
      }
      if (!cmp.spendApproved) {
        setErrorMsg('Primero aprobá el presupuesto de la campaña.');
        return;
      }
    }
    setBusyId(cmp.id);
    setErrorMsg(null);
    try {
      await onUpdateCampaign({
        campaign: cmp,
        updates: { status: nextStatus },
        auditSummary: `Estado cambiado a ${nextStatus}.`,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo actualizar el estado.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveMetrics = async (cmp: AdCampaignRecord) => {
    if (!canEdit) return;
    setBusyId(cmp.id);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await onUpdateCampaign({
        campaign: cmp,
        updates: {
          recordedSpend: Math.max(0, parseNumericValue(spendInput)),
          recordedClicks: Math.max(0, Math.floor(parseNumericValue(clicksInput))),
          recordedImpressions: Math.max(0, Math.floor(parseNumericValue(impressionsInput))),
        },
        auditSummary: 'Métricas reales de campaña actualizadas.',
      });
      setEditingMetricsId(null);
      setStatusMsg(`Métricas reales guardadas para "${cmp.name}".`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudieron guardar las métricas.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSelectKwOpportunity = (oppId: string) => {
    setKwOpportunityId(oppId);
    const opp = opportunities.find((o) => o.id === oppId);
    if (!opp) return;
    setKwOffering(opp.title);
    const secName = INITIAL_INDUSTRY_SECTORS.find((s) => s.id === opp.sectorId)?.name || opp.sectorId;
    setKwSector(opp.subSector ? `${secName} (${opp.subSector})` : secName);
    setKwLocation(opp.locationScope);
    setKwMinCapital(opp.mandatoryMinimumCapital > 0 ? String(opp.mandatoryMinimumCapital) : '');
    setKwObjective(opp.commercialConditions || opp.documentationSummary || '');
  };

  const handleGenerateKeywords = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kwOffering.trim() && !kwObjective.trim()) {
      setErrorMsg('Indicá una oferta o seleccioná una oportunidad para generar palabras clave.');
      return;
    }
    setPlanningKeywords(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/ads/keywords', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          offeringName: kwOffering.trim(),
          sectorName: kwSector.trim(),
          locationScope: kwLocation.trim(),
          currency: activeOrg.defaultCurrency,
          mandatoryMinimumCapital: parseNumericValue(kwMinCapital),
          commercialObjective: kwObjective.trim(),
        }),
      });
      const data = (await resp.json()) as { plan?: KeywordPlanResult; error?: string };
      if (!resp.ok || !data.plan) {
        throw new Error(data.error || 'No se pudo generar el plan de palabras clave.');
      }
      setKeywordPlan(data.plan);
      setStatusMsg('Plan de palabras clave y negativas generado con Google Ads & SEO.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al generar palabras clave.');
    } finally {
      setPlanningKeywords(false);
    }
  };

  const handleApplyKeywordsToCampaignDraft = () => {
    if (!keywordPlan) return;
    setChannel('google_search');
    setName(`Google Search — ${kwOffering || kwSector}`.slice(0, 120));
    if (kwOpportunityId) setLinkedOpportunityId(kwOpportunityId);
    setTargetKeywordsInput(keywordPlan.highIntentKeywords.join(', '));
    setNegativeKeywordsInput(keywordPlan.negativeKeywords.join(', '));
    setActiveTab('campanas');
    setStatusMsg('Palabras clave y negativas cargadas en el formulario de campaña Google Search.');
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5 max-w-3xl">
          <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
            Fase 7 · Central Publicitaria Multicanal (Meta, Google Ads, TikTok, LinkedIn)
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            {profileMode === 'emprendedor' ? 'Mis Campañas Publicitarias' : 'Central Publicitaria Multicanal'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Administrá campañas con piezas revisadas, topes de presupuesto por gobernanza, palabras clave de intención compradora y métricas reales verificadas.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Secciones de pauta"
          className="inline-flex p-1 rounded-lg bg-slate-200/70 dark:bg-[#131e36] border border-slate-200 dark:border-[#273859] shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'campanas'}
            onClick={() => setActiveTab('campanas')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'campanas'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-[#0e1629] dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Campañas ({campaigns.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'keywords'}
            onClick={() => setActiveTab('keywords')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'keywords'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-[#0e1629] dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Google Ads · Keywords
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'tracking'}
            onClick={() => setActiveTab('tracking')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              activeTab === 'tracking'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-[#0e1629] dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            APIs y Tracking ({connectedAdsCount}/{TRACKED_INTEGRATION_IDS.length})
          </button>
        </div>
      </section>

      {/* Emergency Pause & Governance Summary */}
      {emergencyPaused && (
        <div
          role="alert"
          className="rounded-xl border border-red-300 bg-red-50 text-red-900 dark:border-red-800/60 dark:bg-red-950/40 dark:text-red-200 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <div className="text-xs space-y-0.5">
              <div className="font-semibold text-sm">Pausa Global de Emergencia Activada</div>
              <p>
                Por regla de gobernanza, ninguna campaña puede aprobarse ni reanudarse hasta desactivar la pausa global en Agentes y Automatización.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSection('automatizaciones')}
            className="text-xs font-medium px-3 py-1.5 rounded-lg bg-red-600 text-white hover:bg-red-700 whitespace-nowrap shrink-0"
          >
            Revisar en Gobernanza
          </button>
        </div>
      )}

      {/* Honest Readiness Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-[#1e2d4a]">
        <div className="p-4">
          <div className="text-xs text-slate-500">Presupuesto habilitado diario</div>
          <div className="mt-1 font-mono-tabular text-lg font-semibold text-slate-900 dark:text-slate-100">
            {activeOrg.defaultCurrency} {totalApprovedDailyBudget.toLocaleString('es-AR')} / día
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            {dailySpendCap > 0
              ? `Tope Gobernanza: ${governanceSettings?.currency || activeOrg.defaultCurrency} ${dailySpendCap}/día`
              : 'Sin tope diario configurado en Gobernanza'}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">APIs publicitarias conectadas</div>
          <div className="mt-1 font-mono-tabular text-lg font-semibold text-slate-900 dark:text-slate-100">
            {connectedAdsCount} de {TRACKED_INTEGRATION_IDS.length}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            Cuenta base aislada: gbeliera.fqc@gmail.com
          </div>
        </div>
        <div className="p-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs text-slate-500">Modo de control activo</div>
            <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
              {governanceSettings?.autonomyMode === 'consultor'
                ? 'Modo Consultor'
                : governanceSettings?.autonomyMode === 'autonomo_controlado'
                ? 'Autónomo Controlado'
                : 'Modo Supervisado'}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500">Aprobación humana obligatoria en gasto</div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateSection('director-publicitario')}
              className="text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 whitespace-nowrap shrink-0"
            >
              Director IA
            </button>
            <button
              type="button"
              onClick={() => onNavigateSection('estudio-publicitario')}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-300 whitespace-nowrap shrink-0"
            >
              Estudio Creativo
            </button>
            <button
              type="button"
              onClick={() => {
                const eligible = leads.filter((l) => Boolean(l.gclid && l.gclid.trim()));
                if (eligible.length === 0) {
                  setErrorMsg(
                    'Todavía no hay leads calificados con gclid para exportar a Google Ads Offline.',
                  );
                  return;
                }
                const csv = generateGoogleOfflineConversionsCsv(leads);
                const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `gelob-google-ads-offline-${new Date().toISOString().slice(0, 10)}.csv`;
                a.click();
                URL.revokeObjectURL(url);
                setStatusMsg('CSV de conversiones offline para Google Ads descargado.');
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 dark:text-emerald-400 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              <span>CSV Google Offline</span>
            </button>
          </div>
        </div>
      </section>

      {(errorMsg || statusMsg) && (
        <div
          role={errorMsg ? 'alert' : 'status'}
          className={`rounded-xl border px-4 py-3 text-sm ${
            errorMsg
              ? 'border-red-300 bg-red-50 text-red-800 dark:border-red-800/60 dark:bg-red-950/40 dark:text-red-300'
              : 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300'
          }`}
        >
          {errorMsg ?? statusMsg}
        </div>
      )}

      {activeTab === 'campanas' && (
        <div className="space-y-8">
          {/* Create Multichannel Campaign Form */}
          <form
            onSubmit={handleCreateCampaign}
            className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-4"
          >
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
              Preparar campaña multicanal para aprobación
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
              <div className="lg:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nombre de campaña
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej.: Inversores Franquicia Córdoba · Search"
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Canal publicitario
                </label>
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as CampaignChannel)}
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  <optgroup label="Meta Ads & Mensajería">
                    <option value="meta_instagram">Meta Instagram</option>
                    <option value="meta_facebook">Meta Facebook</option>
                    <option value="meta_whatsapp">Meta Click a WhatsApp</option>
                    <option value="formulario_web">Formulario Web</option>
                  </optgroup>
                  <optgroup label="Google Ads">
                    <option value="google_search">Google Search</option>
                    <option value="google_pmax">Google Performance Max</option>
                    <option value="google_youtube">Google YouTube</option>
                    <option value="google_display">Google Display</option>
                    <option value="google_shopping">Google Shopping</option>
                  </optgroup>
                  <optgroup label="Otras redes y nutrición">
                    <option value="linkedin_ads">LinkedIn Ads</option>
                    <option value="tiktok_ads">TikTok Ads</option>
                    <option value="email_marketing">Email Marketing</option>
                  </optgroup>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Oportunidad asociada
                </label>
                <select
                  value={linkedOpportunityId}
                  onChange={(e) => setLinkedOpportunityId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="">Opcional / General</option>
                  {opportunities.map((opp) => (
                    <option key={opp.id} value={opp.id}>
                      {opp.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Pieza creativa aprobada
                </label>
                <select
                  value={creativeId}
                  onChange={(e) => setCreativeId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="">
                    {approvedCreatives.length === 0 ? 'Sin piezas aprobadas aún' : 'Seleccionar creatividad'}
                  </option>
                  {approvedCreatives.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Presupuesto ({activeOrg.defaultCurrency}/día)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={dailyBudget}
                  onChange={(e) => setDailyBudget(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm font-mono-tabular text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  ID de Cuenta Publicitaria (Meta / Google / LinkedIn)
                </label>
                <input
                  type="text"
                  value={metaAccountId}
                  onChange={(e) => setMetaAccountId(e.target.value)}
                  placeholder="Ej. act_123456 o 123-456-7890"
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-1.5 text-xs font-mono-tabular text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  ID de Pixel / Conversión GA4
                </label>
                <input
                  type="text"
                  value={pixelOrConversionId}
                  onChange={(e) => setPixelOrConversionId(e.target.value)}
                  placeholder="Ej. G-XXXX / Pixel 987654"
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-1.5 text-xs font-mono-tabular text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="flex items-end pb-1">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={capiEnabled}
                    onChange={(e) => setCapiEnabled(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>Conversiones offline / CAPI habilitadas con consentimiento</span>
                </label>
              </div>
            </div>

            {isGoogleOrSearchChannel && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-200 dark:border-[#1e2d4a]">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Palabras clave objetivo (separadas por coma)
                  </label>
                  <textarea
                    rows={2}
                    value={targetKeywordsInput}
                    onChange={(e) => setTargetKeywordsInput(e.target.value)}
                    placeholder="[comprar franquicia gastronomia], franquicia rentable argentina"
                    className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Palabras clave negativas (filtro anti-curiosos)
                  </label>
                  <textarea
                    rows={2}
                    value={negativeKeywordsInput}
                    onChange={(e) => setNegativeKeywordsInput(e.target.value)}
                    placeholder="gratis, empleo, trabajo, curso pdf, sin inversion"
                    className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-500">
                {dailySpendCap > 0 && parseNumericValue(dailyBudget) > dailySpendCap && (
                  <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-medium">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    El presupuesto diario supera el tope de Gobernanza ({dailySpendCap}/día).
                  </span>
                )}
              </div>
              <button
                type="submit"
                disabled={!canEdit || busyId === 'create'}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                <span>{busyId === 'create' ? 'Creando...' : 'Crear borrador de campaña'}</span>
              </button>
            </div>
          </form>

          {/* Campaigns List */}
          <section className="space-y-4">
            {campaigns.length === 0 ? (
              <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-8 text-sm text-slate-500 dark:text-slate-400 flex items-center gap-3">
                <Megaphone className="h-4 w-4 text-slate-400" />
                <span>
                  Todavía no creaste campañas en {activeOrg.name}. Prepará una arriba o desplegala directo desde Dossiers de Franquicias.
                </span>
              </div>
            ) : (
              campaigns.map((cmp) => {
                const isEditing = editingMetricsId === cmp.id;
                const linkedOpp = opportunities.find((o) => o.id === cmp.linkedOpportunityId);
                const tl = evaluateCampaignTrafficLights({
                  campaigns: [cmp],
                  leads,
                  governanceSettings,
                })[0];
                const ctr =
                  cmp.recordedImpressions > 0
                    ? `${((cmp.recordedClicks / cmp.recordedImpressions) * 100).toFixed(2)}%`
                    : 'Datos insuficientes';
                const cpc =
                  cmp.recordedSpend > 0 && cmp.recordedClicks > 0
                    ? `${cmp.currency} ${(cmp.recordedSpend / cmp.recordedClicks).toFixed(2)}`
                    : 'Datos insuficientes';

                return (
                  <div
                    key={cmp.id}
                    className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {CHANNEL_TEXT[cmp.channel]}
                          {cmp.metaAccountId ? ` · Cuenta ${cmp.metaAccountId}` : ''}
                          {linkedOpp ? ` · Oportunidad: ${linkedOpp.title}` : ''}
                          {cmp.pixelOrConversionId ? ` · Tracking: ${cmp.pixelOrConversionId}` : ''}
                        </div>
                        <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                          {cmp.name}
                        </h3>
                        <div className="text-xs font-mono-tabular text-slate-600 dark:text-slate-300">
                          Presupuesto: {cmp.currency} {cmp.dailyBudget}/día · Estado:{' '}
                          <span
                            className={
                              cmp.status === 'lista_para_meta'
                                ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                : cmp.status === 'pausada'
                                ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                : ''
                            }
                          >
                            {STATUS_TEXT[cmp.status]}
                          </span>
                          {cmp.capiEnabled ? ' · CAPI/Offline activo' : ''}
                          {tl && (
                            <>
                              {' · '}
                              <span
                                className={`font-semibold ${
                                  tl.color === 'verde'
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : tl.color === 'rojo'
                                      ? 'text-red-700 dark:text-red-400'
                                      : 'text-amber-700 dark:text-amber-400'
                                }`}
                              >
                                Semáforo {tl.color.toUpperCase()} ({tl.statusLabel})
                              </span>
                            </>
                          )}
                        </div>
                        {tl && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {tl.reason} {tl.recommendedAction}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {!cmp.spendApproved ? (
                          <button
                            type="button"
                            disabled={!canApproveSpend || busyId === cmp.id || emergencyPaused}
                            onClick={() => handleApproveBudget(cmp)}
                            title={
                              emergencyPaused
                                ? 'Bloqueado por Pausa Global de Emergencia'
                                : canApproveSpend
                                ? 'Aprobar gasto y habilitar campaña'
                                : 'Requiere permiso Aprobar gasto'
                            }
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50"
                          >
                            {canApproveSpend && !emergencyPaused ? (
                              <Check className="h-3.5 w-3.5" />
                            ) : (
                              <Lock className="h-3.5 w-3.5" />
                            )}
                            <span>Aprobar presupuesto y habilitar</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!canEdit || busyId === cmp.id || (cmp.status === 'pausada' && emergencyPaused)}
                            onClick={() => handleTogglePause(cmp)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36] disabled:opacity-50"
                          >
                            {cmp.status === 'pausada' ? (
                              <>
                                <Play className="h-3.5 w-3.5" />
                                <span>Reanudar</span>
                              </>
                            ) : (
                              <>
                                <Pause className="h-3.5 w-3.5" />
                                <span>Pausar</span>
                              </>
                            )}
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={!canEdit}
                          onClick={() => {
                            if (isEditing) {
                              setEditingMetricsId(null);
                            } else {
                              setEditingMetricsId(cmp.id);
                              setSpendInput(String(cmp.recordedSpend));
                              setClicksInput(String(cmp.recordedClicks));
                              setImpressionsInput(String(cmp.recordedImpressions));
                            }
                          }}
                          className="px-3 py-1.5 text-xs font-medium rounded-lg text-blue-600 hover:text-blue-700 dark:text-blue-400"
                        >
                          {isEditing ? 'Cancelar' : 'Cargar métricas verificadas'}
                        </button>
                      </div>
                    </div>

                    {(cmp.targetKeywords?.length || cmp.negativeKeywords?.length) ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-200 dark:border-[#1e2d4a]">
                        <div>
                          <span className="font-semibold text-slate-600 dark:text-slate-300">
                            Palabras clave objetivo:
                          </span>{' '}
                          <span className="text-slate-500">
                            {cmp.targetKeywords?.join(' · ') || 'No definidas'}
                          </span>
                        </div>
                        <div>
                          <span className="font-semibold text-red-700 dark:text-red-400">
                            Negativas:
                          </span>{' '}
                          <span className="text-slate-500">
                            {cmp.negativeKeywords?.join(' · ') || 'No definidas'}
                          </span>
                        </div>
                      </div>
                    ) : null}

                    {(landingPages.length > 0 || smartForms.length > 0) && (() => {
                      const availableFunnels = [
                        ...landingPages.map((lp) => ({
                          id: getPublicFunnelId(lp.id),
                          label: `Landing: ${lp.title}`,
                        })),
                        ...smartForms.map((f) => ({
                          id: getPublicFunnelId(f.id),
                          label: `Formulario: ${f.title}`,
                        })),
                      ];
                      const chosenFunnelId =
                        selectedFunnelByCampaign[cmp.id] || availableFunnels[0]?.id || '';
                      const trackedUrl = chosenFunnelId
                        ? buildTrackedDestinationUrl({
                            baseOrigin:
                              typeof window !== 'undefined' ? window.location.origin : '',
                            funnelId: chosenFunnelId,
                            channel: cmp.channel,
                            campaignName: cmp.name,
                          })
                        : '';
                      return (
                        <div className="rounded-lg bg-slate-50 dark:bg-[#070d1b]/70 border border-slate-200 dark:border-[#1e2d4a] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <Link2 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                            <select
                              aria-label={`Destino para ${cmp.name}`}
                              value={chosenFunnelId}
                              onChange={(e) =>
                                setSelectedFunnelByCampaign((prev) => ({
                                  ...prev,
                                  [cmp.id]: e.target.value,
                                }))
                              }
                              className="rounded border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#0e1629] px-2 py-1 text-[11px] max-w-[200px]"
                            >
                              {availableFunnels.map((fn) => (
                                <option key={fn.id} value={fn.id}>
                                  {fn.label}
                                </option>
                              ))}
                            </select>
                            <span className="font-mono-tabular text-[11px] text-slate-500 truncate">
                              {trackedUrl}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(trackedUrl);
                                setCopiedCampaignId(cmp.id);
                                setTimeout(() => setCopiedCampaignId(null), 2000);
                              } catch {
                                setStatusMsg(`URL con UTM de campaña: ${trackedUrl}`);
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#131e36] shrink-0"
                          >
                            <Copy className="h-3 w-3" />
                            <span>
                              {copiedCampaignId === cmp.id ? 'Copiada' : 'Copiar URL UTM'}
                            </span>
                          </button>
                        </div>
                      );
                    })()}

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 pt-3 border-t border-slate-200 dark:border-[#1e2d4a] text-xs">
                      <div>
                        <div className="text-slate-500">Gasto registrado</div>
                        <div className="font-mono-tabular text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                          {cmp.currency} {cmp.recordedSpend.toLocaleString('es-AR')}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">Impresiones</div>
                        <div className="font-mono-tabular text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                          {cmp.recordedImpressions.toLocaleString('es-AR')}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">Clics</div>
                        <div className="font-mono-tabular text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                          {cmp.recordedClicks.toLocaleString('es-AR')}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">CTR real</div>
                        <div className="font-mono-tabular text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                          {ctr}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">CPC real</div>
                        <div className="font-mono-tabular text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                          {cpc}
                        </div>
                      </div>
                    </div>

                    {isEditing && (
                      <div className="pt-3 border-t border-slate-200 dark:border-[#1e2d4a] grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">
                            Gasto real ({cmp.currency})
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={spendInput}
                            onChange={(e) => setSpendInput(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs font-mono-tabular"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">Clics</label>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={clicksInput}
                            onChange={(e) => setClicksInput(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs font-mono-tabular"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">Impresiones</label>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={impressionsInput}
                            onChange={(e) => setImpressionsInput(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs font-mono-tabular"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={busyId === cmp.id}
                          onClick={() => handleSaveMetrics(cmp)}
                          className="px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
                        >
                          Guardar métricas
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </section>
        </div>
      )}

      {activeTab === 'keywords' && (
        <section className="space-y-6">
          <form
            onSubmit={handleGenerateKeywords}
            className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-4"
          >
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                Planificador de Google Ads · Palabras Clave de Alta Intención y Negativas
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Generá términos transaccionales para atraer compradores con capital y bloquear búsquedas de curiosos o empleo.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Cargar desde Oportunidad
                </label>
                <select
                  value={kwOpportunityId}
                  onChange={(e) => handleSelectKwOpportunity(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="">Manual / Personalizado</option>
                  {opportunities.map((opp) => (
                    <option key={opp.id} value={opp.id}>
                      {opp.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Oferta o producto
                </label>
                <input
                  type="text"
                  value={kwOffering}
                  onChange={(e) => setKwOffering(e.target.value)}
                  placeholder="Ej.: Franquicia Café Urbano"
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Rubro y ubicación
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    aria-label="Rubro para palabras clave"
                    value={kwSector}
                    onChange={(e) => setKwSector(e.target.value)}
                    placeholder="Ej.: Franquicias"
                    className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="text"
                    aria-label="Ubicación para palabras clave"
                    value={kwLocation}
                    onChange={(e) => setKwLocation(e.target.value)}
                    placeholder="Ej.: Córdoba"
                    className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Capital mínimo ({activeOrg.defaultCurrency})
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={kwMinCapital}
                  onChange={(e) => setKwMinCapital(e.target.value)}
                  placeholder="Ej. 45000"
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm font-mono-tabular text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Contexto comercial
              </label>
              <textarea
                rows={2}
                value={kwObjective}
                onChange={(e) => setKwObjective(e.target.value)}
                placeholder="Requisitos del comprador o perfil de inversor buscado..."
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <button
              type="submit"
              disabled={planningKeywords}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50"
            >
              <KeyRound className="h-4 w-4" />
              <span>{planningKeywords ? 'Planificando keywords...' : 'Generar plan Google Ads'}</span>
            </button>
          </form>

          {keywordPlan && (
            <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                    Resultado de planificación Google Ads
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">{keywordPlan.biddingStrategy}</p>
                </div>
                <button
                  type="button"
                  onClick={handleApplyKeywordsToCampaignDraft}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Cargar en borrador de campaña Search</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#070d1b]/60 border border-slate-200 dark:border-[#1e2d4a] space-y-2">
                  <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                    Palabras clave de intención compradora
                  </div>
                  <ul className="space-y-1 font-mono-tabular text-slate-700 dark:text-slate-300">
                    {keywordPlan.highIntentKeywords.map((kw, i) => (
                      <li key={i}>+ {kw}</li>
                    ))}
                  </ul>
                </div>

                <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#070d1b]/60 border border-slate-200 dark:border-[#1e2d4a] space-y-2">
                  <div className="font-semibold text-red-700 dark:text-red-400">
                    Palabras clave negativas (exclusión de curiosos)
                  </div>
                  <ul className="space-y-1 font-mono-tabular text-slate-700 dark:text-slate-300">
                    {keywordPlan.negativeKeywords.map((kw, i) => (
                      <li key={i}>- {kw}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-3 border-t border-slate-200 dark:border-[#1e2d4a] text-xs">
                <div className="space-y-1.5">
                  <div className="font-semibold text-slate-700 dark:text-slate-300">
                    Concordancia y extensiones recomendadas
                  </div>
                  <p className="text-slate-600 dark:text-slate-400">{keywordPlan.matchTypeGuidance}</p>
                  <ul className="space-y-1 text-slate-600 dark:text-slate-400 pt-1">
                    {keywordPlan.adExtensions.map((ext, i) => (
                      <li key={i}>• {ext}</li>
                    ))}
                  </ul>
                </div>
                <div className="space-y-1.5">
                  <div className="font-semibold text-slate-700 dark:text-slate-300">
                    Plan de eventos GA4 / GTM / CAPI
                  </div>
                  <ul className="space-y-1 text-slate-600 dark:text-slate-400">
                    {keywordPlan.trackingPlan.map((ev, i) => (
                      <li key={i}>• {ev}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {activeTab === 'tracking' && (
        <section className="space-y-6">
          <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-[#1e2d4a] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                  Diagnóstico real de integraciones publicitarias y medición
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Nunca simulamos conexiones activas. Configurá o verificá cada servicio desde el módulo de Integraciones.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateSection('integraciones')}
                className="px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
              >
                Administrar Integraciones y APIs
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#1e2d4a] text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-6">Plataforma / API</th>
                    <th className="py-2.5 px-4">Estado real</th>
                    <th className="py-2.5 px-4">Cuenta vinculada</th>
                    <th className="py-2.5 px-6">Permisos / Alcance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-[#1e2d4a] text-xs">
                  {TRACKED_INTEGRATION_IDS.map((item) => {
                    const rec = integrationMap.get(item.id);
                    const status = rec?.status || 'pendiente_credenciales';
                    return (
                      <tr key={item.id}>
                        <td className="py-3 px-6 font-medium text-slate-900 dark:text-slate-100">
                          {item.label}
                        </td>
                        <td className="py-3 px-4 font-mono-tabular">
                          <span
                            className={
                              status === 'conectado'
                                ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                : status === 'error_auth' || status === 'token_vencido'
                                ? 'text-red-600 dark:text-red-400 font-semibold'
                                : 'text-amber-700 dark:text-amber-400'
                            }
                          >
                            {status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                          {rec?.accountEmail || rec?.accountLabel || 'Sin cuenta asignada'}
                        </td>
                        <td className="py-3 px-6 text-slate-500">
                          {rec?.grantedScopes?.length ? rec.grantedScopes.join(', ') : item.scopeNote}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-slate-50 dark:bg-[#0e1629]/60 border border-slate-200 dark:border-[#1e2d4a] rounded-xl p-6 space-y-2 text-xs text-slate-600 dark:text-slate-300">
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              Reglas de conversión offline, Pixel y privacidad en GELOB
            </div>
            <ul className="space-y-1.5">
              <li>• Las conversiones offline hacia Meta CAPI o Google Ads únicamente se envían cuando existe consentimiento registrado en el lead (`consentRecorded = true`).</li>
              <li>• Nunca se transmiten datos financieros sensibles ni montos bancarios privados a plataformas publicitarias externas; solo señales de etapa calificada o valor atribuido autorizado.</li>
              <li>• La cuenta Google base autorizada para integraciones de Google Ads, GA4 y Workspace es gbeliera.fqc@gmail.com, completamente aislada de BELIRA.</li>
            </ul>
          </div>
        </section>
      )}
    </div>
  );
};
