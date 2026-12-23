export type UserProfileMode = 'emprendedor' | 'empresa';

export type ThemeMode = 'light' | 'dark';

export type CurrencyCode = 'USD' | 'ARS' | 'EUR' | 'MXN' | 'BRL';

export type LanguageCode = 'es' | 'en' | 'pt';

export type OrgRole = 'owner' | 'admin' | 'editor' | 'viewer';

export type OrgMemberStatus = 'active' | 'suspended';

export type InvitationStatus = 'pending' | 'accepted' | 'revoked';

export type WorkspaceGuidanceMode = 'guiado' | 'avanzado';

export type AutosaveStatus = 'idle' | 'guardando' | 'guardado' | 'pendiente' | 'error';

export type NavigationSectionId =
  | 'panel-principal'
  | 'mis-campanas'
  | 'google-ads'
  | 'audiencias'
  | 'hacelo-por-mi'
  | 'lector-documentos'
  | 'oportunidades'
  | 'investigacion-mercado'
  | 'motor-rubros'
  | 'base-inteligente'
  | 'calificacion-leads'
  | 'estudio-publicitario'
  | 'director-publicitario'
  | 'meta-ads-central'
  | 'centro-captacion'
  | 'formularios'
  | 'crm'
  | 'rentabilidad'
  | 'automatizaciones'
  | 'integraciones'
  | 'organizacion-saas';

export type PhaseStatus = 'completada' | 'activa' | 'planificada';

export interface PhaseDefinition {
  phaseNumber: number;
  title: string;
  summary: string;
  status: PhaseStatus;
}

export interface NavigationItem {
  id: NavigationSectionId;
  label: string;
  entrepreneurLabel?: string;
  shortDescription: string;
  phaseNumber: number;
  group: 'nucleo' | 'inteligencia' | 'ejecucion' | 'gestion';
  iconName:
    | 'LayoutDashboard'
    | 'Sparkles'
    | 'Briefcase'
    | 'Search'
    | 'Layers'
    | 'Database'
    | 'UserCheck'
    | 'PenTool'
    | 'Megaphone'
    | 'Inbox'
    | 'ClipboardList'
    | 'Users'
    | 'TrendingUp'
    | 'Workflow'
    | 'Plug'
    | 'Building2'
    | 'Compass'
    | 'FileSearch'
    | 'Target'
    | 'Globe'
    | 'Settings';
  enterprisePriority?: boolean;
  /** Si es false, la sección sigue existiendo y accesible por pestaña/atajo sin saturar el menú principal de 13 secciones. */
  showInPrimaryNav?: boolean;
}

export interface IndustrySector {
  id: string;
  name: string;
  category: string;
  suggestedQualificationAxes: string[];
}

export interface CommercialGoalDraft {
  id: string;
  profileMode: UserProfileMode;
  offeringName: string;
  sectorId: string;
  customSectorName: string;
  locationScope: string;
  currency: CurrencyCode;
  estimatedTicket: string;
  budgetMin: string;
  budgetMax: string;
  useBudgetRange: boolean;
  commercialObjective: string;
  updatedAt: string;
}

export interface UserProfileRecord {
  uid: string;
  displayName: string;
  defaultProfileMode: UserProfileMode;
  activeOrganizationId: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface OrganizationRecord {
  id: string;
  name: string;
  ownerId: string;
  mode: UserProfileMode;
  defaultCurrency: CurrencyCode;
  defaultLanguage: LanguageCode;
  brandsCount: number;
  branchesCount: number;
  isolationStatus: 'aislado_gelob';
  createdAt?: string;
  updatedAt?: string;
}

export interface OrganizationMemberRecord {
  uid: string;
  orgId: string;
  displayName: string;
  email: string;
  role: OrgRole;
  status: OrgMemberStatus;
  canApproveSpend: boolean;
  sourceInviteId: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface OrganizationInvitationRecord {
  id: string;
  orgId: string;
  orgName: string;
  email: string;
  role: Exclude<OrgRole, 'owner'>;
  canApproveSpend: boolean;
  invitedByUid: string;
  status: InvitationStatus;
  createdAt?: string;
  updatedAt?: string;
}

export interface AuditLogRecord {
  id: string;
  orgId: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  targetId: string;
  summary: string;
  createdAt?: string;
}

export interface UserOrgMembershipRecord {
  orgId: string;
  orgName: string;
  role: OrgRole;
  mode: UserProfileMode;
  joinedAt?: string;
  updatedAt?: string;
}

export interface ApiInventoryItem {
  id: string;
  service: string;
  category: string;
  strategy: 'configuracion_nueva' | 'reutilizacion_condicional' | 'pendiente_verificacion';
  currentPhaseState: string;
  beliraIsolationRule: string;
  quotaAndCostNote: string;
  requiredScopesOrAuth: string;
}

export interface ModuleBlueprintDetail {
  sectionId: NavigationSectionId;
  title: string;
  phaseNumber: number;
  purpose: string;
  entrepreneurViewNote: string;
  enterpriseViewNote: string;
  plannedInputs: string[];
  plannedOutputs: string[];
  governanceRule: string;
}

export interface AssistantMissingInfoItem {
  field: string;
  whyItMatters: string;
}

export interface AssistantSmartQuestion {
  id: string;
  question: string;
  reason: string;
}

export interface AssistantFollowUpAnswer {
  questionId: string;
  question: string;
  answer: string;
}

export interface AssistantAdDraft {
  variantName: string;
  headline: string;
  primaryText: string;
  callToAction: string;
  visualIdea: string;
}

export interface AssistantQualificationQuestion {
  question: string;
  purpose: string;
}

export interface AssistantApprovalItem {
  id: string;
  category: string;
  title: string;
  description: string;
  requiresSpendPermission: boolean;
}

export interface AssistantPlanPayload {
  businessUnderstanding: string;
  missingInformation: AssistantMissingInfoItem[];
  smartQuestions: AssistantSmartQuestion[];
  idealBuyerProfile: {
    summary: string;
    economicCapacityCriteria: string[];
    disqualificationSignals: string[];
  };
  recommendedStrategy: {
    coreApproach: string;
    recommendedChannels: string[];
    plainLanguageExplanation: string;
  };
  campaignDesign: {
    campaignName: string;
    objective: string;
    segmentationAngles: string[];
  };
  adDrafts: AssistantAdDraft[];
  budgetRecommendation: {
    suggestedRange: string;
    rationale: string;
    caveatNote: string;
  };
  qualificationForm: AssistantQualificationQuestion[];
  captureSetup: {
    primaryChannel: string;
    routingSummary: string;
  };
  pendingApprovals: AssistantApprovalItem[];
}

export interface AssistantPlanRecord {
  id: string;
  orgId: string;
  createdByUid: string;
  profileMode: UserProfileMode;
  modelUsed: string;
  planPayload: AssistantPlanPayload;
  followUpAnswers: AssistantFollowUpAnswer[];
  approvedIds: string[];
  rejectedIds: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface AssistantChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
}

export interface GroundingSourceLink {
  title: string;
  uri: string;
}

export interface MarketReportRecord {
  id: string;
  orgId: string;
  createdByUid: string;
  sectorName: string;
  locationScope: string;
  priceReference: string;
  summary: string;
  confirmedFacts: string[];
  aiEstimates: string[];
  competitors: string[];
  opportunities: string[];
  sources: GroundingSourceLink[];
  createdAt?: string;
  updatedAt?: string;
}

export interface SectorConfigRecord {
  id: string;
  orgId: string;
  createdByUid: string;
  name: string;
  category: string;
  qualificationAxes: string[];
  progressiveQuestions: string[];
  useBudgetRange: boolean;
  minBudget: string;
  maxBudget: string;
  disqualifiers: string[];
  subSectors?: string[];
  createdAt?: string;
  updatedAt?: string;
}

export type LeadUrgency = 'inmediata' | '30_dias' | '90_dias' | 'explorando';
export type LeadOriginChannel = 'whatsapp' | 'instagram' | 'facebook' | 'formulario' | 'manual';
export type LeadVerificationStatus =
  | 'declarado'
  | 'corroborado'
  | 'formalmente_verificado'
  | 'inferido'
  | 'verificado';
export type LeadPipelineStage =
  | 'nuevo'
  | 'pendiente_validacion'
  | 'en_evaluacion'
  | 'calificado'
  | 'premium'
  | 'en_seguimiento'
  | 'reunion_coordinada'
  | 'propuesta_enviada'
  | 'negociacion'
  | 'venta_concretada'
  | 'no_calificado'
  | 'descartado'
  | 'sin_respuesta'
  // Legacy aliases kept for full backward compatibility
  | 'contactado'
  | 'en_negociacion'
  | 'vendido';
export type LeadPriorityLabel = 'prioridad_alta' | 'potencial' | 'requiere_seguimiento' | 'no_calificado';

export type LeadCapitalState =
  | 'liquido_disponible_hoy'
  | 'capital_conseguible_futuro'
  | 'comprometido_otro_proyecto'
  | 'sujeto_a_venta_pendiente'
  | 'financiacion_solicitada'
  | 'financiacion_aprobada'
  | 'sin_capital_suficiente'
  | 'no_informado';

export type LeadCategory =
  | 'premium'
  | 'calificado'
  | 'en_desarrollo'
  | 'no_calificado'
  | 'invalido'
  | 'pendiente_validacion';

export type LeadConfidenceLevel = 'alto' | 'medio' | 'bajo';

export interface LeadScoringWeights {
  economicCapacity: number; // default 35
  realInterest: number; // default 20
  requirementsMatch: number; // default 20
  purchaseUrgency: number; // default 10
  dataCoherence: number; // default 10
  locationAndConsent: number; // default 5
}

export interface LeadCommunicationEntry {
  id: string;
  channel: string;
  note: string;
  createdAt: string;
  authorEmail: string;
}

export interface OrganizationLeadRecord {
  id: string;
  orgId: string;
  createdByUid: string;
  fullName: string;
  email: string;
  phone: string;
  sectorId: string;
  location: string;
  declaredBudget: number;
  currency: CurrencyCode;
  urgency: LeadUrgency;
  originChannel: LeadOriginChannel;
  campaignId: string;
  consentRecorded: boolean;
  verificationStatus: LeadVerificationStatus;
  pipelineStage: LeadPipelineStage;
  closedRevenue: number;
  score: number;
  priorityLabel: LeadPriorityLabel;
  scoreBreakdown: string[];
  notes: string;
  // Etapa 3 enriched qualification fields (optional for legacy backward compatibility)
  linkedOpportunityId?: string;
  capitalState?: LeadCapitalState;
  leadCategory?: LeadCategory;
  meetsMandatoryRequirements?: boolean;
  disqualificationReason?: string;
  missingData?: string[];
  confidenceLevel?: LeadConfidenceLevel;
  evaluatedAt?: string;
  interestNotes?: string;
  // Etapa 4 CRM fields
  assignedToEmail?: string;
  nextAction?: string;
  nextActionDate?: string;
  tags?: string[];
  communications?: LeadCommunicationEntry[];
  // Etapa 5 Attribution & Offline Conversion Loop
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  fbclid?: string;
  gclid?: string;
  funnelId?: string;
  conversionSyncStatus?: 'no_enviada' | 'lista_para_envio' | 'meta_capi_enviada' | 'ga4_enviada';
  conversionSyncedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SmartFormConditionalRule {
  triggerQuestion: string;
  triggerOperator: 'contains' | 'below_minimum' | 'equals';
  triggerValue: string;
  actionLabel: string;
}

export interface SmartFormRecord {
  id: string;
  orgId: string;
  createdByUid: string;
  title: string;
  linkedOpportunityId: string;
  sectorId: string;
  showMinimumInvestment: boolean;
  minimumInvestmentDisplay: string;
  introMessage: string;
  questions: string[];
  conditionalRules: SmartFormConditionalRule[];
  requireEmailValidation: boolean;
  requirePhoneValidation: boolean;
  active: boolean;
  submissionsCount: number;
  createdAt?: string;
  updatedAt?: string;
}

export type AdCreativeFormat = 'feed' | 'reels' | 'carrusel' | 'whatsapp';
export type PolicyCheckStatus = 'conforme' | 'observaciones';
export type CreativeApprovalStatus = 'pendiente_revision' | 'aprobado' | 'rechazado';

export interface AdCreativeRecord {
  id: string;
  orgId: string;
  createdByUid: string;
  title: string;
  format: AdCreativeFormat;
  sectorName: string;
  headline: string;
  primaryCopy: string;
  variantBCopy: string;
  videoScript: string;
  landingHeadline: string;
  policyCheckStatus: PolicyCheckStatus;
  policyNotes: string;
  approvalStatus: CreativeApprovalStatus;
  createdAt?: string;
  updatedAt?: string;
}

export type CampaignChannel =
  | 'meta_facebook'
  | 'meta_instagram'
  | 'meta_whatsapp'
  | 'formulario_web'
  | 'google_search'
  | 'google_display'
  | 'google_youtube'
  | 'google_pmax'
  | 'google_shopping'
  | 'tiktok_ads'
  | 'linkedin_ads'
  | 'email_marketing';
export type CampaignStatus = 'borrador' | 'pendiente_aprobacion' | 'lista_para_meta' | 'pausada';

export interface AdCampaignRecord {
  id: string;
  orgId: string;
  createdByUid: string;
  name: string;
  channel: CampaignChannel;
  metaAccountId: string;
  creativeId: string;
  dailyBudget: number;
  currency: CurrencyCode;
  spendApproved: boolean;
  status: CampaignStatus;
  recordedSpend: number;
  recordedClicks: number;
  recordedImpressions: number;
  linkedOpportunityId?: string;
  targetKeywords?: string[];
  negativeKeywords?: string[];
  pixelOrConversionId?: string;
  capiEnabled?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type LandingPageStatus = 'borrador' | 'pendiente_aprobacion' | 'publicable' | 'pausada';

export interface LandingPageFaqItem {
  question: string;
  answer: string;
}

export interface LandingPageRecord {
  id: string;
  orgId: string;
  createdByUid: string;
  title: string;
  linkedOpportunityId: string;
  linkedFormId: string;
  headline: string;
  subheadline: string;
  heroCtaText: string;
  valueBullets: string[];
  requirementsSummary: string;
  faqItems: LandingPageFaqItem[];
  variantBHeadline: string;
  ga4MeasurementId: string;
  metaPixelId: string;
  status: LandingPageStatus;
  htmlPreview: string;
  createdAt?: string;
  updatedAt?: string;
}

export type CaptureStatus = 'nuevo' | 'en_atencion' | 'resuelto';

export interface CaptureEntryRecord {
  id: string;
  orgId: string;
  createdByUid: string;
  channel: LeadOriginChannel;
  senderName: string;
  contactInfo: string;
  messageSummary: string;
  assignedBranch: string;
  linkedLeadId: string;
  leadScore: number;
  status: CaptureStatus;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  fbclid?: string;
  gclid?: string;
  funnelId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type AgentType =
  | 'director_general'
  | 'investigacion'
  | 'competencia'
  | 'estrategia_comercial'
  | 'google_ads'
  | 'meta_ads'
  | 'media_buyer'
  | 'segmentacion'
  | 'captacion'
  | 'calificacion'
  | 'capacidad_economica'
  | 'ventas_conversion'
  | 'copywriter'
  | 'diseno_creativo'
  | 'video_audiovisual'
  | 'landing_pages'
  | 'seo'
  | 'datos_metricas'
  | 'atribucion'
  | 'automatizaciones'
  | 'crm_admin'
  | 'remarketing'
  | 'cumplimiento_politicas'
  // Legacy aliases kept for full backward compatibility
  | 'creatividad'
  | 'rentabilidad';

export type AutonomyMode = 'consultor' | 'supervisado' | 'autonomo_controlado';

export interface GovernanceSettingsRecord {
  id: string;
  orgId: string;
  updatedByUid: string;
  updatedByEmail: string;
  autonomyMode: AutonomyMode;
  globalEmergencyPause: boolean;
  dailySpendLimit: number;
  weeklySpendLimit: number;
  monthlySpendLimit: number;
  currency: CurrencyCode;
  requireApprovalNewCampaigns: boolean;
  requireApprovalBudgetIncrease: boolean;
  requireApprovalCommercialTerms: boolean;
  requireApprovalQualificationRules: boolean;
  requireApprovalThirdPartyShare: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type IntegrationServiceId =
  | 'google_ads'
  | 'google_analytics_4'
  | 'google_tag_manager'
  | 'google_sheets'
  | 'google_drive'
  | 'gmail'
  | 'google_calendar'
  | 'meta_marketing'
  | 'meta_capi'
  | 'meta_pixel'
  | 'whatsapp_business'
  | 'tiktok_ads'
  | 'linkedin_ads'
  | 'email_marketing'
  | 'payment_gateway'
  | 'cloud_storage'
  | 'data_verification';

export type IntegrationStatus =
  | 'conectado'
  | 'pendiente_credenciales'
  | 'token_vencido'
  | 'error_auth'
  | 'desconectado';

export interface IntegrationConnectionRecord {
  id: string;
  orgId: string;
  updatedByUid: string;
  serviceId: IntegrationServiceId;
  serviceName: string;
  accountLabel: string;
  accountEmail: string;
  status: IntegrationStatus;
  grantedScopes: string[];
  dependentModules: string[];
  lastSyncSummary: string;
  lastError: string;
  tokenExpiresAt: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AutomationRuleRecord {
  id: string;
  orgId: string;
  createdByUid: string;
  agentType: AgentType;
  title: string;
  triggerCondition: string;
  requiresHumanApproval: boolean;
  involvesSpend: boolean;
  enabled: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ApprovalQueueItemRecord {
  id: string;
  orgId: string;
  createdByUid: string;
  agentType: AgentType;
  title: string;
  rationale: string;
  requiresSpendPermission: boolean;
  status: 'pendiente' | 'aprobada' | 'rechazada';
  decidedByEmail: string;
  createdAt?: string;
  updatedAt?: string;
}

export type PlanTierId =
  | 'emprendedor_inicial'
  | 'pyme_crecimiento'
  | 'empresa_escala'
  | 'agencia_multimarca';

export interface OrgSubscriptionRecord {
  id: string;
  orgId: string;
  updatedByUid: string;
  planTier: PlanTierId;
  billingCurrency: CurrencyCode;
  billingCycle: 'mensual' | 'anual';
  createdAt?: string;
  updatedAt?: string;
}

export interface FranchiseCampaignPackage {
  campaignName: string;
  recommendedFormat: AdCreativeFormat;
  recommendedChannel: CampaignChannel;
  dailyBudgetSuggestion: number;
  segmentationAngles: string[];
  headline: string;
  primaryCopy: string;
  variantBCopy: string;
  videoScript: string;
  landingHeadline: string;
  policyCheckStatus: PolicyCheckStatus;
  policyNotes: string;
}

export interface FranchiseDossierRecord {
  id: string;
  orgId: string;
  createdByUid: string;
  franchiseName: string;
  sourceFileName: string;
  detectedSectorId: string;
  detectedSectorName: string;
  detectedSubSector: string;
  currency: CurrencyCode;
  investmentMin: string;
  investmentMax: string;
  territoryScope: string;
  valueProposition: string;
  idealInvestorProfile: string;
  disqualificationSignals: string[];
  qualificationQuestions: string[];
  campaignPackage: FranchiseCampaignPackage;
  linkedCreativeId: string;
  linkedCampaignId: string;
  createdAt?: string;
  updatedAt?: string;
}

export type OpportunityType =
  | 'producto'
  | 'servicio'
  | 'negocio'
  | 'franquicia'
  | 'proyecto'
  | 'inmueble'
  | 'otro';

export type OpportunityStatus = 'borrador' | 'activa' | 'pausada' | 'cerrada';

export interface OpportunityRecord {
  id: string;
  orgId: string;
  createdByUid: string;
  title: string;
  opportunityType: OpportunityType;
  sectorId: string;
  subSector: string;
  locationScope: string;
  currency: CurrencyCode;
  salePrice: number;
  initialInvestment: number;
  mandatoryMinimumCapital: number;
  maximumInvestment: number;
  additionalCosts: string;
  setupCosts: string;
  operatingExpensesEstimated: string;
  financingAvailable: boolean;
  financingConditions: string;
  mandatoryRequirements: string[];
  negotiableRequirements: string[];
  desirableRequirements: string[];
  availabilityStatus: string;
  commercialConditions: string;
  documentationSummary: string;
  mediaReferences: string[];
  linkedDossierId: string;
  customScoringWeights?: LeadScoringWeights;
  sourceDocumentAnalysisId?: string;
  sourceProvenanceSummary?: string;
  status: OpportunityStatus;
  createdAt?: string;
  updatedAt?: string;
}

export type ExperienceProfileMode = 'emprendedor' | 'empresa' | 'agencia' | 'inversor';

export type MemoryFieldStatus =
  | 'confirmada'
  | 'pendiente'
  | 'estimada'
  | 'desactualizada'
  | 'requiere_verificacion';

export type DynamicFilterTier = 'excluyente' | 'importante' | 'preferencia';

export interface DynamicFilterRule {
  id: string;
  label: string;
  tier: DynamicFilterTier;
  rationale: string;
  fieldKey: string;
  expectedRule: string;
  accepted: boolean;
  source: 'ia_propuesta' | 'usuario_manual';
}

export interface InconsistencyAlert {
  id: string;
  severity: 'bloqueante' | 'advertencia';
  category:
    | 'precio_contradictorio'
    | 'presupuesto_insuficiente'
    | 'requisito_poco_claro'
    | 'inversion_vs_precio'
    | 'publico_vs_producto'
    | 'filtros_extremos'
    | 'capacidad_operativa'
    | 'dato_faltante';
  title: string;
  explanation: string;
  blockingQuestion: string;
  resolved: boolean;
  resolutionNote: string;
}

export interface OperationalMemoryEntry {
  fieldKey: string;
  label: string;
  value: string;
  status: MemoryFieldStatus;
  updatedAt: string;
  impactOnConfigs: string[];
  requiresRecalculation: boolean;
}

export interface InterviewStepQuestion {
  id: string;
  fieldKey: string;
  prompt: string;
  helpText: string;
  examples: string[];
  quickOptions: string[];
  recommendedFallback: string;
  indispensable: boolean;
  answer: string;
  status: MemoryFieldStatus;
}

export interface PrePublishSimulation {
  offeringSummary: string;
  targetAudience: string;
  zones: string;
  proposedBudget: string;
  channels: string[];
  adPreviews: Array<{
    channel: string;
    headline: string;
    body: string;
  }>;
  buyerQuestions: string[];
  appliedFilters: string[];
  qualificationCriteria: string;
  metricsToTrack: string[];
  risks: string[];
  limitations: string[];
  recommendations: string[];
  isEstimationDisclaimer: string;
  approvedByUser: boolean;
}

export interface ProactiveRecommendation {
  id: string;
  agentType: AgentType;
  title: string;
  reason: string;
  expectedBenefit: string;
  risks: string;
  affectedTarget: string;
  requiresSpendPermission: boolean;
  status: 'pendiente' | 'aprobada' | 'descartada';
}

export type ExperienceSessionStatus = 'en_progreso' | 'simulado' | 'confirmado' | 'archivado';

export interface ExperienceSessionRecord {
  id: string;
  orgId: string;
  createdByUid: string;
  experienceProfile: ExperienceProfileMode;
  currentStep: number;
  goalInput: string;
  detectedType: OpportunityType;
  detectedSectorId: string;
  detectedSectorName: string;
  currency: CurrencyCode;
  interviewQuestions: InterviewStepQuestion[];
  dynamicFilters: DynamicFilterRule[];
  inconsistencies: InconsistencyAlert[];
  memoryEntries: OperationalMemoryEntry[];
  simulation: PrePublishSimulation | null;
  proactiveRecommendations: ProactiveRecommendation[];
  linkedOpportunityId: string;
  linkedFormId: string;
  linkedCampaignId: string;
  status: ExperienceSessionStatus;
  createdAt?: string;
  updatedAt?: string;
}

export type DirectorDepthLevel = 'sencilla' | 'detallada' | 'avanzada';

export type CampaignLifecycleStage =
  | 'estrategia_disenada'
  | 'campana_configurada'
  | 'enviada_a_revision'
  | 'aprobada_plataforma'
  | 'publicada'
  | 'generando_resultados';

export type ControlCenterState =
  | 'preparando'
  | 'necesito_respuesta'
  | 'necesito_aprobacion'
  | 'listo_funcionando';

export interface DirectorDiagnosticReport {
  readinessStatus: 'listo' | 'requiere_ajustes' | 'no_apto_aun';
  simpleSummary: string;
  detailedSummary: string;
  offerClarityCheck: string;
  demandAssessment: string;
  potentialBuyersSummary: string;
  problemSolved: string;
  differentiation: string;
  recommendedZones: string;
  attentionCapacityCheck: string;
  recommendedTestBudget: string;
  blockersToFixFirst: string[];
  recommendationsBeforeSpend: string[];
}

export interface DirectorCampaignFormatOption {
  channel: CampaignChannel;
  formatLabel: string;
  decision: 'recomendado' | 'secundario' | 'descartado';
  simpleReason: string;
  technicalReason: string;
  expectedLeadQuality: 'alta' | 'media' | 'baja';
}

export interface DirectorTechnicalConfig {
  objective: string;
  campaignStructure: string;
  geoTargeting: string;
  languages: string;
  audiences: string[];
  positiveKeywords: string[];
  negativeKeywords: string[];
  placements: string[];
  biddingStrategy: string;
  dailyBudgetSuggestion: number;
  schedule: string;
  devices: string;
  exclusions: string[];
  frequencyCapNote: string;
  conversionEvents: string[];
  trackingAndTags: string;
  attributionModel: string;
  disabledUnneededFeatures: string[];
  beginnerExplanation: string;
  advancedNotes: string;
}

export interface DirectorDestinationPlan {
  recommendedDestination:
    | 'landing_page'
    | 'formulario_inteligente'
    | 'whatsapp'
    | 'sitio_web'
    | 'tienda_online'
    | 'ficha_producto';
  destinationLabel: string;
  simpleReason: string;
  mobileReadinessRequirements: string[];
  needsLandingCreation: boolean;
}

export interface DirectorBudgetProtection {
  suggestedInitialDailyBudget: number;
  suggestedTestDays: number;
  totalTestBudget: number;
  maxAllowableCacEstimate: string;
  whatWeWillLearn: string[];
  nonGuaranteeNotice: string;
  protectionRules: string[];
}

export interface DirectorCompetitorResearch {
  searchIntentSummary: string;
  customerNeeds: string[];
  existingAlternatives: string[];
  competitorsObserved: Array<{
    name: string;
    positioning: string;
    highlightedBenefits: string;
  }>;
  commonObjections: string[];
  differentiationOpportunities: string[];
  confirmedFacts: string[];
  hypothesesAndEstimates: string[];
  sources: GroundingSourceLink[];
  researchedAt: string;
}

export interface DirectorQaItem {
  id: string;
  checkName: string;
  status: 'ok' | 'advertencia' | 'bloqueante';
  detail: string;
  fixAction: string;
}

export interface DirectorTutorAlert {
  id: string;
  severity: 'critica' | 'preventiva';
  mistakeTitle: string;
  problem: string;
  consequence: string;
  recommendedSolution: string;
  targetSection: NavigationSectionId;
}

export interface PlatformPolicyUpdateItem {
  platform: 'Google Ads' | 'Meta Ads' | 'TikTok Ads' | 'LinkedIn Ads';
  summary: string;
  policyHighlights: string[];
  technicalAndApiNotes: string[];
  restrictedSectorsNote: string;
  sources: GroundingSourceLink[];
  checkedAt: string;
}

export interface CampaignStageEntry {
  campaignId: string;
  stage: CampaignLifecycleStage;
  platformReviewNote: string;
  updatedAt: string;
}

export interface DirectorPlaybookRecord {
  id: string;
  orgId: string;
  createdByUid: string;
  title: string;
  linkedOpportunityId: string;
  offeringSummary: string;
  targetLocation: string;
  currency: CurrencyCode;
  depthLevel: DirectorDepthLevel;
  diagnostic: DirectorDiagnosticReport | null;
  campaignChoices: DirectorCampaignFormatOption[];
  technicalConfig: DirectorTechnicalConfig | null;
  destinationPlan: DirectorDestinationPlan | null;
  budgetProtection: DirectorBudgetProtection | null;
  competitorResearch: DirectorCompetitorResearch | null;
  qaChecklist: DirectorQaItem[];
  qaCriticalAuthorizedOverride: boolean;
  qaOverrideReason: string;
  tutorAlerts: DirectorTutorAlert[];
  platformUpdates: PlatformPolicyUpdateItem[];
  campaignStages: CampaignStageEntry[];
  createdAt?: string;
  updatedAt?: string;
}

export type AbExperimentMetricGoal = 'leads_calificados' | 'leads_premium' | 'ventas_cerradas';
export type AbExperimentStatus = 'borrador' | 'en_curso' | 'muestra_insuficiente' | 'completado' | 'pausado';
export type AbExperimentVariable =
  | 'texto'
  | 'imagen'
  | 'video'
  | 'audiencia'
  | 'formulario'
  | 'oferta'
  | 'cta'
  | 'canal';

export interface AbExperimentVariantStats {
  label: string;
  creativeOrCopySummary: string;
  spend: number;
  impressions: number;
  clicks: number;
  totalLeads: number;
  qualifiedLeads: number;
  premiumLeads: number;
  closedSales: number;
  revenue: number;
}

export interface AbExperimentRecord {
  id: string;
  orgId: string;
  createdByUid: string;
  name: string;
  linkedOpportunityId: string;
  channel: CampaignChannel;
  hypothesis: string;
  variableTested: AbExperimentVariable;
  primaryGoal: AbExperimentMetricGoal;
  minBudgetRequired: number;
  currency: CurrencyCode;
  variantA: AbExperimentVariantStats;
  variantB: AbExperimentVariantStats;
  winningVariant: 'A' | 'B' | 'empate' | 'insuficiente';
  learningSummary: string;
  recommendedAction: string;
  status: AbExperimentStatus;
  createdAt?: string;
  updatedAt?: string;
}

export type DocumentReviewStatus = 'pendiente_revision' | 'aprobado' | 'aplicado';

export interface DocumentFileSummary {
  fileName: string;
  documentType: string;
  pageOrSlideEstimate: number;
  keyFindings: string[];
  usedOcr: boolean;
}

export interface DocumentTaxonomyClassification {
  sectorId: string;
  sectorName: string;
  subSector: string;
  subSectorSuggestions: string[];
  isNewSectorProposal: boolean;
  confidence: 'alta' | 'media' | 'baja';
  requiresConfirmation: boolean;
  confirmationPrompt: string;
  opportunityType: OpportunityType;
}

export interface DocumentEconomicExtraction {
  currency: CurrencyCode;
  updatedDate: string;
  hasSufficientCompatibleData: boolean;
  doubleCountWarning: string;
  acquisitionPrice: number;
  initialInvestment: number;
  totalInvestmentMin: number;
  totalInvestmentMax: number;
  entryFeeCanon: string;
  equipmentCost: string;
  buildoutCost: string;
  initialStockCost: string;
  workingCapital: string;
  royalties: string;
  adFundCanon: string;
  monthlyCosts: string;
  estimatedRevenue: string;
  estimatedProfitability: string;
  paybackPeriod: string;
  ownCapitalRequired: number;
  financingAvailable: boolean;
  financingConditions: string;
  additionalCosts: string;
  operatingExpensesEstimated: string;
  sectorSpecificTerms: string[];
  unconfirmedOrMissingEconomics: string[];
  nonGuaranteeNotice: string;
}

export interface DocumentCommercialCard {
  title: string;
  brandOrCompany: string;
  description: string;
  mainFeatures: string[];
  locationScope: string;
  commercialConditions: string;
  mandatoryRequirements: string[];
  negotiableRequirements: string[];
  desirableRequirements: string[];
  benefits: string[];
  targetAudience: string;
  differentiators: string[];
  mediaNotes: string[];
  pendingConfirmations: string[];
}

export interface DocumentProvenanceItem {
  fieldLabel: string;
  extractedValue: string;
  sourceFileName: string;
  sectionOrLocation: string;
  verificationType: 'confirmado_documento' | 'calculado_compatible' | 'pendiente_confirmacion';
}

export interface DocumentContradictionItem {
  id: string;
  severity: 'critica' | 'advertencia';
  category:
    | 'montos_diferentes'
    | 'moneda_faltante'
    | 'fecha_faltante'
    | 'equipamiento_ambiguo'
    | 'capital_trabajo_faltante'
    | 'inversion_inicial_vs_total'
    | 'requisito_ambiguo';
  description: string;
  conflictingValues: string[];
  resolutionQuestion: string;
  resolved: boolean;
  resolutionNote: string;
}

export interface DocumentSmartFormBlueprint {
  title: string;
  introMessage: string;
  showMinimumInvestment: boolean;
  minimumInvestmentDisplay: string;
  questions: string[];
  conditionalRules: SmartFormConditionalRule[];
  requireEmailValidation: boolean;
  requirePhoneValidation: boolean;
}

export interface DocumentAdaptiveScoringBlueprint {
  weights: LeadScoringWeights;
  tierThresholdsSummary: string;
  specificCriteria: string[];
  automaticFilters: Array<{
    tier: DynamicFilterTier;
    label: string;
    expectedRule: string;
    rationale: string;
  }>;
  notes: string;
}

export interface DocumentVersionDiffItem {
  field: string;
  previousValue: string;
  newValue: string;
  impactLevel: 'alto' | 'medio' | 'bajo';
}

export interface DocumentVersionDiff {
  matchedOpportunityId: string;
  isNewVersion: boolean;
  summary: string;
  changesDetected: DocumentVersionDiffItem[];
  affectedAssets: string[];
  requiresApprovalBeforeSync: boolean;
  approvedForSync: boolean;
}

export interface DocumentAnalysisRecord {
  id: string;
  orgId: string;
  createdByUid: string;
  title: string;
  versionNumber: number;
  parentAnalysisId: string;
  linkedOpportunityId: string;
  linkedFormId: string;
  analyzedFiles: DocumentFileSummary[];
  taxonomyClassification: DocumentTaxonomyClassification;
  economicExtraction: DocumentEconomicExtraction;
  commercialCard: DocumentCommercialCard;
  provenance: DocumentProvenanceItem[];
  contradictionsAndErrors: DocumentContradictionItem[];
  smartFormBlueprint: DocumentSmartFormBlueprint;
  adaptiveScoringBlueprint: DocumentAdaptiveScoringBlueprint;
  versionDiff: DocumentVersionDiff | null;
  reviewStatus: DocumentReviewStatus;
  createdAt?: string;
  updatedAt?: string;
}

export type PublicFunnelType = 'landing' | 'form';

export interface PublicFunnelRecord {
  id: string;
  orgId: string;
  sourceId: string;
  funnelType: PublicFunnelType;
  orgDisplayName: string;
  title: string;
  opportunityTitle: string;
  currency: CurrencyCode;
  minimumCapital: number;
  showMinimumInvestment: boolean;
  minimumInvestmentDisplay: string;
  introMessage: string;
  headline: string;
  variantBHeadline: string;
  subheadline: string;
  heroCtaText: string;
  valueBullets: string[];
  requirementsSummary: string;
  faqItems: LandingPageFaqItem[];
  questions: string[];
  conditionalRules: SmartFormConditionalRule[];
  requireEmailValidation: boolean;
  requirePhoneValidation: boolean;
  ga4MeasurementId: string;
  metaPixelId: string;
  linkedOpportunityId: string;
  linkedFormId: string;
  sectorId: string;
  financingAvailable: boolean;
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface PublicSubmissionRecord {
  id: string;
  orgId: string;
  funnelId: string;
  funnelType: PublicFunnelType;
  abVariant: 'A' | 'B';
  fullName: string;
  email: string;
  phone: string;
  location: string;
  declaredBudget: number;
  currency: CurrencyCode;
  capitalState: LeadCapitalState;
  urgency: LeadUrgency;
  answersSummary: string;
  consentRecorded: boolean;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  utmContent: string;
  fbclid: string;
  gclid: string;
  originChannel: LeadOriginChannel;
  status: 'pendiente_sync' | 'sincronizado' | 'descartado';
  linkedLeadId: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface WebhookQueuedLead {
  id: string;
  orgId: string;
  sourcePlatform: 'meta_lead_ads' | 'whatsapp_cloud' | 'zapier_make' | 'simulacion';
  channel: LeadOriginChannel;
  fullName: string;
  email: string;
  phone: string;
  location: string;
  declaredBudget: number;
  messageSummary: string;
  campaignId: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  utmContent: string;
  fbclid: string;
  gclid: string;
  receivedAt: string;
  pendingMetaLeadId?: string;
}


