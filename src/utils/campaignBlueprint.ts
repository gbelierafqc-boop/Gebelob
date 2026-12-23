import { parseMoneyInput } from './moneyParsing';
import { CurrencyCode, OpportunityRecord, OpportunityType } from '../types/gelob';

export type BlueprintStageId =
  | 'producto'
  | 'diagnostico'
  | 'estrategia'
  | 'meta_ads'
  | 'google_ads'
  | 'publicacion';

export type BlueprintStageStatus =
  | 'no_iniciada'
  | 'en_proceso'
  | 'completada'
  | 'requiere_revision'
  | 'con_advertencias'
  | 'bloqueada_info';

export type BlueprintChannelChoice = 'meta' | 'google' | 'combinada';

export type FieldVerificationTag = 'confirmado' | 'inferido' | 'pendiente';

export interface BlueprintProductStage {
  linkedOpportunityId: string;
  offeringName: string;
  opportunityType: OpportunityType;
  sectorId: string;
  subSector: string;
  locationScope: string;
  currency: CurrencyCode;
  priceOrInvestment: string;
  minimumCapital: string;
  description: string;
  differentiator: string;
  sourceLabel: string;
  verification: {
    offeringName: FieldVerificationTag;
    priceOrInvestment: FieldVerificationTag;
    minimumCapital: FieldVerificationTag;
    locationScope: FieldVerificationTag;
  };
  // Campos exclusivos para franquicias / expansión
  franchiseFields: {
    entryCanon: string;
    initialInvestment: string;
    workingCapital: string;
    surfaceRequirement: string;
    priorExperienceRequired: string;
    royalties: string;
  };
  updatedAt?: string;
}

export interface BlueprintDiagnosticItem {
  key:
    | 'queSeVende'
    | 'aQuienDirigirse'
    | 'necesidadResuelta'
    | 'argumentosComerciales'
    | 'objecionesProbables'
    | 'canalesRecomendados'
    | 'estrategiaSugerida';
  label: string;
  value: string;
  basis: 'hecho_verificado' | 'hipotesis_ia';
  approved: boolean;
}

export interface BlueprintDiagnosticStage {
  summaryNote: string;
  items: BlueprintDiagnosticItem[];
  approvedAt?: string;
  generatedByAi: boolean;
  needsReviewDueToProductChange: boolean;
}

export interface BlueprintStrategyStage {
  primaryObjective: 'leads_calificados' | 'consultas_whatsapp' | 'ventas_directas' | 'trafico_calificado' | 'reconocimiento';
  channelChoice: BlueprintChannelChoice;
  totalMonthlyBudget: string;
  metaSharePct: number;
  googleSharePct: number;
  metaRole: string;
  googleRole: string;
  rationale: string;
  approved: boolean;
  needsReviewDueToUpstreamChange: boolean;
}

export interface MetaAdsWorkspaceConfig {
  objective: 'clientes_potenciales' | 'mensajes' | 'trafico' | 'ventas' | 'interaccion' | 'reconocimiento';
  campaignName: string;
  budgetMode: 'cbo' | 'abo';
  specialAdCategory: 'ninguna' | 'vivienda' | 'empleo' | 'credito';
  adSetName: string;
  audienceSummary: string;
  ageRange: string;
  locations: string;
  interestsOrLookalike: string;
  exclusions: string;
  dailyBudget: string;
  startDate: string;
  endDate: string;
  bidStrategy: 'menor_costo' | 'limite_costo' | 'roas_objetivo';
  attributionWindow: '7d_click_1d_view' | '7d_click' | '1d_click';
  placementMode: 'advantage_plus' | 'manual';
  selectedPlacements: string[];
  creativeFormat: 'imagen_unica' | 'carrusel' | 'video_vertical' | 'collection';
  headline: string;
  primaryText: string;
  ctaLabel: string;
  leadCaptureType: 'instant_form' | 'landing_gelob' | 'whatsapp' | 'sitio_externo';
  linkedFormId: string;
  linkedLandingId: string;
  pixelId: string;
  capiConfigured: boolean;
  domainVerified: boolean;
  trackingEvents: string[];
  adAccountId: string;
  explicitPublishConfirmed: boolean;
  linkedCampaignId?: string;
  needsReviewDueToUpstreamChange: boolean;
}

export interface GoogleAdsWorkspaceConfig {
  objective: 'clientes_potenciales' | 'ventas' | 'trafico_web' | 'notoriedad' | 'descargas_app';
  campaignType: 'search' | 'display' | 'youtube' | 'shopping' | 'pmax' | 'app';
  campaignName: string;
  googleAdsCustomerId: string;
  highIntentKeywords: string[];
  negativeKeywords: string[];
  matchTypeFocus: 'exacta_y_frase' | 'frase_y_amplia' | 'solo_exacta';
  thematicGroups: string[];
  keywordSource: 'estimacion_ia' | 'dato_verificado' | 'manual';
  locations: string;
  languages: string;
  audienceSignals: string;
  exclusions: string;
  dailyBudget: string;
  biddingStrategy: 'maximizar_conversiones' | 'cpa_objetivo' | 'maximizar_clics' | 'roas_objetivo' | 'cpv_objetivo';
  targetCpaOrRoas: string;
  headlines: string[];
  descriptions: string[];
  extensions: string[];
  finalUrl: string;
  linkedLandingId: string;
  landingAudit: {
    fastLoad: boolean;
    mobileReady: boolean;
    clearOffer: boolean;
    workingForm: boolean;
    strongCta: boolean;
    goodUx: boolean;
  };
  ga4PropertyId: string;
  googleTagId: string;
  conversionEvents: string[];
  offlineImportReady: boolean;
  explicitPublishConfirmed: boolean;
  linkedCampaignId?: string;
  needsReviewDueToUpstreamChange: boolean;
}

export interface BlueprintHistoryEntry {
  id: string;
  at: string;
  label: string;
}

export interface CampaignBlueprint {
  id: string;
  orgId: string;
  title: string;
  status: 'borrador' | 'en_revision' | 'lista_para_lanzar' | 'activa' | 'pausada';
  currentStage: BlueprintStageId;
  product: BlueprintProductStage;
  diagnostic: BlueprintDiagnosticStage;
  strategy: BlueprintStrategyStage;
  metaAds: MetaAdsWorkspaceConfig;
  googleAds: GoogleAdsWorkspaceConfig;
  history: BlueprintHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface StageEvaluation {
  id: BlueprintStageId;
  label: string;
  shortLabel: string;
  status: BlueprintStageStatus;
  completionPct: number;
  missingItems: string[];
  warnings: string[];
}

export const STAGE_STATUS_META: Record<
  BlueprintStageStatus,
  { label: string; colorClass: string; dotClass: string }
> = {
  no_iniciada: {
    label: 'No iniciada',
    colorClass: 'text-slate-500 dark:text-slate-400',
    dotClass: 'bg-slate-300 dark:bg-slate-600',
  },
  en_proceso: {
    label: 'En proceso',
    colorClass: 'text-blue-700 dark:text-blue-300',
    dotClass: 'bg-blue-500',
  },
  completada: {
    label: 'Completada',
    colorClass: 'text-emerald-700 dark:text-emerald-300',
    dotClass: 'bg-emerald-500',
  },
  requiere_revision: {
    label: 'Requiere revisión',
    colorClass: 'text-amber-700 dark:text-amber-300',
    dotClass: 'bg-amber-500',
  },
  con_advertencias: {
    label: 'Con advertencias',
    colorClass: 'text-amber-700 dark:text-amber-300',
    dotClass: 'bg-amber-500',
  },
  bloqueada_info: {
    label: 'Bloqueada por info faltante',
    colorClass: 'text-rose-700 dark:text-rose-300',
    dotClass: 'bg-rose-500',
  },
};

export const GOOGLE_CAMPAIGN_COMPATIBLE_BIDDING: Record<
  GoogleAdsWorkspaceConfig['campaignType'],
  Array<{ id: GoogleAdsWorkspaceConfig['biddingStrategy']; label: string; hint: string }>
> = {
  search: [
    { id: 'maximizar_conversiones', label: 'Maximizar conversiones', hint: 'Recomendada cuando ya registrás envíos de formulario o leads.' },
    { id: 'cpa_objetivo', label: 'CPA objetivo', hint: 'Controla cuánto querés pagar en promedio por cada prospecto.' },
    { id: 'maximizar_clics', label: 'Maximizar clics', hint: 'Útil solo al inicio si todavía no hay historial de conversiones.' },
  ],
  display: [
    { id: 'maximizar_conversiones', label: 'Maximizar conversiones', hint: 'Optimiza impresiones hacia usuarios propensos a completar el filtro.' },
    { id: 'cpa_objetivo', label: 'CPA objetivo', hint: 'Requiere al menos 15-30 conversiones previas para estabilizarse.' },
    { id: 'maximizar_clics', label: 'Maximizar clics', hint: 'Útil para llevar tráfico controlado a la landing.' },
  ],
  youtube: [
    { id: 'cpv_objetivo', label: 'CPV objetivo (costo por vista)', hint: 'Ideal para evaluar qué gancho visual retiene atención.' },
    { id: 'maximizar_conversiones', label: 'Maximizar conversiones', hint: 'Usalo en campañas de acción de video con tracking activo.' },
  ],
  shopping: [
    { id: 'roas_objetivo', label: 'ROAS objetivo', hint: 'Requiere valores de venta confiables enviados a Google Ads.' },
    { id: 'maximizar_clics', label: 'Maximizar clics', hint: 'Arranque seguro para fichas de producto sin histórico.' },
  ],
  pmax: [
    { id: 'maximizar_conversiones', label: 'Maximizar conversiones', hint: 'En PMax conviene alimentar conversiones calificadas u offline.' },
    { id: 'cpa_objetivo', label: 'CPA objetivo', hint: 'Protege el costo por consulta cuando ya hay volumen.' },
    { id: 'roas_objetivo', label: 'ROAS objetivo', hint: 'Orientado a comercio electrónico o valores cerrados reales.' },
  ],
  app: [
    { id: 'maximizar_conversiones', label: 'Instalaciones / acciones', hint: 'Requiere evento de instalación vinculado en Firebase/GA4.' },
    { id: 'cpa_objetivo', label: 'Costo por instalación objetivo', hint: 'Fija un tope medio por descarga.' },
  ],
};

export const GOOGLE_CAMPAIGN_TYPES: Array<{
  id: GoogleAdsWorkspaceConfig['campaignType'];
  label: string;
  bestFor: string;
}> = [
  { id: 'search', label: 'Búsqueda', bestFor: 'Captar demanda activa que ya busca exactamente lo que ofrecés.' },
  { id: 'pmax', label: 'Performance Max', bestFor: 'Cobertura automatizada en todos los canales de Google con buenas señales.' },
  { id: 'display', label: 'Display', bestFor: 'Remarketing visual y recordación de marca con presupuestos controlados.' },
  { id: 'youtube', label: 'Video (YouTube)', bestFor: 'Explicar propuestas complejas, franquicias o servicios de alto ticket.' },
  { id: 'shopping', label: 'Shopping', bestFor: 'Catálogos de productos físicos con precio y stock claro.' },
  { id: 'app', label: 'Aplicaciones', bestFor: 'Generar instalaciones y acciones dentro de apps móviles.' },
];

export const DEFAULT_DIAGNOSTIC_ITEMS: BlueprintDiagnosticItem[] = [
  { key: 'queSeVende', label: 'Qué se vende exactamente', value: '', basis: 'hecho_verificado', approved: false },
  { key: 'aQuienDirigirse', label: 'A quién conviene dirigirse', value: '', basis: 'hipotesis_ia', approved: false },
  { key: 'necesidadResuelta', label: 'Qué necesidad o problema resuelve', value: '', basis: 'hipotesis_ia', approved: false },
  { key: 'argumentosComerciales', label: 'Principales argumentos comerciales', value: '', basis: 'hecho_verificado', approved: false },
  { key: 'objecionesProbables', label: 'Objeciones probables del comprador', value: '', basis: 'hipotesis_ia', approved: false },
  { key: 'canalesRecomendados', label: 'Canales publicitarios recomendados', value: '', basis: 'hipotesis_ia', approved: false },
  { key: 'estrategiaSugerida', label: 'Estrategia general sugerida', value: '', basis: 'hipotesis_ia', approved: false },
];

export function createEmptyBlueprint(params: {
  orgId: string;
  opportunity?: OpportunityRecord | null;
  currency?: CurrencyCode;
}): CampaignBlueprint {
  const now = new Date().toISOString();
  const opp = params.opportunity ?? null;
  const currency = opp?.currency ?? params.currency ?? 'USD';
  const id = `bp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const isFranchise = opp?.opportunityType === 'franquicia';
  const title = opp ? `Campaña — ${opp.title}` : 'Nueva campaña GELOB';

  return {
    id,
    orgId: params.orgId,
    title,
    status: 'borrador',
    currentStage: 'producto',
    product: {
      linkedOpportunityId: opp?.id ?? '',
      offeringName: opp?.title ?? '',
      opportunityType: opp?.opportunityType ?? 'servicio',
      sectorId: opp?.sectorId ?? 'comercial',
      subSector: opp?.subSector ?? '',
      locationScope: opp?.locationScope ?? '',
      currency,
      priceOrInvestment: opp && opp.salePrice > 0 ? String(opp.salePrice) : '',
      minimumCapital: opp && opp.mandatoryMinimumCapital > 0 ? String(opp.mandatoryMinimumCapital) : '',
      description: opp?.documentationSummary ?? '',
      differentiator: opp?.commercialConditions ?? '',
      sourceLabel: opp ? `Ficha existente: ${opp.title}` : 'Carga manual',
      verification: {
        offeringName: opp?.title ? 'confirmado' : 'pendiente',
        priceOrInvestment: opp && opp.salePrice > 0 ? 'confirmado' : 'pendiente',
        minimumCapital: opp && opp.mandatoryMinimumCapital > 0 ? 'confirmado' : 'pendiente',
        locationScope: opp?.locationScope ? 'confirmado' : 'pendiente',
      },
      franchiseFields: {
        entryCanon: '',
        initialInvestment: opp && isFranchise && opp.initialInvestment > 0 ? String(opp.initialInvestment) : '',
        workingCapital: '',
        surfaceRequirement: '',
        priorExperienceRequired: '',
        royalties: '',
      },
      updatedAt: now,
    },
    diagnostic: {
      summaryNote: opp
        ? `Base creada a partir de "${opp.title}". Revisá qué datos son hechos verificados y cuáles son hipótesis de marketing.`
        : 'Completá primero el producto o servicio para generar un diagnóstico preciso con IA.',
      items: DEFAULT_DIAGNOSTIC_ITEMS.map((item) => {
        if (item.key === 'queSeVende' && opp) {
          return { ...item, value: `${opp.title}${opp.subSector ? ` (${opp.subSector})` : ''}. ${opp.documentationSummary || ''}`.trim() };
        }
        return { ...item };
      }),
      generatedByAi: false,
      needsReviewDueToProductChange: false,
    },
    strategy: {
      primaryObjective: 'leads_calificados',
      channelChoice: 'combinada',
      totalMonthlyBudget: '',
      metaSharePct: 55,
      googleSharePct: 45,
      metaRole: 'Descubrimiento visual, filtrado por inversión mínima y remarketing a quienes interactuaron.',
      googleRole: 'Captura de demanda activa con intención de compra inmediata mediante palabras clave filtradas.',
      rationale: 'Combinar Meta y Google equilibra volumen calificado con intención de búsqueda explícita.',
      approved: false,
      needsReviewDueToUpstreamChange: false,
    },
    metaAds: {
      objective: 'clientes_potenciales',
      campaignName: opp ? `META · ${opp.title}` : 'META · Nueva campaña',
      budgetMode: 'cbo',
      specialAdCategory: opp?.opportunityType === 'inmueble' ? 'vivienda' : 'ninguna',
      adSetName: 'Conjunto Principal — Filtro Económico',
      audienceSummary: '',
      ageRange: '28 - 55',
      locations: opp?.locationScope ?? '',
      interestsOrLookalike: '',
      exclusions: 'Buscadores de empleo, estudiantes sin capital, leads ya registrados',
      dailyBudget: '',
      startDate: '',
      endDate: '',
      bidStrategy: 'menor_costo',
      attributionWindow: '7d_click_1d_view',
      placementMode: 'advantage_plus',
      selectedPlacements: ['Instagram Feed', 'Instagram Reels', 'Facebook Feed', 'Stories'],
      creativeFormat: 'imagen_unica',
      headline: opp ? opp.title : '',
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
    },
    googleAds: {
      objective: 'clientes_potenciales',
      campaignType: 'search',
      campaignName: opp ? `GADS · ${opp.title}` : 'GADS · Nueva campaña',
      googleAdsCustomerId: '',
      highIntentKeywords: [],
      negativeKeywords: ['gratis', 'empleo', 'trabajo', 'curso', 'pdf gratis'],
      matchTypeFocus: 'exacta_y_frase',
      thematicGroups: ['Intención comercial directa', 'Comparativa / precio / inversión'],
      keywordSource: 'estimacion_ia',
      locations: opp?.locationScope ?? '',
      languages: 'Español',
      audienceSignals: '',
      exclusions: 'Consultas informativas sin intención de compra',
      dailyBudget: '',
      biddingStrategy: 'maximizar_conversiones',
      targetCpaOrRoas: '',
      headlines: opp ? [opp.title.slice(0, 30), 'Solicitá ficha técnica', 'Atención comercial directa'] : ['', '', ''],
      descriptions: ['', ''],
      extensions: ['Enlaces de sitio', 'Textos destacados', 'Formulario de contacto'],
      finalUrl: '',
      linkedLandingId: '',
      landingAudit: {
        fastLoad: false,
        mobileReady: false,
        clearOffer: Boolean(opp?.title),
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
    },
    history: [
      {
        id: `hist_${Date.now()}`,
        at: now,
        label: opp ? `Campaña creada desde "${opp.title}"` : 'Borrador inicial creado',
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Marca etapas posteriores como "requiere_revision" SIN borrar ningún trabajo previo
 * cuando el usuario modifica datos estructurales en el producto o la estrategia.
 */
export function applyUpstreamProductChange(
  blueprint: CampaignBlueprint,
  nextProduct: BlueprintProductStage,
  reasonLabel: string,
): CampaignBlueprint {
  const keyChanged =
    blueprint.product.offeringName !== nextProduct.offeringName ||
    blueprint.product.opportunityType !== nextProduct.opportunityType ||
    blueprint.product.minimumCapital !== nextProduct.minimumCapital ||
    blueprint.product.priceOrInvestment !== nextProduct.priceOrInvestment ||
    blueprint.product.locationScope !== nextProduct.locationScope;

  const now = new Date().toISOString();
  const nextTitle = nextProduct.offeringName.trim()
    ? `Campaña — ${nextProduct.offeringName.trim()}`
    : blueprint.title;

  if (!keyChanged) {
    return {
      ...blueprint,
      title: nextTitle,
      product: { ...nextProduct, updatedAt: now },
      updatedAt: now,
    };
  }

  const hasDiagnosticContent = blueprint.diagnostic.items.some((i) => i.value.trim().length > 0);
  const hasStrategyApproval = blueprint.strategy.approved;
  const hasMetaData = Boolean(blueprint.metaAds.dailyBudget || blueprint.metaAds.headline);
  const hasGoogleData =
    blueprint.googleAds.highIntentKeywords.length > 0 || Boolean(blueprint.googleAds.dailyBudget);

  return {
    ...blueprint,
    title: nextTitle,
    product: { ...nextProduct, updatedAt: now },
    diagnostic: hasDiagnosticContent
      ? { ...blueprint.diagnostic, needsReviewDueToProductChange: true }
      : blueprint.diagnostic,
    strategy: hasStrategyApproval
      ? { ...blueprint.strategy, approved: false, needsReviewDueToUpstreamChange: true }
      : blueprint.strategy,
    metaAds: hasMetaData
      ? {
          ...blueprint.metaAds,
          explicitPublishConfirmed: false,
          needsReviewDueToUpstreamChange: true,
        }
      : blueprint.metaAds,
    googleAds: hasGoogleData
      ? {
          ...blueprint.googleAds,
          explicitPublishConfirmed: false,
          needsReviewDueToUpstreamChange: true,
        }
      : blueprint.googleAds,
    history: [
      { id: `hist_${Date.now()}`, at: now, label: `${reasonLabel} (etapas posteriores marcadas para revisión)` },
      ...blueprint.history.slice(0, 19),
    ],
    updatedAt: now,
  };
}

/**
 * Calcula el estado real y el % de avance de cada etapa según validaciones concretas.
 * Nunca marca una etapa como completada solo por haberla visitado.
 */
export function evaluateBlueprintStages(blueprint: CampaignBlueprint): {
  stages: StageEvaluation[];
  overallPct: number;
} {
  // Etapa 1: Producto
  const prodChecks: Array<{ ok: boolean; missing: string }> = [
    { ok: blueprint.product.offeringName.trim().length >= 3, missing: 'Nombre del producto o servicio' },
    { ok: blueprint.product.locationScope.trim().length >= 2, missing: 'Ubicación o alcance geográfico' },
    { ok: blueprint.product.priceOrInvestment.trim().length > 0 || blueprint.product.minimumCapital.trim().length > 0, missing: 'Precio o inversión mínima' },
    { ok: blueprint.product.description.trim().length >= 10, missing: 'Descripción comercial' },
  ];
  if (blueprint.product.opportunityType === 'franquicia') {
    prodChecks.push({
      ok:
        blueprint.product.franchiseFields.initialInvestment.trim().length > 0 ||
        blueprint.product.franchiseFields.entryCanon.trim().length > 0,
      missing: 'Canon o inversión inicial (franquicia)',
    });
  }
  const prodMissing = prodChecks.filter((c) => !c.ok).map((c) => c.missing);
  const prodPct = Math.round(((prodChecks.length - prodMissing.length) / prodChecks.length) * 100);
  const prodStatus: BlueprintStageStatus =
    prodMissing.length === 0 ? 'completada' : prodPct === 0 ? 'no_iniciada' : 'en_proceso';

  // Etapa 2: Diagnóstico
  const filledDiag = blueprint.diagnostic.items.filter((i) => i.value.trim().length >= 6).length;
  const totalDiag = blueprint.diagnostic.items.length;
  const diagPct = Math.round((filledDiag / totalDiag) * 100);
  const diagMissing: string[] = [];
  if (prodMissing.length > 0) diagMissing.push('Completar datos base de Etapa 1');
  if (filledDiag < totalDiag) diagMissing.push(`${totalDiag - filledDiag} punto(s) de diagnóstico sin completar`);
  const diagWarnings: string[] = [];
  if (blueprint.diagnostic.needsReviewDueToProductChange) {
    diagWarnings.push('El producto cambió después de armar este diagnóstico.');
  }
  const diagStatus: BlueprintStageStatus =
    prodMissing.length > 0 && filledDiag === 0
      ? 'bloqueada_info'
      : blueprint.diagnostic.needsReviewDueToProductChange
        ? 'requiere_revision'
        : filledDiag === totalDiag
          ? 'completada'
          : filledDiag === 0
            ? 'no_iniciada'
            : 'en_proceso';

  // Etapa 3: Estrategia
  const stratChecks = [
    { ok: Boolean(blueprint.strategy.channelChoice), missing: 'Selección de canal (Meta, Google o Combinada)' },
    { ok: Boolean(blueprint.strategy.primaryObjective), missing: 'Objetivo comercial principal' },
    { ok: blueprint.strategy.totalMonthlyBudget.trim().length > 0, missing: 'Presupuesto mensual estimado' },
    { ok: blueprint.strategy.approved, missing: 'Aprobación explícita de la estrategia' },
  ];
  const stratMissing = stratChecks.filter((c) => !c.ok).map((c) => c.missing);
  const stratPct = Math.round(((stratChecks.length - stratMissing.length) / stratChecks.length) * 100);
  const stratWarnings: string[] = [];
  if (blueprint.strategy.needsReviewDueToUpstreamChange) {
    stratWarnings.push('Los datos del producto cambiaron; reconfirmá la estrategia.');
  }
  const stratStatus: BlueprintStageStatus =
    prodMissing.length > 0
      ? 'bloqueada_info'
      : blueprint.strategy.needsReviewDueToUpstreamChange
        ? 'requiere_revision'
        : stratMissing.length === 0
          ? 'completada'
          : stratPct <= 25
            ? 'no_iniciada'
            : 'en_proceso';

  // Etapa 4A: Meta Ads
  const useMeta = blueprint.strategy.channelChoice === 'meta' || blueprint.strategy.channelChoice === 'combinada';
  const metaChecks = [
    { ok: blueprint.metaAds.campaignName.trim().length >= 3, missing: 'Nombre de campaña Meta' },
    { ok: blueprint.metaAds.locations.trim().length >= 2, missing: 'Ubicación de audiencia' },
    { ok: parseMoneyInput(blueprint.metaAds.dailyBudget) > 0, missing: 'Presupuesto diario Meta' },
    { ok: blueprint.metaAds.headline.trim().length >= 3, missing: 'Título del anuncio' },
    { ok: Boolean(blueprint.metaAds.leadCaptureType), missing: 'Método de captación' },
  ];
  const metaMissing = useMeta ? metaChecks.filter((c) => !c.ok).map((c) => c.missing) : [];
  const metaPct = useMeta
    ? Math.round(((metaChecks.length - metaMissing.length) / metaChecks.length) * 100)
    : 100;
  const metaWarnings: string[] = [];
  if (useMeta && blueprint.metaAds.needsReviewDueToUpstreamChange) {
    metaWarnings.push('Se detectaron cambios previos en el producto o estrategia.');
  }
  if (useMeta && !blueprint.metaAds.pixelId && !blueprint.metaAds.capiConfigured) {
    metaWarnings.push('Meta Pixel/CAPI aún no verificado (medición externa pendiente).');
  }
  const metaStatus: BlueprintStageStatus = !useMeta
    ? 'no_iniciada'
    : blueprint.metaAds.needsReviewDueToUpstreamChange
      ? 'requiere_revision'
      : metaMissing.length === 0
        ? metaWarnings.length > 0
          ? 'con_advertencias'
          : 'completada'
        : metaPct === 0
          ? 'no_iniciada'
          : 'en_proceso';

  // Etapa 4B: Google Ads
  const useGoogle = blueprint.strategy.channelChoice === 'google' || blueprint.strategy.channelChoice === 'combinada';
  const googleChecks = [
    { ok: blueprint.googleAds.campaignName.trim().length >= 3, missing: 'Nombre de campaña Google' },
    { ok: blueprint.googleAds.locations.trim().length >= 2, missing: 'Ubicación geográfica' },
    { ok: parseMoneyInput(blueprint.googleAds.dailyBudget) > 0, missing: 'Presupuesto diario Google' },
    {
      ok:
        blueprint.googleAds.campaignType === 'pmax' ||
        blueprint.googleAds.campaignType === 'display' ||
        blueprint.googleAds.campaignType === 'youtube' ||
        blueprint.googleAds.highIntentKeywords.length >= 3,
      missing: 'Al menos 3 palabras clave de intención',
    },
    { ok: blueprint.googleAds.headlines.filter((h) => h.trim().length >= 3).length >= 2, missing: 'Al menos 2 títulos de anuncio' },
  ];
  const googleMissing = useGoogle ? googleChecks.filter((c) => !c.ok).map((c) => c.missing) : [];
  const googlePct = useGoogle
    ? Math.round(((googleChecks.length - googleMissing.length) / googleChecks.length) * 100)
    : 100;
  const googleWarnings: string[] = [];
  if (useGoogle && blueprint.googleAds.needsReviewDueToUpstreamChange) {
    googleWarnings.push('Se detectaron cambios previos en el producto o estrategia.');
  }
  if (useGoogle && !blueprint.googleAds.ga4PropertyId && !blueprint.googleAds.googleTagId) {
    googleWarnings.push('Google Tag / GA4 aún sin vincular.');
  }
  const googleStatus: BlueprintStageStatus = !useGoogle
    ? 'no_iniciada'
    : blueprint.googleAds.needsReviewDueToUpstreamChange
      ? 'requiere_revision'
      : googleMissing.length === 0
        ? googleWarnings.length > 0
          ? 'con_advertencias'
          : 'completada'
        : googlePct === 0
          ? 'no_iniciada'
          : 'en_proceso';

  // Etapa 5: Publicación y seguimiento
  const readyMeta = !useMeta || (metaMissing.length === 0 && blueprint.metaAds.explicitPublishConfirmed);
  const readyGoogle = !useGoogle || (googleMissing.length === 0 && blueprint.googleAds.explicitPublishConfirmed);
  const pubPct = Math.round(((readyMeta ? 50 : 0) + (readyGoogle ? 50 : 0)));
  const pubMissing: string[] = [];
  if (useMeta && !readyMeta) pubMissing.push('Revisión y confirmación de Meta Ads');
  if (useGoogle && !readyGoogle) pubMissing.push('Revisión y confirmación de Google Ads');
  const pubStatus: BlueprintStageStatus =
    pubMissing.length === 0
      ? 'completada'
      : metaMissing.length > 0 && googleMissing.length > 0
        ? 'bloqueada_info'
        : 'en_proceso';

  const stages: StageEvaluation[] = [
    { id: 'producto', label: 'Etapa 1 · Producto o servicio', shortLabel: 'Producto', status: prodStatus, completionPct: prodPct, missingItems: prodMissing, warnings: [] },
    { id: 'diagnostico', label: 'Etapa 2 · Diagnóstico de mercado', shortLabel: 'Diagnóstico', status: diagStatus, completionPct: diagPct, missingItems: diagMissing, warnings: diagWarnings },
    { id: 'estrategia', label: 'Etapa 3 · Estrategia publicitaria', shortLabel: 'Estrategia', status: stratStatus, completionPct: stratPct, missingItems: stratMissing, warnings: stratWarnings },
    { id: 'meta_ads', label: 'Etapa 4A · Meta Ads', shortLabel: 'Meta Ads', status: metaStatus, completionPct: useMeta ? metaPct : 0, missingItems: metaMissing, warnings: useMeta ? metaWarnings : ['Canal no seleccionado en la estrategia actual.'] },
    { id: 'google_ads', label: 'Etapa 4B · Google Ads', shortLabel: 'Google Ads', status: googleStatus, completionPct: useGoogle ? googlePct : 0, missingItems: googleMissing, warnings: useGoogle ? googleWarnings : ['Canal no seleccionado en la estrategia actual.'] },
    { id: 'publicacion', label: 'Etapa 5 · Revisión y publicación', shortLabel: 'Revisión', status: pubStatus, completionPct: pubPct, missingItems: pubMissing, warnings: [] },
  ];

  const activeStages = stages.filter((s) => {
    if (s.id === 'meta_ads') return useMeta;
    if (s.id === 'google_ads') return useGoogle;
    return true;
  });
  const overallPct = Math.round(
    activeStages.reduce((acc, s) => acc + s.completionPct, 0) / Math.max(activeStages.length, 1),
  );

  return { stages, overallPct };
}

export function getBlueprintsStorageKey(orgId: string | null | undefined): string {
  return `gelob_campaign_blueprints_v1_${orgId || 'local'}`;
}

export function loadBlueprintsFromStorage(orgId: string | null | undefined): CampaignBlueprint[] {
  try {
    const raw = window.localStorage.getItem(getBlueprintsStorageKey(orgId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CampaignBlueprint[]) : [];
  } catch {
    return [];
  }
}

export function saveBlueprintsToStorage(
  orgId: string | null | undefined,
  blueprints: CampaignBlueprint[],
): boolean {
  try {
    window.localStorage.setItem(getBlueprintsStorageKey(orgId), JSON.stringify(blueprints));
    return true;
  } catch {
    return false;
  }
}
