import React, { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Check,
  Compass,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  FlaskConical,
  Globe,
  Inbox,
  Layers,
  Megaphone,
  PenTool,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { INITIAL_INDUSTRY_SECTORS } from '../../config/navigation';
import {
  getPublicFunnelId,
  publishPublicFunnelRecord,
} from '../../services/gelobStore';
import {
  AbExperimentMetricGoal,
  AbExperimentRecord,
  AbExperimentStatus,
  AbExperimentVariable,
  AdCreativeFormat,
  AdCreativeRecord,
  AgentType,
  CampaignChannel,
  CommercialGoalDraft,
  FranchiseDossierRecord,
  LandingPageFaqItem,
  LandingPageRecord,
  LandingPageStatus,
  NavigationSectionId,
  OpportunityRecord,
  OrganizationRecord,
  SectorConfigRecord,
  SmartFormRecord,
  UserProfileMode,
} from '../../types/gelob';
import {
  GraphicDimension,
  renderAdCreativeGraphicDataUrl,
} from '../../utils/adVisualRenderer';
import { buildTrackedDestinationUrl } from '../../utils/attributionAndConversions';
import { evaluateAbExperimentQuality } from '../../utils/operationalMemorySync';
import { OrgAccessGuard } from './OrgAccessGuard';

interface AdStudioViewProps {
  user: User | null;
  authReady: boolean;
  onSignIn: () => Promise<void>;
  profileMode: UserProfileMode;
  activeOrg: OrganizationRecord | null;
  canEdit: boolean;
  goalDraft: CommercialGoalDraft;
  sectorConfigs?: SectorConfigRecord[];
  opportunities: OpportunityRecord[];
  smartForms: SmartFormRecord[];
  adCreatives: AdCreativeRecord[];
  franchiseDossiers: FranchiseDossierRecord[];
  landingPages: LandingPageRecord[];
  onCreateCreative: (
    creative: Omit<
      AdCreativeRecord,
      'id' | 'orgId' | 'createdByUid' | 'approvalStatus' | 'createdAt' | 'updatedAt'
    >,
  ) => Promise<string | null>;
  onUpdateCreativeApproval: (
    creative: AdCreativeRecord,
    decision: 'aprobado' | 'rechazado',
  ) => Promise<void>;
  onCreateFranchiseDossier: (
    dossier: Omit<
      FranchiseDossierRecord,
      'id' | 'orgId' | 'createdByUid' | 'linkedCreativeId' | 'linkedCampaignId' | 'createdAt' | 'updatedAt'
    >,
  ) => Promise<string | null>;
  onDeployFranchiseCampaign: (dossier: FranchiseDossierRecord) => Promise<void>;
  onSaveSectorConfig?: (params: {
    existingId?: string;
    sector: Omit<SectorConfigRecord, 'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'>;
  }) => Promise<string | null>;
  onSaveLandingPage: (params: {
    existingId?: string;
    landingPage: Omit<
      LandingPageRecord,
      'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'
    >;
  }) => Promise<string | null>;
  onAddQueueItems: (
    items: Array<{
      agentType: AgentType;
      title: string;
      rationale: string;
      requiresSpendPermission: boolean;
    }>,
  ) => Promise<void>;
  abExperiments?: AbExperimentRecord[];
  onSaveAbExperiment?: (params: {
    existingId?: string;
    experiment: Omit<
      AbExperimentRecord,
      'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'
    >;
  }) => Promise<string | null>;
  onNavigateSection: (section: NavigationSectionId) => void;
}

interface StrategyResponse {
  executiveSummary: string;
  idealBuyerAngle: string;
  channelMix: Array<{
    channel: string;
    role: string;
    budgetSharePct: number;
    rationale: string;
  }>;
  antiCuriosoFilterStrategy: string;
  funnelSteps: string[];
  complianceCheck: string;
}

const FORMAT_LABELS: Record<AdCreativeFormat, string> = {
  feed: 'Post / Feed',
  reels: 'Reels / Video vertical',
  carrusel: 'Carrusel multipieza',
  whatsapp: 'Click a WhatsApp',
};

const LANDING_STATUS_LABELS: Record<LandingPageStatus, string> = {
  borrador: 'Borrador',
  pendiente_aprobacion: 'Pendiente de aprobación',
  publicable: 'Publicable',
  pausada: 'Pausada',
};

const MAX_PDF_BYTES = 4.5 * 1024 * 1024;

export const AdStudioView: React.FC<AdStudioViewProps> = ({
  user,
  authReady,
  onSignIn,
  profileMode,
  activeOrg,
  canEdit,
  goalDraft,
  sectorConfigs = [],
  opportunities,
  smartForms,
  adCreatives,
  franchiseDossiers,
  landingPages,
  onCreateCreative,
  onUpdateCreativeApproval,
  onCreateFranchiseDossier,
  onDeployFranchiseCampaign,
  onSaveSectorConfig,
  onSaveLandingPage,
  onAddQueueItems,
  abExperiments = [],
  onSaveAbExperiment,
  onNavigateSection,
}) => {
  const [studioTab, setStudioTab] = useState<
    'franquicias' | 'estrategia' | 'creativos' | 'landings' | 'experimentos'
  >('franquicias');

  // Franchise Dossier Upload State
  const [franchiseNameHint, setFranchiseNameHint] = useState('');
  const [sourceFileName, setSourceFileName] = useState('');
  const [dossierText, setDossierText] = useState('');
  const [pdfBase64, setPdfBase64] = useState('');
  const [selectedDossierId, setSelectedDossierId] = useState<string | null>(null);
  const [analyzingDossier, setAnalyzingDossier] = useState(false);
  const [deployingId, setDeployingId] = useState<string | null>(null);
  const [savingSectorDossierId, setSavingSectorDossierId] = useState<string | null>(null);

  // Commercial Strategy State (Etapa 6)
  const [strategyOppId, setStrategyOppId] = useState<string>(opportunities[0]?.id ?? '');
  const [strategyCustomSummary, setStrategyCustomSummary] = useState('');
  const [strategyBudgetRef, setStrategyBudgetRef] = useState('');
  const [generatingStrategy, setGeneratingStrategy] = useState(false);
  const [strategyResult, setStrategyResult] = useState<StrategyResponse | null>(null);
  const [queueingStrategy, setQueueingStrategy] = useState(false);

  // Creative Generator & Visual Graphic Composer State
  const [creativeOppId, setCreativeOppId] = useState<string>('');
  const [creativeSectorId, setCreativeSectorId] = useState<string>(
    goalDraft.sectorId || 'inmobiliario',
  );
  const [creativeFormat, setCreativeFormat] = useState<AdCreativeFormat>('feed');
  const [creativeOffering, setCreativeOffering] = useState(goalDraft.offeringName);
  const [creativeObjective, setCreativeObjective] = useState(goalDraft.commercialObjective);
  const [generatingCreative, setGeneratingCreative] = useState(false);
  const [decidingCreativeId, setDecidingCreativeId] = useState<string | null>(null);
  const [previewVariantById, setPreviewVariantById] = useState<Record<string, 'A' | 'B'>>({});
  const [graphicPreviewById, setGraphicPreviewById] = useState<
    Record<string, { dataUrl: string; dimension: GraphicDimension; variant: 'A' | 'B' }>
  >({});

  // Landing Pages State (Etapa 6)
  const [landingTitle, setLandingTitle] = useState('');
  const [landingOppId, setLandingOppId] = useState<string>(opportunities[0]?.id ?? '');
  const [landingFormId, setLandingFormId] = useState<string>(smartForms[0]?.id ?? '');
  const [ga4MeasurementId, setGa4MeasurementId] = useState('');
  const [metaPixelId, setMetaPixelId] = useState('');
  const [generatingLanding, setGeneratingLanding] = useState(false);
  const [updatingLandingId, setUpdatingLandingId] = useState<string | null>(null);
  const [landingUtmChannel, setLandingUtmChannel] = useState('meta_instagram');
  const [landingVariantById, setLandingVariantById] = useState<Record<string, 'A' | 'B'>>({});
  const [publishingLandingId, setPublishingLandingId] = useState<string | null>(null);
  const [copiedLandingId, setCopiedLandingId] = useState<string | null>(null);
  const [expandedPreviewId, setExpandedPreviewId] = useState<string | null>(
    landingPages[0]?.id ?? null,
  );

  // A/B Experiments Lab State
  const [editingExpId, setEditingExpId] = useState<string | undefined>(undefined);
  const [expName, setExpName] = useState('');
  const [expOppId, setExpOppId] = useState<string>(opportunities[0]?.id ?? '');
  const [expChannel, setExpChannel] = useState<CampaignChannel>('meta_instagram');
  const [expVariable, setExpVariable] = useState<AbExperimentVariable>('texto');
  const [expGoal, setExpGoal] = useState<AbExperimentMetricGoal>('leads_calificados');
  const [expMinBudget, setExpMinBudget] = useState('100');
  const [expHypothesis, setExpHypothesis] = useState('');
  const [expStatus, setExpStatus] = useState<AbExperimentStatus>('en_curso');
  const [varALabel, setVarALabel] = useState('Variante A (Control)');
  const [varASummary, setVarASummary] = useState('');
  const [varASpend, setVarASpend] = useState('0');
  const [varAClicks, setVarAClicks] = useState('0');
  const [varATotalLeads, setVarATotalLeads] = useState('0');
  const [varAQualified, setVarAQualified] = useState('0');
  const [varAPremium, setVarAPremium] = useState('0');
  const [varASales, setVarASales] = useState('0');
  const [varBLabel, setVarBLabel] = useState('Variante B (Filtro capital)');
  const [varBSummary, setVarBSummary] = useState('');
  const [varBSpend, setVarBSpend] = useState('0');
  const [varBClicks, setVarBClicks] = useState('0');
  const [varBTotalLeads, setVarBTotalLeads] = useState('0');
  const [varBQualified, setVarBQualified] = useState('0');
  const [varBPremium, setVarBPremium] = useState('0');
  const [varBSales, setVarBSales] = useState('0');
  const [savingExp, setSavingExp] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const resolveSectorName = (sectorId: string) => {
    const custom = sectorConfigs.find((s) => s.id === sectorId);
    if (custom) return custom.name;
    if (sectorId === 'personalizado' && goalDraft.customSectorName.trim()) {
      return goalDraft.customSectorName.trim();
    }
    return INITIAL_INDUSTRY_SECTORS.find((s) => s.id === sectorId)?.name ?? 'Comercial';
  };

  const sectorDisplayName = useMemo(
    () => resolveSectorName(creativeSectorId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [creativeSectorId, goalDraft.customSectorName, sectorConfigs],
  );

  if (!authReady || !user || !activeOrg) {
    return (
      <OrgAccessGuard
        user={user}
        authReady={authReady}
        activeOrg={activeOrg}
        modulePhaseLabel="Fase 6 · Estrategia, Creativos, Landings y Franquicias"
        moduleTitle="Estudio Publicitario"
        moduleDescription="Armá estrategias multicanal, generá creatividades A/B con vista previa, diseñá landing pages conectadas a formularios inteligentes y procesá dossiers de franquicias."
        onSignIn={onSignIn}
        onNavigateSection={onNavigateSection}
      />
    );
  }

  const activeDossier =
    franchiseDossiers.find((d) => d.id === selectedDossierId) ??
    franchiseDossiers[0] ??
    null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setSourceFileName(file.name);

    const lower = file.name.toLowerCase();
    if (file.type === 'application/pdf' || lower.endsWith('.pdf')) {
      if (file.size > MAX_PDF_BYTES) {
        setErrorMsg('El PDF del dossier supera el máximo permitido de 4.5 MB.');
        setPdfBase64('');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        const base64 = result.includes(',') ? result.split(',')[1] : result;
        setPdfBase64(base64);
        setDossierText('');
        setStatusMsg(`PDF "${file.name}" cargado (${Math.round(file.size / 1024)} KB) listo para analizar.`);
      };
      reader.onerror = () => {
        setErrorMsg('No se pudo leer el archivo PDF seleccionado.');
      };
      reader.readAsDataURL(file);
    } else {
      try {
        const text = await file.text();
        setPdfBase64('');
        setDossierText(text.slice(0, 30000));
        setStatusMsg(`Archivo "${file.name}" leído correctamente.`);
      } catch {
        setErrorMsg('No se pudo leer el archivo de texto.');
      }
    }
  };

  const handleAnalyzeDossier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) {
      setErrorMsg('Tu rol Lector no permite cargar ni analizar dossiers.');
      return;
    }
    if (!pdfBase64 && !dossierText.trim()) {
      setErrorMsg('Adjuntá un dossier PDF/TXT o pegá la descripción de la franquicia.');
      return;
    }

    setAnalyzingDossier(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/franchises/analyze-dossier', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          franchiseNameHint: franchiseNameHint.trim(),
          sourceFileName: sourceFileName || 'texto-pegado',
          dossierText: dossierText.trim(),
          pdfBase64,
          currency: activeOrg.defaultCurrency,
        }),
      });

      const data = (await resp.json()) as {
        dossier?: Omit<
          FranchiseDossierRecord,
          'id' | 'orgId' | 'createdByUid' | 'linkedCreativeId' | 'linkedCampaignId' | 'createdAt' | 'updatedAt'
        >;
        error?: string;
      };

      if (!resp.ok || !data.dossier) {
        throw new Error(data.error || 'No se pudo analizar el dossier.');
      }

      const savedId = await onCreateFranchiseDossier(data.dossier);
      if (savedId) {
        setSelectedDossierId(savedId);
      }
      setFranchiseNameHint('');
      setSourceFileName('');
      setDossierText('');
      setPdfBase64('');
      setStatusMsg(
        `Dossier "${data.dossier.franchiseName}" analizado: rubro detectado ${data.dossier.detectedSectorName} (${data.dossier.detectedSubSector}).`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al analizar dossier.');
    } finally {
      setAnalyzingDossier(false);
    }
  };

  const handleDeployDossierCampaign = async (dossier: FranchiseDossierRecord) => {
    if (!canEdit) return;
    setDeployingId(dossier.id);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await onDeployFranchiseCampaign(dossier);
      setStatusMsg(
        `Creatividad y campaña creadas para "${dossier.franchiseName}" (${dossier.detectedSectorName}). Quedaron pendientes de aprobación en Central Publicitaria.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo desplegar la campaña.');
    } finally {
      setDeployingId(null);
    }
  };

  const handleSaveDossierToSectorEngine = async (dossier: FranchiseDossierRecord) => {
    if (!canEdit || !onSaveSectorConfig) return;
    setSavingSectorDossierId(dossier.id);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const targetName = `${dossier.franchiseName} (${dossier.detectedSectorName})`.slice(0, 100);
      const existing = sectorConfigs.find(
        (s) => s.name.toLowerCase() === targetName.toLowerCase(),
      );
      await onSaveSectorConfig({
        existingId: existing?.id,
        sector: {
          name: targetName,
          category: `Franquicia · ${dossier.detectedSubSector || dossier.detectedSectorName}`.slice(
            0,
            80,
          ),
          qualificationAxes: [
            'Capital disponible compatible',
            'Zona o plaza asignable',
            'Experiencia o dedicación operativa',
          ],
          progressiveQuestions: dossier.qualificationQuestions.slice(0, 6),
          useBudgetRange: true,
          minBudget: dossier.investmentMin,
          maxBudget: dossier.investmentMax,
          disqualifiers: dossier.disqualificationSignals.slice(0, 6),
        },
      });
      setStatusMsg(
        `Criterios de "${dossier.franchiseName}" guardados en Motor de Rubros con rango ${dossier.currency} ${dossier.investmentMin}–${dossier.investmentMax}.`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudieron guardar los criterios en Motor de Rubros.',
      );
    } finally {
      setSavingSectorDossierId(null);
    }
  };

  const handleGenerateStrategy = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);

    const selectedOpp = opportunities.find((o) => o.id === strategyOppId) ?? null;
    const opportunitySummary = selectedOpp
      ? [
          `Título: ${selectedOpp.title} (${selectedOpp.opportunityType})`,
          `Subrubro: ${selectedOpp.subSector || resolveSectorName(selectedOpp.sectorId)}`,
          `Ubicación: ${selectedOpp.locationScope || goalDraft.locationScope || 'Regional'}`,
          `Precio / Inversión inicial: ${selectedOpp.currency} ${selectedOpp.salePrice || selectedOpp.initialInvestment}`,
          `Capital mínimo obligatorio: ${selectedOpp.currency} ${selectedOpp.mandatoryMinimumCapital}`,
          selectedOpp.financingAvailable
            ? `Financiación: ${selectedOpp.financingConditions || 'Disponible'}`
            : 'Sin financiación automática',
          selectedOpp.mandatoryRequirements.length > 0
            ? `Requisitos obligatorios: ${selectedOpp.mandatoryRequirements.join('; ')}`
            : '',
          strategyCustomSummary.trim() ? `Notas adicionales: ${strategyCustomSummary.trim()}` : '',
        ]
          .filter(Boolean)
          .join('\n')
      : strategyCustomSummary.trim() ||
        `${goalDraft.offeringName || 'Oportunidad comercial'} · ${goalDraft.commercialObjective || 'Captar compradores calificados'}`;

    if (!opportunitySummary.trim()) {
      setErrorMsg('Seleccioná una oportunidad del catálogo o describí la oferta.');
      return;
    }

    setGeneratingStrategy(true);
    try {
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/ads/strategy', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          opportunitySummary,
          sectorName: selectedOpp
            ? resolveSectorName(selectedOpp.sectorId)
            : resolveSectorName(goalDraft.sectorId),
          locationScope: selectedOpp?.locationScope || goalDraft.locationScope || 'Regional',
          currency: selectedOpp?.currency || activeOrg.defaultCurrency,
          budgetSummary: strategyBudgetRef.trim() || goalDraft.budgetMax || 'A definir por usuario',
          profileMode,
        }),
      });
      const data = (await resp.json()) as { strategy?: StrategyResponse; error?: string };
      if (!resp.ok || !data.strategy) {
        throw new Error(data.error || 'No se pudo generar la estrategia comercial.');
      }
      setStrategyResult(data.strategy);
      setStatusMsg('Estrategia comercial multicanal generada. Podés enviarla a la Cola de Aprobación.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al generar estrategia comercial.');
    } finally {
      setGeneratingStrategy(false);
    }
  };

  const handleQueueStrategyProposals = async () => {
    if (!canEdit || !strategyResult) return;
    setQueueingStrategy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const selectedOpp = opportunities.find((o) => o.id === strategyOppId);
      const oppLabel = selectedOpp?.title || goalDraft.offeringName || 'Oportunidad activa';
      const items = strategyResult.channelMix.slice(0, 4).map((mix) => {
        const ch = mix.channel.toLowerCase();
        const agentType: AgentType = ch.includes('google')
          ? 'google_ads'
          : ch.includes('meta') || ch.includes('instagram') || ch.includes('facebook')
            ? 'meta_ads'
            : 'media_buyer';
        return {
          agentType,
          title: `Distribuir ${mix.budgetSharePct}% en ${mix.channel} (${oppLabel})`.slice(0, 155),
          rationale: `${mix.role}. ${mix.rationale}`.slice(0, 680),
          requiresSpendPermission: true,
        };
      });
      await onAddQueueItems(items);
      setStatusMsg(
        `${items.length} propuestas de mix de medios enviadas a Automatizaciones y Cola de Aprobación.`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo enviar el mix a la cola de aprobación.',
      );
    } finally {
      setQueueingStrategy(false);
    }
  };

  const handleSelectCreativeOpportunity = (oppId: string) => {
    setCreativeOppId(oppId);
    const opp = opportunities.find((o) => o.id === oppId);
    if (!opp) return;
    setCreativeSectorId(opp.sectorId || 'inmobiliario');
    setCreativeOffering(opp.title);
    const capText =
      opp.mandatoryMinimumCapital > 0
        ? `Capital mínimo obligatorio: ${opp.currency} ${opp.mandatoryMinimumCapital.toLocaleString('es-AR')}. `
        : '';
    const reqText =
      opp.mandatoryRequirements.length > 0
        ? `Requisitos: ${opp.mandatoryRequirements.slice(0, 3).join(', ')}. `
        : '';
    setCreativeObjective(
      `${capText}${reqText}${opp.commercialConditions || 'Filtrar curiosos sin capacidad económica y atraer compradores reales.'}`.trim(),
    );
  };

  const handleGenerateCreative = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) {
      setErrorMsg('Tu rol Lector no permite generar piezas publicitarias.');
      return;
    }
    setGeneratingCreative(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/ads/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          sectorName: sectorDisplayName,
          offeringName: creativeOffering.trim(),
          locationScope: goalDraft.locationScope,
          format: creativeFormat,
          commercialObjective: creativeObjective.trim(),
          profileMode,
        }),
      });
      const data = (await resp.json()) as {
        creative?: {
          title: string;
          headline: string;
          primaryCopy: string;
          variantBCopy: string;
          videoScript: string;
          landingHeadline: string;
          policyCheckStatus: 'conforme' | 'observaciones';
          policyNotes: string;
        };
        error?: string;
      };

      if (!resp.ok || !data.creative) {
        throw new Error(data.error || 'No se pudo generar la creatividad.');
      }

      await onCreateCreative({
        ...data.creative,
        format: creativeFormat,
        sectorName: sectorDisplayName,
      });
      setStatusMsg(`Creatividad "${data.creative.title}" guardada pendiente de aprobación humana.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al generar creatividad.');
    } finally {
      setGeneratingCreative(false);
    }
  };

  const handleDecideCreative = async (
    creative: AdCreativeRecord,
    decision: 'aprobado' | 'rechazado',
  ) => {
    if (!canEdit) return;
    setDecidingCreativeId(creative.id);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await onUpdateCreativeApproval(creative, decision);
      setStatusMsg(`Pieza "${creative.title}" marcada como ${decision}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo actualizar el estado.');
    } finally {
      setDecidingCreativeId(null);
    }
  };

  const handleGenerateLanding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) {
      setErrorMsg('Tu rol Lector no permite generar landing pages.');
      return;
    }

    const opp = opportunities.find((o) => o.id === landingOppId) ?? null;
    const form = smartForms.find((f) => f.id === landingFormId) ?? null;

    const effectiveTitle =
      landingTitle.trim() ||
      (opp ? `Landing · ${opp.title}` : goalDraft.offeringName || 'Landing Comercial GELOB');
    const opportunitySummary = opp
      ? [
          `${opp.title} (${opp.opportunityType})`,
          `Ubicación: ${opp.locationScope || goalDraft.locationScope || 'Regional'}`,
          `Condiciones: ${opp.commercialConditions || 'Evaluación comercial previa'}`,
          opp.mandatoryRequirements.length > 0
            ? `Requisitos obligatorios: ${opp.mandatoryRequirements.join('; ')}`
            : '',
          opp.documentationSummary ? `Documentación: ${opp.documentationSummary}` : '',
        ]
          .filter(Boolean)
          .join('\n')
      : `${goalDraft.offeringName || 'Propuesta comercial'} · ${goalDraft.commercialObjective || 'Pre-calificación de compradores con capacidad económica real'}`;

    const minimumCapitalDisplay = opp
      ? opp.mandatoryMinimumCapital > 0
        ? `${opp.currency} ${opp.mandatoryMinimumCapital.toLocaleString('es-AR')}`
        : `${opp.currency} ${opp.initialInvestment.toLocaleString('es-AR')}`
      : form?.minimumInvestmentDisplay ||
        (goalDraft.budgetMin
          ? `${goalDraft.currency} ${goalDraft.budgetMin}`
          : 'A definir con asesor');

    setGeneratingLanding(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/ads/landing', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          title: effectiveTitle,
          opportunitySummary,
          sectorName: opp
            ? resolveSectorName(opp.sectorId)
            : resolveSectorName(goalDraft.sectorId),
          minimumCapitalDisplay,
          formQuestions: form ? form.questions.slice(0, 5) : [],
          ga4MeasurementId: ga4MeasurementId.trim(),
          metaPixelId: metaPixelId.trim(),
        }),
      });

      const data = (await resp.json()) as {
        landing?: {
          headline: string;
          subheadline: string;
          variantBHeadline: string;
          heroCtaText: string;
          valueBullets: string[];
          requirementsSummary: string;
          faqItems: LandingPageFaqItem[];
          htmlPreview: string;
        };
        error?: string;
      };

      if (!resp.ok || !data.landing) {
        throw new Error(data.error || 'No se pudo generar la landing page.');
      }

      const savedId = await onSaveLandingPage({
        landingPage: {
          title: effectiveTitle,
          linkedOpportunityId: opp?.id ?? '',
          linkedFormId: form?.id ?? '',
          headline: data.landing.headline,
          subheadline: data.landing.subheadline,
          heroCtaText: data.landing.heroCtaText,
          valueBullets: data.landing.valueBullets,
          requirementsSummary: data.landing.requirementsSummary,
          faqItems: data.landing.faqItems,
          variantBHeadline: data.landing.variantBHeadline,
          ga4MeasurementId: ga4MeasurementId.trim(),
          metaPixelId: metaPixelId.trim(),
          status: 'pendiente_aprobacion',
          htmlPreview: data.landing.htmlPreview,
        },
      });
      if (savedId) {
        setExpandedPreviewId(savedId);
      }
      setLandingTitle('');
      setStatusMsg(
        `Landing "${effectiveTitle}" generada con variante A/B y lista para previsualizar o descargar HTML.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al generar la landing page.');
    } finally {
      setGeneratingLanding(false);
    }
  };

  const handleChangeLandingStatus = async (
    lp: LandingPageRecord,
    nextStatus: LandingPageStatus,
  ) => {
    if (!canEdit) return;
    setUpdatingLandingId(lp.id);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await onSaveLandingPage({
        existingId: lp.id,
        landingPage: {
          title: lp.title,
          linkedOpportunityId: lp.linkedOpportunityId,
          linkedFormId: lp.linkedFormId,
          headline: lp.headline,
          subheadline: lp.subheadline,
          heroCtaText: lp.heroCtaText,
          valueBullets: lp.valueBullets,
          requirementsSummary: lp.requirementsSummary,
          faqItems: lp.faqItems,
          variantBHeadline: lp.variantBHeadline,
          ga4MeasurementId: lp.ga4MeasurementId,
          metaPixelId: lp.metaPixelId,
          status: nextStatus,
          htmlPreview: lp.htmlPreview,
        },
      });
      setStatusMsg(`Landing "${lp.title}" actualizada a ${LANDING_STATUS_LABELS[nextStatus]}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo actualizar el estado de la landing.');
    } finally {
      setUpdatingLandingId(null);
    }
  };

  const handleDownloadLandingHtml = (lp: LandingPageRecord) => {
    const slug =
      lp.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'landing-gelob';
    const blob = new Blob([lp.htmlPreview], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleRenderAndDownloadGraphic = (
    cre: AdCreativeRecord,
    variant: 'A' | 'B',
    dimension: GraphicDimension,
    triggerDownload: boolean,
  ) => {
    const dataUrl = renderAdCreativeGraphicDataUrl({
      creative: cre,
      variant,
      orgName: activeOrg.name,
      dimension,
    });
    if (!dataUrl) {
      setErrorMsg('No se pudo renderizar la pieza gráfica en este navegador.');
      return;
    }
    setGraphicPreviewById((prev) => ({
      ...prev,
      [cre.id]: { dataUrl, dimension, variant },
    }));
    if (triggerDownload) {
      const slug =
        cre.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'pieza-gelob';
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${slug}-var${variant}-${dimension}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setStatusMsg(`Pieza gráfica PNG (${dimension} · Variante ${variant}) descargada.`);
    }
  };

  const resetExperimentForm = () => {
    setEditingExpId(undefined);
    setExpName('');
    setExpHypothesis('');
    setExpStatus('en_curso');
    setVarASpend('0');
    setVarAClicks('0');
    setVarATotalLeads('0');
    setVarAQualified('0');
    setVarAPremium('0');
    setVarASales('0');
    setVarBSpend('0');
    setVarBClicks('0');
    setVarBTotalLeads('0');
    setVarBQualified('0');
    setVarBPremium('0');
    setVarBSales('0');
  };

  const loadExperimentForEdit = (exp: AbExperimentRecord) => {
    setEditingExpId(exp.id);
    setExpName(exp.name);
    setExpOppId(exp.linkedOpportunityId);
    setExpChannel(exp.channel);
    setExpVariable(exp.variableTested);
    setExpGoal(exp.primaryGoal);
    setExpMinBudget(String(exp.minBudgetRequired));
    setExpHypothesis(exp.hypothesis);
    setExpStatus(exp.status);
    setVarALabel(exp.variantA.label);
    setVarASummary(exp.variantA.creativeOrCopySummary);
    setVarASpend(String(exp.variantA.spend));
    setVarAClicks(String(exp.variantA.clicks));
    setVarATotalLeads(String(exp.variantA.totalLeads));
    setVarAQualified(String(exp.variantA.qualifiedLeads));
    setVarAPremium(String(exp.variantA.premiumLeads));
    setVarASales(String(exp.variantA.closedSales));
    setVarBLabel(exp.variantB.label);
    setVarBSummary(exp.variantB.creativeOrCopySummary);
    setVarBSpend(String(exp.variantB.spend));
    setVarBClicks(String(exp.variantB.clicks));
    setVarBTotalLeads(String(exp.variantB.totalLeads));
    setVarBQualified(String(exp.variantB.qualifiedLeads));
    setVarBPremium(String(exp.variantB.premiumLeads));
    setVarBSales(String(exp.variantB.closedSales));
  };

  const handleSaveAbExperimentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !onSaveAbExperiment) return;
    if (expName.trim().length < 2) {
      setErrorMsg('Ingresá un nombre descriptivo para el experimento A/B.');
      return;
    }
    setSavingExp(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const variantA = {
        label: varALabel.trim() || 'Variante A',
        creativeOrCopySummary: varASummary.trim(),
        spend: Math.max(0, Number(varASpend) || 0),
        impressions: 0,
        clicks: Math.max(0, Number(varAClicks) || 0),
        totalLeads: Math.max(0, Number(varATotalLeads) || 0),
        qualifiedLeads: Math.max(0, Number(varAQualified) || 0),
        premiumLeads: Math.max(0, Number(varAPremium) || 0),
        closedSales: Math.max(0, Number(varASales) || 0),
        revenue: 0,
      };
      const variantB = {
        label: varBLabel.trim() || 'Variante B',
        creativeOrCopySummary: varBSummary.trim(),
        spend: Math.max(0, Number(varBSpend) || 0),
        impressions: 0,
        clicks: Math.max(0, Number(varBClicks) || 0),
        totalLeads: Math.max(0, Number(varBTotalLeads) || 0),
        qualifiedLeads: Math.max(0, Number(varBQualified) || 0),
        premiumLeads: Math.max(0, Number(varBPremium) || 0),
        closedSales: Math.max(0, Number(varBSales) || 0),
        revenue: 0,
      };
      const minBudgetNum = Math.max(10, Number(expMinBudget) || 100);
      const evaluation = evaluateAbExperimentQuality({
        variantA,
        variantB,
        minBudgetRequired: minBudgetNum,
        primaryGoal: expGoal,
        currency: activeOrg.defaultCurrency,
      });

      await onSaveAbExperiment({
        existingId: editingExpId,
        experiment: {
          name: expName.trim(),
          linkedOpportunityId: expOppId,
          channel: expChannel,
          hypothesis: expHypothesis.trim(),
          variableTested: expVariable,
          primaryGoal: expGoal,
          minBudgetRequired: minBudgetNum,
          currency: activeOrg.defaultCurrency,
          variantA,
          variantB,
          winningVariant: evaluation.winningVariant,
          learningSummary: evaluation.learningSummary,
          recommendedAction: evaluation.recommendedAction,
          status:
            evaluation.hasSufficientSample && expStatus === 'en_curso'
              ? 'completado'
              : expStatus,
        },
      });
      setStatusMsg(
        `Experimento "${expName.trim()}" guardado · Resultado: ${evaluation.winningVariant}.`,
      );
      resetExperimentForm();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo guardar el experimento A/B.');
    } finally {
      setSavingExp(false);
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5 max-w-3xl">
          <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
            Fase 6 · Estrategia, Creativos A/B, Landings y Franquicias
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            {profileMode === 'emprendedor'
              ? 'Estrategia, Anuncios y Landings Listas'
              : 'Estudio Publicitario, Estrategia y Landing Pages'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Diseñá estrategias comerciales multicanal, creá piezas publicitarias con vista previa A/B, generá landing pages de pre-calificación descargables o procesá dossiers de franquicias.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Modo del estudio publicitario"
          className="inline-flex flex-wrap p-1 rounded-lg bg-slate-200/70 dark:bg-[#131e36] border border-slate-200 dark:border-[#273859] shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={studioTab === 'franquicias'}
            onClick={() => setStudioTab('franquicias')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              studioTab === 'franquicias'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-[#0e1629] dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Dossiers ({franchiseDossiers.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={studioTab === 'estrategia'}
            onClick={() => setStudioTab('estrategia')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              studioTab === 'estrategia'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-[#0e1629] dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Estrategia Comercial
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={studioTab === 'creativos'}
            onClick={() => setStudioTab('creativos')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              studioTab === 'creativos'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-[#0e1629] dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Estudio Creativo ({adCreatives.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={studioTab === 'landings'}
            onClick={() => setStudioTab('landings')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              studioTab === 'landings'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-[#0e1629] dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Landing Pages ({landingPages.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={studioTab === 'experimentos'}
            onClick={() => setStudioTab('experimentos')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              studioTab === 'experimentos'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-[#0e1629] dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Laboratorio A/B ({abExperiments.length})
          </button>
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

      {studioTab === 'franquicias' && (
        <section className="space-y-8">
          <form
            onSubmit={handleAnalyzeDossier}
            className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                  Cargar dossier de franquicia (PDF, TXT, Markdown o texto pegado)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  El sistema distingue automáticamente el rubro operativo de la franquicia, calcula requisitos de inversión y arma la campaña para atraer leads potables.
                </p>
              </div>
              {sourceFileName && (
                <span className="text-xs font-mono-tabular text-blue-600 dark:text-blue-400">
                  Archivo: {sourceFileName}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="dossier-name-hint"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Nombre de la franquicia (opcional, si no figura en portada)
                </label>
                <input
                  id="dossier-name-hint"
                  type="text"
                  value={franchiseNameHint}
                  onChange={(e) => setFranchiseNameHint(e.target.value)}
                  placeholder="Ej.: Café Urbano / Óptica Express / Gimnasio 24h"
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label
                  htmlFor="dossier-file-input"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Subir archivo del dossier (PDF hasta 4.5 MB o TXT/MD)
                </label>
                <label
                  htmlFor="dossier-file-input"
                  className="flex items-center justify-between gap-2 w-full rounded-lg border border-dashed border-slate-300 dark:border-[#273859] bg-slate-50 dark:bg-[#070d1b] px-3 py-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer hover:border-blue-500 transition-colors"
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <Upload className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span className="truncate">
                      {sourceFileName || 'Seleccionar dossier (.pdf, .txt, .md)'}
                    </span>
                  </span>
                  <span className="font-medium text-blue-600 dark:text-blue-400 shrink-0">
                    Examinar
                  </span>
                </label>
                <input
                  id="dossier-file-input"
                  type="file"
                  accept=".pdf,.txt,.md,.csv,application/pdf,text/plain"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="dossier-text-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                O pegá el contenido clave del dossier (inversión, canon, territorio, formato de local, perfil buscado)
              </label>
              <textarea
                id="dossier-text-input"
                rows={4}
                disabled={Boolean(pdfBase64)}
                value={dossierText}
                onChange={(e) => setDossierText(e.target.value)}
                placeholder={
                  pdfBase64
                    ? 'PDF adjunto listo para analizar con lectura multimodal.'
                    : 'Ej.: Franquicia de heladería artesanal. Inversión inicial entre USD 45.000 y USD 75.000, superficie 40-70m2, plazas disponibles en CABA, GBA y Córdoba...'
                }
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 disabled:opacity-60"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {pdfBase64 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPdfBase64('');
                      setSourceFileName('');
                    }}
                    className="text-red-600 dark:text-red-400 font-medium"
                  >
                    Quitar PDF adjunto
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={!canEdit || analyzingDossier}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />
                <span>
                  {analyzingDossier
                    ? 'Analizando dossier y armando campaña...'
                    : 'Distinguir rubro y armar campaña'}
                </span>
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-4 bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1e2d4a]">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                  Franquicias analizadas
                </h2>
              </div>
              {franchiseDossiers.length === 0 ? (
                <div className="p-6 text-xs text-slate-500 dark:text-slate-400">
                  Todavía no cargaste dossiers de franquicias. Subí el primero arriba para clasificar su rubro y generar su campaña.
                </div>
              ) : (
                <ul className="divide-y divide-slate-200 dark:divide-[#1e2d4a]">
                  {franchiseDossiers.map((dossier) => {
                    const isSelected = activeDossier?.id === dossier.id;
                    return (
                      <li key={dossier.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedDossierId(dossier.id)}
                          className={`w-full text-left px-5 py-3.5 transition-colors ${
                            isSelected
                              ? 'bg-slate-100 dark:bg-[#131e36]/70'
                              : 'hover:bg-slate-50 dark:hover:bg-[#131e36]/40'
                          }`}
                        >
                          <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {dossier.franchiseName}
                          </div>
                          <div className="text-xs text-blue-600 dark:text-blue-400 mt-0.5 truncate">
                            Rubro: {dossier.detectedSectorName} · {dossier.detectedSubSector}
                          </div>
                          <div className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400 mt-0.5">
                            {dossier.currency} {dossier.investmentMin} – {dossier.investmentMax}
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="lg:col-span-8">
              {!activeDossier ? (
                <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-8 text-sm text-slate-500 dark:text-slate-400 flex items-center gap-3">
                  <FileText className="h-4 w-4 shrink-0 text-slate-400" />
                  <span>
                    Seleccioná una franquicia o analizá un dossier nuevo para revisar el rubro detectado, el filtro de inversores potables y el paquete publicitario completo.
                  </span>
                </div>
              ) : (
                <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl overflow-hidden">
                  <div className="p-6 border-b border-slate-200 dark:border-[#1e2d4a] flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
                        Rubro distinguido: {activeDossier.detectedSectorName} ({activeDossier.detectedSubSector})
                      </div>
                      <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-50">
                        {activeDossier.franchiseName}
                      </h2>
                      <div className="text-xs font-mono-tabular text-slate-600 dark:text-slate-300">
                        Capital requerido: {activeDossier.currency} {activeDossier.investmentMin} – {activeDossier.investmentMax} · Territorio: {activeDossier.territoryScope}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {activeDossier.linkedCampaignId ? (
                        <button
                          type="button"
                          onClick={() => onNavigateSection('meta-ads-central')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-emerald-600/30 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Campaña creada · Ver en Central Publicitaria</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!canEdit || deployingId === activeDossier.id}
                          onClick={() => handleDeployDossierCampaign(activeDossier)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 hover:bg-slate-800 text-white dark:bg-blue-600 dark:hover:bg-blue-700 disabled:opacity-50"
                        >
                          <Megaphone className="h-3.5 w-3.5" />
                          <span>
                            {deployingId === activeDossier.id
                              ? 'Preparando...'
                              : 'Generar creatividad y campaña'}
                          </span>
                        </button>
                      )}
                      {onSaveSectorConfig && (
                        <button
                          type="button"
                          disabled={!canEdit || savingSectorDossierId === activeDossier.id}
                          onClick={() => void handleSaveDossierToSectorEngine(activeDossier)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36] disabled:opacity-50"
                        >
                          <Layers className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                          <span>
                            {savingSectorDossierId === activeDossier.id
                              ? 'Guardando...'
                              : 'Guardar criterios en Motor de Rubros'}
                          </span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onNavigateSection('centro-captacion')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36]"
                      >
                        <Inbox className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                        <span>Probar en Captación</span>
                      </button>
                    </div>
                  </div>

                  <div className="p-6 space-y-6">
                    <div className="space-y-1.5">
                      <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        Propuesta de valor extraída
                      </h3>
                      <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                        {activeDossier.valueProposition}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-slate-200 dark:border-[#1e2d4a]">
                      <div className="space-y-2">
                        <h3 className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                          Perfil del inversor potable
                        </h3>
                        <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                          {activeDossier.idealInvestorProfile}
                        </p>
                      </div>
                      <div className="space-y-2">
                        <h3 className="text-xs font-semibold text-red-700 dark:text-red-400">
                          Señales de descarte (curiosos sin capital)
                        </h3>
                        <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                          {activeDossier.disqualificationSignals.map((sig, idx) => (
                            <li key={idx}>• {sig}</li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-slate-200 dark:border-[#1e2d4a] space-y-2">
                      <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        Preguntas filtro del formulario para esta franquicia
                      </h3>
                      <ol className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                        {activeDossier.qualificationQuestions.map((q, idx) => (
                          <li key={idx}>
                            {idx + 1}. {q}
                          </li>
                        ))}
                      </ol>
                    </div>

                    <div className="pt-4 border-t border-slate-200 dark:border-[#1e2d4a] space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                          Campaña armada: {activeDossier.campaignPackage.campaignName}
                        </h3>
                        <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                          {FORMAT_LABELS[activeDossier.campaignPackage.recommendedFormat] || activeDossier.campaignPackage.recommendedFormat} · Sugerido: {activeDossier.currency} {activeDossier.campaignPackage.dailyBudgetSuggestion}/día
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                        <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#070d1b]/60 border border-slate-200 dark:border-[#1e2d4a] space-y-1.5">
                          <div className="text-xs font-medium text-slate-500">Variante A · Titular y copia</div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {activeDossier.campaignPackage.headline}
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            {activeDossier.campaignPackage.primaryCopy}
                          </p>
                        </div>
                        <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#070d1b]/60 border border-slate-200 dark:border-[#1e2d4a] space-y-1.5">
                          <div className="text-xs font-medium text-slate-500">Variante B (A/B test) y Landing</div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {activeDossier.campaignPackage.landingHeadline}
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            {activeDossier.campaignPackage.variantBCopy}
                          </p>
                        </div>
                      </div>

                      <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1">
                        <div>
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            Guion Reels/Video:
                          </span>{' '}
                          {activeDossier.campaignPackage.videoScript}
                        </div>
                        <div>
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            Revisión de políticas ({activeDossier.campaignPackage.policyCheckStatus}):
                          </span>{' '}
                          {activeDossier.campaignPackage.policyNotes}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {studioTab === 'estrategia' && (
        <section className="space-y-6">
          <form
            onSubmit={handleGenerateStrategy}
            className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-4"
          >
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                Arquitecto de Estrategia Comercial Multicanal
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                El Director General y el Media Buyer definen el mix óptimo de canales priorizando compradores con capacidad económica real sobre formularios baratos.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Oportunidad vinculada (recomendado)
                </label>
                <select
                  value={strategyOppId}
                  onChange={(e) => setStrategyOppId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="">Usar borrador general ({goalDraft.offeringName || 'Sin título'})</option>
                  {opportunities.map((opp) => (
                    <option key={opp.id} value={opp.id}>
                      {opp.title} · Cap. mín. {opp.currency} {opp.mandatoryMinimumCapital.toLocaleString('es-AR')}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Presupuesto de referencia (opcional)
                </label>
                <input
                  type="text"
                  value={strategyBudgetRef}
                  onChange={(e) => setStrategyBudgetRef(e.target.value)}
                  placeholder={`Ej.: ${activeOrg.defaultCurrency} 1.500 / mes`}
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Contexto adicional o restricción territorial/comercial
              </label>
              <textarea
                rows={2}
                value={strategyCustomSummary}
                onChange={(e) => setStrategyCustomSummary(e.target.value)}
                placeholder="Ej.: Priorizar inversores de CABA y Córdoba, evitar leads que pidan financiación 100%..."
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <button
              type="submit"
              disabled={generatingStrategy}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50"
            >
              <Compass className="h-4 w-4" />
              <span>
                {generatingStrategy ? 'Diseñando estrategia multicanal...' : 'Generar estrategia comercial'}
              </span>
            </button>
          </form>

          {strategyResult && (
            <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1 max-w-2xl">
                  <div className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                    Propuesta estratégica del Director General
                  </div>
                  <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                    {strategyResult.executiveSummary}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!canEdit || queueingStrategy}
                  onClick={handleQueueStrategyProposals}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 hover:bg-slate-800 text-white dark:bg-blue-600 dark:hover:bg-blue-700 disabled:opacity-50 shrink-0"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>
                    {queueingStrategy
                      ? 'Enviando...'
                      : 'Enviar mix a Cola de Aprobación'}
                  </span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-slate-200 dark:border-[#1e2d4a] text-xs">
                <div className="space-y-1">
                  <div className="font-semibold text-slate-700 dark:text-slate-300">
                    Ángulo para comprador potable
                  </div>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    {strategyResult.idealBuyerAngle}
                  </p>
                </div>
                <div className="space-y-1">
                  <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                    Estrategia de filtro anti-curiosos
                  </div>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    {strategyResult.antiCuriosoFilterStrategy}
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto border-t border-slate-200 dark:border-[#1e2d4a] pt-4">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-[#1e2d4a] text-xs font-medium text-slate-500 dark:text-slate-400">
                      <th className="py-2 pr-4">Canal</th>
                      <th className="py-2 pr-4">Rol en el embudo</th>
                      <th className="py-2 pr-4 text-right">Mix sugerido</th>
                      <th className="py-2">Justificación</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-[#1e2d4a] text-xs">
                    {strategyResult.channelMix.map((row, idx) => (
                      <tr key={idx}>
                        <td className="py-2.5 pr-4 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {row.channel}
                        </td>
                        <td className="py-2.5 pr-4 text-slate-700 dark:text-slate-300">
                          {row.role}
                        </td>
                        <td className="py-2.5 pr-4 text-right font-mono-tabular font-semibold text-blue-600 dark:text-blue-400">
                          {row.budgetSharePct}%
                        </td>
                        <td className="py-2.5 text-slate-600 dark:text-slate-400">
                          {row.rationale}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-slate-200 dark:border-[#1e2d4a] text-xs">
                <div className="space-y-1">
                  <div className="font-semibold text-slate-700 dark:text-slate-300">
                    Pasos del recorrido comercial
                  </div>
                  <ol className="space-y-1 text-slate-600 dark:text-slate-400">
                    {strategyResult.funnelSteps.map((step, idx) => (
                      <li key={idx}>
                        {idx + 1}. {step}
                      </li>
                    ))}
                  </ol>
                </div>
                <div className="space-y-1">
                  <div className="font-semibold text-slate-700 dark:text-slate-300">
                    Chequeo de cumplimiento y transparencia
                  </div>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    {strategyResult.complianceCheck}
                  </p>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {studioTab === 'creativos' && (
        <section className="space-y-8">
          <form
            onSubmit={handleGenerateCreative}
            className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                Generar pieza publicitaria por oferta ({sectorDisplayName})
              </h2>
              {opportunities.length > 0 && (
                <div className="w-full sm:w-72">
                  <select
                    aria-label="Autocompletar desde oportunidad"
                    value={creativeOppId}
                    onChange={(e) => handleSelectCreativeOpportunity(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                  >
                    <option value="">Precargar desde catálogo de oportunidades...</option>
                    {opportunities.map((opp) => (
                      <option key={opp.id} value={opp.id}>
                        {opp.title} ({opp.currency} {opp.mandatoryMinimumCapital.toLocaleString('es-AR')})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Rubro objetivo
                </label>
                <select
                  value={creativeSectorId}
                  onChange={(e) => setCreativeSectorId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  <optgroup label="Rubros base">
                    {INITIAL_INDUSTRY_SECTORS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </optgroup>
                  {sectorConfigs.length > 0 && (
                    <optgroup label="Rubros configurados">
                      {sectorConfigs.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Formato
                </label>
                <select
                  value={creativeFormat}
                  onChange={(e) => setCreativeFormat(e.target.value as AdCreativeFormat)}
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="feed">Post / Feed</option>
                  <option value="reels">Reels / Video vertical</option>
                  <option value="carrusel">Carrusel multipieza</option>
                  <option value="whatsapp">Click a WhatsApp</option>
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Producto o servicio
                </label>
                <input
                  type="text"
                  value={creativeOffering}
                  onChange={(e) => setCreativeOffering(e.target.value)}
                  placeholder="Ej.: Departamentos en pozo / Consultoría fiscal"
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Enfoque y requisito de comprador
              </label>
              <textarea
                rows={2}
                value={creativeObjective}
                onChange={(e) => setCreativeObjective(e.target.value)}
                placeholder="Qué beneficio querés destacar y qué filtro económico aplicar..."
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <button
              type="submit"
              disabled={!canEdit || generatingCreative}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50"
            >
              <PenTool className="h-4 w-4" />
              <span>{generatingCreative ? 'Generando pieza...' : 'Generar creatividad con IA'}</span>
            </button>
          </form>

          <div className="space-y-4">
            {adCreatives.length === 0 ? (
              <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-8 text-sm text-slate-500 dark:text-slate-400">
                No hay piezas publicitarias guardadas aún. Generá una arriba o creala desde un dossier de franquicia.
              </div>
            ) : (
              adCreatives.map((cre) => {
                const activeVariant = previewVariantById[cre.id] ?? 'A';
                return (
                  <article
                    key={cre.id}
                    className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {FORMAT_LABELS[cre.format]} · {cre.sectorName}
                        </div>
                        <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50 mt-0.5">
                          {cre.title}
                        </h3>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <div className="inline-flex p-0.5 rounded-md bg-slate-100 dark:bg-[#131e36] border border-slate-200 dark:border-[#273859] text-[11px]">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewVariantById((prev) => ({ ...prev, [cre.id]: 'A' }))
                            }
                            className={`px-2 py-0.5 rounded font-medium ${
                              activeVariant === 'A'
                                ? 'bg-white text-slate-900 dark:bg-[#0e1629] dark:text-white'
                                : 'text-slate-500'
                            }`}
                          >
                            Vista A
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewVariantById((prev) => ({ ...prev, [cre.id]: 'B' }))
                            }
                            className={`px-2 py-0.5 rounded font-medium ${
                              activeVariant === 'B'
                                ? 'bg-white text-slate-900 dark:bg-[#0e1629] dark:text-white'
                                : 'text-slate-500'
                            }`}
                          >
                            Vista B
                          </button>
                        </div>

                        <span
                          className={`inline-flex items-center gap-1 text-xs font-medium ${
                            cre.policyCheckStatus === 'conforme'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {cre.policyCheckStatus === 'conforme' ? (
                            <ShieldCheck className="h-3.5 w-3.5" />
                          ) : (
                            <ShieldAlert className="h-3.5 w-3.5" />
                          )}
                          <span>
                            Políticas: {cre.policyCheckStatus === 'conforme' ? 'Conforme' : 'Con observaciones'}
                          </span>
                        </span>

                        <span className="text-xs font-mono-tabular text-slate-500">
                          · {cre.approvalStatus}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                      {/* Visual Ad Preview Card */}
                      <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-[#1e2d4a] bg-slate-50 dark:bg-[#070d1b] p-4 space-y-3">
                        <div className="flex items-center justify-between text-[11px] text-slate-500">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {activeOrg.name} · Publicidad ({activeVariant})
                          </span>
                          <span>{FORMAT_LABELS[cre.format]}</span>
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                          {activeVariant === 'A' ? cre.primaryCopy : cre.variantBCopy}
                        </p>
                        <div className="rounded-lg bg-slate-900 text-slate-50 p-4 space-y-1.5">
                          <div className="text-[11px] uppercase tracking-wider text-blue-400 font-semibold">
                            {cre.sectorName}
                          </div>
                          <div className="font-display text-sm font-bold leading-snug">
                            {activeVariant === 'A' ? cre.headline : cre.landingHeadline}
                          </div>
                        </div>
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-[11px] text-slate-500 truncate">
                            {cre.landingHeadline}
                          </span>
                          <span className="px-2.5 py-1 rounded bg-blue-600 text-white text-[11px] font-medium shrink-0">
                            Evaluar perfil
                          </span>
                        </div>
                      </div>

                      {/* Copy & Script Details */}
                      <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                        <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#070d1b]/60 border border-slate-200 dark:border-[#1e2d4a] space-y-1">
                          <div className="font-medium text-slate-500">Titular y Copia A</div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {cre.headline}
                          </div>
                          <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                            {cre.primaryCopy}
                          </p>
                        </div>
                        <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#070d1b]/60 border border-slate-200 dark:border-[#1e2d4a] space-y-1">
                          <div className="font-medium text-slate-500">Variante B · Landing</div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {cre.landingHeadline}
                          </div>
                          <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                            {cre.variantBCopy}
                          </p>
                        </div>
                        {cre.videoScript && (
                          <div className="sm:col-span-2 p-3 rounded-lg bg-slate-50 dark:bg-[#070d1b]/60 border border-slate-200 dark:border-[#1e2d4a] text-slate-600 dark:text-slate-400">
                            <span className="font-semibold text-slate-700 dark:text-slate-200">
                              Guion audiovisual:
                            </span>{' '}
                            {cre.videoScript}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-[#1e2d4a]">
                      <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xl">
                        {cre.policyNotes}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            handleRenderAndDownloadGraphic(cre, activeVariant, '1080x1080', true)
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>PNG 1080×1080</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleRenderAndDownloadGraphic(cre, activeVariant, '1080x1920', true)
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>PNG Reels 1080×1920</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            graphicPreviewById[cre.id]
                              ? setGraphicPreviewById((prev) => {
                                  const next = { ...prev };
                                  delete next[cre.id];
                                  return next;
                                })
                              : handleRenderAndDownloadGraphic(
                                  cre,
                                  activeVariant,
                                  cre.format === 'reels' ? '1080x1920' : '1080x1080',
                                  false,
                                )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>{graphicPreviewById[cre.id] ? 'Ocultar arte' : 'Ver arte'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={!canEdit || decidingCreativeId === cre.id}
                          onClick={() => handleDecideCreative(cre, 'aprobado')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Aprobar</span>
                        </button>
                        <button
                          type="button"
                          disabled={!canEdit || decidingCreativeId === cre.id}
                          onClick={() => handleDecideCreative(cre, 'rechazado')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36] disabled:opacity-50"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>Rechazar</span>
                        </button>
                      </div>
                    </div>

                    {graphicPreviewById[cre.id] && (
                      <div className="pt-3 border-t border-slate-200 dark:border-[#1e2d4a] flex flex-col sm:flex-row items-start gap-4">
                        <img
                          src={graphicPreviewById[cre.id].dataUrl}
                          alt={`Pieza gráfica ${cre.title} (${graphicPreviewById[cre.id].dimension})`}
                          className="w-56 rounded-lg border border-slate-300 dark:border-[#273859] object-contain"
                        />
                        <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1">
                          <div className="font-semibold text-slate-800 dark:text-slate-200">
                            Arte visual renderizado ({graphicPreviewById[cre.id].dimension} · Variante{' '}
                            {graphicPreviewById[cre.id].variant})
                          </div>
                          <p>
                            Listo para subir a Meta Ads, Instagram Feed/Reels, Google Display o LinkedIn sin marcas engañosas.
                          </p>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </section>
      )}

      {studioTab === 'landings' && (
        <section className="space-y-8">
          <form
            onSubmit={handleGenerateLanding}
            className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-4"
          >
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                Generador de Landing Pages de Pre-Calificación (A/B + HTML descargable)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Comunica requisitos de inversión con transparencia desde el primer clic y vincula tu formulario inteligente con etiquetas GA4 / Meta Pixel.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nombre interno de la landing
                </label>
                <input
                  type="text"
                  value={landingTitle}
                  onChange={(e) => setLandingTitle(e.target.value)}
                  placeholder="Ej.: Landing Franquicia Norte Q1"
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Oportunidad vinculada
                </label>
                <select
                  value={landingOppId}
                  onChange={(e) => setLandingOppId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="">Borrador general ({goalDraft.offeringName || 'Actual'})</option>
                  {opportunities.map((opp) => (
                    <option key={opp.id} value={opp.id}>
                      {opp.title} ({opp.currency} {opp.mandatoryMinimumCapital.toLocaleString('es-AR')})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Formulario inteligente embebido
                </label>
                <select
                  value={landingFormId}
                  onChange={(e) => setLandingFormId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="">Campos estándar de calificación</option>
                  {smartForms.map((frm) => (
                    <option key={frm.id} value={frm.id}>
                      {frm.title} ({frm.questions.length} preguntas)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  ID de Google Analytics 4 (opcional)
                </label>
                <input
                  type="text"
                  value={ga4MeasurementId}
                  onChange={(e) => setGa4MeasurementId(e.target.value)}
                  placeholder="Ej.: G-XXXXXXXXXX"
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm font-mono-tabular text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  ID de Meta Pixel (opcional)
                </label>
                <input
                  type="text"
                  value={metaPixelId}
                  onChange={(e) => setMetaPixelId(e.target.value)}
                  placeholder="Ej.: 123456789012345"
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm font-mono-tabular text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={!canEdit || generatingLanding}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              <span>{generatingLanding ? 'Construyendo landing HTML...' : 'Generar landing page'}</span>
            </button>
          </form>

          <div className="space-y-4">
            {landingPages.length === 0 ? (
              <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-8 text-sm text-slate-500 dark:text-slate-400">
                Todavía no generaste landing pages en esta organización.
              </div>
            ) : (
              landingPages.map((lp) => {
                const isPreviewOpen = expandedPreviewId === lp.id;
                const selectedVariant = landingVariantById[lp.id] || 'A';
                const landingFunnelId = getPublicFunnelId(lp.id);
                const landingPublicUrl = buildTrackedDestinationUrl({
                  baseOrigin: typeof window !== 'undefined' ? window.location.origin : '',
                  funnelId: landingFunnelId,
                  channel: landingUtmChannel,
                  campaignName: lp.title,
                  abVariant: selectedVariant,
                });
                const lpOpp = opportunities.find((o) => o.id === lp.linkedOpportunityId);
                const lpForm = smartForms.find((f) => f.id === lp.linkedFormId);
                return (
                  <article
                    key={lp.id}
                    className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl overflow-hidden"
                  >
                    <div className="p-6 space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="space-y-1">
                          <div className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                            {lp.ga4MeasurementId ? `GA4: ${lp.ga4MeasurementId}` : 'Sin GA4'} ·{' '}
                            {lp.metaPixelId ? `Pixel: ${lp.metaPixelId}` : 'Sin Pixel'}
                          </div>
                          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                            {lp.title}
                          </h3>
                          <p className="text-xs text-slate-600 dark:text-slate-400">
                            Titular A: <span className="font-medium text-slate-800 dark:text-slate-200">{lp.headline}</span>
                            {' · '}
                            Variante B: <span className="font-medium text-slate-800 dark:text-slate-200">{lp.variantBHeadline}</span>
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <select
                            aria-label={`Estado de ${lp.title}`}
                            disabled={!canEdit || updatingLandingId === lp.id}
                            value={lp.status}
                            onChange={(e) =>
                              void handleChangeLandingStatus(lp, e.target.value as LandingPageStatus)
                            }
                            className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                          >
                            {(Object.keys(LANDING_STATUS_LABELS) as LandingPageStatus[]).map(
                              (st) => (
                                <option key={st} value={st}>
                                  {LANDING_STATUS_LABELS[st]}
                                </option>
                              ),
                            )}
                          </select>

                          <button
                            type="button"
                            onClick={() =>
                              setExpandedPreviewId(isPreviewOpen ? null : lp.id)
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>{isPreviewOpen ? 'Ocultar vista previa' : 'Ver vista previa'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDownloadLandingHtml(lp)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 hover:bg-slate-800 text-white dark:bg-blue-600 dark:hover:bg-blue-700"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>Descargar HTML</span>
                          </button>
                        </div>
                      </div>

                      {/* Public Hosted Funnel URL + UTM + A/B Switch */}
                      <div className="rounded-lg bg-slate-50 dark:bg-[#070d1b]/70 border border-slate-200 dark:border-[#1e2d4a] p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
                        <div className="space-y-1 min-w-0">
                          <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                            <Globe className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                            <span>URL de destino para anuncios (captura directa al Centro de Captación)</span>
                          </div>
                          <div className="font-mono-tabular text-[11px] text-slate-600 dark:text-slate-400 truncate">
                            {landingPublicUrl}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <select
                            aria-label={`Canal UTM para ${lp.title}`}
                            value={landingUtmChannel}
                            onChange={(e) => setLandingUtmChannel(e.target.value)}
                            className="rounded border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#0e1629] px-2 py-1 text-[11px]"
                          >
                            <option value="meta_instagram">Instagram Ads</option>
                            <option value="meta_facebook">Facebook Ads</option>
                            <option value="google_search">Google Search</option>
                            <option value="google_pmax">Google PMax</option>
                            <option value="meta_whatsapp">WhatsApp</option>
                            <option value="linkedin_ads">LinkedIn Ads</option>
                            <option value="tiktok_ads">TikTok Ads</option>
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              setLandingVariantById((prev) => ({
                                ...prev,
                                [lp.id]: selectedVariant === 'A' ? 'B' : 'A',
                              }))
                            }
                            className="px-2 py-1 rounded border border-slate-300 dark:border-[#273859] text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-[#131e36]"
                          >
                            Variante {selectedVariant}
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              disabled={publishingLandingId === lp.id}
                              onClick={async () => {
                                setPublishingLandingId(lp.id);
                                setErrorMsg(null);
                                try {
                                  await publishPublicFunnelRecord({
                                    orgId: activeOrg.id,
                                    orgDisplayName: activeOrg.name,
                                    sourceId: lp.id,
                                    funnelType: 'landing',
                                    title: lp.title,
                                    opportunityTitle: lpOpp?.title || lp.title,
                                    currency: lpOpp?.currency || activeOrg.defaultCurrency,
                                    minimumCapital: lpOpp?.mandatoryMinimumCapital || 0,
                                    showMinimumInvestment: Boolean(
                                      lpForm?.showMinimumInvestment ?? (lpOpp?.mandatoryMinimumCapital || 0) > 0,
                                    ),
                                    minimumInvestmentDisplay:
                                      lpForm?.minimumInvestmentDisplay ||
                                      (lpOpp?.mandatoryMinimumCapital
                                        ? `${lpOpp.currency} ${lpOpp.mandatoryMinimumCapital.toLocaleString('es-AR')}`
                                        : ''),
                                    introMessage: lpForm?.introMessage || lp.subheadline,
                                    headline: lp.headline,
                                    variantBHeadline: lp.variantBHeadline,
                                    subheadline: lp.subheadline,
                                    heroCtaText: lp.heroCtaText || 'Solicitar evaluación comercial',
                                    valueBullets: lp.valueBullets,
                                    requirementsSummary: lp.requirementsSummary,
                                    faqItems: lp.faqItems,
                                    questions: lpForm?.questions || [],
                                    conditionalRules: lpForm?.conditionalRules || [],
                                    requireEmailValidation: lpForm?.requireEmailValidation ?? true,
                                    requirePhoneValidation: lpForm?.requirePhoneValidation ?? true,
                                    ga4MeasurementId: lp.ga4MeasurementId,
                                    metaPixelId: lp.metaPixelId,
                                    linkedOpportunityId: lp.linkedOpportunityId,
                                    linkedFormId: lp.linkedFormId,
                                    sectorId: lpOpp?.sectorId || goalDraft.sectorId || 'personalizado',
                                    financingAvailable: Boolean(lpOpp?.financingAvailable),
                                    active: lp.status !== 'pausada',
                                  });
                                  setStatusMsg(`Landing "${lp.title}" publicada y sincronizada para recibir consultas.`);
                                } catch (err) {
                                  setErrorMsg(
                                    err instanceof Error
                                      ? err.message
                                      : 'No se pudo publicar la landing pública.',
                                  );
                                } finally {
                                  setPublishingLandingId(null);
                                }
                              }}
                              className="px-2.5 py-1 rounded border border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-[11px] font-medium"
                            >
                              {publishingLandingId === lp.id ? 'Publicando...' : 'Publicar URL'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(landingPublicUrl);
                                setCopiedLandingId(lp.id);
                                setTimeout(() => setCopiedLandingId(null), 2000);
                              } catch {
                                setStatusMsg(`Enlace de landing: ${landingPublicUrl}`);
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-[#273859] text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-[#131e36]"
                          >
                            <Copy className="h-3 w-3" />
                            <span>{copiedLandingId === lp.id ? 'Copiada' : 'Copiar URL'}</span>
                          </button>
                          <a
                            href={landingPublicUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-900 text-white dark:bg-blue-600 text-[11px] font-medium hover:opacity-90"
                          >
                            <ExternalLink className="h-3 w-3" />
                            <span>Abrir Landing</span>
                          </a>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs pt-2 border-t border-slate-200 dark:border-[#1e2d4a]">
                        <div>
                          <div className="font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            Beneficios clave ({lp.heroCtaText})
                          </div>
                          <ul className="space-y-1 text-slate-600 dark:text-slate-400">
                            {lp.valueBullets.map((b, i) => (
                              <li key={i}>• {b}</li>
                            ))}
                          </ul>
                        </div>
                        <div>
                          <div className="font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            Requisitos y preguntas frecuentes ({lp.faqItems.length})
                          </div>
                          <p className="text-slate-600 dark:text-slate-400 mb-1.5">
                            {lp.requirementsSummary}
                          </p>
                          <ul className="space-y-1 text-slate-500 dark:text-slate-400">
                            {lp.faqItems.map((faq, i) => (
                              <li key={i}>
                                <span className="font-medium text-slate-700 dark:text-slate-300">
                                  {faq.question}:
                                </span>{' '}
                                {faq.answer}
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </div>

                    {isPreviewOpen && lp.htmlPreview && (
                      <div className="border-t border-slate-200 dark:border-[#1e2d4a] bg-slate-100 dark:bg-[#070d1b] p-4">
                        <div className="text-[11px] font-mono-tabular text-slate-500 mb-2">
                          Previsualización aislada (sandbox HTML estático)
                        </div>
                        <iframe
                          title={`Vista previa de ${lp.title}`}
                          srcDoc={lp.htmlPreview}
                          sandbox=""
                          className="w-full h-[460px] rounded-lg border border-slate-300 dark:border-[#273859] bg-white"
                        />
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </section>
      )}

      {studioTab === 'experimentos' && (
        <section className="space-y-8">
          <form
            onSubmit={handleSaveAbExperimentSubmit}
            className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50 flex items-center gap-2">
                  <FlaskConical className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  <span>Laboratorio de Experimentos A/B por Calidad Comercial</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Compara variantes por leads calificados, PREMIUM y ventas cerradas — nunca declara ganador con clics baratos ni sin alcanzar el presupuesto mínimo estadístico.
                </p>
              </div>
              {editingExpId && (
                <button
                  type="button"
                  onClick={resetExperimentForm}
                  className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline"
                >
                  Nuevo experimento
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nombre del test A/B
                </label>
                <input
                  type="text"
                  value={expName}
                  onChange={(e) => setExpName(e.target.value)}
                  placeholder="Ej.: Franquicia Café · Titular con capital mínimo vs beneficio"
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Variable probada
                </label>
                <select
                  value={expVariable}
                  onChange={(e) => setExpVariable(e.target.value as AbExperimentVariable)}
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm"
                >
                  <option value="texto">Texto / Copy / Titular</option>
                  <option value="imagen">Imagen / Pieza visual</option>
                  <option value="video">Video / Reels</option>
                  <option value="audiencia">Segmentación / Audiencia</option>
                  <option value="formulario">Formulario / Filtro</option>
                  <option value="oferta">Ángulo de oferta</option>
                  <option value="cta">Llamado a la acción (CTA)</option>
                  <option value="canal">Canal publicitario</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Métrica de decisión
                </label>
                <select
                  value={expGoal}
                  onChange={(e) => setExpGoal(e.target.value as AbExperimentMetricGoal)}
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm"
                >
                  <option value="leads_calificados">Leads calificados</option>
                  <option value="leads_premium">Leads PREMIUM</option>
                  <option value="ventas_cerradas">Ventas cerradas</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Oportunidad vinculada
                </label>
                <select
                  value={expOppId}
                  onChange={(e) => setExpOppId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm"
                >
                  <option value="">General</option>
                  {opportunities.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Canal
                </label>
                <select
                  value={expChannel}
                  onChange={(e) => setExpChannel(e.target.value as CampaignChannel)}
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm"
                >
                  <option value="meta_instagram">Meta Instagram</option>
                  <option value="meta_facebook">Meta Facebook</option>
                  <option value="google_search">Google Search</option>
                  <option value="google_pmax">Google PMax</option>
                  <option value="linkedin_ads">LinkedIn Ads</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Presupuesto mínimo de muestra ({activeOrg.defaultCurrency})
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={expMinBudget}
                  onChange={(e) => setExpMinBudget(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Estado
                </label>
                <select
                  value={expStatus}
                  onChange={(e) => setExpStatus(e.target.value as AbExperimentStatus)}
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm"
                >
                  <option value="en_curso">En curso</option>
                  <option value="evaluado">Evaluado</option>
                  <option value="aplicado">Aplicado</option>
                  <option value="pausado">Pausado</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Hipótesis comercial
              </label>
              <input
                type="text"
                value={expHypothesis}
                onChange={(e) => setExpHypothesis(e.target.value)}
                placeholder="Ej.: Mostrar el capital mínimo en el titular reduce curiosos y mejora el costo por calificado."
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-2 border-t border-slate-200 dark:border-[#1e2d4a] text-xs">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#070d1b]/60 border border-slate-200 dark:border-[#1e2d4a] space-y-3">
                <div className="font-semibold text-slate-900 dark:text-slate-100">Variante A</div>
                <input
                  type="text"
                  value={varALabel}
                  onChange={(e) => setVarALabel(e.target.value)}
                  placeholder="Nombre Variante A"
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={varASummary}
                  onChange={(e) => setVarASummary(e.target.value)}
                  placeholder="Resumen del copy, pieza o segmentación A"
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs"
                />
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <span className="text-[11px] text-slate-500">Gasto</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={varASpend}
                      onChange={(e) => setVarASpend(e.target.value)}
                      className="w-full rounded border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2 py-1 font-mono-tabular"
                    />
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500">Clics</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={varAClicks}
                      onChange={(e) => setVarAClicks(e.target.value)}
                      className="w-full rounded border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2 py-1 font-mono-tabular"
                    />
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500">Leads tot.</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={varATotalLeads}
                      onChange={(e) => setVarATotalLeads(e.target.value)}
                      className="w-full rounded border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2 py-1 font-mono-tabular"
                    />
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500">Calificados</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={varAQualified}
                      onChange={(e) => setVarAQualified(e.target.value)}
                      className="w-full rounded border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2 py-1 font-mono-tabular"
                    />
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500">PREMIUM</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={varAPremium}
                      onChange={(e) => setVarAPremium(e.target.value)}
                      className="w-full rounded border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2 py-1 font-mono-tabular"
                    />
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500">Ventas</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={varASales}
                      onChange={(e) => setVarASales(e.target.value)}
                      className="w-full rounded border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2 py-1 font-mono-tabular"
                    />
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#070d1b]/60 border border-slate-200 dark:border-[#1e2d4a] space-y-3">
                <div className="font-semibold text-slate-900 dark:text-slate-100">Variante B</div>
                <input
                  type="text"
                  value={varBLabel}
                  onChange={(e) => setVarBLabel(e.target.value)}
                  placeholder="Nombre Variante B"
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={varBSummary}
                  onChange={(e) => setVarBSummary(e.target.value)}
                  placeholder="Resumen del copy, pieza o segmentación B"
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs"
                />
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <span className="text-[11px] text-slate-500">Gasto</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={varBSpend}
                      onChange={(e) => setVarBSpend(e.target.value)}
                      className="w-full rounded border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2 py-1 font-mono-tabular"
                    />
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500">Clics</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={varBClicks}
                      onChange={(e) => setVarBClicks(e.target.value)}
                      className="w-full rounded border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2 py-1 font-mono-tabular"
                    />
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500">Leads tot.</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={varBTotalLeads}
                      onChange={(e) => setVarBTotalLeads(e.target.value)}
                      className="w-full rounded border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2 py-1 font-mono-tabular"
                    />
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500">Calificados</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={varBQualified}
                      onChange={(e) => setVarBQualified(e.target.value)}
                      className="w-full rounded border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2 py-1 font-mono-tabular"
                    />
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500">PREMIUM</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={varBPremium}
                      onChange={(e) => setVarBPremium(e.target.value)}
                      className="w-full rounded border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2 py-1 font-mono-tabular"
                    />
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500">Ventas</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={varBSales}
                      onChange={(e) => setVarBSales(e.target.value)}
                      className="w-full rounded border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2 py-1 font-mono-tabular"
                    />
                  </div>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={!canEdit || savingExp || !onSaveAbExperiment}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50"
            >
              <FlaskConical className="h-4 w-4" />
              <span>
                {savingExp
                  ? 'Evaluando...'
                  : editingExpId
                    ? 'Actualizar y recalcular experimento'
                    : 'Registrar y evaluar experimento A/B'}
              </span>
            </button>
          </form>

          <div className="space-y-4">
            {abExperiments.length === 0 ? (
              <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-8 text-sm text-slate-500 dark:text-slate-400">
                No hay experimentos A/B guardados todavía. Creá tu primer test arriba para comparar variantes por calidad económica real.
              </div>
            ) : (
              abExperiments.map((exp) => {
                const evalRes = evaluateAbExperimentQuality({
                  variantA: exp.variantA,
                  variantB: exp.variantB,
                  minBudgetRequired: exp.minBudgetRequired,
                  primaryGoal: exp.primaryGoal,
                  currency: exp.currency,
                });
                return (
                  <article
                    key={exp.id}
                    className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {exp.channel} · Variable: {exp.variableTested} · Objetivo: {exp.primaryGoal}
                        </div>
                        <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50 mt-0.5">
                          {exp.name}
                        </h3>
                        {exp.hypothesis && (
                          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                            Hipótesis: {exp.hypothesis}
                          </p>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-xs font-mono-tabular font-semibold ${
                            evalRes.winningVariant === 'insuficiente'
                              ? 'text-amber-700 dark:text-amber-400'
                              : evalRes.winningVariant === 'empate'
                                ? 'text-slate-700 dark:text-slate-300'
                                : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {evalRes.winningVariant === 'insuficiente'
                            ? 'Muestra insuficiente'
                            : evalRes.winningVariant === 'empate'
                              ? 'Empate técnico'
                              : `Ganador: Variante ${evalRes.winningVariant}`}
                        </span>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => loadExperimentForEdit(exp)}
                            className="px-2.5 py-1 text-xs font-medium rounded border border-slate-300 dark:border-[#273859] hover:bg-slate-50 dark:hover:bg-[#131e36]"
                          >
                            Cargar métricas / Editar
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div className="p-3.5 rounded-lg border border-slate-200 dark:border-[#1e2d4a] bg-slate-50 dark:bg-[#070d1b]/60 space-y-1">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          A: {exp.variantA.label}
                        </div>
                        <div className="font-mono-tabular text-slate-600 dark:text-slate-300">
                          Gasto {exp.currency} {exp.variantA.spend} · {exp.variantA.clicks} clics ·{' '}
                          {exp.variantA.qualifiedLeads} calificados · {exp.variantA.premiumLeads} PREMIUM ·{' '}
                          {exp.variantA.closedSales} ventas
                        </div>
                        <div className="text-slate-500">
                          Costo/Calificado:{' '}
                          {evalRes.costPerQualifiedA !== null
                            ? `${exp.currency} ${evalRes.costPerQualifiedA.toFixed(2)}`
                            : 'Datos insuficientes'}
                        </div>
                      </div>
                      <div className="p-3.5 rounded-lg border border-slate-200 dark:border-[#1e2d4a] bg-slate-50 dark:bg-[#070d1b]/60 space-y-1">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          B: {exp.variantB.label}
                        </div>
                        <div className="font-mono-tabular text-slate-600 dark:text-slate-300">
                          Gasto {exp.currency} {exp.variantB.spend} · {exp.variantB.clicks} clics ·{' '}
                          {exp.variantB.qualifiedLeads} calificados · {exp.variantB.premiumLeads} PREMIUM ·{' '}
                          {exp.variantB.closedSales} ventas
                        </div>
                        <div className="text-slate-500">
                          Costo/Calificado:{' '}
                          {evalRes.costPerQualifiedB !== null
                            ? `${exp.currency} ${evalRes.costPerQualifiedB.toFixed(2)}`
                            : 'Datos insuficientes'}
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200 dark:border-[#1e2d4a] flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="space-y-1 max-w-2xl">
                        <div className="text-slate-800 dark:text-slate-200">
                          {evalRes.learningSummary}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400">
                          Acción recomendada: {evalRes.recommendedAction}
                        </div>
                      </div>
                      {(evalRes.winningVariant === 'A' || evalRes.winningVariant === 'B') &&
                        canEdit && (
                          <button
                            type="button"
                            onClick={async () => {
                              await onAddQueueItems([
                                {
                                  agentType: 'media_buyer',
                                  title: `Aplicar ganador Variante ${evalRes.winningVariant} en "${exp.name}"`.slice(
                                    0,
                                    150,
                                  ),
                                  rationale: `${evalRes.learningSummary} ${evalRes.recommendedAction}`.slice(
                                    0,
                                    700,
                                  ),
                                  requiresSpendPermission: true,
                                },
                              ]);
                              setStatusMsg(
                                `Propuesta de optimización del test "${exp.name}" enviada a Cola de Aprobación.`,
                              );
                            }}
                            className="px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                          >
                            Proponer en Cola de Aprobación
                          </button>
                        )}
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </section>
      )}
    </div>
  );
};
