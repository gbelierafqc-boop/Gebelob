import React, { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  Compass,
  Globe,
  Layers,
  Lock,
  Megaphone,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { INITIAL_INDUSTRY_SECTORS } from '../../config/navigation';
import {
  AdCampaignRecord,
  AdCreativeFormat,
  AdCreativeRecord,
  AgentType,
  ApprovalQueueItemRecord,
  CampaignChannel,
  CampaignLifecycleStage,
  CampaignStageEntry,
  CommercialGoalDraft,
  DirectorBudgetProtection,
  DirectorCampaignFormatOption,
  DirectorCompetitorResearch,
  DirectorDepthLevel,
  DirectorDestinationPlan,
  DirectorDiagnosticReport,
  DirectorPlaybookRecord,
  DirectorQaItem,
  DirectorTechnicalConfig,
  DirectorTutorAlert,
  GovernanceSettingsRecord,
  IntegrationConnectionRecord,
  LandingPageFaqItem,
  LandingPageRecord,
  NavigationSectionId,
  OpportunityRecord,
  OrganizationLeadRecord,
  OrganizationMemberRecord,
  OrganizationRecord,
  PlatformPolicyUpdateItem,
  SectorConfigRecord,
  SmartFormRecord,
  UserProfileMode,
} from '../../types/gelob';
import { OrgAccessGuard } from './OrgAccessGuard';

interface DirectorPublicitarioViewProps {
  user: User | null;
  authReady: boolean;
  onSignIn: () => Promise<void>;
  profileMode: UserProfileMode;
  activeOrg: OrganizationRecord | null;
  currentMember: OrganizationMemberRecord | null;
  canEdit: boolean;
  goalDraft: CommercialGoalDraft;
  sectorConfigs: SectorConfigRecord[];
  opportunities: OpportunityRecord[];
  adCreatives: AdCreativeRecord[];
  campaigns: AdCampaignRecord[];
  leads: OrganizationLeadRecord[];
  smartForms: SmartFormRecord[];
  landingPages: LandingPageRecord[];
  integrations: IntegrationConnectionRecord[];
  governanceSettings: GovernanceSettingsRecord | null;
  approvalQueue: ApprovalQueueItemRecord[];
  directorPlaybooks: DirectorPlaybookRecord[];
  onSaveDirectorPlaybook: (params: {
    existingId?: string;
    playbook: Omit<
      DirectorPlaybookRecord,
      'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'
    >;
    auditAction?: string;
    auditSummary?: string;
  }) => Promise<string | null>;
  onCreateCreative: (
    creative: Omit<
      AdCreativeRecord,
      'id' | 'orgId' | 'createdByUid' | 'approvalStatus' | 'createdAt' | 'updatedAt'
    >,
  ) => Promise<string | null>;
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
  onNavigateSection: (section: NavigationSectionId) => void;
}

const DEPTH_LABELS: Record<DirectorDepthLevel, { label: string; hint: string }> = {
  sencilla: {
    label: 'Explicación sencilla',
    hint: 'Lenguaje cotidiano sin tecnicismos publicitarios.',
  },
  detallada: {
    label: 'Explicación detallada',
    hint: 'Por qué elegimos cada canal, filtro y presupuesto.',
  },
  avanzada: {
    label: 'Configuración avanzada',
    hint: 'Pujas, palabras clave, eventos, atribución y exclusiones.',
  },
};

const LIFECYCLE_STAGES: Array<{ id: CampaignLifecycleStage; label: string }> = [
  { id: 'estrategia_disenada', label: 'Estrategia diseñada' },
  { id: 'campana_configurada', label: 'Campaña configurada' },
  { id: 'enviada_a_revision', label: 'Enviada a revisión' },
  { id: 'aprobada_plataforma', label: 'Aprobada por plataforma' },
  { id: 'publicada', label: 'Publicada' },
  { id: 'generando_resultados', label: 'Generando resultados' },
];

const BEGINNER_GLOSSARY: Array<{
  term: string;
  plainMeaning: string;
  whyItMatters: string;
}> = [
  {
    term: 'Campaña de Búsqueda (Google Search)',
    plainMeaning:
      'Muestra tu anuncio únicamente cuando una persona escribe en Google exactamente lo que vos ofrecés o necesita resolver.',
    whyItMatters:
      'Captura gente que ya está buscando comprar, evitando gastar dinero en personas distraídas.',
  },
  {
    term: 'Palabras clave negativas',
    plainMeaning:
      'Lista de palabras prohibidas (por ejemplo "gratis", "empleo", "curso") para que tu anuncio NO se muestre a curiosos o personas sin intención de compra.',
    whyItMatters:
      'Es la barrera principal para proteger tu presupuesto y filtrar contactos sin capital.',
  },
  {
    term: 'Pixel y API de Conversiones (CAPI)',
    plainMeaning:
      'Son sensores técnicos que avisan a Meta o Google cuando un contacto realmente calificó o compró, en lugar de solo hacer clic.',
    whyItMatters:
      'Permite que la plataforma aprenda a buscar más personas parecidas a tus mejores compradores.',
  },
  {
    term: 'CAC (Costo de Adquisición de Cliente)',
    plainMeaning:
      'Cuánto dinero en publicidad necesitaste invertir en promedio para conseguir una venta real cerrada.',
    whyItMatters:
      'Si tu CAC es menor que la ganancia que te deja cada venta, la publicidad es rentable.',
  },
  {
    term: 'Remarketing',
    plainMeaning:
      'Volver a mostrar un anuncio aclaratorio o recordatorio solo a quienes ya visitaron tu propuesta pero todavía no consultaron.',
    whyItMatters:
      'En ventas de tickets altos o franquicias, la mayoría de compradores decide luego de revisar la propuesta más de una vez.',
  },
  {
    term: 'Performance Max (PMax)',
    plainMeaning:
      'Formato automatizado de Google que reparte anuncios en Búsqueda, YouTube, Maps y Gmail usando inteligencia artificial.',
    whyItMatters:
      'Solo conviene cuando ya tenés señales claras de conversión verificada; sin filtros previos puede traer volumen sin calidad.',
  },
  {
    term: 'Landing Page de Conversión',
    plainMeaning:
      'Una página web enfocada exclusivamente en explicar tu propuesta, mostrar requisitos reales y filtrar al interesado antes de que te escriba.',
    whyItMatters:
      'Evita que los curiosos saturen tu WhatsApp y prepara al comprador antes de la reunión.',
  },
];

export const DirectorPublicitarioView: React.FC<DirectorPublicitarioViewProps> = ({
  user,
  authReady,
  onSignIn,
  profileMode,
  activeOrg,
  currentMember,
  canEdit,
  goalDraft,
  sectorConfigs,
  opportunities,
  adCreatives,
  campaigns,
  leads,
  smartForms,
  landingPages,
  integrations,
  governanceSettings,
  approvalQueue,
  directorPlaybooks,
  onSaveDirectorPlaybook,
  onCreateCreative,
  onCreateCampaign,
  onSaveLandingPage,
  onAddQueueItems,
  onNavigateSection,
}) => {
  const latestPlaybook = directorPlaybooks[0] ?? null;

  const [activeTab, setActiveTab] = useState<
    'diagnostico' | 'competencia' | 'qa_presupuesto' | 'centro_control' | 'tutor_glosario'
  >('diagnostico');

  const [playbookId, setPlaybookId] = useState<string>(latestPlaybook?.id ?? '');
  const [depthLevel, setDepthLevel] = useState<DirectorDepthLevel>(
    latestPlaybook?.depthLevel ?? (profileMode === 'emprendedor' ? 'sencilla' : 'detallada'),
  );
  const [linkedOpportunityId, setLinkedOpportunityId] = useState<string>(
    latestPlaybook?.linkedOpportunityId ?? opportunities[0]?.id ?? '',
  );
  const [offeringSummary, setOfferingSummary] = useState<string>(
    latestPlaybook?.offeringSummary ||
      [goalDraft.offeringName, goalDraft.commercialObjective].filter(Boolean).join(' — '),
  );
  const [targetLocation, setTargetLocation] = useState<string>(
    latestPlaybook?.targetLocation || goalDraft.locationScope || '',
  );
  const [hasWebsite, setHasWebsite] = useState<boolean>(landingPages.length > 0);
  const [availableBudgetNote, setAvailableBudgetNote] = useState<string>(
    goalDraft.budgetMin || goalDraft.budgetMax
      ? `${goalDraft.currency} ${goalDraft.budgetMin || '?'} - ${goalDraft.budgetMax || '?'}`
      : '',
  );
  const [salesCapacityNote, setSalesCapacityNote] = useState<string>('');

  // Persisted / live Director artifacts
  const [diagnostic, setDiagnostic] = useState<DirectorDiagnosticReport | null>(
    latestPlaybook?.diagnostic ?? null,
  );
  const [campaignChoices, setCampaignChoices] = useState<DirectorCampaignFormatOption[]>(
    latestPlaybook?.campaignChoices ?? [],
  );
  const [technicalConfig, setTechnicalConfig] = useState<DirectorTechnicalConfig | null>(
    latestPlaybook?.technicalConfig ?? null,
  );
  const [destinationPlan, setDestinationPlan] = useState<DirectorDestinationPlan | null>(
    latestPlaybook?.destinationPlan ?? null,
  );
  const [budgetProtection, setBudgetProtection] = useState<DirectorBudgetProtection | null>(
    latestPlaybook?.budgetProtection ?? null,
  );
  const [competitorResearch, setCompetitorResearch] = useState<DirectorCompetitorResearch | null>(
    latestPlaybook?.competitorResearch ?? null,
  );
  const [qaChecklist, setQaChecklist] = useState<DirectorQaItem[]>(
    latestPlaybook?.qaChecklist ?? [],
  );
  const [qaOverrideAuthorized, setQaOverrideAuthorized] = useState<boolean>(
    latestPlaybook?.qaCriticalAuthorizedOverride ?? false,
  );
  const [qaOverrideReason, setQaOverrideReason] = useState<string>(
    latestPlaybook?.qaOverrideReason ?? '',
  );
  const [tutorAlerts, setTutorAlerts] = useState<DirectorTutorAlert[]>(
    latestPlaybook?.tutorAlerts ?? [],
  );
  const [platformUpdates, setPlatformUpdates] = useState<PlatformPolicyUpdateItem[]>(
    latestPlaybook?.platformUpdates ?? [],
  );
  const [campaignStages, setCampaignStages] = useState<CampaignStageEntry[]>(
    latestPlaybook?.campaignStages ?? [],
  );

  const [glossarySearch, setGlossarySearch] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const linkedOpportunity = useMemo(
    () => opportunities.find((o) => o.id === linkedOpportunityId) ?? null,
    [opportunities, linkedOpportunityId],
  );

  const resolvedSectorName = useMemo(() => {
    const sid = linkedOpportunity?.sectorId || goalDraft.sectorId || 'personalizado';
    const custom = sectorConfigs.find((s) => s.id === sid);
    if (custom) return custom.name;
    return INITIAL_INDUSTRY_SECTORS.find((s) => s.id === sid)?.name ?? 'Comercial';
  }, [linkedOpportunity, goalDraft.sectorId, sectorConfigs]);

  const connectedIntegrations = useMemo(
    () => integrations.filter((i) => i.status === 'conectado'),
    [integrations],
  );

  // §41.9 Commercial Quality Attribution computed strictly from real org leads & campaigns
  const commercialAttributionRows = useMemo(() => {
    return campaigns.map((cmp) => {
      const cmpLeads = leads.filter((l) => l.campaignId === cmp.id);
      const qualified = cmpLeads.filter((l) => l.score >= 55).length;
      const premium = cmpLeads.filter(
        (l) => l.score >= 78 || l.leadCategory === 'premium',
      ).length;
      const meetings = cmpLeads.filter(
        (l) =>
          l.pipelineStage === 'reunion_coordinada' ||
          l.pipelineStage === 'propuesta_enviada' ||
          l.pipelineStage === 'negociacion' ||
          l.pipelineStage === 'en_negociacion' ||
          l.pipelineStage === 'venta_concretada' ||
          l.pipelineStage === 'vendido',
      ).length;
      const closedSales = cmpLeads.filter(
        (l) => l.pipelineStage === 'venta_concretada' || l.pipelineStage === 'vendido',
      );
      const revenue = closedSales.reduce((acc, l) => acc + (l.closedRevenue || 0), 0);
      const costPerQualified =
        cmp.recordedSpend > 0 && qualified > 0
          ? cmp.recordedSpend / qualified
          : null;
      return {
        campaign: cmp,
        totalLeads: cmpLeads.length,
        qualified,
        premium,
        meetings,
        salesCount: closedSales.length,
        revenue,
        costPerQualified,
      };
    });
  }, [campaigns, leads]);

  // §41.8 Automatic spend & anomaly alerts derived strictly from real data
  const realSpendAlerts = useMemo(() => {
    const alerts: string[] = [];
    const cap = governanceSettings?.dailySpendLimit ?? 0;
    const totalActiveDaily = campaigns
      .filter((c) => c.status === 'lista_para_meta')
      .reduce((acc, c) => acc + (c.dailyBudget || 0), 0);

    if (governanceSettings?.globalEmergencyPause) {
      alerts.push(
        'Pausa Global de Emergencia activa: ninguna campaña puede gastar ni reanudarse hasta desactivarla en Gobernanza.',
      );
    }
    if (cap > 0 && totalActiveDaily > cap) {
      alerts.push(
        `El presupuesto diario combinado (${activeOrg?.defaultCurrency ?? 'USD'} ${totalActiveDaily}/día) supera tu tope de Gobernanza (${cap}/día).`,
      );
    }
    campaigns.forEach((cmp) => {
      const cmpLeads = leads.filter((l) => l.campaignId === cmp.id);
      const qualifiedCount = cmpLeads.filter((l) => l.score >= 55).length;
      if (cmp.recordedSpend > 0 && qualifiedCount === 0) {
        alerts.push(
          `La campaña "${cmp.name}" ya registra gasto (${cmp.currency} ${cmp.recordedSpend}) sin compradores calificados todavía.`,
        );
      }
    });
    return alerts;
  }, [campaigns, leads, governanceSettings, activeOrg]);

  // §42 Baseline deterministic beginner-error checks merged with AI Tutor alerts
  const baselineTutorChecks = useMemo<DirectorTutorAlert[]>(() => {
    const list: DirectorTutorAlert[] = [];
    if (opportunities.length === 0 && !offeringSummary.trim()) {
      list.push({
        id: 'base_no_offer',
        severity: 'critica',
        mistakeTitle: 'Intentar publicitar sin oferta y condiciones claras',
        problem: 'Todavía no cargaste una oportunidad con precio, inversión mínima ni requisitos.',
        consequence:
          'Los anuncios atraerán curiosos sin capacidad de compra y gastarás presupuesto respondiendo consultas improductivas.',
        recommendedSolution:
          'Cargá tu oportunidad en Oportunidades y Ofertas o describila completa en el briefing arriba.',
        targetSection: 'oportunidades',
      });
    }
    if (smartForms.length === 0) {
      list.push({
        id: 'base_no_filter_form',
        severity: 'critica',
        mistakeTitle: 'Publicitar sin formulario o preguntas de filtro',
        problem: 'No tenés ningún Formulario Inteligente configurado para validar capital o requisitos.',
        consequence:
          'Se mezclarán compradores reales con personas que solo piden información gratuita.',
        recommendedSolution:
          'Creá un Formulario Inteligente con filtro de inversión mínima y validación anti-spam.',
        targetSection: 'formularios',
      });
    }
    const trackingConnected = integrations.some(
      (i) =>
        (i.serviceId === 'meta_pixel' ||
          i.serviceId === 'meta_capi' ||
          i.serviceId === 'google_analytics_4' ||
          i.serviceId === 'google_tag_manager') &&
        i.status === 'conectado',
    );
    if (!trackingConnected) {
      list.push({
        id: 'base_no_tracking',
        severity: 'preventiva',
        mistakeTitle: 'Invertir sin medir conversiones reales',
        problem:
          'No hay Pixel, Conversions API ni Google Analytics 4 marcados como conectados.',
        consequence:
          'Las plataformas optimizarán por clics baratos en lugar de compradores calificados.',
        recommendedSolution:
          'Configurá e integrá Pixel/CAPI o GA4 en Integraciones y APIs antes de escalar presupuesto.',
        targetSection: 'integraciones',
      });
    }
    const unrespondedLeads = leads.filter(
      (l) => l.score >= 55 && (l.pipelineStage === 'nuevo' || l.pipelineStage === 'pendiente_validacion'),
    );
    if (unrespondedLeads.length > 0) {
      list.push({
        id: 'base_slow_followup',
        severity: 'preventiva',
        mistakeTitle: 'Demora en seguimiento comercial de leads calificados',
        problem: `Tenés ${unrespondedLeads.length} lead(s) calificados todavía en etapa inicial sin avanzar en el CRM.`,
        consequence:
          'Un comprador con capital pierde interés o avanza con un competidor si no recibe respuesta ágil.',
        recommendedSolution:
          'Atendé y asigná próxima acción hoy mismo desde CRM Comercial.',
        targetSection: 'crm',
      });
    }
    return list;
  }, [opportunities.length, offeringSummary, smartForms.length, integrations, leads]);

  // §43 Compute the 6 separated campaign lifecycle stages honestly for every org campaign
  const campaignLifecycleRows = useMemo(() => {
    const stageMap = new Map(campaignStages.map((s) => [s.campaignId, s]));
    return campaigns.map((cmp) => {
      const explicit = stageMap.get(cmp.id);
      let currentStage: CampaignLifecycleStage = 'estrategia_disenada';
      if (cmp.recordedImpressions > 0 || cmp.recordedClicks > 0) {
        currentStage = 'generando_resultados';
      } else if (explicit) {
        // Never allow showing 'generando_resultados' if zero impressions exist
        currentStage =
          explicit.stage === 'generando_resultados' ? 'publicada' : explicit.stage;
      } else if (cmp.status === 'lista_para_meta' && cmp.spendApproved) {
        currentStage = 'campana_configurada';
      } else if (cmp.status === 'pendiente_aprobacion') {
        currentStage = 'campana_configurada';
      }
      return {
        campaign: cmp,
        stage: currentStage,
        note: explicit?.platformReviewNote || '',
      };
    });
  }, [campaigns, campaignStages]);

  // §43 Compute the 4 Control Center states
  const controlCenterBuckets = useMemo(() => {
    const preparing: string[] = [];
    const needAnswer: string[] = [];
    const needApproval: string[] = [];
    const readyWorking: string[] = [];

    if (!diagnostic) {
      preparing.push('Ejecutá el Diagnóstico y Arquitectura del Director para preparar tu estrategia.');
    } else {
      preparing.push(
        `Diagnóstico y arquitectura técnica generados (${campaignChoices.filter((c) => c.decision === 'recomendado').length} canales recomendados).`,
      );
    }
    adCreatives
      .filter((c) => c.approvalStatus === 'pendiente_revision')
      .forEach((c) => needApproval.push(`Pieza creativa pendiente de aprobación: "${c.title}"`));

    diagnostic?.blockersToFixFirst.forEach((b) => needAnswer.push(`Bloqueador de diagnóstico: ${b}`));
    qaChecklist
      .filter((q) => q.status === 'bloqueante')
      .forEach((q) => needAnswer.push(`Control QA bloqueante (${q.checkName}): ${q.detail}`));

    campaigns
      .filter((c) => !c.spendApproved)
      .forEach((c) =>
        needApproval.push(
          `Campaña "${c.name}" (${c.currency} ${c.dailyBudget}/día) esperando tu aprobación de gasto.`,
        ),
      );
    approvalQueue
      .filter((a) => a.status === 'pendiente')
      .forEach((a) => needApproval.push(`Cola de aprobación: ${a.title}`));

    campaignLifecycleRows
      .filter((r) => r.stage === 'publicada' || r.stage === 'generando_resultados')
      .forEach((r) =>
        readyWorking.push(
          `Campaña "${r.campaign.name}" — ${r.stage === 'generando_resultados' ? `${r.campaign.recordedImpressions} impresiones reales` : 'Publicada y verificada'}.`,
        ),
      );
    smartForms
      .filter((f) => f.active)
      .forEach((f) => readyWorking.push(`Formulario inteligente activo: "${f.title}"`));
    landingPages
      .filter((l) => l.status === 'publicable')
      .forEach((l) => readyWorking.push(`Landing page publicable: "${l.title}"`));

    return { preparing, needAnswer, needApproval, readyWorking };
  }, [
    diagnostic,
    campaignChoices,
    adCreatives,
    qaChecklist,
    campaigns,
    approvalQueue,
    campaignLifecycleRows,
    smartForms,
    landingPages,
  ]);

  const filteredGlossary = useMemo(() => {
    const q = glossarySearch.trim().toLowerCase();
    if (!q) return BEGINNER_GLOSSARY;
    return BEGINNER_GLOSSARY.filter(
      (g) =>
        g.term.toLowerCase().includes(q) ||
        g.plainMeaning.toLowerCase().includes(q) ||
        g.whyItMatters.toLowerCase().includes(q),
    );
  }, [glossarySearch]);

  if (!authReady || !user || !activeOrg) {
    return (
      <OrgAccessGuard
        user={user}
        authReady={authReady}
        activeOrg={activeOrg}
        modulePhaseLabel="Secciones 41–45 · Director Inteligente de Publicidad Digital"
        moduleTitle="Director Inteligente de Publicidad"
        moduleDescription="Delegá las decisiones técnicas de Google Ads, Meta Ads, competencia, QA pre-publicación y protección de presupuesto mientras conservás el control total de tu dinero."
        onSignIn={onSignIn}
        onNavigateSection={onNavigateSection}
      />
    );
  }

  const persistPlaybook = async (overrides?: {
    depthLevel?: DirectorDepthLevel;
    diagnostic?: DirectorDiagnosticReport | null;
    campaignChoices?: DirectorCampaignFormatOption[];
    technicalConfig?: DirectorTechnicalConfig | null;
    destinationPlan?: DirectorDestinationPlan | null;
    budgetProtection?: DirectorBudgetProtection | null;
    competitorResearch?: DirectorCompetitorResearch | null;
    qaChecklist?: DirectorQaItem[];
    qaCriticalAuthorizedOverride?: boolean;
    qaOverrideReason?: string;
    tutorAlerts?: DirectorTutorAlert[];
    platformUpdates?: PlatformPolicyUpdateItem[];
    campaignStages?: CampaignStageEntry[];
    auditAction?: string;
    auditSummary?: string;
  }) => {
    if (!canEdit) return;
    const savedId = await onSaveDirectorPlaybook({
      existingId: playbookId || undefined,
      playbook: {
        title: linkedOpportunity
          ? `Director · ${linkedOpportunity.title}`
          : `Director · ${offeringSummary.slice(0, 60) || activeOrg.name}`,
        linkedOpportunityId,
        offeringSummary,
        targetLocation,
        currency: linkedOpportunity?.currency ?? activeOrg.defaultCurrency,
        depthLevel: overrides?.depthLevel ?? depthLevel,
        diagnostic: overrides?.diagnostic !== undefined ? overrides.diagnostic : diagnostic,
        campaignChoices: overrides?.campaignChoices ?? campaignChoices,
        technicalConfig:
          overrides?.technicalConfig !== undefined ? overrides.technicalConfig : technicalConfig,
        destinationPlan:
          overrides?.destinationPlan !== undefined ? overrides.destinationPlan : destinationPlan,
        budgetProtection:
          overrides?.budgetProtection !== undefined
            ? overrides.budgetProtection
            : budgetProtection,
        competitorResearch:
          overrides?.competitorResearch !== undefined
            ? overrides.competitorResearch
            : competitorResearch,
        qaChecklist: overrides?.qaChecklist ?? qaChecklist,
        qaCriticalAuthorizedOverride:
          overrides?.qaCriticalAuthorizedOverride ?? qaOverrideAuthorized,
        qaOverrideReason: overrides?.qaOverrideReason ?? qaOverrideReason,
        tutorAlerts: overrides?.tutorAlerts ?? tutorAlerts,
        platformUpdates: overrides?.platformUpdates ?? platformUpdates,
        campaignStages: overrides?.campaignStages ?? campaignStages,
      },
      auditAction: overrides?.auditAction,
      auditSummary: overrides?.auditSummary,
    });
    if (savedId && !playbookId) {
      setPlaybookId(savedId);
    }
  };

  const handleSelectOpportunity = (oppId: string) => {
    setLinkedOpportunityId(oppId);
    const opp = opportunities.find((o) => o.id === oppId);
    if (!opp) return;
    setOfferingSummary(
      `${opp.title} (${opp.opportunityType}). Precio: ${opp.currency} ${opp.salePrice}. Inversión inicial: ${opp.currency} ${opp.initialInvestment}. Capital mínimo obligatorio: ${opp.currency} ${opp.mandatoryMinimumCapital}. Condiciones: ${opp.commercialConditions || opp.documentationSummary}`.slice(
        0,
        1800,
      ),
    );
    if (opp.locationScope) {
      setTargetLocation(opp.locationScope);
    }
  };

  const handleRunArchitect = async () => {
    if (!offeringSummary.trim()) {
      setErrorMsg('Describí qué ofrecés y qué querés conseguir antes de diagnosticar.');
      return;
    }
    setBusyAction('architect');
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const oppDetails = linkedOpportunity
        ? `Tipo=${linkedOpportunity.opportunityType}, CapitalMin=${linkedOpportunity.currency} ${linkedOpportunity.mandatoryMinimumCapital}, Precio=${linkedOpportunity.salePrice}, Financiacion=${linkedOpportunity.financingAvailable ? linkedOpportunity.financingConditions : 'No'}, Requisitos=${linkedOpportunity.mandatoryRequirements.join('; ')}`
        : '';
      const connectedStr =
        connectedIntegrations.map((i) => `${i.serviceName} (${i.status})`).join(', ') ||
        'Ninguna conectada aún';

      const idToken = await user.getIdToken();
      const resp = await fetch('/api/director/architect', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          offeringSummary,
          opportunityDetails: oppDetails,
          targetLocation,
          currency: linkedOpportunity?.currency ?? activeOrg.defaultCurrency,
          sectorName: resolvedSectorName,
          hasWebsite,
          availableBudgetNote,
          salesCapacityNote,
          connectedIntegrations: connectedStr,
        }),
      });
      const data = (await resp.json()) as {
        architect?: {
          diagnostic: DirectorDiagnosticReport;
          campaignChoices: DirectorCampaignFormatOption[];
          technicalConfig: DirectorTechnicalConfig;
          destinationPlan: DirectorDestinationPlan;
          budgetProtection: DirectorBudgetProtection;
        };
        error?: string;
      };
      if (!resp.ok || !data.architect) {
        throw new Error(data.error || 'No se pudo generar la estrategia del Director.');
      }

      setDiagnostic(data.architect.diagnostic);
      setCampaignChoices(data.architect.campaignChoices);
      setTechnicalConfig(data.architect.technicalConfig);
      setDestinationPlan(data.architect.destinationPlan);
      setBudgetProtection(data.architect.budgetProtection);

      await persistPlaybook({
        diagnostic: data.architect.diagnostic,
        campaignChoices: data.architect.campaignChoices,
        technicalConfig: data.architect.technicalConfig,
        destinationPlan: data.architect.destinationPlan,
        budgetProtection: data.architect.budgetProtection,
        auditAction: 'director.architect_generated',
        auditSummary: `Diagnóstico pre-pauta (${data.architect.diagnostic.readinessStatus}) y arquitectura técnica generados.`,
      });
      setStatusMsg('Diagnóstico, selección de formatos y arquitectura técnica listos para revisar.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al ejecutar el Director.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunCompetitorResearch = async () => {
    if (!offeringSummary.trim()) {
      setErrorMsg('Describí la oferta antes de investigar competencia.');
      return;
    }
    setBusyAction('competitors');
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/director/competitors', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          offeringSummary,
          sectorName: resolvedSectorName,
          targetLocation,
        }),
      });
      const data = (await resp.json()) as {
        competitorResearch?: DirectorCompetitorResearch;
        error?: string;
      };
      if (!resp.ok || !data.competitorResearch) {
        throw new Error(data.error || 'No se pudo completar la investigación de competencia.');
      }
      setCompetitorResearch(data.competitorResearch);
      await persistPlaybook({
        competitorResearch: data.competitorResearch,
        auditAction: 'director.competitors_researched',
        auditSummary: `Investigación de competencia con ${data.competitorResearch.sources.length} fuentes verificables.`,
      });
      setActiveTab('competencia');
      setStatusMsg('Investigación de mercado y competencia completada con fuentes.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al investigar competencia.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunAuditAndTutor = async () => {
    setBusyAction('audit');
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const snapshot = [
        `Oferta explicada: ${offeringSummary || 'Sin definir'}`,
        `Oportunidades: ${opportunities.length} (${opportunities.slice(0, 4).map((o) => `${o.title} [capMin=${o.currency} ${o.mandatoryMinimumCapital}, costosAdic=${o.additionalCosts || 'no informados'}]`).join('; ') || 'Ninguna'})`,
        `Formularios inteligentes: ${smartForms.length} (activos=${smartForms.filter((f) => f.active).length})`,
        `Landing pages: ${landingPages.length} (publicables=${landingPages.filter((l) => l.status === 'publicable').length})`,
        `Piezas creativas: ${adCreatives.length} (aprobadas=${adCreatives.filter((c) => c.approvalStatus === 'aprobado').length})`,
        `Campañas: ${campaigns.length} (${campaigns.slice(0, 6).map((c) => `${c.name} [${c.channel}, ${c.currency} ${c.dailyBudget}/d, aprobada=${c.spendApproved}, estado=${c.status}, gasto=${c.recordedSpend}]`).join('; ') || 'Ninguna'})`,
        `Integraciones conectadas: ${connectedIntegrations.map((i) => i.serviceName).join(', ') || 'Ninguna'}`,
        `Gobernanza: modo=${governanceSettings?.autonomyMode || 'supervisado'}, topeDiario=${governanceSettings?.dailySpendLimit || 0}, pausaEmergencia=${Boolean(governanceSettings?.globalEmergencyPause)}`,
        `Configuración técnica propuesta: ${technicalConfig ? `Obj=${technicalConfig.objective}, Geo=${technicalConfig.geoTargeting}, Negativas=${technicalConfig.negativeKeywords.length}` : 'No generada aún'}`,
      ].join('\n');

      const idToken = await user.getIdToken();
      const resp = await fetch('/api/director/audit-and-tutor', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ orgAuditSnapshot: snapshot }),
      });
      const data = (await resp.json()) as {
        qaChecklist?: DirectorQaItem[];
        tutorAlerts?: DirectorTutorAlert[];
        error?: string;
      };
      if (!resp.ok || !data.qaChecklist) {
        throw new Error(data.error || 'Error en auditoría QA.');
      }

      setQaChecklist(data.qaChecklist);
      setTutorAlerts(data.tutorAlerts ?? []);
      await persistPlaybook({
        qaChecklist: data.qaChecklist,
        tutorAlerts: data.tutorAlerts ?? [],
        auditAction: 'director.qa_audited',
        auditSummary: `Auditoría QA 10 puntos y ${data.tutorAlerts?.length ?? 0} alertas del Tutor ejecutadas.`,
      });
      setActiveTab('qa_presupuesto');
      setStatusMsg('Auditoría de calidad pre-publicación y revisión del Tutor actualizadas.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al ejecutar QA y Tutor.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCheckPlatformUpdates = async () => {
    setBusyAction('updates');
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/director/platform-updates', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          sectorName: resolvedSectorName,
          connectedSummary:
            connectedIntegrations.map((i) => i.serviceName).join(', ') || 'Ninguna conectada',
        }),
      });
      const data = (await resp.json()) as {
        updates?: PlatformPolicyUpdateItem[];
        error?: string;
      };
      if (!resp.ok || !data.updates) {
        throw new Error(data.error || 'No se pudieron consultar actualizaciones de plataformas.');
      }

      setPlatformUpdates(data.updates);
      await persistPlaybook({
        platformUpdates: data.updates,
        auditAction: 'director.platform_updates_checked',
        auditSummary: `Actualización oficial verificada para ${data.updates.length} plataformas.`,
      });
      setActiveTab('tutor_glosario');
      setStatusMsg('Conocimiento oficial de políticas y APIs actualizado con fuentes.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Error al consultar documentación de plataformas.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeployDirectorAssets = async () => {
    if (!canEdit || !technicalConfig) return;
    const blockingQa = qaChecklist.filter((q) => q.status === 'bloqueante');
    if (blockingQa.length > 0 && !(qaOverrideAuthorized && qaOverrideReason.trim().length >= 5)) {
      setErrorMsg(
        `Hay ${blockingQa.length} error(es) crítico(s) en Control de Calidad (QA). Resolvelos o autorizá la excepción con motivo en la pestaña QA y Presupuesto.`,
      );
      setActiveTab('qa_presupuesto');
      return;
    }

    setBusyAction('deploy-assets');
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const topChannel: CampaignChannel =
        campaignChoices.find((c) => c.decision === 'recomendado')?.channel ?? 'google_search';
      const creativeFormat: AdCreativeFormat = topChannel.includes('youtube')
        ? 'reels'
        : topChannel.includes('whatsapp')
          ? 'whatsapp'
          : 'feed';

      // Generate real compliant creative via /api/ads/generate
      const idToken = await user.getIdToken();
      const creativeResp = await fetch('/api/ads/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          offeringName: linkedOpportunity?.title || offeringSummary.slice(0, 120),
          sectorName: resolvedSectorName,
          format: creativeFormat,
          commercialObjective: technicalConfig.objective || offeringSummary,
          locationScope: targetLocation,
          currency: linkedOpportunity?.currency ?? activeOrg.defaultCurrency,
          budgetSummary: `${technicalConfig.dailyBudgetSuggestion}/día`,
          profileMode,
        }),
      });
      const creativeData = (await creativeResp.json()) as {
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
      };

      const createdCreativeId = await onCreateCreative({
        title: creativeData.creative?.title || `Pieza Director · ${resolvedSectorName}`,
        format: creativeFormat,
        sectorName: resolvedSectorName,
        headline:
          creativeData.creative?.headline ||
          (linkedOpportunity?.title || offeringSummary).slice(0, 100),
        primaryCopy:
          creativeData.creative?.primaryCopy ||
          `Propuesta clara con requisitos transparentes: ${offeringSummary.slice(0, 280)}`,
        variantBCopy:
          creativeData.creative?.variantBCopy ||
          `Consultá condiciones comerciales y requisitos antes de coordinar reunión.`,
        videoScript:
          creativeData.creative?.videoScript ||
          `Explicá en 20 segundos qué ofrecés, para quién aplica y el valor o inversión mínima.`,
        landingHeadline:
          creativeData.creative?.landingHeadline || 'Evaluá si esta oportunidad aplica para vos',
        policyCheckStatus: creativeData.creative?.policyCheckStatus ?? 'conforme',
        policyNotes:
          creativeData.creative?.policyNotes ||
          'Generado bajo lineamientos vigentes sin promesas falsas.',
      });

      const createdCampaignId = await onCreateCampaign({
        name: `Director · ${linkedOpportunity?.title || resolvedSectorName}`.slice(0, 120),
        channel: topChannel,
        metaAccountId: '',
        creativeId: createdCreativeId || '',
        dailyBudget: technicalConfig.dailyBudgetSuggestion,
        currency: linkedOpportunity?.currency ?? activeOrg.defaultCurrency,
        linkedOpportunityId: linkedOpportunityId || undefined,
        targetKeywords: technicalConfig.positiveKeywords,
        negativeKeywords: technicalConfig.negativeKeywords,
        capiEnabled: true,
      });

      if (createdCampaignId) {
        const nextStages: CampaignStageEntry[] = [
          ...campaignStages.filter((s) => s.campaignId !== createdCampaignId),
          {
            campaignId: createdCampaignId,
            stage: 'campana_configurada',
            platformReviewNote: 'Borrador técnico creado; pendiente de aprobación de gasto.',
            updatedAt: new Date().toISOString(),
          },
        ];
        setCampaignStages(nextStages);
        await persistPlaybook({ campaignStages: nextStages });
      }

      await onAddQueueItems([
        {
          agentType: 'director_general',
          title: `Aprobar campaña y presupuesto (${linkedOpportunity?.currency ?? activeOrg.defaultCurrency} ${technicalConfig.dailyBudgetSuggestion}/día)`,
          rationale: `Configuración técnica preparada en ${topChannel} con filtros negativos y destino validado. Ningún gasto se ejecuta sin tu aprobación.`,
          requiresSpendPermission: true,
        },
      ]);

      setStatusMsg(
        'Pieza creativa, borrador de campaña técnica y solicitud en Cola de Aprobación creados sin activar gasto automático.',
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudieron crear los activos de campaña.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateMobileLanding = async () => {
    if (!canEdit) return;
    const summaryForLanding =
      offeringSummary.trim() ||
      (linkedOpportunity
        ? `${linkedOpportunity.title} · ${linkedOpportunity.commercialConditions || linkedOpportunity.subSector}`
        : `${goalDraft.offeringName || 'Propuesta comercial'} · ${goalDraft.commercialObjective || 'Pre-calificación de compradores'}`);

    setBusyAction('landing');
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
          title: linkedOpportunity?.title || `Landing ${resolvedSectorName}`,
          opportunitySummary: summaryForLanding,
          sectorName: resolvedSectorName,
          minimumCapitalDisplay: linkedOpportunity?.mandatoryMinimumCapital
            ? `${linkedOpportunity.currency} ${linkedOpportunity.mandatoryMinimumCapital}`
            : '',
          formQuestions: smartForms[0]?.questions.slice(0, 5) ?? [],
        }),
      });
      const data = (await resp.json()) as {
        landing?: {
          headline: string;
          subheadline: string;
          heroCtaText: string;
          valueBullets: string[];
          requirementsSummary: string;
          faqItems: LandingPageFaqItem[];
          variantBHeadline: string;
          htmlPreview: string;
        };
        error?: string;
      };
      if (!resp.ok || !data.landing) {
        throw new Error(data.error || 'No se pudo generar la landing móvil.');
      }

      await onSaveLandingPage({
        landingPage: {
          title: `Landing Director · ${linkedOpportunity?.title || resolvedSectorName}`.slice(
            0,
            130,
          ),
          linkedOpportunityId: linkedOpportunityId || '',
          linkedFormId: smartForms[0]?.id ?? '',
          headline: data.landing.headline,
          subheadline: data.landing.subheadline,
          heroCtaText: data.landing.heroCtaText,
          valueBullets: data.landing.valueBullets,
          requirementsSummary: data.landing.requirementsSummary,
          faqItems: data.landing.faqItems,
          variantBHeadline: data.landing.variantBHeadline,
          ga4MeasurementId: '',
          metaPixelId: '',
          status: 'pendiente_aprobacion',
          htmlPreview: data.landing.htmlPreview,
        },
      });
      setHasWebsite(true);
      setStatusMsg(
        'Landing page móvil generada y guardada en Estudio Publicitario (estado: pendiente de aprobación).',
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Error al preparar la landing page móvil.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleUpdateCampaignStage = async (
    cmp: AdCampaignRecord,
    nextStage: CampaignLifecycleStage,
  ) => {
    if (!canEdit) return;
    if (
      (nextStage === 'publicada' || nextStage === 'aprobada_plataforma') &&
      !cmp.spendApproved
    ) {
      setErrorMsg(
        'No podés marcar una campaña como aprobada o publicada si todavía no tiene aprobado el presupuesto.',
      );
      return;
    }
    if (nextStage === 'generando_resultados' && cmp.recordedImpressions <= 0) {
      setErrorMsg(
        'Solo se marca "Generando resultados" cuando la campaña registra impresiones o clics reales verificados.',
      );
      return;
    }
    const updated: CampaignStageEntry[] = [
      ...campaignStages.filter((s) => s.campaignId !== cmp.id),
      {
        campaignId: cmp.id,
        stage: nextStage,
        platformReviewNote: `Actualizado manualmente a "${LIFECYCLE_STAGES.find((l) => l.id === nextStage)?.label}"`,
        updatedAt: new Date().toISOString(),
      },
    ];
    setCampaignStages(updated);
    await persistPlaybook({ campaignStages: updated });
  };

  const handleChangeDepth = async (next: DirectorDepthLevel) => {
    setDepthLevel(next);
    if (playbookId) {
      await persistPlaybook({ depthLevel: next });
    }
  };

  const combinedTutorAlerts = [...baselineTutorChecks, ...tutorAlerts];

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Header + Global Depth Selector (§41.10 & §45) */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5 max-w-3xl">
          <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
            Secciones 41–45 · Director Inteligente de Publicidad Digital y Tutor Preventivo
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Director Inteligente de Publicidad
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Explicá qué ofrecés y tus condiciones en lenguaje cotidiano. GELOB diagnostica si conviene anunciar, elige formatos, diseña la configuración técnica, audita calidad y cuida tu presupuesto.
          </p>
        </div>

        {/* §41.10 Depth Level Selector */}
        <div className="space-y-1 shrink-0">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 lg:text-right">
            Nivel de lectura técnica
          </div>
          <div
            role="group"
            aria-label="Nivel de profundidad de explicación"
            className="inline-flex p-1 rounded-lg bg-slate-200/70 dark:bg-[#131e36] border border-slate-200 dark:border-[#273859]"
          >
            {(['sencilla', 'detallada', 'avanzada'] as DirectorDepthLevel[]).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => void handleChangeDepth(lvl)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  depthLevel === lvl
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-[#0e1629] dark:text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {DEPTH_LABELS[lvl].label}
              </button>
            ))}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 lg:text-right">
            {DEPTH_LABELS[depthLevel].hint}
          </div>
        </div>
      </section>

      {/* Briefing Input Card (§41 & §45) */}
      <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
              Objetivo comercial y condiciones (vos definís el negocio, GELOB la técnica)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {connectedIntegrations.length > 0
                ? `APIs conectadas detectadas: ${connectedIntegrations.map((i) => i.serviceName).join(' · ')}`
                : 'Sin APIs publicitarias conectadas aún: GELOB preparará borradores listos sin activar gastos reales.'}
            </p>
          </div>
          {opportunities.length > 0 && (
            <div className="w-full sm:w-72">
              <select
                value={linkedOpportunityId}
                onChange={(e) => handleSelectOpportunity(e.target.value)}
                aria-label="Vincular oportunidad existente"
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="">Cargar oportunidad existente (opcional)</option>
                {opportunities.map((opp) => (
                  <option key={opp.id} value={opp.id}>
                    {opp.title} ({opp.currency} {opp.mandatoryMinimumCapital || opp.salePrice})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              ¿Qué querés conseguir, qué ofrecés y cuáles son tus requisitos o precios?
            </label>
            <textarea
              rows={3}
              value={offeringSummary}
              onChange={(e) => setOfferingSummary(e.target.value)}
              placeholder="Ej.: Quiero conseguir inversores con USD 45.000 de capital propio para abrir franquicias gastronómicas en Córdoba y Rosario. No buscamos empleados ni curiosos sin capital."
              className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Zonas o países objetivo
              </label>
              <input
                type="text"
                value={targetLocation}
                onChange={(e) => setTargetLocation(e.target.value)}
                placeholder="Ej.: Córdoba, CABA, México DF"
                className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Presupuesto cómodo
                </label>
                <input
                  type="text"
                  value={availableBudgetNote}
                  onChange={(e) => setAvailableBudgetNote(e.target.value)}
                  placeholder="Ej.: USD 300/mes"
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Capacidad de atención
                </label>
                <input
                  type="text"
                  value={salesCapacityNote}
                  onChange={(e) => setSalesCapacityNote(e.target.value)}
                  placeholder="Ej.: 15 reuniones/sem"
                  className="w-full rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-[#1e2d4a]">
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={hasWebsite}
              onChange={(e) => setHasWebsite(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Ya cuento con sitio web o landing page optimizada para celulares</span>
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!canEdit || busyAction !== null}
              onClick={() => void handleRunArchitect()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Compass className="h-3.5 w-3.5" />
              <span>
                {busyAction === 'architect'
                  ? 'Analizando oferta y técnica...'
                  : '1. Diagnosticar y diseñar campaña'}
              </span>
            </button>

            <button
              type="button"
              disabled={!canEdit || busyAction !== null}
              onClick={() => void handleRunCompetitorResearch()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Search className="h-3.5 w-3.5" />
              <span>
                {busyAction === 'competitors'
                  ? 'Investigando web...'
                  : '2. Investigar competencia'}
              </span>
            </button>

            <button
              type="button"
              disabled={!canEdit || busyAction !== null}
              onClick={() => void handleRunAuditAndTutor()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>
                {busyAction === 'audit' ? 'Auditando QA...' : '3. Auditar QA y Tutor'}
              </span>
            </button>

            <button
              type="button"
              disabled={!canEdit || busyAction !== null}
              onClick={() => void handleCheckPlatformUpdates()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>
                {busyAction === 'updates' ? 'Consultando docs...' : '4. Novedades Google/Meta'}
              </span>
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

      {/* Workspace Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Módulos del Director Publicitario"
        className="flex flex-wrap gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-[#131e36] border border-slate-200 dark:border-[#273859]"
      >
        {(
          [
            { id: 'diagnostico', label: 'Diagnóstico, Formato y Técnica' },
            { id: 'competencia', label: 'Competencia, Creativos y Destino' },
            { id: 'qa_presupuesto', label: 'QA, Presupuesto y Calidad CRM' },
            { id: 'centro_control', label: 'Centro de Control (4 Estados / 6 Etapas)' },
            {
              id: 'tutor_glosario',
              label: `Tutor (${combinedTutorAlerts.length}), Normativa y Glosario`,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              activeTab === tab.id
                ? 'bg-white text-slate-900 shadow-xs dark:bg-[#0e1629] dark:text-white'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: §41.1 Diagnostic + §41.2 Campaign Format Choice + §41.3 Technical Config */}
      {activeTab === 'diagnostico' && (
        <div className="space-y-6">
          {!diagnostic ? (
            <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-8 text-sm text-slate-600 dark:text-slate-400 space-y-3">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                Listo para evaluar tu oferta antes de gastar un solo peso
              </div>
              <p>
                Completá el cuadro superior con tus objetivos o elegí una oportunidad cargada, y presioná{' '}
                <strong>“1. Diagnosticar y diseñar campaña”</strong>. GELOB evaluará los 11 criterios previos, comparará formatos de Google y Meta y redactará toda la configuración técnica.
              </p>
            </div>
          ) : (
            <>
              {/* §41.1 Pre-Ad Diagnostic */}
              <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      41.1 · Diagnóstico previo antes de invertir · Estado:{' '}
                      <span
                        className={`font-semibold ${
                          diagnostic.readinessStatus === 'listo'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : diagnostic.readinessStatus === 'no_apto_aun'
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {diagnostic.readinessStatus === 'listo'
                          ? 'Preparado para preparar pauta'
                          : diagnostic.readinessStatus === 'no_apto_aun'
                            ? 'No apto aún — corregir antes de invertir'
                            : 'Requiere ajustes previos'}
                      </span>
                    </div>
                    <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50 mt-0.5">
                      Evaluación integral de viabilidad publicitaria
                    </h3>
                  </div>
                </div>

                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-[#070d1b] border border-slate-200 dark:border-[#1e2d4a] rounded-lg p-4">
                  {depthLevel === 'sencilla' ? diagnostic.simpleSummary : diagnostic.detailedSummary}
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                  <div className="p-3.5 rounded-lg border border-slate-200 dark:border-[#1e2d4a] space-y-1">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      Oferta y competitividad
                    </div>
                    <p className="text-slate-600 dark:text-slate-400">{diagnostic.offerClarityCheck}</p>
                  </div>
                  <div className="p-3.5 rounded-lg border border-slate-200 dark:border-[#1e2d4a] space-y-1">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      Demanda y necesidad que resuelve
                    </div>
                    <p className="text-slate-600 dark:text-slate-400">
                      {diagnostic.demandAssessment} · {diagnostic.problemSolved}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-lg border border-slate-200 dark:border-[#1e2d4a] space-y-1">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      Compradores potenciales y diferenciación
                    </div>
                    <p className="text-slate-600 dark:text-slate-400">
                      {diagnostic.potentialBuyersSummary} · {diagnostic.differentiation}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-lg border border-slate-200 dark:border-[#1e2d4a] space-y-1">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      Zonas geográficas recomendadas
                    </div>
                    <p className="text-slate-600 dark:text-slate-400">{diagnostic.recommendedZones}</p>
                  </div>
                  <div className="p-3.5 rounded-lg border border-slate-200 dark:border-[#1e2d4a] space-y-1">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      Capacidad de atención comercial
                    </div>
                    <p className="text-slate-600 dark:text-slate-400">
                      {diagnostic.attentionCapacityCheck}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-lg border border-slate-200 dark:border-[#1e2d4a] space-y-1">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      Presupuesto inicial de prueba
                    </div>
                    <p className="text-slate-600 dark:text-slate-400">
                      {diagnostic.recommendedTestBudget}
                    </p>
                  </div>
                </div>

                {(diagnostic.blockersToFixFirst.length > 0 ||
                  diagnostic.recommendationsBeforeSpend.length > 0) && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-[#1e2d4a] text-xs">
                    <div className="space-y-1.5">
                      <div className="font-semibold text-red-700 dark:text-red-400">
                        Problemas a resolver antes de invertir
                      </div>
                      {diagnostic.blockersToFixFirst.length === 0 ? (
                        <p className="text-slate-500">Sin bloqueadores graves detectados en el briefing.</p>
                      ) : (
                        <ul className="space-y-1 text-slate-700 dark:text-slate-300 list-disc pl-4">
                          {diagnostic.blockersToFixFirst.map((b, idx) => (
                            <li key={idx}>{b}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        Acciones recomendadas previas
                      </div>
                      <ul className="space-y-1 text-slate-700 dark:text-slate-300 list-disc pl-4">
                        {diagnostic.recommendationsBeforeSpend.map((r, idx) => (
                          <li key={idx}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
              </section>

              {/* §41.2 Automatic Campaign Format Comparison */}
              <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-4">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    41.2 · Elección automática de formato por calidad de conversión esperada
                  </div>
                  <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                    Qué formatos conviene usar (y cuáles descartamos a propósito)
                  </h3>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-[#1e2d4a] text-slate-500 dark:text-slate-400">
                        <th className="py-2.5 pr-4 font-medium">Formato / Canal</th>
                        <th className="py-2.5 pr-4 font-medium">Decisión</th>
                        <th className="py-2.5 pr-4 font-medium">Calidad esperada</th>
                        <th className="py-2.5 font-medium">
                          {depthLevel === 'avanzada' ? 'Justificación técnica' : 'Explicación'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-[#1e2d4a]">
                      {campaignChoices.map((choice, idx) => (
                        <tr key={idx}>
                          <td className="py-3 pr-4 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            {choice.formatLabel}
                          </td>
                          <td className="py-3 pr-4 whitespace-nowrap font-medium">
                            <span
                              className={
                                choice.decision === 'recomendado'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : choice.decision === 'descartado'
                                    ? 'text-slate-400'
                                    : 'text-blue-600 dark:text-blue-400'
                              }
                            >
                              {choice.decision === 'recomendado'
                                ? 'Recomendado'
                                : choice.decision === 'descartado'
                                  ? 'Descartado'
                                  : 'Secundario'}
                            </span>
                          </td>
                          <td className="py-3 pr-4 whitespace-nowrap text-slate-600 dark:text-slate-300">
                            {choice.expectedLeadQuality}
                          </td>
                          <td className="py-3 text-slate-600 dark:text-slate-400">
                            {depthLevel === 'avanzada' ? choice.technicalReason : choice.simpleReason}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* §41.3 Automatic Technical Configuration + §41.10 Depth Adaptation */}
              {technicalConfig && (
                <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        41.3 y 41.10 · Configuración técnica automática adaptada a "{DEPTH_LABELS[depthLevel].label}"
                      </div>
                      <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                        Cómo configuramos tus campañas sin que tengas que tocar ajustes complejos
                      </h3>
                    </div>

                    <button
                      type="button"
                      disabled={!canEdit || busyAction !== null}
                      onClick={() => void handleDeployDirectorAssets()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <Megaphone className="h-3.5 w-3.5" />
                      <span>
                        {busyAction === 'deploy-assets'
                          ? 'Preparando borradores...'
                          : 'Preparar campaña + pieza + envío a aprobación'}
                      </span>
                    </button>
                  </div>

                  {depthLevel === 'sencilla' ? (
                    <div className="space-y-4">
                      <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/50 rounded-lg p-4">
                        {technicalConfig.beginnerExplanation}
                      </p>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                        <div className="p-3.5 rounded-lg border border-slate-200 dark:border-[#1e2d4a]">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            A quién y dónde se muestra
                          </div>
                          <p className="text-slate-600 dark:text-slate-400 mt-1">
                            {technicalConfig.geoTargeting} ({technicalConfig.languages}) ·{' '}
                            {technicalConfig.audiences.slice(0, 2).join(', ')}
                          </p>
                        </div>
                        <div className="p-3.5 rounded-lg border border-slate-200 dark:border-[#1e2d4a]">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            Cómo filtramos curiosos automáticamente
                          </div>
                          <p className="text-slate-600 dark:text-slate-400 mt-1">
                            Bloqueamos búsquedas incompatibles como:{' '}
                            {technicalConfig.negativeKeywords.slice(0, 6).join(', ')}.
                          </p>
                        </div>
                        <div className="p-3.5 rounded-lg border border-slate-200 dark:border-[#1e2d4a]">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            Qué funciones innecesarias dejamos apagadas
                          </div>
                          <p className="text-slate-600 dark:text-slate-400 mt-1">
                            {technicalConfig.disabledUnneededFeatures.slice(0, 3).join(' · ')}
                          </p>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                      <div className="p-3.5 rounded-lg border border-slate-200 dark:border-[#1e2d4a] space-y-1">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          Objetivo y estructura
                        </div>
                        <p className="text-slate-600 dark:text-slate-400">
                          {technicalConfig.objective} · {technicalConfig.campaignStructure}
                        </p>
                      </div>
                      <div className="p-3.5 rounded-lg border border-slate-200 dark:border-[#1e2d4a] space-y-1">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          Segmentación geográfica, idioma y dispositivos
                        </div>
                        <p className="text-slate-600 dark:text-slate-400">
                          {technicalConfig.geoTargeting} · {technicalConfig.languages} ·{' '}
                          {technicalConfig.devices} · {technicalConfig.schedule}
                        </p>
                      </div>
                      <div className="p-3.5 rounded-lg border border-slate-200 dark:border-[#1e2d4a] space-y-1">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          Pujas, presupuesto y frecuencia
                        </div>
                        <p className="text-slate-600 dark:text-slate-400 font-mono-tabular">
                          {technicalConfig.biddingStrategy} · {activeOrg.defaultCurrency}{' '}
                          {technicalConfig.dailyBudgetSuggestion}/día ·{' '}
                          {technicalConfig.frequencyCapNote}
                        </p>
                      </div>
                      <div className="p-3.5 rounded-lg border border-slate-200 dark:border-[#1e2d4a] space-y-1">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          Audiencias y ubicaciones
                        </div>
                        <p className="text-slate-600 dark:text-slate-400">
                          {technicalConfig.audiences.join(', ')} · Ubicaciones:{' '}
                          {technicalConfig.placements.join(', ')}
                        </p>
                      </div>
                      <div className="p-3.5 rounded-lg border border-slate-200 dark:border-[#1e2d4a] space-y-1">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          Palabras clave positivas y negativas
                        </div>
                        <p className="text-slate-600 dark:text-slate-400">
                          <strong>+</strong> {technicalConfig.positiveKeywords.join(', ')}
                        </p>
                        <p className="text-red-700 dark:text-red-400">
                          <strong>-</strong> {technicalConfig.negativeKeywords.join(', ')}
                        </p>
                      </div>
                      <div className="p-3.5 rounded-lg border border-slate-200 dark:border-[#1e2d4a] space-y-1">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          Conversiones, etiquetas y atribución
                        </div>
                        <p className="text-slate-600 dark:text-slate-400">
                          Eventos: {technicalConfig.conversionEvents.join(', ')} ·{' '}
                          {technicalConfig.trackingAndTags} · Modelo:{' '}
                          {technicalConfig.attributionModel}
                        </p>
                      </div>
                      {depthLevel === 'avanzada' && (
                        <div className="md:col-span-2 lg:col-span-3 p-3.5 rounded-lg bg-slate-50 dark:bg-[#070d1b] border border-slate-200 dark:border-[#1e2d4a] space-y-1">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            Notas técnicas avanzadas y exclusiones
                          </div>
                          <p className="text-slate-600 dark:text-slate-400">
                            Exclusiones: {technicalConfig.exclusions.join(' · ')} | Apagadas por no justificarse:{' '}
                            {technicalConfig.disabledUnneededFeatures.join(' · ')} |{' '}
                            {technicalConfig.advancedNotes}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </section>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 2: §41.4 Competitor Research + §41.5 Creative Studio + §41.6 Landing / Destination */}
      {activeTab === 'competencia' && (
        <div className="space-y-6">
          {/* §41.4 Competitor & Search Intent Research */}
          <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  41.4 · Investigación de mercado y competencia con búsqueda web verificable
                </div>
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                  Qué busca tu público y qué anuncian tus competidores
                </h3>
              </div>
              <button
                type="button"
                disabled={!canEdit || busyAction !== null}
                onClick={() => void handleRunCompetitorResearch()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36] whitespace-nowrap shrink-0"
              >
                <Search className="h-3.5 w-3.5" />
                <span>{competitorResearch ? 'Actualizar investigación' : 'Ejecutar investigación'}</span>
              </button>
            </div>

            {!competitorResearch ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Presioná “Investigar competencia” para analizar intención de búsqueda, mensajes de competidores, objeciones reales y oportunidades de diferenciación con fuentes web.
              </p>
            ) : (
              <div className="space-y-4 text-xs">
                <p className="text-sm text-slate-700 dark:text-slate-300">
                  {competitorResearch.searchIntentSummary}
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-lg border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/40 dark:bg-emerald-950/20 space-y-1.5">
                    <div className="font-semibold text-emerald-800 dark:text-emerald-300">
                      Información comprobada en fuentes web
                    </div>
                    <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                      {competitorResearch.confirmedFacts.map((f, idx) => (
                        <li key={idx}>{f}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="p-4 rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/20 space-y-1.5">
                    <div className="font-semibold text-amber-800 dark:text-amber-300">
                      Hipótesis y estimaciones analíticas
                    </div>
                    <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                      {competitorResearch.hypothesesAndEstimates.map((h, idx) => (
                        <li key={idx}>{h}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {competitorResearch.competitorsObserved.length > 0 && (
                  <div className="space-y-2">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      Competidores y referentes observados
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {competitorResearch.competitorsObserved.map((comp, idx) => (
                        <div
                          key={idx}
                          className="p-3.5 rounded-lg border border-slate-200 dark:border-[#1e2d4a] space-y-1"
                        >
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {comp.name}
                          </div>
                          <div className="text-slate-600 dark:text-slate-400">
                            {comp.positioning}
                          </div>
                          <div className="text-slate-500">
                            Beneficios que destaca: {comp.highlightedBenefits}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                      Objeciones comerciales frecuentes
                    </div>
                    <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-400">
                      {competitorResearch.commonObjections.map((o, idx) => (
                        <li key={idx}>{o}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                      Oportunidades de diferenciación
                    </div>
                    <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-400">
                      {competitorResearch.differentiationOpportunities.map((d, idx) => (
                        <li key={idx}>{d}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {competitorResearch.sources.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 dark:border-[#1e2d4a]">
                    <div className="font-medium text-slate-500 mb-1">Fuentes consultadas:</div>
                    <div className="flex flex-wrap gap-3">
                      {competitorResearch.sources.map((src, idx) => (
                        <a
                          key={idx}
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          <Globe className="h-3 w-3" />
                          <span>{src.title}</span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* §41.6 Landing Pages & Conversion Destination + §41.5 Creative Studio Bridge */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-4">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  41.6 · Destino y experiencia de conversión móvil
                </div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                  {destinationPlan
                    ? `Destino recomendado: ${destinationPlan.destinationLabel}`
                    : 'Evaluación de página destino, WhatsApp o landing'}
                </h3>
              </div>

              {destinationPlan ? (
                <div className="space-y-3 text-xs">
                  <p className="text-slate-600 dark:text-slate-400">
                    {destinationPlan.simpleReason}
                  </p>
                  <div className="space-y-1">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      Requisitos de conversión en celular:
                    </div>
                    <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-400">
                      {destinationPlan.mobileReadinessRequirements.map((req, idx) => (
                        <li key={idx}>{req}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  Ejecutá el paso 1 arriba para que GELOB evalúe si conviene enviar tráfico a una landing page, formulario inteligente, WhatsApp o tienda online.
                </p>
              )}

              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  disabled={!canEdit || busyAction !== null}
                  onClick={() => void handleCreateMobileLanding()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>
                    {busyAction === 'landing'
                      ? 'Creando landing móvil...'
                      : 'Crear Landing Móvil en GELOB'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateSection('formularios')}
                  className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36] whitespace-nowrap shrink-0"
                >
                  Revisar Formularios ({smartForms.length})
                </button>
              </div>
            </div>

            <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-4">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  41.5 · Estudio Creativo Automático integrado
                </div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                  Piezas publicitarias, guiones y variantes A/B conformes a políticas
                </h3>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Tenés actualmente <strong>{adCreatives.length}</strong> creatividad(es) registrada(s) (
                {adCreatives.filter((c) => c.approvalStatus === 'aprobado').length} aprobadas). GELOB prepara variantes por formato sin testimonios inventados ni promesas falsas.
              </p>

              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  disabled={!canEdit || busyAction !== null || !technicalConfig}
                  onClick={() => void handleDeployDirectorAssets()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Generar pieza creativa y borrador desde Plan Director</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateSection('estudio-publicitario')}
                  className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36] whitespace-nowrap shrink-0"
                >
                  Abrir Estudio Publicitario completo
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: §41.7 QA Control + §41.8 Budget Protection + §41.9 Commercial Quality Optimization */}
      {activeTab === 'qa_presupuesto' && (
        <div className="space-y-6">
          {/* §41.7 Pre-Publish Quality Audit */}
          <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  41.7 · Control de calidad automático de 10 puntos antes de activar pauta
                </div>
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                  Auditoría pre-publicación y bloqueo de errores críticos
                </h3>
              </div>
              <button
                type="button"
                disabled={!canEdit || busyAction !== null}
                onClick={() => void handleRunAuditAndTutor()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Ejecutar Auditoría QA ahora</span>
              </button>
            </div>

            {qaChecklist.length === 0 ? (
              <p className="text-xs text-slate-500">
                Presioná “Ejecutar Auditoría QA ahora” para verificar enlaces, formularios, costos, conversiones, topes de presupuesto, políticas y canibalización entre campañas.
              </p>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {qaChecklist.map((item) => (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-lg border border-slate-200 dark:border-[#1e2d4a] space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {item.checkName}
                        </span>
                        <span
                          className={`font-medium whitespace-nowrap ${
                            item.status === 'ok'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : item.status === 'bloqueante'
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {item.status === 'ok'
                            ? 'Verificado OK'
                            : item.status === 'bloqueante'
                              ? 'Bloqueante'
                              : 'Advertencia'}
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-400">{item.detail}</p>
                      {item.status !== 'ok' && item.fixAction && (
                        <p className="text-blue-700 dark:text-blue-400">
                          Solución: {item.fixAction}
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                {qaChecklist.some((q) => q.status === 'bloqueante') && (
                  <div className="p-4 rounded-lg border border-red-300 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 space-y-2 text-xs">
                    <div className="font-semibold text-red-800 dark:text-red-300">
                      Publicación bloqueada por errores críticos de QA
                    </div>
                    <p className="text-red-700 dark:text-red-300">
                      GELOB bloquea la creación de borradores finales mientras haya puntos bloqueantes, salvo autorización expresa registrada abajo.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <input
                        type="text"
                        value={qaOverrideReason}
                        onChange={(e) => setQaOverrideReason(e.target.value)}
                        placeholder="Motivo de autorización expresa (ej.: pixel se conecta hoy con desarrollador)"
                        className="flex-1 rounded-lg border border-red-300 dark:border-red-800 bg-white dark:bg-[#070d1b] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setQaOverrideAuthorized((prev) => !prev);
                          void persistPlaybook({
                            qaCriticalAuthorizedOverride: !qaOverrideAuthorized,
                            qaOverrideReason,
                          });
                        }}
                        className="px-3 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 text-white font-medium whitespace-nowrap shrink-0"
                      >
                        {qaOverrideAuthorized
                          ? 'Revocar excepción QA'
                          : 'Autorizar excepción expresa'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* §41.8 Budget Protection & Alerts */}
          <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-4">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                41.8 · Presupuesto inteligente, pruebas responsables y protección del dinero
              </div>
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                Inversión sugerida para prueba inicial y alertas de gasto real
              </h3>
            </div>

            {budgetProtection ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 bg-slate-50 dark:bg-[#070d1b] border border-slate-200 dark:border-[#1e2d4a] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-[#1e2d4a]">
                  <div className="p-4">
                    <div className="text-xs text-slate-500">Prueba diaria sugerida</div>
                    <div className="mt-1 font-mono-tabular text-lg font-semibold text-slate-900 dark:text-slate-100">
                      {activeOrg.defaultCurrency} {budgetProtection.suggestedInitialDailyBudget} / día
                    </div>
                  </div>
                  <div className="p-4">
                    <div className="text-xs text-slate-500">Ventana de prueba inicial</div>
                    <div className="mt-1 font-mono-tabular text-lg font-semibold text-slate-900 dark:text-slate-100">
                      {budgetProtection.suggestedTestDays} días · Total {activeOrg.defaultCurrency}{' '}
                      {budgetProtection.totalTestBudget}
                    </div>
                  </div>
                  <div className="p-4">
                    <div className="text-xs text-slate-500">CAC máximo admisible estimado</div>
                    <div className="mt-1 font-mono-tabular text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {budgetProtection.maxAllowableCacEstimate}
                    </div>
                  </div>
                </div>

                <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 rounded-lg px-4 py-2.5">
                  {budgetProtection.nonGuaranteeNotice}
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                      Qué vamos a aprender con esta prueba
                    </div>
                    <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-400">
                      {budgetProtection.whatWeWillLearn.map((w, idx) => (
                        <li key={idx}>{w}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                      Reglas automáticas de protección
                    </div>
                    <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-400">
                      {budgetProtection.protectionRules.map((p, idx) => (
                        <li key={idx}>{p}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Ejecutá el Diagnóstico (paso 1) para obtener la recomendación de presupuesto de prueba responsable.
              </p>
            )}

            {realSpendAlerts.length > 0 && (
              <div className="pt-3 border-t border-slate-100 dark:border-[#1e2d4a] space-y-2">
                <div className="text-xs font-semibold text-red-700 dark:text-red-400">
                  Alertas activas de gasto y rendimiento real
                </div>
                {realSpendAlerts.map((al, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2 text-xs text-red-700 dark:text-red-300"
                  >
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    <span>{al}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* §41.9 Optimization Based on Commercial Quality (CRM -> Ads) */}
          <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  41.9 · Optimización basada en calidad comercial real (no por clics baratos)
                </div>
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                  Qué campañas traen compradores con capital, reuniones y ventas
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigateSection('rentabilidad')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
              >
                <TrendingUp className="h-3.5 w-3.5" />
                <span>Ver análisis financiero completo</span>
              </button>
            </div>

            {commercialAttributionRows.length === 0 ? (
              <p className="text-xs text-slate-500">
                Aún no hay campañas registradas para atribuir calidad de leads desde el CRM.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-[#1e2d4a] text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 pr-4 font-medium">Campaña</th>
                      <th className="py-2.5 pr-4 font-medium text-right">Leads</th>
                      <th className="py-2.5 pr-4 font-medium text-right">Calificados (55+)</th>
                      <th className="py-2.5 pr-4 font-medium text-right">Premium</th>
                      <th className="py-2.5 pr-4 font-medium text-right">Reuniones / Ventas</th>
                      <th className="py-2.5 pr-4 font-medium text-right">Costo / Calificado</th>
                      <th className="py-2.5 font-medium text-right">Facturación CRM</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#1e2d4a] font-mono-tabular">
                    {commercialAttributionRows.map((row) => (
                      <tr key={row.campaign.id}>
                        <td className="py-2.5 pr-4 font-sans font-medium text-slate-900 dark:text-slate-100">
                          {row.campaign.name}
                        </td>
                        <td className="py-2.5 pr-4 text-right">{row.totalLeads}</td>
                        <td className="py-2.5 pr-4 text-right font-semibold text-emerald-600 dark:text-emerald-400">
                          {row.qualified}
                        </td>
                        <td className="py-2.5 pr-4 text-right">{row.premium}</td>
                        <td className="py-2.5 pr-4 text-right">
                          {row.meetings} / {row.salesCount}
                        </td>
                        <td className="py-2.5 pr-4 text-right">
                          {row.costPerQualified !== null
                            ? `${row.campaign.currency} ${row.costPerQualified.toFixed(2)}`
                            : 'Sin datos'}
                        </td>
                        <td className="py-2.5 text-right">
                          {row.campaign.currency} {row.revenue.toLocaleString('es-AR')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: §43 Control Center (4 Clear States + 6 Separated Campaign Lifecycle Stages) */}
      {activeTab === 'centro_control' && (
        <div className="space-y-6">
          <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-5 space-y-2.5">
              <div className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                1. GELOB lo está preparando ({controlCenterBuckets.preparing.length})
              </div>
              <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 list-disc pl-4">
                {controlCenterBuckets.preparing.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-5 space-y-2.5">
              <div className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                2. Necesito tu respuesta ({controlCenterBuckets.needAnswer.length})
              </div>
              {controlCenterBuckets.needAnswer.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No faltan datos indispensables por responder en este momento.
                </p>
              ) : (
                <ul className="text-xs text-slate-700 dark:text-slate-300 space-y-1.5 list-disc pl-4">
                  {controlCenterBuckets.needAnswer.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              )}
            </div>

            <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold text-red-600 dark:text-red-400">
                  3. Necesito tu aprobación ({controlCenterBuckets.needApproval.length})
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateSection('meta-ads-central')}
                  className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                >
                  Ir a Central Publicitaria
                </button>
              </div>
              {controlCenterBuckets.needApproval.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No hay acciones con gasto o publicación pendientes de autorización.
                </p>
              ) : (
                <ul className="text-xs text-slate-700 dark:text-slate-300 space-y-1.5 list-disc pl-4">
                  {controlCenterBuckets.needApproval.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              )}
            </div>

            <div className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-5 space-y-2.5">
              <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                4. Listo y funcionando ({controlCenterBuckets.readyWorking.length})
              </div>
              {controlCenterBuckets.readyWorking.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Ninguna campaña está publicada generando resultados todavía (los borradores nunca se muestran como activos).
                </p>
              ) : (
                <ul className="text-xs text-slate-700 dark:text-slate-300 space-y-1.5 list-disc pl-4">
                  {controlCenterBuckets.readyWorking.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          {/* 6 Separated Campaign Lifecycle Stages */}
          <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-4">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                43 · Separación estricta de estados reales de campaña
              </div>
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                Trazabilidad real de cada campaña (de Estrategia diseñada a Resultados)
              </h3>
            </div>

            {campaignLifecycleRows.length === 0 ? (
              <p className="text-xs text-slate-500">
                Todavía no hay campañas creadas. Podés generar la primera desde la pestaña Diagnóstico y Técnica.
              </p>
            ) : (
              <div className="space-y-4">
                {campaignLifecycleRows.map(({ campaign, stage }) => {
                  const stageIdx = LIFECYCLE_STAGES.findIndex((s) => s.id === stage);
                  return (
                    <div
                      key={campaign.id}
                      className="p-4 rounded-xl border border-slate-200 dark:border-[#1e2d4a] space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {campaign.name}
                          </div>
                          <div className="text-xs text-slate-500 font-mono-tabular">
                            {campaign.currency} {campaign.dailyBudget}/día · Presupuesto{' '}
                            {campaign.spendApproved ? 'Aprobado' : 'Pendiente de aprobación'} ·
                            Impresiones reales: {campaign.recordedImpressions}
                          </div>
                        </div>

                        {canEdit && (
                          <div className="flex items-center gap-2">
                            <label className="text-[11px] text-slate-500">Etapa verificada:</label>
                            <select
                              value={stage}
                              onChange={(e) =>
                                void handleUpdateCampaignStage(
                                  campaign,
                                  e.target.value as CampaignLifecycleStage,
                                )
                              }
                              className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1 text-xs text-slate-900 dark:text-slate-100"
                            >
                              {LIFECYCLE_STAGES.map((st) => (
                                <option key={st.id} value={st.id}>
                                  {st.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-[11px]">
                        {LIFECYCLE_STAGES.map((st, idx) => {
                          const completed = idx <= stageIdx;
                          return (
                            <div
                              key={st.id}
                              className={`px-2.5 py-2 rounded-lg border flex items-center gap-1.5 ${
                                completed
                                  ? 'border-emerald-300 bg-emerald-50/70 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200'
                                  : 'border-slate-200 dark:border-[#1e2d4a] text-slate-400'
                              }`}
                            >
                              {completed ? (
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                              ) : (
                                <Lock className="h-3 w-3 shrink-0" />
                              )}
                              <span className="truncate">{st.label}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 5: §42 Preventive Tutor + §44 Live Platform Updates + §41.10 Interactive Glossary */}
      {activeTab === 'tutor_glosario' && (
        <div className="space-y-6">
          {/* §42 Intelligent Tutor & Error Prevention */}
          <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  42 · Tutor inteligente y prevención de errores frecuentes antes de perder dinero
                </div>
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                  Alertas educativas y soluciones recomendadas ({combinedTutorAlerts.length})
                </h3>
              </div>
              <button
                type="button"
                disabled={!canEdit || busyAction !== null}
                onClick={() => void handleRunAuditAndTutor()}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36] whitespace-nowrap shrink-0"
              >
                Actualizar evaluación del Tutor
              </button>
            </div>

            {combinedTutorAlerts.length === 0 ? (
              <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300">
                <Check className="h-4 w-4" />
                <span>No se detectaron errores frecuentes activos en tu configuración actual.</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                {combinedTutorAlerts.map((alert) => (
                  <div
                    key={alert.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-[#1e2d4a] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                        {alert.mistakeTitle}
                      </span>
                      <span
                        className={`font-medium whitespace-nowrap ${
                          alert.severity === 'critica'
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {alert.severity === 'critica' ? 'Crítica' : 'Preventiva'}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-400">
                      <strong>Problema:</strong> {alert.problem}
                    </p>
                    <p className="text-slate-600 dark:text-slate-400">
                      <strong>Consecuencia:</strong> {alert.consequence}
                    </p>
                    <p className="text-emerald-700 dark:text-emerald-300">
                      <strong>Solución recomendada:</strong> {alert.recommendedSolution}
                    </p>
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => onNavigateSection(alert.targetSection)}
                        className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        Ir al módulo para resolverlo →
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* §44 Permanent Platform Knowledge Updates */}
          <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  44 · Actualización permanente con fuentes oficiales de Google Ads, Meta, TikTok y LinkedIn
                </div>
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
                  Políticas vigentes, APIs, eventos de conversión y restricciones por rubro
                </h3>
              </div>
              <button
                type="button"
                disabled={!canEdit || busyAction !== null}
                onClick={() => void handleCheckPlatformUpdates()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white whitespace-nowrap shrink-0"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>
                  {busyAction === 'updates'
                    ? 'Consultando...'
                    : 'Consultar vigencia oficial en la web'}
                </span>
              </button>
            </div>

            {platformUpdates.length === 0 ? (
              <p className="text-xs text-slate-500">
                Presioná “Consultar vigencia oficial en la web” para verificar políticas vigentes, restricciones del rubro "{resolvedSectorName}" y compatibilidad real con tus conexiones.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                {platformUpdates.map((upd, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-xl border border-slate-200 dark:border-[#1e2d4a] space-y-2"
                  >
                    <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                      {upd.platform}
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">{upd.summary}</p>
                    {upd.policyHighlights.length > 0 && (
                      <div>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          Políticas:
                        </span>
                        <ul className="list-disc pl-4 text-slate-600 dark:text-slate-400 mt-0.5">
                          {upd.policyHighlights.map((p, i) => (
                            <li key={i}>{p}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {upd.technicalAndApiNotes.length > 0 && (
                      <div>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          APIs y medición:
                        </span>
                        <ul className="list-disc pl-4 text-slate-600 dark:text-slate-400 mt-0.5">
                          {upd.technicalAndApiNotes.map((t, i) => (
                            <li key={i}>{t}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {upd.restrictedSectorsNote && (
                      <p className="text-amber-700 dark:text-amber-400">
                        Restricción de rubro: {upd.restrictedSectorsNote}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {platformUpdates[0]?.sources && platformUpdates[0].sources.length > 0 && (
              <div className="flex flex-wrap gap-3 text-xs pt-2 border-t border-slate-100 dark:border-[#1e2d4a]">
                <span className="text-slate-500">Referencias oficiales:</span>
                {platformUpdates[0].sources.map((s, idx) => (
                  <a
                    key={idx}
                    href={s.uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    {s.title}
                  </a>
                ))}
              </div>
            )}
          </section>

          {/* §41.10 Interactive Glossary for Beginners */}
          <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                    Glosario interactivo para aprender sin tecnicismos
                  </h3>
                </div>
              </div>
              <input
                type="search"
                value={glossarySearch}
                onChange={(e) => setGlossarySearch(e.target.value)}
                placeholder="Buscar término (ej. Pixel, CAC, Búsqueda...)"
                className="w-full sm:w-64 rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {filteredGlossary.map((item) => (
                <div
                  key={item.term}
                  className="p-3.5 rounded-lg border border-slate-200 dark:border-[#1e2d4a] space-y-1"
                >
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {item.term}
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{item.plainMeaning}</p>
                  <p className="text-slate-500">Para qué sirve: {item.whyItMatters}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
