import { describe, expect, it } from 'vitest';
import {
  AdCampaignRecord,
  CommercialGoalDraft,
  DirectorPlaybookRecord,
  ExperienceSessionRecord,
  OpportunityRecord,
  OrganizationLeadRecord,
  SmartFormRecord,
} from '../../types/gelob';
import {
  detectLostSalesAndOpportunities,
  evaluateCampaignTrafficLights,
} from '../commercialHealth';
import {
  findDuplicateLead,
  sanitizeCsvCell,
  scoreLeadCompatibility,
  validateContactData,
} from '../leadScoring';
import {
  computeOpportunityVersionDiff,
  mergeHierarchicalTaxonomy,
  normalizeScoringWeights,
} from '../documentIntelligence';
import {
  detectOutdatedConfigsForOpportunities,
  evaluateAbExperimentQuality,
} from '../operationalMemorySync';
import {
  buildTrackedDestinationUrl,
  detectOriginChannelFromUtm,
  extractAttributionFromSearch,
  generateGoogleOfflineConversionsCsv,
  isHighPrioritySpeedToLead,
} from '../attributionAndConversions';
import {
  applyUpstreamProductChange,
  createEmptyBlueprint,
  evaluateBlueprintStages,
  GOOGLE_CAMPAIGN_COMPATIBLE_BIDDING,
} from '../campaignBlueprint';
import {
  adaptProjectToFormat,
  applyStudioOperations,
  auditStudioProject,
  createStudioProject,
  exportProjectToSvg,
} from '../creativeStudioEngine';
import {
  generateProceduralGraphicSvg,
  sanitizeSvgForClient,
  svgToDataUrl,
} from '../freeMediaTools';

const BASE_DRAFT: CommercialGoalDraft = {
  id: 'primary',
  profileMode: 'empresa',
  offeringName: 'Franquicia Café de Especialidad',
  sectorId: 'franquicias',
  customSectorName: '',
  locationScope: 'Buenos Aires',
  currency: 'USD',
  estimatedTicket: '60000',
  budgetMin: '50000',
  budgetMax: '90000',
  useBudgetRange: true,
  commercialObjective: 'Conseguir franquiciados con capital líquido disponible',
  updatedAt: '2026-12-01T00:00:00Z',
};

const BASE_OPPORTUNITY: OpportunityRecord = {
  id: 'opp_1',
  orgId: 'org_1',
  createdByUid: 'user_1',
  title: 'Franquicia Café Centro',
  opportunityType: 'franquicia',
  sectorId: 'franquicias',
  subSector: 'Cafetería',
  locationScope: 'Buenos Aires',
  currency: 'USD',
  salePrice: 60000,
  initialInvestment: 50000,
  mandatoryMinimumCapital: 50000,
  maximumInvestment: 90000,
  additionalCosts: 'Obra civil menor',
  setupCosts: 'USD 12000',
  operatingExpensesEstimated: 'USD 3000/mes',
  financingAvailable: false,
  financingConditions: '',
  mandatoryRequirements: ['Capital líquido mínimo USD 50.000', 'Dedicación o gerente asignado'],
  negotiableRequirements: [],
  desirableRequirements: ['Experiencia en gastronomía'],
  availabilityStatus: 'Disponible',
  commercialConditions: 'Contrato 4 años',
  documentationSummary: 'Dossier PDF verificado',
  mediaReferences: [],
  linkedDossierId: 'dos_1',
  status: 'activa',
};

describe('GELOB Motor de Calificación Económica y Anti-Spam', () => {
  it('detecta contactos de prueba, correos temporales y teléfonos repetitivos como inválidos', () => {
    const spamRes = validateContactData({
      fullName: 'test',
      email: 'user@mailinator.com',
      phone: '11111111',
      declaredBudget: 50000,
      capitalState: 'liquido_disponible_hoy',
    });
    expect(spamRes.isValid).toBe(false);
    expect(spamRes.issues.length).toBeGreaterThanOrEqual(3);
  });

  it('clasifica como PREMIUM (>= 85) a un comprador con capital líquido suficiente, urgencia inmediata y requisitos cumplidos', () => {
    const res = scoreLeadCompatibility({
      fullName: 'Mariano Gómez',
      email: 'mariano@empresa.com.ar',
      phone: '+54 9 11 4555 8899',
      declaredBudget: 65000,
      capitalState: 'liquido_disponible_hoy',
      urgency: 'inmediata',
      location: 'Buenos Aires, CABA',
      originChannel: 'formulario',
      verificationStatus: 'corroborado',
      consentRecorded: true,
      goalDraft: BASE_DRAFT,
      opportunity: BASE_OPPORTUNITY,
      realInterestScoreRatio: 1,
      requirementsMetRatio: 1,
    });

    expect(res.score).toBeGreaterThanOrEqual(85);
    expect(res.leadCategory).toBe('premium');
    expect(res.meetsMandatoryRequirements).toBe(true);
  });

  it('no considera financiación hipotética como capital líquido disponible y degrada si no cumple capital mínimo', () => {
    const res = scoreLeadCompatibility({
      fullName: 'Lucía Fernández',
      email: 'lucia@gmail.com',
      phone: '+54 9 11 6123 9988',
      declaredBudget: 15000,
      capitalState: 'financiacion_solicitada',
      urgency: '30_dias',
      location: 'Buenos Aires',
      originChannel: 'whatsapp',
      verificationStatus: 'declarado',
      consentRecorded: true,
      goalDraft: BASE_DRAFT,
      opportunity: BASE_OPPORTUNITY,
      realInterestScoreRatio: 0.8,
      requirementsMetRatio: 0.3,
    });

    expect(res.meetsMandatoryRequirements).toBe(false);
    expect(res.leadCategory).toBe('no_calificado');
    expect(res.score).toBeLessThan(55);
  });

  it('detecta leads duplicados por email o teléfono normalizado', () => {
    const existingLeads: OrganizationLeadRecord[] = [
      {
        id: 'lead_1',
        orgId: 'org_1',
        createdByUid: 'user_1',
        fullName: 'Carlos Pérez',
        email: 'carlos@negocio.com',
        phone: '+54 9 11 5555-1234',
        sectorId: 'franquicias',
        location: 'Buenos Aires',
        declaredBudget: 60000,
        currency: 'USD',
        urgency: '30_dias',
        originChannel: 'whatsapp',
        campaignId: '',
        consentRecorded: true,
        verificationStatus: 'declarado',
        pipelineStage: 'nuevo',
        closedRevenue: 0,
        score: 80,
        priorityLabel: 'prioridad_alta',
        scoreBreakdown: [],
        notes: '',
      },
    ];

    const dupByPhone = findDuplicateLead(existingLeads, 'otro@mail.com', '5491155551234');
    expect(dupByPhone?.id).toBe('lead_1');
  });
});

describe('GELOB Memoria Operativa, Laboratorio A/B y Semáforo Comercial', () => {
  it('detecta formularios y sesiones desactualizadas cuando cambia el capital mínimo de una oportunidad', () => {
    const outdatedForm: SmartFormRecord = {
      id: 'form_1',
      orgId: 'org_1',
      createdByUid: 'user_1',
      title: 'Filtro Franquicia Café',
      linkedOpportunityId: 'opp_1',
      sectorId: 'franquicias',
      showMinimumInvestment: true,
      minimumInvestmentDisplay: 'USD 30.000',
      introMessage: 'Hola',
      questions: ['Capital disponible'],
      conditionalRules: [],
      requireEmailValidation: true,
      requirePhoneValidation: true,
      active: true,
      submissionsCount: 2,
    };

    const session: ExperienceSessionRecord = {
      id: 'exp_1',
      orgId: 'org_1',
      createdByUid: 'user_1',
      experienceProfile: 'empresa',
      currentStep: 5,
      goalInput: 'Vender franquicia café',
      detectedType: 'franquicia',
      detectedSectorId: 'franquicias',
      detectedSectorName: 'Franquicias',
      currency: 'USD',
      interviewQuestions: [],
      dynamicFilters: [],
      inconsistencies: [],
      memoryEntries: [
        {
          fieldKey: 'capital_minimo',
          label: 'Capital mínimo',
          value: 'USD 30000',
          status: 'confirmada',
          updatedAt: '2026-12-01T00:00:00Z',
          impactOnConfigs: ['Formulario'],
          requiresRecalculation: false,
        },
      ],
      simulation: null,
      proactiveRecommendations: [],
      linkedOpportunityId: 'opp_1',
      linkedFormId: 'form_1',
      linkedCampaignId: '',
      status: 'confirmado',
    };

    const alerts = detectOutdatedConfigsForOpportunities({
      opportunities: [BASE_OPPORTUNITY],
      smartForms: [outdatedForm],
      campaigns: [],
      experienceSessions: [session],
      directorPlaybooks: [] as DirectorPlaybookRecord[],
    });

    expect(alerts.some((a) => a.targetType === 'formulario')).toBe(true);
    expect(alerts.some((a) => a.targetType === 'sesion')).toBe(true);
  });

  it('en experimentos A/B prioriza calidad comercial (calificados/ventas) sobre clics y exige presupuesto mínimo', () => {
    const insufficient = evaluateAbExperimentQuality({
      variantA: {
        label: 'Clics baratos',
        creativeOrCopySummary: 'Emprende ya',
        spend: 12,
        impressions: 500,
        clicks: 45,
        totalLeads: 1,
        qualifiedLeads: 0,
        premiumLeads: 0,
        closedSales: 0,
        revenue: 0,
      },
      variantB: {
        label: 'Filtro capital explícito',
        creativeOrCopySummary: 'Desde USD 50.000',
        spend: 15,
        impressions: 420,
        clicks: 12,
        totalLeads: 1,
        qualifiedLeads: 1,
        premiumLeads: 0,
        closedSales: 0,
        revenue: 0,
      },
      minBudgetRequired: 100,
      primaryGoal: 'leads_calificados',
      currency: 'USD',
    });
    expect(insufficient.winningVariant).toBe('insuficiente');

    const sufficient = evaluateAbExperimentQuality({
      variantA: {
        label: 'Anuncio genérico con muchos clics',
        creativeOrCopySummary: 'Consultá hoy',
        spend: 80,
        impressions: 4000,
        clicks: 180,
        totalLeads: 14,
        qualifiedLeads: 1,
        premiumLeads: 0,
        closedSales: 0,
        revenue: 0,
      },
      variantB: {
        label: 'Anuncio con inversión mínima visible',
        creativeOrCopySummary: 'Inversión desde USD 50.000',
        spend: 80,
        impressions: 2400,
        clicks: 48,
        totalLeads: 6,
        qualifiedLeads: 4,
        premiumLeads: 2,
        closedSales: 1,
        revenue: 60000,
      },
      minBudgetRequired: 100,
      primaryGoal: 'leads_calificados',
      currency: 'USD',
    });
    expect(sufficient.winningVariant).toBe('B');
  });

  it('evalúa correctamente Semáforo (Rojo por gasto sin calificados, Verde con ventas) y Ventas Perdidas', () => {
    const campaigns: AdCampaignRecord[] = [
      {
        id: 'cmp_bad',
        orgId: 'org_1',
        createdByUid: 'user_1',
        name: 'Campaña sin filtro',
        channel: 'meta_instagram',
        metaAccountId: 'act_1',
        creativeId: 'cre_1',
        dailyBudget: 25,
        currency: 'USD',
        spendApproved: true,
        status: 'lista_para_meta',
        recordedSpend: 110,
        recordedClicks: 140,
        recordedImpressions: 5200,
      },
      {
        id: 'cmp_good',
        orgId: 'org_1',
        createdByUid: 'user_1',
        name: 'Google Search Intención',
        channel: 'google_search',
        metaAccountId: 'gads_1',
        creativeId: 'cre_1',
        dailyBudget: 30,
        currency: 'USD',
        spendApproved: true,
        status: 'lista_para_meta',
        recordedSpend: 90,
        recordedClicks: 45,
        recordedImpressions: 1800,
      },
    ];

    const leads: OrganizationLeadRecord[] = [
      {
        id: 'l_good',
        orgId: 'org_1',
        createdByUid: 'u1',
        fullName: 'Sofía Castro',
        email: 'sofia@estudio.com',
        phone: '+5491133334444',
        sectorId: 'franquicias',
        location: 'Buenos Aires',
        declaredBudget: 70000,
        currency: 'USD',
        urgency: 'inmediata',
        originChannel: 'formulario',
        campaignId: 'cmp_good',
        consentRecorded: true,
        verificationStatus: 'verificado',
        pipelineStage: 'venta_concretada',
        closedRevenue: 60000,
        score: 92,
        priorityLabel: 'prioridad_alta',
        leadCategory: 'premium',
        scoreBreakdown: [],
        notes: '',
        nextActionDate: '2026-12-01',
      },
    ];

    const lights = evaluateCampaignTrafficLights({
      campaigns,
      leads,
      governanceSettings: null,
    });
    expect(lights.find((l) => l.campaignId === 'cmp_bad')?.color).toBe('rojo');
    expect(lights.find((l) => l.campaignId === 'cmp_good')?.color).toBe('verde');

    const lost = detectLostSalesAndOpportunities({
      leads: [
        {
          ...leads[0],
          pipelineStage: 'en_seguimiento',
          nextActionDate: '2026-12-01',
        },
      ],
      captures: [
        {
          id: 'cap_1',
          orgId: 'org_1',
          createdByUid: 'u1',
          channel: 'whatsapp',
          senderName: 'Juan',
          contactInfo: '+5491122223333',
          messageSummary: 'Info franquicia',
          assignedBranch: 'Central',
          linkedLeadId: '',
          leadScore: 0,
          status: 'nuevo',
        },
      ],
      campaigns,
      opportunities: [BASE_OPPORTUNITY],
      nowDate: new Date('2026-12-12T10:00:00Z'),
    });

    expect(lost.some((a) => a.category === 'captacion_sin_respuesta')).toBe(true);
    expect(lost.some((a) => a.category === 'seguimiento_vencido')).toBe(true);
  });

  it('clasifica como pendiente_validacion cuando faltan datos de contacto y sanitiza fórmulas en CSV', () => {
    const res = scoreLeadCompatibility({
      fullName: 'María López',
      email: '',
      phone: '',
      declaredBudget: 60000,
      capitalState: 'liquido_disponible_hoy',
      urgency: '30_dias',
      location: 'Buenos Aires',
      originChannel: 'manual',
      verificationStatus: 'declarado',
      consentRecorded: true,
      goalDraft: BASE_DRAFT,
      opportunity: BASE_OPPORTUNITY,
    });

    expect(res.leadCategory).toBe('pendiente_validacion');
    expect(res.missingData.length).toBeGreaterThanOrEqual(1);
    expect(sanitizeCsvCell('=CMD("calc")')).toBe('"\'=CMD(""calc"")"');
    expect(sanitizeCsvCell('+5491155551234')).toBe('"\'+5491155551234"');
  });
});

describe('GELOB Motor de Lectura Documental (§32)', () => {
  it('mantiene taxonomía jerárquica base y permite ampliarla con subrubros o rubros personalizados', () => {
    const merged = mergeHierarchicalTaxonomy([
      {
        id: 'gastronomia',
        orgId: 'org_1',
        createdByUid: 'u1',
        name: 'Gastronomía',
        category: 'Locales y delivery',
        qualificationAxes: ['Ticket'],
        progressiveQuestions: [],
        useBudgetRange: false,
        minBudget: '',
        maxBudget: '',
        disqualifiers: [],
        subSectors: ['Sushi & Poke'],
      },
      {
        id: 'energia-solar',
        orgId: 'org_1',
        createdByUid: 'u1',
        name: 'Energía Solar',
        category: 'Renovables',
        qualificationAxes: ['Consumo kW'],
        progressiveQuestions: [],
        useBudgetRange: true,
        minBudget: '5000',
        maxBudget: '40000',
        disqualifiers: [],
        subSectors: ['Paneles residenciales', 'Parques industriales'],
      },
    ]);

    const gastro = merged.find((item) => item.id === 'gastronomia');
    expect(gastro?.subSectors).toContain('Hamburgueserías');
    expect(gastro?.subSectors).toContain('Sushi & Poke');

    const solar = merged.find((item) => item.id === 'energia-solar');
    expect(solar?.isCustom).toBe(true);
    expect(solar?.subSectors).toEqual(['Paneles residenciales', 'Parques industriales']);
  });

  it('normaliza pesos adaptativos a 100% y scoreLeadCompatibility aplica customScoringWeights de la oportunidad', () => {
    const normalized = normalizeScoringWeights({
      economicCapacity: 60,
      realInterest: 15,
      requirementsMatch: 15,
      purchaseUrgency: 10,
      dataCoherence: 10,
      locationAndConsent: 10,
    });
    const sum =
      normalized.economicCapacity +
      normalized.realInterest +
      normalized.requirementsMatch +
      normalized.purchaseUrgency +
      normalized.dataCoherence +
      normalized.locationAndConsent;
    expect(sum).toBe(100);

    const oppHighEco: OpportunityRecord = {
      ...BASE_OPPORTUNITY,
      customScoringWeights: {
        economicCapacity: 60,
        realInterest: 10,
        requirementsMatch: 15,
        purchaseUrgency: 5,
        dataCoherence: 5,
        locationAndConsent: 5,
      },
    };

    const res = scoreLeadCompatibility({
      fullName: 'Valeria Ruiz',
      email: 'valeria@inversiones.com',
      phone: '+5491155557777',
      declaredBudget: 75000,
      capitalState: 'liquido_disponible_hoy',
      urgency: 'explorando',
      location: 'Buenos Aires',
      originChannel: 'formulario',
      verificationStatus: 'corroborado',
      consentRecorded: true,
      goalDraft: BASE_DRAFT,
      opportunity: oppHighEco,
      realInterestScoreRatio: 0.4,
      requirementsMetRatio: 1,
    });

    expect(res.scoreBreakdown[0]).toContain('+60');
    expect(res.score).toBeGreaterThanOrEqual(75);
  });

  it('detecta cambios económicos y de requisitos entre versiones exigiendo aprobación antes de sincronizar', () => {
    const diff = computeOpportunityVersionDiff({
      existingOpportunity: BASE_OPPORTUNITY,
      economic: {
        currency: 'USD',
        updatedDate: '2026-12-12',
        hasSufficientCompatibleData: true,
        doubleCountWarning: '',
        acquisitionPrice: 68000,
        initialInvestment: 58000,
        totalInvestmentMin: 58000,
        totalInvestmentMax: 95000,
        entryFeeCanon: 'USD 15.000',
        equipmentCost: 'Incluido',
        buildoutCost: 'USD 12.000',
        initialStockCost: 'USD 5.000',
        workingCapital: 'USD 6.000',
        royalties: '5%',
        adFundCanon: '1%',
        monthlyCosts: 'USD 3.500',
        estimatedRevenue: 'USD 20.000/mes',
        estimatedProfitability: '18%',
        paybackPeriod: '18 meses',
        ownCapitalRequired: 58000,
        financingAvailable: false,
        financingConditions: '',
        additionalCosts: '',
        operatingExpensesEstimated: 'USD 3.500/mes',
        sectorSpecificTerms: [],
        unconfirmedOrMissingEconomics: [],
        nonGuaranteeNotice: 'Estimativo',
      },
      card: {
        title: 'Franquicia Café Centro v2',
        brandOrCompany: 'Café Centro',
        description: 'Actualización 2026',
        mainFeatures: [],
        locationScope: 'Buenos Aires y Córdoba',
        commercialConditions: 'Contrato 5 años',
        mandatoryRequirements: ['Capital líquido mínimo USD 58.000', 'Local en esquina'],
        negotiableRequirements: [],
        desirableRequirements: [],
        benefits: [],
        targetAudience: 'Inversores',
        differentiators: [],
        mediaNotes: [],
        pendingConfirmations: [],
      },
      hasLinkedForms: true,
      hasLinkedCampaigns: true,
    });

    expect(diff.isNewVersion).toBe(true);
    expect(diff.requiresApprovalBeforeSync).toBe(true);
    expect(diff.approvedForSync).toBe(false);
    expect(diff.changesDetected.length).toBeGreaterThanOrEqual(4);
    expect(diff.affectedAssets).toContain('Formularios inteligentes vinculados');
    expect(diff.affectedAssets).toContain('Campañas publicitarias vinculadas');
  });
});

describe('GELOB Atribución UTM, Speed-to-Lead y Conversiones Offline', () => {
  it('extrae UTMs, fbclid, gclid y variante A/B y construye URLs de destino rastreables', () => {
    const attr = extractAttributionFromSearch(
      '?funnel=pub_frm_1&v=b&utm_source=instagram&utm_medium=paid_social&utm_campaign=franquicia_norte&fbclid=fb.12345',
    );
    expect(attr.utmSource).toBe('instagram');
    expect(attr.utmCampaign).toBe('franquicia_norte');
    expect(attr.fbclid).toBe('fb.12345');
    expect(attr.abVariant).toBe('B');
    expect(detectOriginChannelFromUtm(attr)).toBe('instagram');

    const built = buildTrackedDestinationUrl({
      baseOrigin: 'https://gelob.example.com/',
      funnelId: 'pub_lp_2',
      channel: 'google_search',
      campaignName: 'Franquicia Café Córdoba',
      abVariant: 'B',
    });
    expect(built).toContain('https://gelob.example.com/?');
    expect(built).toContain('funnel=pub_lp_2');
    expect(built).toContain('v=B');
    expect(built).toContain('utm_source=google');
    expect(built).toContain('utm_medium=cpc');
    expect(built).toContain('utm_campaign=franquicia_cafe_cordoba');
  });

  it('exporta CSV de Google Ads Offline filtrando por gclid + calidad y sanitiza fórmulas', () => {
    const csvLeads: OrganizationLeadRecord[] = [
      {
        id: 'l_ok',
        orgId: 'org_1',
        createdByUid: 'u1',
        fullName: 'Laura Pérez',
        email: 'laura@empresa.com',
        phone: '+5491155550000',
        sectorId: 'franquicias',
        location: 'Córdoba',
        declaredBudget: 80000,
        currency: 'USD',
        urgency: 'inmediata',
        originChannel: 'formulario',
        campaignId: 'cmp_1',
        consentRecorded: true,
        verificationStatus: 'verificado',
        pipelineStage: 'venta_concretada',
        closedRevenue: 60000,
        score: 94,
        priorityLabel: 'prioridad_alta',
        leadCategory: 'premium',
        scoreBreakdown: [],
        notes: '',
        gclid: 'CjwKCAiA_valid_gclid',
      },
      {
        id: 'l_inject',
        orgId: 'org_1',
        createdByUid: 'u1',
        fullName: 'Injected',
        email: 'inj@empresa.com',
        phone: '+5491155550001',
        sectorId: 'franquicias',
        location: 'CABA',
        declaredBudget: 50000,
        currency: 'USD',
        urgency: '30_dias',
        originChannel: 'formulario',
        campaignId: 'cmp_1',
        consentRecorded: true,
        verificationStatus: 'declarado',
        pipelineStage: 'calificado',
        closedRevenue: 0,
        score: 75,
        priorityLabel: 'potencial',
        leadCategory: 'calificado',
        scoreBreakdown: [],
        notes: '',
        gclid: '=CMD("calc")',
      },
      {
        id: 'l_unqualified',
        orgId: 'org_1',
        createdByUid: 'u1',
        fullName: 'Curioso',
        email: 'curioso@gmail.com',
        phone: '+5491155550002',
        sectorId: 'franquicias',
        location: 'CABA',
        declaredBudget: 500,
        currency: 'USD',
        urgency: 'explorando',
        originChannel: 'formulario',
        campaignId: 'cmp_1',
        consentRecorded: true,
        verificationStatus: 'declarado',
        pipelineStage: 'no_calificado',
        closedRevenue: 0,
        score: 20,
        priorityLabel: 'no_calificado',
        leadCategory: 'no_calificado',
        scoreBreakdown: [],
        notes: '',
        gclid: 'gclid_should_skip',
      },
    ];

    const csv = generateGoogleOfflineConversionsCsv(csvLeads);
    expect(csv).toContain('CjwKCAiA_valid_gclid');
    expect(csv).toContain('Venta_Cerrada_GELOB');
    expect(csv).toContain('"\'=CMD(""calc"")"');
    expect(csv).not.toContain('gclid_should_skip');
  });

  it('identifica correctamente alertas Speed-to-Lead solo para prospectos calificados/PREMIUM sin cerrar', () => {
    const hotLead: OrganizationLeadRecord = {
      id: 'l_hot',
      orgId: 'org_1',
      createdByUid: 'u1',
      fullName: 'Martín Hot',
      email: 'martin@inv.com',
      phone: '+5491155559999',
      sectorId: 'franquicias',
      location: 'CABA',
      declaredBudget: 90000,
      currency: 'USD',
      urgency: 'inmediata',
      originChannel: 'formulario',
      campaignId: 'cmp_1',
      consentRecorded: true,
      verificationStatus: 'declarado',
      pipelineStage: 'nuevo',
      closedRevenue: 0,
      score: 88,
      priorityLabel: 'prioridad_alta',
      leadCategory: 'premium',
      scoreBreakdown: [],
      notes: '',
    };

    expect(isHighPrioritySpeedToLead(hotLead, [])).toBe(true);
    expect(
      isHighPrioritySpeedToLead(
        { ...hotLead, pipelineStage: 'venta_concretada' },
        [],
      ),
    ).toBe(false);
    expect(
      isHighPrioritySpeedToLead(
        { ...hotLead, score: 45, leadCategory: 'no_calificado' },
        [],
      ),
    ).toBe(false);
  });
});

describe('GELOB Etapas Conectadas y Espacios Meta / Google', () => {
  it('calcula progreso real, exige campos de franquicia cuando corresponde y protege el trabajo al editar etapas previas', () => {
    const bp = createEmptyBlueprint({ orgId: 'org_1' });
    const initialEval = evaluateBlueprintStages(bp);
    expect(initialEval.stages.find((s) => s.id === 'producto')?.status).toBe('no_iniciada');

    const withFranchise = applyUpstreamProductChange(
      bp,
      {
        ...bp.product,
        offeringName: 'Franquicia Café Norte',
        opportunityType: 'franquicia',
        locationScope: 'Córdoba',
        priceOrInvestment: '60000',
        minimumCapital: '50000',
        description: 'Modelo llave en mano con soporte operativo completo.',
        franchiseFields: {
          ...bp.product.franchiseFields,
          entryCanon: '',
          initialInvestment: '',
        },
      },
      'Carga de franquicia',
    );
    const missingCanon = evaluateBlueprintStages(withFranchise);
    expect(
      missingCanon.stages
        .find((s) => s.id === 'producto')
        ?.missingItems.some((m) => m.includes('franquicia')),
    ).toBe(true);

    // Completar diagnóstico y aprobar estrategia + editar capital mínimo: debe marcar revisión SIN borrar textos
    const completedBase = {
      ...withFranchise,
      product: {
        ...withFranchise.product,
        franchiseFields: { ...withFranchise.product.franchiseFields, entryCanon: '15000' },
      },
      diagnostic: {
        ...withFranchise.diagnostic,
        items: withFranchise.diagnostic.items.map((it) => ({
          ...it,
          value: 'Contenido comercial validado por el usuario.',
          approved: true,
        })),
      },
      strategy: {
        ...withFranchise.strategy,
        totalMonthlyBudget: '1500',
        approved: true,
      },
      metaAds: {
        ...withFranchise.metaAds,
        dailyBudget: '30',
        headline: 'Abrí tu café',
        explicitPublishConfirmed: true,
      },
    };
    const afterUpstreamEdit = applyUpstreamProductChange(
      completedBase,
      { ...completedBase.product, minimumCapital: '70000' },
      'Cambio de capital mínimo',
    );
    expect(afterUpstreamEdit.diagnostic.needsReviewDueToProductChange).toBe(true);
    expect(afterUpstreamEdit.diagnostic.items[0].value).toBe('Contenido comercial validado por el usuario.');
    expect(afterUpstreamEdit.strategy.needsReviewDueToUpstreamChange).toBe(true);
    expect(afterUpstreamEdit.strategy.approved).toBe(false);
    expect(afterUpstreamEdit.metaAds.explicitPublishConfirmed).toBe(false);
    expect(afterUpstreamEdit.metaAds.headline).toBe('Abrí tu café');

    // Google Ads: estrategias de puja compatibles
    expect(GOOGLE_CAMPAIGN_COMPATIBLE_BIDDING.youtube.some((b) => b.id === 'cpv_objetivo')).toBe(true);
    expect(GOOGLE_CAMPAIGN_COMPATIBLE_BIDDING.search.some((b) => b.id === 'cpv_objetivo')).toBe(false);
  });
});

describe('GELOB Creative Studio Engine', () => {
  it('adapta una composición de 1:1 a 9:16 y 1200x628 conservando todas las capas', () => {
    const project = createStudioProject({
      orgId: 'org_test',
      title: 'Pieza Test',
      opportunity: BASE_OPPORTUNITY,
      formatId: '1:1',
    });
    const stories = adaptProjectToFormat(project, '9:16');
    const display = adaptProjectToFormat(project, '1200x628');

    expect(stories.formatId).toBe('9:16');
    expect(stories.layers.length).toBe(project.layers.length);
    expect(display.formatId).toBe('1200x628');
    expect(display.layers.length).toBe(project.layers.length);
  });

  it('aplica operaciones del Director Creativo, guarda versión de respaldo y respeta capas bloqueadas', () => {
    const base = createStudioProject({ orgId: 'org_test', formatId: '1:1' });
    const lockedHeadlineId = base.layers.find((l) => l.role === 'headline')!.id;
    const lockedProject = {
      ...base,
      layers: base.layers.map((l) =>
        l.id === lockedHeadlineId ? { ...l, text: 'Texto Protegido', locked: true } : l,
      ),
    };

    const { nextProject: updated, summaryChanges: applied } = applyStudioOperations(lockedProject, [
      { op: 'set_background', bgType: 'solid', bgColor: '#111827' },
      { op: 'update_layer', targetRole: 'headline', text: 'No debería cambiar' },
      { op: 'add_text_layer', layerName: 'Nota legal', text: 'Válido según disponibilidad', yPct: 90, xPct: 8 },
    ]);

    expect(applied.length).toBeGreaterThanOrEqual(2);
    expect(updated.versions.length).toBe(1);
    expect(updated.background.color).toBe('#111827');
    expect(updated.layers.find((l) => l.id === lockedHeadlineId)?.text).toBe('Texto Protegido');
    expect(updated.layers.some((l) => l.name === 'Nota legal')).toBe(true);
  });

  it('detecta bajo contraste y zonas seguras en auditStudioProject y exporta SVG válido', () => {
    const base = createStudioProject({ orgId: 'org_test', formatId: '9:16' });
    const risky = {
      ...base,
      background: { ...base.background, type: 'solid' as const, color: '#ffffff' },
      layers: base.layers.map((l) =>
        l.role === 'headline' ? { ...l, color: '#f1f5f9', y: 2, text: 'Titular <script>&Test' } : l,
      ),
    };

    const issues = auditStudioProject(risky, []);
    expect(issues.some((i) => i.category === 'Contraste' && i.severity === 'error')).toBe(true);
    expect(issues.some((i) => i.category === 'Zona segura')).toBe(true);

    const svg = exportProjectToSvg(risky);
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg.includes('&lt;script&gt;&amp;Test')).toBe(true);
  });

  it('sanitiza SVG inseguro y genera fondos procedurales gratis válidos', () => {
    const dirty =
      '<svg viewBox="0 0 100 100"><script>alert(1)</script><rect onclick="x()" width="100" height="100" fill="#000"/><foreignObject>bad</foreignObject></svg>';
    const clean = sanitizeSvgForClient(dirty);
    expect(clean.includes('<script')).toBe(false);
    expect(clean.includes('onclick')).toBe(false);
    expect(clean.includes('foreignObject')).toBe(false);
    expect(clean.includes('xmlns="http://www.w3.org/2000/svg"')).toBe(true);

    const mesh = generateProceduralGraphicSvg({
      style: 'mesh',
      width: 1080,
      height: 1080,
      primaryColor: '#2563eb',
      secondaryColor: '#0f172a',
      accentColor: '#38bdf8',
    });
    expect(svgToDataUrl(mesh).startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);
  });
});



