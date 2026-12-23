import { INITIAL_INDUSTRY_SECTORS } from '../config/navigation';
import {
  DocumentAdaptiveScoringBlueprint,
  DocumentAnalysisRecord,
  DocumentCommercialCard,
  DocumentEconomicExtraction,
  DocumentVersionDiff,
  DocumentVersionDiffItem,
  LeadScoringWeights,
  OpportunityRecord,
  OpportunityStatus,
  SectorConfigRecord,
  SmartFormRecord,
} from '../types/gelob';
import { DEFAULT_LEAD_SCORING_WEIGHTS } from './leadScoring';

export interface HierarchicalSectorCatalogItem {
  id: string;
  name: string;
  category: string;
  subSectors: string[];
  isCustom: boolean;
}

export const HIERARCHICAL_TAXONOMY_SUBSECTORS: Record<string, string[]> = {
  gastronomia: [
    'Hamburgueserías',
    'Pizzerías',
    'Cafeterías y especialidad',
    'Heladerías',
    'Panaderías y pastelería',
    'Restaurantes',
    'Catering y eventos',
    'Dark kitchens / delivery',
    'Viandas y alimentos preparados',
  ],
  franquicias: [
    'Franquicias gastronómicas',
    'Franquicias de servicios',
    'Franquicias de comercio y retail',
    'Franquicias educativas',
    'Franquicias de estética y salud',
    'Microfranquicias / baja inversión',
  ],
  inmobiliario: [
    'Venta residencial',
    'Alquiler residencial y temporario',
    'Lotes y terrenos',
    'Desarrollos en pozo',
    'Locales comerciales',
    'Oficinas y naves logísticas',
    'Campos e inmuebles rurales',
    'Inversión inmobiliaria',
  ],
  automotor: [
    'Autos 0km',
    'Autos usados seleccionados',
    'Utilitarios y flotas comerciales',
    'Motos y movilidad urbana',
    'Maquinaria vial y agrícola',
    'Planes de ahorro y financiación automotor',
  ],
  'servicios-profesionales': [
    'Estudios jurídicos y contables',
    'Consultoría estratégica y financiera',
    'Arquitectura e ingeniería',
    'Marketing, comunicación y diseño',
    'Servicios médicos y psicológicos privados',
  ],
  'servicios-empresariales': [
    'Limpieza y mantenimiento corporativo',
    'Seguridad y vigilancia',
    'Outsourcing / BPO',
    'Soporte IT y ciberseguridad',
    'Capacitación corporativa',
  ],
  salud: [
    'Clínicas y centros médicos',
    'Odontología y ortodoncia',
    'Ópticas',
    'Laboratorios y diagnóstico',
    'Kinesiología y rehabilitación',
  ],
  'belleza-estetica': [
    'Centros de estética integral',
    'Peluquerías y barberías',
    'Medicina estética',
    'Spa y depilación definitiva',
  ],
  educacion: [
    'Institutos y academias',
    'Cursos y diplomaturas',
    'Capacitación técnica y oficios',
    'EdTech y formación online',
  ],
  tecnologia: [
    'SaaS y software por suscripción',
    'Desarrollo de software a medida',
    'Automatización e inteligencia artificial',
    'Hardware y equipamiento IT',
    'Plataformas y ecommerce',
  ],
  industria: [
    'Maquinaria industrial',
    'Insumos productivos',
    'Metalurgia y plásticos',
    'Packaging y envases',
    'Equipamiento gastronómico / comercial',
  ],
  comercio: [
    'Indumentaria y calzado',
    'Bazar y hogar',
    'Electrónica y telefonía',
    'Alimentos y dietéticas',
    'Ferretería y equipamiento',
  ],
  construccion: [
    'Obras civiles',
    'Reformas llave en mano',
    'Construcción en seco y modular',
    'Materiales y aberturas',
  ],
  distribucion: [
    'Distribución regional',
    'Logística y última milla',
    'Representaciones oficiales',
  ],
  mayoristas: [
    'Venta mayorista multirrubro',
    'Indumentaria mayorista',
    'Alimentos y bebidas por volumen',
  ],
  turismo: [
    'Hotelería y cabañas',
    'Agencias y paquetes',
    'Experiencias y alquiler temporario',
  ],
  agricultura: [
    'Agroinsumos y semillas',
    'Maquinaria agrícola',
    'Servicios rurales y ganadería',
  ],
  personalizado: ['Otro subrubro específico'],
};

export function mergeHierarchicalTaxonomy(
  sectorConfigs: SectorConfigRecord[],
): HierarchicalSectorCatalogItem[] {
  const baseMap = new Map<string, HierarchicalSectorCatalogItem>();
  for (const sec of INITIAL_INDUSTRY_SECTORS) {
    baseMap.set(sec.id, {
      id: sec.id,
      name: sec.name,
      category: sec.category,
      subSectors: [...(HIERARCHICAL_TAXONOMY_SUBSECTORS[sec.id] ?? [])],
      isCustom: false,
    });
  }

  for (const cfg of sectorConfigs) {
    const existing = baseMap.get(cfg.id);
    const customSubs = Array.isArray(cfg.subSectors) ? cfg.subSectors.filter(Boolean) : [];
    if (existing) {
      const mergedSubs = Array.from(new Set([...existing.subSectors, ...customSubs]));
      baseMap.set(cfg.id, {
        ...existing,
        subSectors: mergedSubs,
      });
    } else {
      baseMap.set(cfg.id, {
        id: cfg.id,
        name: cfg.name,
        category: cfg.category,
        subSectors: customSubs.length > 0 ? customSubs : [cfg.name],
        isCustom: true,
      });
    }
  }

  return Array.from(baseMap.values());
}

export function normalizeScoringWeights(
  raw?: Partial<LeadScoringWeights> | null,
): LeadScoringWeights {
  const base: LeadScoringWeights = {
    economicCapacity: Math.max(5, Number(raw?.economicCapacity ?? DEFAULT_LEAD_SCORING_WEIGHTS.economicCapacity)),
    realInterest: Math.max(5, Number(raw?.realInterest ?? DEFAULT_LEAD_SCORING_WEIGHTS.realInterest)),
    requirementsMatch: Math.max(5, Number(raw?.requirementsMatch ?? DEFAULT_LEAD_SCORING_WEIGHTS.requirementsMatch)),
    purchaseUrgency: Math.max(0, Number(raw?.purchaseUrgency ?? DEFAULT_LEAD_SCORING_WEIGHTS.purchaseUrgency)),
    dataCoherence: Math.max(0, Number(raw?.dataCoherence ?? DEFAULT_LEAD_SCORING_WEIGHTS.dataCoherence)),
    locationAndConsent: Math.max(0, Number(raw?.locationAndConsent ?? DEFAULT_LEAD_SCORING_WEIGHTS.locationAndConsent)),
  };

  const sum =
    base.economicCapacity +
    base.realInterest +
    base.requirementsMatch +
    base.purchaseUrgency +
    base.dataCoherence +
    base.locationAndConsent;

  if (sum === 100) return base;
  if (sum <= 0) return { ...DEFAULT_LEAD_SCORING_WEIGHTS };

  const scaled: LeadScoringWeights = {
    economicCapacity: Math.round((base.economicCapacity / sum) * 100),
    realInterest: Math.round((base.realInterest / sum) * 100),
    requirementsMatch: Math.round((base.requirementsMatch / sum) * 100),
    purchaseUrgency: Math.round((base.purchaseUrgency / sum) * 100),
    dataCoherence: Math.round((base.dataCoherence / sum) * 100),
    locationAndConsent: Math.round((base.locationAndConsent / sum) * 100),
  };

  const newSum =
    scaled.economicCapacity +
    scaled.realInterest +
    scaled.requirementsMatch +
    scaled.purchaseUrgency +
    scaled.dataCoherence +
    scaled.locationAndConsent;
  scaled.economicCapacity += 100 - newSum;
  return scaled;
}

export function computeOpportunityVersionDiff(params: {
  existingOpportunity: OpportunityRecord;
  economic: DocumentEconomicExtraction;
  card: DocumentCommercialCard;
  hasLinkedForms: boolean;
  hasLinkedCampaigns: boolean;
}): DocumentVersionDiff {
  const { existingOpportunity, economic, card, hasLinkedForms, hasLinkedCampaigns } = params;
  const changes: DocumentVersionDiffItem[] = [];

  const compareNumber = (
    field: string,
    prev: number,
    next: number,
    impactLevel: DocumentVersionDiffItem['impactLevel'],
  ) => {
    if (next > 0 && Math.abs(prev - next) >= 1) {
      changes.push({
        field,
        previousValue: `${existingOpportunity.currency} ${prev.toLocaleString('es-AR')}`,
        newValue: `${economic.currency} ${next.toLocaleString('es-AR')}`,
        impactLevel,
      });
    }
  };

  if (existingOpportunity.currency !== economic.currency) {
    changes.push({
      field: 'Moneda',
      previousValue: existingOpportunity.currency,
      newValue: economic.currency,
      impactLevel: 'alto',
    });
  }

  compareNumber('Precio de venta / adquisición', existingOpportunity.salePrice, economic.acquisitionPrice, 'alto');
  compareNumber('Inversión inicial', existingOpportunity.initialInvestment, economic.initialInvestment, 'alto');
  compareNumber(
    'Capital propio / mínimo obligatorio',
    existingOpportunity.mandatoryMinimumCapital,
    economic.ownCapitalRequired || economic.initialInvestment || economic.totalInvestmentMin,
    'alto',
  );
  compareNumber('Inversión total máxima', existingOpportunity.maximumInvestment, economic.totalInvestmentMax, 'medio');

  if (existingOpportunity.financingAvailable !== economic.financingAvailable) {
    changes.push({
      field: 'Financiación disponible',
      previousValue: existingOpportunity.financingAvailable ? 'Sí' : 'No',
      newValue: economic.financingAvailable ? 'Sí' : 'No',
      impactLevel: 'medio',
    });
  }

  if (
    card.locationScope.trim() &&
    existingOpportunity.locationScope.trim().toLowerCase() !== card.locationScope.trim().toLowerCase()
  ) {
    changes.push({
      field: 'Ubicación / alcance territorial',
      previousValue: existingOpportunity.locationScope || 'Sin definir',
      newValue: card.locationScope,
      impactLevel: 'medio',
    });
  }

  const prevReqs = existingOpportunity.mandatoryRequirements.join(' · ');
  const nextReqs = card.mandatoryRequirements.join(' · ');
  if (nextReqs && prevReqs.toLowerCase() !== nextReqs.toLowerCase()) {
    changes.push({
      field: 'Requisitos obligatorios',
      previousValue: prevReqs || 'Sin requisitos',
      newValue: nextReqs,
      impactLevel: 'alto',
    });
  }

  const affectedAssets = ['Ficha comercial de oportunidad'];
  if (hasLinkedForms) affectedAssets.push('Formularios inteligentes vinculados');
  if (hasLinkedCampaigns) affectedAssets.push('Campañas publicitarias vinculadas');
  if (changes.some((c) => c.impactLevel === 'alto')) {
    affectedAssets.push('Reglas de calificación y filtros económicos');
  }

  const summary =
    changes.length === 0
      ? 'No se detectaron diferencias económicas ni de requisitos respecto a la oportunidad vigente.'
      : `Se detectaron ${changes.length} cambio(s) respecto a "${existingOpportunity.title}". Aprobá la sincronización antes de actualizar formularios o fichas activas.`;

  return {
    matchedOpportunityId: existingOpportunity.id,
    isNewVersion: true,
    summary,
    changesDetected: changes,
    affectedAssets,
    requiresApprovalBeforeSync: changes.length > 0,
    approvedForSync: changes.length === 0,
  };
}

export function buildOpportunityDraftFromAnalysis(params: {
  analysis: DocumentAnalysisRecord;
  status: OpportunityStatus;
  existingOpportunity?: OpportunityRecord | null;
}): Omit<OpportunityRecord, 'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'> {
  const { analysis, status, existingOpportunity } = params;
  const { commercialCard, economicExtraction, taxonomyClassification, adaptiveScoringBlueprint, provenance } =
    analysis;

  const minimumCapital =
    economicExtraction.ownCapitalRequired > 0
      ? economicExtraction.ownCapitalRequired
      : economicExtraction.initialInvestment > 0
        ? economicExtraction.initialInvestment
        : economicExtraction.totalInvestmentMin;

  const maxInvestment =
    economicExtraction.totalInvestmentMax >= minimumCapital
      ? economicExtraction.totalInvestmentMax
      : Math.max(minimumCapital, economicExtraction.totalInvestmentMin);

  const setupItems = [
    economicExtraction.entryFeeCanon ? `Canon/Ingreso: ${economicExtraction.entryFeeCanon}` : '',
    economicExtraction.equipmentCost ? `Equipamiento: ${economicExtraction.equipmentCost}` : '',
    economicExtraction.buildoutCost ? `Obra/Local: ${economicExtraction.buildoutCost}` : '',
    economicExtraction.initialStockCost ? `Stock inicial: ${economicExtraction.initialStockCost}` : '',
    economicExtraction.workingCapital ? `Capital de trabajo: ${economicExtraction.workingCapital}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const opCosts = [
    economicExtraction.monthlyCosts ? `Mensuales: ${economicExtraction.monthlyCosts}` : '',
    economicExtraction.royalties ? `Regalías: ${economicExtraction.royalties}` : '',
    economicExtraction.adFundCanon ? `Publicidad: ${economicExtraction.adFundCanon}` : '',
    economicExtraction.operatingExpensesEstimated,
  ]
    .filter(Boolean)
    .join(' · ');

  const provenanceSummary = provenance
    .slice(0, 6)
    .map((p) => `${p.fieldLabel}: ${p.sourceFileName} (${p.sectionOrLocation})`)
    .join(' | ')
    .slice(0, 500);

  return {
    title: commercialCard.title || analysis.title,
    opportunityType: taxonomyClassification.opportunityType,
    sectorId: taxonomyClassification.sectorId || 'personalizado',
    subSector: taxonomyClassification.subSector || '',
    locationScope: commercialCard.locationScope || '',
    currency: economicExtraction.currency,
    salePrice: economicExtraction.acquisitionPrice || 0,
    initialInvestment: economicExtraction.initialInvestment || minimumCapital || 0,
    mandatoryMinimumCapital: minimumCapital || 0,
    maximumInvestment: maxInvestment || 0,
    additionalCosts: economicExtraction.additionalCosts || '',
    setupCosts: setupItems.slice(0, 400),
    operatingExpensesEstimated: opCosts.slice(0, 400),
    financingAvailable: economicExtraction.financingAvailable,
    financingConditions: economicExtraction.financingConditions || '',
    mandatoryRequirements: commercialCard.mandatoryRequirements.slice(0, 12),
    negotiableRequirements: commercialCard.negotiableRequirements.slice(0, 12),
    desirableRequirements: commercialCard.desirableRequirements.slice(0, 12),
    availabilityStatus:
      existingOpportunity?.availabilityStatus ||
      (economicExtraction.updatedDate
        ? `Vigencia documental: ${economicExtraction.updatedDate}`
        : 'Disponible para evaluación'),
    commercialConditions: [
      commercialCard.commercialConditions,
      economicExtraction.nonGuaranteeNotice,
    ]
      .filter(Boolean)
      .join('\n')
      .slice(0, 1000),
    documentationSummary: [
      commercialCard.description,
      commercialCard.benefits.length > 0 ? `Beneficios: ${commercialCard.benefits.join('; ')}` : '',
      commercialCard.targetAudience ? `Público ideal: ${commercialCard.targetAudience}` : '',
      economicExtraction.estimatedRevenue
        ? `Facturación estimada (no garantizada): ${economicExtraction.estimatedRevenue}`
        : '',
      economicExtraction.paybackPeriod ? `Recupero estimado: ${economicExtraction.paybackPeriod}` : '',
    ]
      .filter(Boolean)
      .join('\n')
      .slice(0, 1500),
    mediaReferences: [
      ...commercialCard.mediaNotes,
      ...analysis.analyzedFiles.map((f) => `Archivo fuente: ${f.fileName} (${f.documentType})`),
    ].slice(0, 10),
    linkedDossierId: existingOpportunity?.linkedDossierId || analysis.id,
    customScoringWeights: normalizeScoringWeights(adaptiveScoringBlueprint.weights),
    sourceDocumentAnalysisId: analysis.id,
    sourceProvenanceSummary: provenanceSummary,
    status,
  };
}

export function buildSmartFormDraftFromAnalysis(params: {
  analysis: DocumentAnalysisRecord;
  linkedOpportunityId: string;
  active: boolean;
}): Omit<SmartFormRecord, 'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'> {
  const { analysis, linkedOpportunityId, active } = params;
  const bp = analysis.smartFormBlueprint;
  return {
    title: bp.title || `Calificación · ${analysis.commercialCard.title || analysis.title}`,
    linkedOpportunityId,
    sectorId: analysis.taxonomyClassification.sectorId || 'personalizado',
    showMinimumInvestment: bp.showMinimumInvestment,
    minimumInvestmentDisplay: bp.minimumInvestmentDisplay,
    introMessage: bp.introMessage,
    questions: bp.questions.slice(0, 12),
    conditionalRules: bp.conditionalRules.slice(0, 10),
    requireEmailValidation: bp.requireEmailValidation,
    requirePhoneValidation: bp.requirePhoneValidation,
    active,
    submissionsCount: 0,
  };
}

export function formatAdaptiveScoringSummary(bp: DocumentAdaptiveScoringBlueprint): string {
  const w = normalizeScoringWeights(bp.weights);
  return `Capacidad económica ${w.economicCapacity}% · Interés ${w.realInterest}% · Requisitos ${w.requirementsMatch}% · Urgencia ${w.purchaseUrgency}% · Coherencia ${w.dataCoherence}% · Zona/Consentimiento ${w.locationAndConsent}%`;
}
