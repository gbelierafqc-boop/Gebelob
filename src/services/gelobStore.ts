import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  AbExperimentMetricGoal,
  AbExperimentRecord,
  AbExperimentStatus,
  AbExperimentVariable,
  AbExperimentVariantStats,
  AdCampaignRecord,
  AdCreativeRecord,
  AgentType,
  ApprovalQueueItemRecord,
  AssistantFollowUpAnswer,
  AssistantPlanPayload,
  AssistantPlanRecord,
  AuditLogRecord,
  AutomationRuleRecord,
  AutonomyMode,
  CaptureEntryRecord,
  CommercialGoalDraft,
  CurrencyCode,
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
  DocumentAdaptiveScoringBlueprint,
  DocumentAnalysisRecord,
  DocumentCommercialCard,
  DocumentContradictionItem,
  DocumentEconomicExtraction,
  DocumentFileSummary,
  DocumentProvenanceItem,
  DocumentReviewStatus,
  DocumentSmartFormBlueprint,
  DocumentTaxonomyClassification,
  DocumentVersionDiff,
  DynamicFilterRule,
  CampaignStageEntry,
  PlatformPolicyUpdateItem,
  ExperienceProfileMode,
  ExperienceSessionRecord,
  ExperienceSessionStatus,
  FranchiseDossierRecord,
  GovernanceSettingsRecord,
  InconsistencyAlert,
  IntegrationConnectionRecord,
  IntegrationServiceId,
  IntegrationStatus,
  InterviewStepQuestion,
  LandingPageFaqItem,
  LandingPageRecord,
  LandingPageStatus,
  LanguageCode,
  LeadCapitalState,
  LeadCategory,
  LeadCommunicationEntry,
  LeadConfidenceLevel,
  LeadScoringWeights,
  MarketReportRecord,
  OperationalMemoryEntry,
  OpportunityRecord,
  OpportunityStatus,
  OpportunityType,
  OrgMemberStatus,
  OrgRole,
  OrgSubscriptionRecord,
  OrganizationInvitationRecord,
  OrganizationLeadRecord,
  OrganizationMemberRecord,
  OrganizationRecord,
  PrePublishSimulation,
  ProactiveRecommendation,
  PublicFunnelRecord,
  PublicFunnelType,
  PublicSubmissionRecord,
  SectorConfigRecord,
  SmartFormRecord,
  UserOrgMembershipRecord,
  UserProfileMode,
  UserProfileRecord,
} from '../types/gelob';

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

function sanitizeId(raw: string, fallbackPrefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
  if (cleaned && VALID_ID_REGEX.test(cleaned)) {
    return cleaned;
  }
  return `${fallbackPrefix}_${Date.now()}`;
}

function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return sanitizeId(`${prefix}_${Date.now()}_${rand}`, prefix);
}

function clampString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function ensureMinString(value: string, minLen: number, fallback: string, maxLen: number): string {
  const cleaned = clampString(value || '', maxLen);
  return cleaned.length >= minLen ? cleaned : clampString(fallback, maxLen);
}

const VALID_CURRENCIES: CurrencyCode[] = ['USD', 'ARS', 'EUR', 'MXN', 'BRL'];
const VALID_AGENT_TYPES: AgentType[] = [
  'director_general',
  'investigacion',
  'competencia',
  'estrategia_comercial',
  'google_ads',
  'meta_ads',
  'media_buyer',
  'segmentacion',
  'captacion',
  'calificacion',
  'capacidad_economica',
  'ventas_conversion',
  'copywriter',
  'diseno_creativo',
  'video_audiovisual',
  'landing_pages',
  'seo',
  'datos_metricas',
  'atribucion',
  'automatizaciones',
  'crm_admin',
  'remarketing',
  'cumplimiento_politicas',
  'creatividad',
  'rentabilidad',
];

function safeCurrency(val: string | undefined, fallback: CurrencyCode = 'USD'): CurrencyCode {
  const upper = (val || '').trim().toUpperCase() as CurrencyCode;
  return VALID_CURRENCIES.includes(upper) ? upper : fallback;
}

function safeCreativeFormat(val: string | undefined): AdCreativeRecord['format'] {
  const lower = (val || '').trim().toLowerCase();
  if (lower === 'feed' || lower === 'reels' || lower === 'carrusel' || lower === 'whatsapp') {
    return lower;
  }
  if (lower.includes('reel') || lower.includes('video')) return 'reels';
  if (lower.includes('carrusel') || lower.includes('carousel')) return 'carrusel';
  if (lower.includes('whatsapp')) return 'whatsapp';
  return 'feed';
}

const VALID_CAMPAIGN_CHANNELS: AdCampaignRecord['channel'][] = [
  'meta_facebook',
  'meta_instagram',
  'meta_whatsapp',
  'formulario_web',
  'google_search',
  'google_display',
  'google_youtube',
  'google_pmax',
  'google_shopping',
  'tiktok_ads',
  'linkedin_ads',
  'email_marketing',
];

function safeCampaignChannel(val: string | undefined): AdCampaignRecord['channel'] {
  const lower = (val || '').trim().toLowerCase() as AdCampaignRecord['channel'];
  if (VALID_CAMPAIGN_CHANNELS.includes(lower)) {
    return lower;
  }
  if (lower.includes('facebook')) return 'meta_facebook';
  if (lower.includes('whatsapp')) return 'meta_whatsapp';
  if (lower.includes('youtube')) return 'google_youtube';
  if (lower.includes('pmax') || lower.includes('max')) return 'google_pmax';
  if (lower.includes('shopping')) return 'google_shopping';
  if (lower.includes('display')) return 'google_display';
  if (lower.includes('google') || lower.includes('search')) return 'google_search';
  if (lower.includes('tiktok')) return 'tiktok_ads';
  if (lower.includes('linkedin')) return 'linkedin_ads';
  if (lower.includes('email')) return 'email_marketing';
  if (lower.includes('form') || lower.includes('web')) return 'formulario_web';
  return 'meta_instagram';
}

function safeAgentType(val: string | undefined): AgentType {
  const norm = (val || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s-]+/g, '_') as AgentType;
  return VALID_AGENT_TYPES.includes(norm) ? norm : 'datos_metricas';
}

function formatTimestamp(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') {
    return value;
  }
  return '';
}

export interface LoadedOrgBundle {
  organization: OrganizationRecord;
  members: OrganizationMemberRecord[];
  invitations: OrganizationInvitationRecord[];
  auditLogs: AuditLogRecord[];
  primaryBriefDraft: CommercialGoalDraft | null;
  primaryAssistantPlan: AssistantPlanRecord | null;
  marketReports: MarketReportRecord[];
  sectorConfigs: SectorConfigRecord[];
  leads: OrganizationLeadRecord[];
  adCreatives: AdCreativeRecord[];
  campaigns: AdCampaignRecord[];
  captures: CaptureEntryRecord[];
  automationRules: AutomationRuleRecord[];
  approvalQueue: ApprovalQueueItemRecord[];
  governanceSettings: GovernanceSettingsRecord | null;
  integrations: IntegrationConnectionRecord[];
  subscription: OrgSubscriptionRecord | null;
  franchiseDossiers: FranchiseDossierRecord[];
  opportunities: OpportunityRecord[];
  smartForms: SmartFormRecord[];
  landingPages: LandingPageRecord[];
  experienceSessions: ExperienceSessionRecord[];
  directorPlaybooks: DirectorPlaybookRecord[];
  abExperiments: AbExperimentRecord[];
  documentAnalyses: DocumentAnalysisRecord[];
  publicSubmissions: PublicSubmissionRecord[];
  currentMember: OrganizationMemberRecord | null;
}

export async function syncSignedInUserProfile(
  user: User,
  preferredMode: UserProfileMode,
): Promise<UserProfileRecord> {
  const uid = user.uid;
  const userPath = `users/${uid}`;
  const piiPath = `users/${uid}/private/pii`;
  const safeDisplayName = clampString(user.displayName || user.email?.split('@')[0] || 'Usuario GELOB', 100);
  const safeEmail = clampString((user.email || 'sin-correo@gelob.local').toLowerCase(), 180);

  let profileData: UserProfileRecord;

  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);

    if (!snap.exists()) {
      const payload = {
        uid,
        displayName: safeDisplayName,
        defaultProfileMode: preferredMode,
        activeOrganizationId: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(userRef, payload);
      profileData = {
        uid,
        displayName: safeDisplayName,
        defaultProfileMode: preferredMode,
        activeOrganizationId: '',
      };
    } else {
      const raw = snap.data();
      profileData = {
        uid: String(raw.uid || uid),
        displayName: String(raw.displayName || safeDisplayName),
        defaultProfileMode:
          raw.defaultProfileMode === 'empresa' ? 'empresa' : 'emprendedor',
        activeOrganizationId: String(raw.activeOrganizationId || ''),
        createdAt: formatTimestamp(raw.createdAt),
        updatedAt: formatTimestamp(raw.updatedAt),
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  try {
    const piiRef = doc(db, 'users', uid, 'private', 'pii');
    const piiSnap = await getDoc(piiRef);
    if (!piiSnap.exists()) {
      await setDoc(piiRef, {
        uid,
        email: safeEmail,
        emailVerified: Boolean(user.emailVerified),
        updatedAt: serverTimestamp(),
      });
    } else {
      const current = piiSnap.data();
      if (
        current.email !== safeEmail ||
        Boolean(current.emailVerified) !== Boolean(user.emailVerified)
      ) {
        await updateDoc(piiRef, {
          email: safeEmail,
          emailVerified: Boolean(user.emailVerified),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, piiPath);
  }

  return profileData!;
}

export async function updateUserActivePreferences(
  uid: string,
  updates: {
    defaultProfileMode?: UserProfileMode;
    activeOrganizationId?: string;
    displayName?: string;
  },
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.defaultProfileMode) {
      payload.defaultProfileMode = updates.defaultProfileMode;
    }
    if (typeof updates.activeOrganizationId === 'string') {
      payload.activeOrganizationId = updates.activeOrganizationId.slice(0, 128);
    }
    if (typeof updates.displayName === 'string' && updates.displayName.trim()) {
      payload.displayName = clampString(updates.displayName, 100);
    }
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listUserOrganizations(
  uid: string,
): Promise<UserOrgMembershipRecord[]> {
  const path = `userMemberships/${uid}/orgs`;
  try {
    const q = query(collection(db, 'userMemberships', uid, 'orgs'), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        orgId: String(data.orgId || d.id),
        orgName: String(data.orgName || 'Organización'),
        role: (data.role as OrgRole) || 'viewer',
        mode: data.mode === 'empresa' ? 'empresa' : 'emprendedor',
        joinedAt: formatTimestamp(data.joinedAt),
        updatedAt: formatTimestamp(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createOrganizationAtomic(params: {
  user: User;
  name: string;
  mode: UserProfileMode;
  defaultCurrency: CurrencyCode;
  defaultLanguage: LanguageCode;
  brandsCount: number;
  branchesCount: number;
}): Promise<string> {
  const orgId = generateId('org');
  const logId = generateId('log');
  const uid = params.user.uid;
  const safeOrgName = clampString(params.name, 120);
  const safeDisplayName = clampString(
    params.user.displayName || params.user.email?.split('@')[0] || 'Propietario',
    100,
  );
  const safeEmail = clampString((params.user.email || '').toLowerCase(), 180);

  const batch = writeBatch(db);

  batch.set(doc(db, 'organizations', orgId), {
    id: orgId,
    name: safeOrgName,
    ownerId: uid,
    mode: params.mode,
    defaultCurrency: params.defaultCurrency,
    defaultLanguage: params.defaultLanguage,
    brandsCount: Math.max(1, Math.min(500, Math.floor(params.brandsCount))),
    branchesCount: Math.max(1, Math.min(2000, Math.floor(params.branchesCount))),
    isolationStatus: 'aislado_gelob',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'organizations', orgId, 'members', uid), {
    uid,
    orgId,
    displayName: safeDisplayName,
    email: safeEmail,
    role: 'owner',
    status: 'active',
    canApproveSpend: true,
    sourceInviteId: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'userMemberships', uid, 'orgs', orgId), {
    orgId,
    orgName: safeOrgName,
    role: 'owner',
    mode: params.mode,
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'organizations', orgId, 'auditLogs', logId), {
    id: logId,
    orgId,
    actorUid: uid,
    actorEmail: safeEmail,
    action: 'org.created',
    targetId: orgId,
    summary: clampString(`Organización "${safeOrgName}" creada en modo ${params.mode}.`, 300),
    createdAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', uid), {
    activeOrganizationId: orgId,
    defaultProfileMode: params.mode,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return orgId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `organizations/${orgId}`);
  }
}

export async function loadOrganizationBundle(
  orgId: string,
  uid: string,
): Promise<LoadedOrgBundle | null> {
  const orgPath = `organizations/${orgId}`;
  let organization: OrganizationRecord;

  try {
    const orgSnap = await getDoc(doc(db, 'organizations', orgId));
    if (!orgSnap.exists()) {
      return null;
    }
    const raw = orgSnap.data();
    organization = {
      id: String(raw.id || orgId),
      name: String(raw.name || ''),
      ownerId: String(raw.ownerId || ''),
      mode: raw.mode === 'empresa' ? 'empresa' : 'emprendedor',
      defaultCurrency: (raw.defaultCurrency as CurrencyCode) || 'USD',
      defaultLanguage: (raw.defaultLanguage as LanguageCode) || 'es',
      brandsCount: Number(raw.brandsCount || 1),
      branchesCount: Number(raw.branchesCount || 1),
      isolationStatus: 'aislado_gelob',
      createdAt: formatTimestamp(raw.createdAt),
      updatedAt: formatTimestamp(raw.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, orgPath);
  }

  let members: OrganizationMemberRecord[] = [];
  try {
    const membersSnap = await getDocs(
      query(collection(db, 'organizations', orgId, 'members'), limit(50)),
    );
    members = membersSnap.docs.map((d) => {
      const raw = d.data();
      return {
        uid: String(raw.uid || d.id),
        orgId: String(raw.orgId || orgId),
        displayName: String(raw.displayName || ''),
        email: String(raw.email || ''),
        role: (raw.role as OrgRole) || 'viewer',
        status: (raw.status as OrgMemberStatus) || 'active',
        canApproveSpend: Boolean(raw.canApproveSpend),
        sourceInviteId: String(raw.sourceInviteId || ''),
        createdAt: formatTimestamp(raw.createdAt),
        updatedAt: formatTimestamp(raw.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `organizations/${orgId}/members`);
  }

  const currentMember = members.find((m) => m.uid === uid) ?? null;
  const isAdmin =
    currentMember?.role === 'owner' || currentMember?.role === 'admin';

  let invitations: OrganizationInvitationRecord[] = [];
  if (isAdmin) {
    try {
      const invSnap = await getDocs(
        query(collection(db, 'organizations', orgId, 'invitations'), limit(30)),
      );
      invitations = invSnap.docs.map((d) => {
        const raw = d.data();
        return {
          id: String(raw.id || d.id),
          orgId: String(raw.orgId || orgId),
          orgName: String(raw.orgName || organization.name),
          email: String(raw.email || ''),
          role: (raw.role as Exclude<OrgRole, 'owner'>) || 'viewer',
          canApproveSpend: Boolean(raw.canApproveSpend),
          invitedByUid: String(raw.invitedByUid || ''),
          status: raw.status || 'pending',
          createdAt: formatTimestamp(raw.createdAt),
          updatedAt: formatTimestamp(raw.updatedAt),
        };
      });
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.LIST,
        `organizations/${orgId}/invitations`,
      );
    }
  }

  let auditLogs: AuditLogRecord[] = [];
  try {
    const logsSnap = await getDocs(
      query(
        collection(db, 'organizations', orgId, 'auditLogs'),
        orderBy('createdAt', 'desc'),
        limit(25),
      ),
    );
    auditLogs = logsSnap.docs.map((d) => {
      const raw = d.data();
      return {
        id: String(raw.id || d.id),
        orgId: String(raw.orgId || orgId),
        actorUid: String(raw.actorUid || ''),
        actorEmail: String(raw.actorEmail || ''),
        action: String(raw.action || ''),
        targetId: String(raw.targetId || ''),
        summary: String(raw.summary || ''),
        createdAt: formatTimestamp(raw.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.LIST,
      `organizations/${orgId}/auditLogs`,
    );
  }

  let primaryBriefDraft: CommercialGoalDraft | null = null;
  try {
    const draftSnap = await getDoc(
      doc(db, 'organizations', orgId, 'briefDrafts', 'primary'),
    );
    if (draftSnap.exists()) {
      const raw = draftSnap.data();
      primaryBriefDraft = {
        id: String(raw.id || 'primary'),
        profileMode: raw.profileMode === 'empresa' ? 'empresa' : 'emprendedor',
        offeringName: String(raw.offeringName || ''),
        sectorId: String(raw.sectorId || 'inmobiliario'),
        customSectorName: String(raw.customSectorName || ''),
        locationScope: String(raw.locationScope || ''),
        currency: (raw.currency as CurrencyCode) || 'USD',
        estimatedTicket: String(raw.estimatedTicket || ''),
        budgetMin: String(raw.budgetMin || ''),
        budgetMax: String(raw.budgetMax || ''),
        useBudgetRange: Boolean(raw.useBudgetRange),
        commercialObjective: String(raw.commercialObjective || ''),
        updatedAt: formatTimestamp(raw.updatedAt),
      };
    }
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.GET,
      `organizations/${orgId}/briefDrafts/primary`,
    );
  }

  let primaryAssistantPlan: AssistantPlanRecord | null = null;
  try {
    const planSnap = await getDoc(
      doc(db, 'organizations', orgId, 'assistantPlans', 'primary'),
    );
    if (planSnap.exists()) {
      const raw = planSnap.data();
      primaryAssistantPlan = {
        id: String(raw.id || 'primary'),
        orgId: String(raw.orgId || orgId),
        createdByUid: String(raw.createdByUid || ''),
        profileMode: raw.profileMode === 'empresa' ? 'empresa' : 'emprendedor',
        modelUsed: String(raw.modelUsed || 'gemini-4-hydrogen'),
        planPayload: raw.planPayload as AssistantPlanPayload,
        followUpAnswers: Array.isArray(raw.followUpAnswers)
          ? (raw.followUpAnswers as AssistantFollowUpAnswer[])
          : [],
        approvedIds: Array.isArray(raw.approvedIds)
          ? (raw.approvedIds as string[])
          : [],
        rejectedIds: Array.isArray(raw.rejectedIds)
          ? (raw.rejectedIds as string[])
          : [],
        createdAt: formatTimestamp(raw.createdAt),
        updatedAt: formatTimestamp(raw.updatedAt),
      };
    }
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.GET,
      `organizations/${orgId}/assistantPlans/primary`,
    );
  }

  // Phase 4-10 & Franchise Dossiers parallel bounded loading
  const [
    reportsSnap,
    sectorsSnap,
    leadsSnap,
    creativesSnap,
    campaignsSnap,
    capturesSnap,
    rulesSnap,
    queueSnap,
    governanceSnap,
    integrationsSnap,
    subSnap,
    dossiersSnap,
    opportunitiesSnap,
    smartFormsSnap,
    landingPagesSnap,
    experienceSessionsSnap,
    directorPlaybooksSnap,
    abExperimentsSnap,
    documentAnalysesSnap,
    publicSubmissionsSnap,
  ] = await Promise.all([
    getDocs(
      query(
        collection(db, 'organizations', orgId, 'marketReports'),
        orderBy('createdAt', 'desc'),
        limit(15),
      ),
    ),
    getDocs(query(collection(db, 'organizations', orgId, 'sectorConfigs'), limit(25))),
    getDocs(
      query(
        collection(db, 'organizations', orgId, 'leads'),
        orderBy('createdAt', 'desc'),
        limit(300),
      ),
    ),
    getDocs(
      query(
        collection(db, 'organizations', orgId, 'adCreatives'),
        orderBy('createdAt', 'desc'),
        limit(40),
      ),
    ),
    getDocs(
      query(
        collection(db, 'organizations', orgId, 'campaigns'),
        orderBy('createdAt', 'desc'),
        limit(40),
      ),
    ),
    getDocs(
      query(
        collection(db, 'organizations', orgId, 'captures'),
        orderBy('createdAt', 'desc'),
        limit(150),
      ),
    ),
    getDocs(query(collection(db, 'organizations', orgId, 'automationRules'), limit(25))),
    getDocs(
      query(
        collection(db, 'organizations', orgId, 'approvalQueue'),
        orderBy('createdAt', 'desc'),
        limit(40),
      ),
    ),
    getDoc(doc(db, 'organizations', orgId, 'governanceSettings', 'current')),
    getDocs(query(collection(db, 'organizations', orgId, 'integrations'), limit(25))),
    getDoc(doc(db, 'organizations', orgId, 'subscriptions', 'current')),
    getDocs(
      query(
        collection(db, 'organizations', orgId, 'franchiseDossiers'),
        orderBy('createdAt', 'desc'),
        limit(30),
      ),
    ),
    getDocs(
      query(
        collection(db, 'organizations', orgId, 'opportunities'),
        orderBy('createdAt', 'desc'),
        limit(40),
      ),
    ),
    getDocs(
      query(
        collection(db, 'organizations', orgId, 'smartForms'),
        orderBy('createdAt', 'desc'),
        limit(30),
      ),
    ),
    getDocs(
      query(
        collection(db, 'organizations', orgId, 'landingPages'),
        orderBy('createdAt', 'desc'),
        limit(30),
      ),
    ),
    getDocs(
      query(
        collection(db, 'organizations', orgId, 'experienceSessions'),
        orderBy('updatedAt', 'desc'),
        limit(20),
      ),
    ),
    getDocs(
      query(
        collection(db, 'organizations', orgId, 'directorPlaybooks'),
        orderBy('updatedAt', 'desc'),
        limit(15),
      ),
    ),
    getDocs(
      query(
        collection(db, 'organizations', orgId, 'abExperiments'),
        orderBy('updatedAt', 'desc'),
        limit(25),
      ),
    ),
    getDocs(
      query(
        collection(db, 'organizations', orgId, 'documentAnalyses'),
        orderBy('createdAt', 'desc'),
        limit(30),
      ),
    ),
    getDocs(
      query(
        collection(db, 'organizations', orgId, 'publicSubmissions'),
        orderBy('createdAt', 'desc'),
        limit(50),
      ),
    ),
  ]);

  const marketReports: MarketReportRecord[] = reportsSnap.docs.map((d) => {
    const raw = d.data();
    return {
      id: String(raw.id || d.id),
      orgId: String(raw.orgId || orgId),
      createdByUid: String(raw.createdByUid || ''),
      sectorName: String(raw.sectorName || ''),
      locationScope: String(raw.locationScope || ''),
      priceReference: String(raw.priceReference || ''),
      summary: String(raw.summary || ''),
      confirmedFacts: Array.isArray(raw.confirmedFacts) ? raw.confirmedFacts : [],
      aiEstimates: Array.isArray(raw.aiEstimates) ? raw.aiEstimates : [],
      competitors: Array.isArray(raw.competitors) ? raw.competitors : [],
      opportunities: Array.isArray(raw.opportunities) ? raw.opportunities : [],
      sources: Array.isArray(raw.sources) ? raw.sources : [],
      createdAt: formatTimestamp(raw.createdAt),
      updatedAt: formatTimestamp(raw.updatedAt),
    };
  });

  const sectorConfigs: SectorConfigRecord[] = sectorsSnap.docs.map((d) => {
    const raw = d.data();
    return {
      id: String(raw.id || d.id),
      orgId: String(raw.orgId || orgId),
      createdByUid: String(raw.createdByUid || ''),
      name: String(raw.name || ''),
      category: String(raw.category || ''),
      qualificationAxes: Array.isArray(raw.qualificationAxes) ? raw.qualificationAxes : [],
      progressiveQuestions: Array.isArray(raw.progressiveQuestions)
        ? raw.progressiveQuestions
        : [],
      useBudgetRange: Boolean(raw.useBudgetRange),
      minBudget: String(raw.minBudget || ''),
      maxBudget: String(raw.maxBudget || ''),
      disqualifiers: Array.isArray(raw.disqualifiers) ? raw.disqualifiers : [],
      subSectors: Array.isArray(raw.subSectors) ? raw.subSectors : undefined,
      createdAt: formatTimestamp(raw.createdAt),
      updatedAt: formatTimestamp(raw.updatedAt),
    };
  });

  const leads: OrganizationLeadRecord[] = leadsSnap.docs.map((d) => {
    const raw = d.data();
    return {
      id: String(raw.id || d.id),
      orgId: String(raw.orgId || orgId),
      createdByUid: String(raw.createdByUid || ''),
      fullName: String(raw.fullName || ''),
      email: String(raw.email || ''),
      phone: String(raw.phone || ''),
      sectorId: String(raw.sectorId || 'inmobiliario'),
      location: String(raw.location || ''),
      declaredBudget: Number(raw.declaredBudget || 0),
      currency: (raw.currency as CurrencyCode) || 'USD',
      urgency: raw.urgency || '30_dias',
      originChannel: raw.originChannel || 'manual',
      campaignId: String(raw.campaignId || ''),
      consentRecorded: Boolean(raw.consentRecorded),
      verificationStatus: raw.verificationStatus || 'declarado',
      pipelineStage: raw.pipelineStage || 'nuevo',
      closedRevenue: Number(raw.closedRevenue || 0),
      score: Number(raw.score || 0),
      priorityLabel: raw.priorityLabel || 'requiere_seguimiento',
      scoreBreakdown: Array.isArray(raw.scoreBreakdown) ? raw.scoreBreakdown : [],
      notes: String(raw.notes || ''),
      linkedOpportunityId: typeof raw.linkedOpportunityId === 'string' ? raw.linkedOpportunityId : undefined,
      capitalState: (raw.capitalState as LeadCapitalState) || undefined,
      leadCategory: (raw.leadCategory as LeadCategory) || undefined,
      meetsMandatoryRequirements:
        typeof raw.meetsMandatoryRequirements === 'boolean' ? raw.meetsMandatoryRequirements : undefined,
      disqualificationReason:
        typeof raw.disqualificationReason === 'string' ? raw.disqualificationReason : undefined,
      missingData: Array.isArray(raw.missingData) ? raw.missingData : undefined,
      confidenceLevel: (raw.confidenceLevel as LeadConfidenceLevel) || undefined,
      evaluatedAt: typeof raw.evaluatedAt === 'string' ? raw.evaluatedAt : undefined,
      interestNotes: typeof raw.interestNotes === 'string' ? raw.interestNotes : undefined,
      assignedToEmail: typeof raw.assignedToEmail === 'string' ? raw.assignedToEmail : undefined,
      nextAction: typeof raw.nextAction === 'string' ? raw.nextAction : undefined,
      nextActionDate: typeof raw.nextActionDate === 'string' ? raw.nextActionDate : undefined,
      tags: Array.isArray(raw.tags) ? raw.tags : undefined,
      communications: Array.isArray(raw.communications)
        ? (raw.communications as LeadCommunicationEntry[])
        : undefined,
      utmSource: typeof raw.utmSource === 'string' ? raw.utmSource : undefined,
      utmMedium: typeof raw.utmMedium === 'string' ? raw.utmMedium : undefined,
      utmCampaign: typeof raw.utmCampaign === 'string' ? raw.utmCampaign : undefined,
      utmContent: typeof raw.utmContent === 'string' ? raw.utmContent : undefined,
      fbclid: typeof raw.fbclid === 'string' ? raw.fbclid : undefined,
      gclid: typeof raw.gclid === 'string' ? raw.gclid : undefined,
      funnelId: typeof raw.funnelId === 'string' ? raw.funnelId : undefined,
      conversionSyncStatus:
        raw.conversionSyncStatus === 'meta_capi_enviada' ||
        raw.conversionSyncStatus === 'ga4_enviada' ||
        raw.conversionSyncStatus === 'lista_para_envio' ||
        raw.conversionSyncStatus === 'no_enviada'
          ? raw.conversionSyncStatus
          : undefined,
      conversionSyncedAt:
        typeof raw.conversionSyncedAt === 'string' ? raw.conversionSyncedAt : undefined,
      createdAt: formatTimestamp(raw.createdAt),
      updatedAt: formatTimestamp(raw.updatedAt),
    };
  });

  const adCreatives: AdCreativeRecord[] = creativesSnap.docs.map((d) => {
    const raw = d.data();
    return {
      id: String(raw.id || d.id),
      orgId: String(raw.orgId || orgId),
      createdByUid: String(raw.createdByUid || ''),
      title: String(raw.title || ''),
      format: raw.format || 'feed',
      sectorName: String(raw.sectorName || ''),
      headline: String(raw.headline || ''),
      primaryCopy: String(raw.primaryCopy || ''),
      variantBCopy: String(raw.variantBCopy || ''),
      videoScript: String(raw.videoScript || ''),
      landingHeadline: String(raw.landingHeadline || ''),
      policyCheckStatus: raw.policyCheckStatus === 'observaciones' ? 'observaciones' : 'conforme',
      policyNotes: String(raw.policyNotes || ''),
      approvalStatus: raw.approvalStatus || 'pendiente_revision',
      createdAt: formatTimestamp(raw.createdAt),
      updatedAt: formatTimestamp(raw.updatedAt),
    };
  });

  const campaigns: AdCampaignRecord[] = campaignsSnap.docs.map((d) => {
    const raw = d.data();
    return {
      id: String(raw.id || d.id),
      orgId: String(raw.orgId || orgId),
      createdByUid: String(raw.createdByUid || ''),
      name: String(raw.name || ''),
      channel: safeCampaignChannel(raw.channel),
      metaAccountId: String(raw.metaAccountId || ''),
      creativeId: String(raw.creativeId || ''),
      dailyBudget: Number(raw.dailyBudget || 0),
      currency: (raw.currency as CurrencyCode) || 'USD',
      spendApproved: Boolean(raw.spendApproved),
      status: raw.status || 'borrador',
      recordedSpend: Number(raw.recordedSpend || 0),
      recordedClicks: Number(raw.recordedClicks || 0),
      recordedImpressions: Number(raw.recordedImpressions || 0),
      linkedOpportunityId:
        typeof raw.linkedOpportunityId === 'string' ? raw.linkedOpportunityId : undefined,
      targetKeywords: Array.isArray(raw.targetKeywords) ? raw.targetKeywords : undefined,
      negativeKeywords: Array.isArray(raw.negativeKeywords) ? raw.negativeKeywords : undefined,
      pixelOrConversionId:
        typeof raw.pixelOrConversionId === 'string' ? raw.pixelOrConversionId : undefined,
      capiEnabled: typeof raw.capiEnabled === 'boolean' ? raw.capiEnabled : undefined,
      createdAt: formatTimestamp(raw.createdAt),
      updatedAt: formatTimestamp(raw.updatedAt),
    };
  });

  const captures: CaptureEntryRecord[] = capturesSnap.docs.map((d) => {
    const raw = d.data();
    return {
      id: String(raw.id || d.id),
      orgId: String(raw.orgId || orgId),
      createdByUid: String(raw.createdByUid || ''),
      channel: raw.channel || 'formulario',
      senderName: String(raw.senderName || ''),
      contactInfo: String(raw.contactInfo || ''),
      messageSummary: String(raw.messageSummary || ''),
      assignedBranch: String(raw.assignedBranch || ''),
      linkedLeadId: String(raw.linkedLeadId || ''),
      leadScore: Number(raw.leadScore || 0),
      status: raw.status || 'nuevo',
      utmSource: typeof raw.utmSource === 'string' ? raw.utmSource : undefined,
      utmMedium: typeof raw.utmMedium === 'string' ? raw.utmMedium : undefined,
      utmCampaign: typeof raw.utmCampaign === 'string' ? raw.utmCampaign : undefined,
      utmContent: typeof raw.utmContent === 'string' ? raw.utmContent : undefined,
      fbclid: typeof raw.fbclid === 'string' ? raw.fbclid : undefined,
      gclid: typeof raw.gclid === 'string' ? raw.gclid : undefined,
      funnelId: typeof raw.funnelId === 'string' ? raw.funnelId : undefined,
      createdAt: formatTimestamp(raw.createdAt),
      updatedAt: formatTimestamp(raw.updatedAt),
    };
  });

  const automationRules: AutomationRuleRecord[] = rulesSnap.docs.map((d) => {
    const raw = d.data();
    return {
      id: String(raw.id || d.id),
      orgId: String(raw.orgId || orgId),
      createdByUid: String(raw.createdByUid || ''),
      agentType: raw.agentType || 'investigacion',
      title: String(raw.title || ''),
      triggerCondition: String(raw.triggerCondition || ''),
      requiresHumanApproval: Boolean(raw.requiresHumanApproval),
      involvesSpend: Boolean(raw.involvesSpend),
      enabled: Boolean(raw.enabled),
      createdAt: formatTimestamp(raw.createdAt),
      updatedAt: formatTimestamp(raw.updatedAt),
    };
  });

  const approvalQueue: ApprovalQueueItemRecord[] = queueSnap.docs.map((d) => {
    const raw = d.data();
    return {
      id: String(raw.id || d.id),
      orgId: String(raw.orgId || orgId),
      createdByUid: String(raw.createdByUid || ''),
      agentType: raw.agentType || 'investigacion',
      title: String(raw.title || ''),
      rationale: String(raw.rationale || ''),
      requiresSpendPermission: Boolean(raw.requiresSpendPermission),
      status: raw.status || 'pendiente',
      decidedByEmail: String(raw.decidedByEmail || ''),
      createdAt: formatTimestamp(raw.createdAt),
      updatedAt: formatTimestamp(raw.updatedAt),
    };
  });

  let governanceSettings: GovernanceSettingsRecord | null = null;
  if (governanceSnap.exists()) {
    const raw = governanceSnap.data();
    governanceSettings = {
      id: String(raw.id || 'current'),
      orgId: String(raw.orgId || orgId),
      updatedByUid: String(raw.updatedByUid || ''),
      updatedByEmail: String(raw.updatedByEmail || ''),
      autonomyMode: (raw.autonomyMode as AutonomyMode) || 'supervisado',
      globalEmergencyPause: Boolean(raw.globalEmergencyPause),
      dailySpendLimit: Number(raw.dailySpendLimit || 0),
      weeklySpendLimit: Number(raw.weeklySpendLimit || 0),
      monthlySpendLimit: Number(raw.monthlySpendLimit || 0),
      currency: (raw.currency as CurrencyCode) || 'USD',
      requireApprovalNewCampaigns: Boolean(raw.requireApprovalNewCampaigns ?? true),
      requireApprovalBudgetIncrease: Boolean(raw.requireApprovalBudgetIncrease ?? true),
      requireApprovalCommercialTerms: Boolean(raw.requireApprovalCommercialTerms ?? true),
      requireApprovalQualificationRules: Boolean(raw.requireApprovalQualificationRules ?? true),
      requireApprovalThirdPartyShare: Boolean(raw.requireApprovalThirdPartyShare ?? true),
      createdAt: formatTimestamp(raw.createdAt),
      updatedAt: formatTimestamp(raw.updatedAt),
    };
  }

  const integrations: IntegrationConnectionRecord[] = integrationsSnap.docs.map((d) => {
    const raw = d.data();
    return {
      id: String(raw.id || d.id),
      orgId: String(raw.orgId || orgId),
      updatedByUid: String(raw.updatedByUid || ''),
      serviceId: (raw.serviceId as IntegrationServiceId) || 'google_ads',
      serviceName: String(raw.serviceName || ''),
      accountLabel: String(raw.accountLabel || ''),
      accountEmail: String(raw.accountEmail || ''),
      status: (raw.status as IntegrationStatus) || 'pendiente_credenciales',
      grantedScopes: Array.isArray(raw.grantedScopes) ? raw.grantedScopes : [],
      dependentModules: Array.isArray(raw.dependentModules) ? raw.dependentModules : [],
      lastSyncSummary: String(raw.lastSyncSummary || ''),
      lastError: String(raw.lastError || ''),
      tokenExpiresAt: String(raw.tokenExpiresAt || ''),
      createdAt: formatTimestamp(raw.createdAt),
      updatedAt: formatTimestamp(raw.updatedAt),
    };
  });

  let subscription: OrgSubscriptionRecord | null = null;
  if (subSnap.exists()) {
    const raw = subSnap.data();
    subscription = {
      id: String(raw.id || 'current'),
      orgId: String(raw.orgId || orgId),
      updatedByUid: String(raw.updatedByUid || ''),
      planTier: raw.planTier || 'emprendedor_inicial',
      billingCurrency: (raw.billingCurrency as CurrencyCode) || 'USD',
      billingCycle: raw.billingCycle === 'anual' ? 'anual' : 'mensual',
      createdAt: formatTimestamp(raw.createdAt),
      updatedAt: formatTimestamp(raw.updatedAt),
    };
  }

  const franchiseDossiers: FranchiseDossierRecord[] = dossiersSnap.docs.map((d) => {
    const raw = d.data();
    return {
      id: String(raw.id || d.id),
      orgId: String(raw.orgId || orgId),
      createdByUid: String(raw.createdByUid || ''),
      franchiseName: String(raw.franchiseName || ''),
      sourceFileName: String(raw.sourceFileName || ''),
      detectedSectorId: String(raw.detectedSectorId || 'franquicias'),
      detectedSectorName: String(raw.detectedSectorName || ''),
      detectedSubSector: String(raw.detectedSubSector || ''),
      currency: (raw.currency as CurrencyCode) || 'USD',
      investmentMin: String(raw.investmentMin || ''),
      investmentMax: String(raw.investmentMax || ''),
      territoryScope: String(raw.territoryScope || ''),
      valueProposition: String(raw.valueProposition || ''),
      idealInvestorProfile: String(raw.idealInvestorProfile || ''),
      disqualificationSignals: Array.isArray(raw.disqualificationSignals)
        ? raw.disqualificationSignals
        : [],
      qualificationQuestions: Array.isArray(raw.qualificationQuestions)
        ? raw.qualificationQuestions
        : [],
      campaignPackage: raw.campaignPackage,
      linkedCreativeId: String(raw.linkedCreativeId || ''),
      linkedCampaignId: String(raw.linkedCampaignId || ''),
      createdAt: formatTimestamp(raw.createdAt),
      updatedAt: formatTimestamp(raw.updatedAt),
    };
  });

  const opportunities: OpportunityRecord[] = opportunitiesSnap.docs.map((d) => {
    const raw = d.data();
    return {
      id: String(raw.id || d.id),
      orgId: String(raw.orgId || orgId),
      createdByUid: String(raw.createdByUid || ''),
      title: String(raw.title || ''),
      opportunityType: (raw.opportunityType as OpportunityType) || 'producto',
      sectorId: String(raw.sectorId || 'inmobiliario'),
      subSector: String(raw.subSector || ''),
      locationScope: String(raw.locationScope || ''),
      currency: safeCurrency(raw.currency),
      salePrice: Number(raw.salePrice || 0),
      initialInvestment: Number(raw.initialInvestment || 0),
      mandatoryMinimumCapital: Number(raw.mandatoryMinimumCapital || 0),
      maximumInvestment: Number(raw.maximumInvestment || 0),
      additionalCosts: String(raw.additionalCosts || ''),
      setupCosts: String(raw.setupCosts || ''),
      operatingExpensesEstimated: String(raw.operatingExpensesEstimated || ''),
      financingAvailable: Boolean(raw.financingAvailable),
      financingConditions: String(raw.financingConditions || ''),
      mandatoryRequirements: Array.isArray(raw.mandatoryRequirements) ? raw.mandatoryRequirements : [],
      negotiableRequirements: Array.isArray(raw.negotiableRequirements) ? raw.negotiableRequirements : [],
      desirableRequirements: Array.isArray(raw.desirableRequirements) ? raw.desirableRequirements : [],
      availabilityStatus: String(raw.availabilityStatus || ''),
      commercialConditions: String(raw.commercialConditions || ''),
      documentationSummary: String(raw.documentationSummary || ''),
      mediaReferences: Array.isArray(raw.mediaReferences) ? raw.mediaReferences : [],
      linkedDossierId: String(raw.linkedDossierId || ''),
      customScoringWeights:
        raw.customScoringWeights && typeof raw.customScoringWeights === 'object'
          ? (raw.customScoringWeights as LeadScoringWeights)
          : undefined,
      sourceDocumentAnalysisId:
        typeof raw.sourceDocumentAnalysisId === 'string'
          ? raw.sourceDocumentAnalysisId
          : undefined,
      sourceProvenanceSummary:
        typeof raw.sourceProvenanceSummary === 'string'
          ? raw.sourceProvenanceSummary
          : undefined,
      status: (raw.status as OpportunityStatus) || 'activa',
      createdAt: formatTimestamp(raw.createdAt),
      updatedAt: formatTimestamp(raw.updatedAt),
    };
  });

  const smartForms: SmartFormRecord[] = smartFormsSnap.docs.map((d) => {
    const raw = d.data();
    return {
      id: String(raw.id || d.id),
      orgId: String(raw.orgId || orgId),
      createdByUid: String(raw.createdByUid || ''),
      title: String(raw.title || ''),
      linkedOpportunityId: String(raw.linkedOpportunityId || ''),
      sectorId: String(raw.sectorId || 'inmobiliario'),
      showMinimumInvestment: Boolean(raw.showMinimumInvestment),
      minimumInvestmentDisplay: String(raw.minimumInvestmentDisplay || ''),
      introMessage: String(raw.introMessage || ''),
      questions: Array.isArray(raw.questions) ? raw.questions : [],
      conditionalRules: Array.isArray(raw.conditionalRules) ? raw.conditionalRules : [],
      requireEmailValidation: Boolean(raw.requireEmailValidation ?? true),
      requirePhoneValidation: Boolean(raw.requirePhoneValidation ?? true),
      active: Boolean(raw.active ?? true),
      submissionsCount: Number(raw.submissionsCount || 0),
      createdAt: formatTimestamp(raw.createdAt),
      updatedAt: formatTimestamp(raw.updatedAt),
    };
  });

  const landingPages: LandingPageRecord[] = landingPagesSnap.docs.map((d) => {
    const raw = d.data();
    return {
      id: String(raw.id || d.id),
      orgId: String(raw.orgId || orgId),
      createdByUid: String(raw.createdByUid || ''),
      title: String(raw.title || ''),
      linkedOpportunityId: String(raw.linkedOpportunityId || ''),
      linkedFormId: String(raw.linkedFormId || ''),
      headline: String(raw.headline || ''),
      subheadline: String(raw.subheadline || ''),
      heroCtaText: String(raw.heroCtaText || ''),
      valueBullets: Array.isArray(raw.valueBullets) ? raw.valueBullets : [],
      requirementsSummary: String(raw.requirementsSummary || ''),
      faqItems: Array.isArray(raw.faqItems) ? (raw.faqItems as LandingPageFaqItem[]) : [],
      variantBHeadline: String(raw.variantBHeadline || ''),
      ga4MeasurementId: String(raw.ga4MeasurementId || ''),
      metaPixelId: String(raw.metaPixelId || ''),
      status: (raw.status as LandingPageStatus) || 'borrador',
      htmlPreview: String(raw.htmlPreview || ''),
      createdAt: formatTimestamp(raw.createdAt),
      updatedAt: formatTimestamp(raw.updatedAt),
    };
  });

  const experienceSessions: ExperienceSessionRecord[] = experienceSessionsSnap.docs.map((d) => {
    const raw = d.data();
    const expProfile =
      raw.experienceProfile === 'empresa' ||
      raw.experienceProfile === 'agencia' ||
      raw.experienceProfile === 'inversor'
        ? (raw.experienceProfile as ExperienceProfileMode)
        : 'emprendedor';
    return {
      id: String(raw.id || d.id),
      orgId: String(raw.orgId || orgId),
      createdByUid: String(raw.createdByUid || ''),
      experienceProfile: expProfile,
      currentStep: Math.max(1, Math.min(5, Number(raw.currentStep || 1))),
      goalInput: String(raw.goalInput || ''),
      detectedType: (raw.detectedType as OpportunityType) || 'otro',
      detectedSectorId: String(raw.detectedSectorId || 'personalizado'),
      detectedSectorName: String(raw.detectedSectorName || ''),
      currency: safeCurrency(raw.currency),
      interviewQuestions: Array.isArray(raw.interviewQuestions)
        ? (raw.interviewQuestions as InterviewStepQuestion[])
        : [],
      dynamicFilters: Array.isArray(raw.dynamicFilters)
        ? (raw.dynamicFilters as DynamicFilterRule[])
        : [],
      inconsistencies: Array.isArray(raw.inconsistencies)
        ? (raw.inconsistencies as InconsistencyAlert[])
        : [],
      memoryEntries: Array.isArray(raw.memoryEntries)
        ? (raw.memoryEntries as OperationalMemoryEntry[])
        : [],
      simulation: (raw.simulation as PrePublishSimulation | null) ?? null,
      proactiveRecommendations: Array.isArray(raw.proactiveRecommendations)
        ? (raw.proactiveRecommendations as ProactiveRecommendation[])
        : [],
      linkedOpportunityId: String(raw.linkedOpportunityId || ''),
      linkedFormId: String(raw.linkedFormId || ''),
      linkedCampaignId: String(raw.linkedCampaignId || ''),
      status: (raw.status as ExperienceSessionStatus) || 'en_progreso',
      createdAt: formatTimestamp(raw.createdAt),
      updatedAt: formatTimestamp(raw.updatedAt),
    };
  });

  const directorPlaybooks: DirectorPlaybookRecord[] = directorPlaybooksSnap.docs.map((d) => {
    const raw = d.data();
    const depth =
      raw.depthLevel === 'detallada' || raw.depthLevel === 'avanzada'
        ? (raw.depthLevel as DirectorDepthLevel)
        : 'sencilla';
    return {
      id: String(raw.id || d.id),
      orgId: String(raw.orgId || orgId),
      createdByUid: String(raw.createdByUid || ''),
      title: String(raw.title || ''),
      linkedOpportunityId: String(raw.linkedOpportunityId || ''),
      offeringSummary: String(raw.offeringSummary || ''),
      targetLocation: String(raw.targetLocation || ''),
      currency: safeCurrency(raw.currency),
      depthLevel: depth,
      diagnostic: (raw.diagnostic as DirectorDiagnosticReport | null) ?? null,
      campaignChoices: Array.isArray(raw.campaignChoices)
        ? (raw.campaignChoices as DirectorCampaignFormatOption[])
        : [],
      technicalConfig: (raw.technicalConfig as DirectorTechnicalConfig | null) ?? null,
      destinationPlan: (raw.destinationPlan as DirectorDestinationPlan | null) ?? null,
      budgetProtection: (raw.budgetProtection as DirectorBudgetProtection | null) ?? null,
      competitorResearch: (raw.competitorResearch as DirectorCompetitorResearch | null) ?? null,
      qaChecklist: Array.isArray(raw.qaChecklist) ? (raw.qaChecklist as DirectorQaItem[]) : [],
      qaCriticalAuthorizedOverride: Boolean(raw.qaCriticalAuthorizedOverride),
      qaOverrideReason: String(raw.qaOverrideReason || ''),
      tutorAlerts: Array.isArray(raw.tutorAlerts) ? (raw.tutorAlerts as DirectorTutorAlert[]) : [],
      platformUpdates: Array.isArray(raw.platformUpdates)
        ? (raw.platformUpdates as PlatformPolicyUpdateItem[])
        : [],
      campaignStages: Array.isArray(raw.campaignStages)
        ? (raw.campaignStages as CampaignStageEntry[])
        : [],
      createdAt: formatTimestamp(raw.createdAt),
      updatedAt: formatTimestamp(raw.updatedAt),
    };
  });

  const abExperiments: AbExperimentRecord[] = abExperimentsSnap.docs.map((d) => {
    const raw = d.data();
    const defaultVar = (labelFallback: string): AbExperimentVariantStats => ({
      label: labelFallback,
      creativeOrCopySummary: '',
      spend: 0,
      impressions: 0,
      clicks: 0,
      totalLeads: 0,
      qualifiedLeads: 0,
      premiumLeads: 0,
      closedSales: 0,
      revenue: 0,
    });
    return {
      id: String(raw.id || d.id),
      orgId: String(raw.orgId || orgId),
      createdByUid: String(raw.createdByUid || ''),
      name: String(raw.name || ''),
      linkedOpportunityId: String(raw.linkedOpportunityId || ''),
      channel: safeCampaignChannel(raw.channel),
      hypothesis: String(raw.hypothesis || ''),
      variableTested: (raw.variableTested as AbExperimentVariable) || 'texto',
      primaryGoal: (raw.primaryGoal as AbExperimentMetricGoal) || 'leads_calificados',
      minBudgetRequired: Number(raw.minBudgetRequired || 0),
      currency: safeCurrency(raw.currency),
      variantA: (raw.variantA as AbExperimentVariantStats) ?? defaultVar('Variante A'),
      variantB: (raw.variantB as AbExperimentVariantStats) ?? defaultVar('Variante B'),
      winningVariant:
        raw.winningVariant === 'A' ||
        raw.winningVariant === 'B' ||
        raw.winningVariant === 'empate'
          ? raw.winningVariant
          : 'insuficiente',
      learningSummary: String(raw.learningSummary || ''),
      recommendedAction: String(raw.recommendedAction || ''),
      status: (raw.status as AbExperimentStatus) || 'borrador',
      createdAt: formatTimestamp(raw.createdAt),
      updatedAt: formatTimestamp(raw.updatedAt),
    };
  });

  const documentAnalyses: DocumentAnalysisRecord[] = documentAnalysesSnap.docs.map((d) => {
    const raw = d.data();
    const rev = raw.reviewStatus;
    const reviewStatus: DocumentReviewStatus =
      rev === 'aprobado' || rev === 'aplicado' ? rev : 'pendiente_revision';
    return {
      id: String(raw.id || d.id),
      orgId: String(raw.orgId || orgId),
      createdByUid: String(raw.createdByUid || ''),
      title: String(raw.title || ''),
      versionNumber: Math.max(1, Number(raw.versionNumber || 1)),
      parentAnalysisId: String(raw.parentAnalysisId || ''),
      linkedOpportunityId: String(raw.linkedOpportunityId || ''),
      linkedFormId: String(raw.linkedFormId || ''),
      analyzedFiles: Array.isArray(raw.analyzedFiles)
        ? (raw.analyzedFiles as DocumentFileSummary[])
        : [],
      taxonomyClassification:
        (raw.taxonomyClassification as DocumentTaxonomyClassification) ?? {
          sectorId: 'personalizado',
          sectorName: 'Rubro detectado',
          subSector: '',
          subSectorSuggestions: [],
          isNewSectorProposal: false,
          confidence: 'media',
          requiresConfirmation: true,
          confirmationPrompt: '',
          opportunityType: 'otro',
        },
      economicExtraction: raw.economicExtraction as DocumentEconomicExtraction,
      commercialCard: raw.commercialCard as DocumentCommercialCard,
      provenance: Array.isArray(raw.provenance) ? (raw.provenance as DocumentProvenanceItem[]) : [],
      contradictionsAndErrors: Array.isArray(raw.contradictionsAndErrors)
        ? (raw.contradictionsAndErrors as DocumentContradictionItem[])
        : [],
      smartFormBlueprint: raw.smartFormBlueprint as DocumentSmartFormBlueprint,
      adaptiveScoringBlueprint:
        raw.adaptiveScoringBlueprint as DocumentAdaptiveScoringBlueprint,
      versionDiff: (raw.versionDiff as DocumentVersionDiff | null) ?? null,
      reviewStatus,
      createdAt: formatTimestamp(raw.createdAt),
      updatedAt: formatTimestamp(raw.updatedAt),
    };
  });

  const publicSubmissions: PublicSubmissionRecord[] = publicSubmissionsSnap.docs.map((d) => {
    const raw = d.data();
    return {
      id: String(raw.id || d.id),
      orgId: String(raw.orgId || orgId),
      funnelId: String(raw.funnelId || ''),
      funnelType: raw.funnelType === 'landing' ? 'landing' : 'form',
      abVariant: raw.abVariant === 'B' ? 'B' : 'A',
      fullName: String(raw.fullName || ''),
      email: String(raw.email || ''),
      phone: String(raw.phone || ''),
      location: String(raw.location || ''),
      declaredBudget: Number(raw.declaredBudget || 0),
      currency: safeCurrency(raw.currency),
      capitalState: (raw.capitalState as LeadCapitalState) || 'no_informado',
      urgency: raw.urgency || '30_dias',
      answersSummary: String(raw.answersSummary || ''),
      consentRecorded: Boolean(raw.consentRecorded),
      utmSource: String(raw.utmSource || ''),
      utmMedium: String(raw.utmMedium || ''),
      utmCampaign: String(raw.utmCampaign || ''),
      utmContent: String(raw.utmContent || ''),
      fbclid: String(raw.fbclid || ''),
      gclid: String(raw.gclid || ''),
      originChannel: raw.originChannel || 'formulario',
      status:
        raw.status === 'sincronizado' || raw.status === 'descartado'
          ? raw.status
          : 'pendiente_sync',
      linkedLeadId: String(raw.linkedLeadId || ''),
      createdAt: formatTimestamp(raw.createdAt),
      updatedAt: formatTimestamp(raw.updatedAt),
    };
  });

  return {
    organization: organization!,
    members,
    invitations,
    auditLogs,
    primaryBriefDraft,
    primaryAssistantPlan,
    marketReports,
    sectorConfigs,
    leads,
    adCreatives,
    campaigns,
    captures,
    automationRules,
    approvalQueue,
    governanceSettings,
    integrations,
    subscription,
    franchiseDossiers,
    opportunities,
    smartForms,
    landingPages,
    experienceSessions,
    directorPlaybooks,
    abExperiments,
    documentAnalyses,
    publicSubmissions,
    currentMember,
  };
}

export async function updateOrganizationSettings(params: {
  org: OrganizationRecord;
  updates: {
    name: string;
    mode: UserProfileMode;
    defaultCurrency: CurrencyCode;
    defaultLanguage: LanguageCode;
    brandsCount: number;
    branchesCount: number;
  };
  actor: User;
  actorRole: OrgRole;
}): Promise<void> {
  const orgId = params.org.id;
  const logId = generateId('log');
  const safeName = clampString(params.updates.name, 120);
  const safeEmail = clampString((params.actor.email || '').toLowerCase(), 180);

  const batch = writeBatch(db);
  batch.update(doc(db, 'organizations', orgId), {
    name: safeName,
    mode: params.updates.mode,
    defaultCurrency: params.updates.defaultCurrency,
    defaultLanguage: params.updates.defaultLanguage,
    brandsCount: Math.max(1, Math.min(500, Math.floor(params.updates.brandsCount))),
    branchesCount: Math.max(1, Math.min(2000, Math.floor(params.updates.branchesCount))),
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'userMemberships', params.actor.uid, 'orgs', orgId), {
    orgName: safeName,
    role: params.actorRole,
    mode: params.updates.mode,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'organizations', orgId, 'auditLogs', logId), {
    id: logId,
    orgId,
    actorUid: params.actor.uid,
    actorEmail: safeEmail,
    action: 'org.updated',
    targetId: orgId,
    summary: clampString(
      `Configuración actualizada: ${safeName} (${params.updates.mode}, ${params.updates.defaultCurrency}).`,
      300,
    ),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `organizations/${orgId}`);
  }
}

export async function createTeamInvitation(params: {
  orgId: string;
  orgName: string;
  email: string;
  role: Exclude<OrgRole, 'owner'>;
  canApproveSpend: boolean;
  actor: User;
}): Promise<string> {
  const inviteId = generateId('inv');
  const logId = generateId('log');
  const targetEmail = clampString(params.email.toLowerCase(), 180);
  const actorEmail = clampString((params.actor.email || '').toLowerCase(), 180);

  const batch = writeBatch(db);
  batch.set(doc(db, 'organizations', params.orgId, 'invitations', inviteId), {
    id: inviteId,
    orgId: params.orgId,
    orgName: clampString(params.orgName, 120),
    email: targetEmail,
    role: params.role,
    canApproveSpend: params.canApproveSpend,
    invitedByUid: params.actor.uid,
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'organizations', params.orgId, 'auditLogs', logId), {
    id: logId,
    orgId: params.orgId,
    actorUid: params.actor.uid,
    actorEmail,
    action: 'invite.created',
    targetId: inviteId,
    summary: clampString(
      `Invitación emitida para ${targetEmail} con rol ${params.role}.`,
      300,
    ),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return inviteId;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `organizations/${params.orgId}/invitations/${inviteId}`,
    );
  }
}

export async function revokeTeamInvitation(params: {
  orgId: string;
  inviteId: string;
  targetEmail: string;
  actor: User;
}): Promise<void> {
  const logId = generateId('log');
  const actorEmail = clampString((params.actor.email || '').toLowerCase(), 180);

  const batch = writeBatch(db);
  batch.update(doc(db, 'organizations', params.orgId, 'invitations', params.inviteId), {
    status: 'revoked',
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'organizations', params.orgId, 'auditLogs', logId), {
    id: logId,
    orgId: params.orgId,
    actorUid: params.actor.uid,
    actorEmail,
    action: 'invite.revoked',
    targetId: params.inviteId,
    summary: clampString(`Invitación revocada para ${params.targetEmail}.`, 300),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `organizations/${params.orgId}/invitations/${params.inviteId}`,
    );
  }
}

export async function fetchPendingInvitation(
  orgId: string,
  inviteId: string,
): Promise<OrganizationInvitationRecord | null> {
  const path = `organizations/${orgId}/invitations/${inviteId}`;
  try {
    const snap = await getDoc(doc(db, 'organizations', orgId, 'invitations', inviteId));
    if (!snap.exists()) return null;
    const raw = snap.data();
    return {
      id: String(raw.id || snap.id),
      orgId: String(raw.orgId || orgId),
      orgName: String(raw.orgName || orgId),
      email: String(raw.email || ''),
      role: (raw.role as Exclude<OrgRole, 'owner'>) || 'viewer',
      canApproveSpend: Boolean(raw.canApproveSpend),
      invitedByUid: String(raw.invitedByUid || ''),
      status: raw.status || 'pending',
      createdAt: formatTimestamp(raw.createdAt),
      updatedAt: formatTimestamp(raw.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function acceptTeamInvitation(params: {
  invitation: OrganizationInvitationRecord;
  user: User;
}): Promise<void> {
  const { invitation, user } = params;
  const uid = user.uid;
  const logId = generateId('log');
  const safeEmail = clampString((user.email || '').toLowerCase(), 180);
  const safeDisplayName = clampString(
    user.displayName || safeEmail.split('@')[0] || 'Miembro',
    100,
  );

  const batch = writeBatch(db);

  batch.set(doc(db, 'organizations', invitation.orgId, 'members', uid), {
    uid,
    orgId: invitation.orgId,
    displayName: safeDisplayName,
    email: safeEmail,
    role: invitation.role,
    status: 'active',
    canApproveSpend: invitation.canApproveSpend,
    sourceInviteId: invitation.id,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(
    doc(db, 'organizations', invitation.orgId, 'invitations', invitation.id),
    {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    },
  );

  batch.set(doc(db, 'userMemberships', uid, 'orgs', invitation.orgId), {
    orgId: invitation.orgId,
    orgName: clampString(invitation.orgName, 120),
    role: invitation.role,
    mode: 'empresa',
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', uid), {
    activeOrganizationId: invitation.orgId,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'organizations', invitation.orgId, 'auditLogs', logId), {
    id: logId,
    orgId: invitation.orgId,
    actorUid: uid,
    actorEmail: safeEmail,
    action: 'invite.accepted',
    targetId: invitation.id,
    summary: clampString(
      `${safeEmail} aceptó la invitación con rol ${invitation.role}.`,
      300,
    ),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `organizations/${invitation.orgId}/invitations/${invitation.id}`,
    );
  }
}

export async function updateMemberPermissions(params: {
  org: OrganizationRecord;
  member: OrganizationMemberRecord;
  updates: {
    role: Exclude<OrgRole, 'owner'>;
    status: OrgMemberStatus;
    canApproveSpend: boolean;
  };
  actor: User;
}): Promise<void> {
  const orgId = params.org.id;
  const memberUid = params.member.uid;
  const logId = generateId('log');
  const actorEmail = clampString((params.actor.email || '').toLowerCase(), 180);

  const batch = writeBatch(db);
  batch.update(doc(db, 'organizations', orgId, 'members', memberUid), {
    role: params.updates.role,
    status: params.updates.status,
    canApproveSpend: params.updates.canApproveSpend,
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'userMemberships', memberUid, 'orgs', orgId), {
    orgName: clampString(params.org.name, 120),
    role: params.updates.role,
    mode: params.org.mode,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'organizations', orgId, 'auditLogs', logId), {
    id: logId,
    orgId,
    actorUid: params.actor.uid,
    actorEmail,
    action: 'member.permissions_updated',
    targetId: memberUid,
    summary: clampString(
      `Permisos de ${params.member.email}: rol ${params.updates.role}, estado ${params.updates.status}, aprobar gasto: ${params.updates.canApproveSpend ? 'sí' : 'no'}.`,
      300,
    ),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `organizations/${orgId}/members/${memberUid}`,
    );
  }
}

export async function saveOrgBriefDraft(params: {
  orgId: string;
  draft: CommercialGoalDraft;
  actor: User;
}): Promise<void> {
  const draftId = 'primary';
  const draftRef = doc(db, 'organizations', params.orgId, 'briefDrafts', draftId);
  const logId = generateId('log');
  const actorEmail = clampString((params.actor.email || '').toLowerCase(), 180);

  const commonFields = {
    profileMode: params.draft.profileMode,
    offeringName: clampString(params.draft.offeringName, 160),
    sectorId: clampString(params.draft.sectorId || 'inmobiliario', 64),
    customSectorName: clampString(params.draft.customSectorName, 120),
    locationScope: clampString(params.draft.locationScope, 160),
    currency: params.draft.currency,
    estimatedTicket: clampString(params.draft.estimatedTicket, 40),
    budgetMin: clampString(params.draft.budgetMin, 40),
    budgetMax: clampString(params.draft.budgetMax, 40),
    useBudgetRange: Boolean(params.draft.useBudgetRange),
    commercialObjective: clampString(params.draft.commercialObjective, 2000),
    updatedAt: serverTimestamp(),
  };

  try {
    const existingSnap = await getDoc(draftRef);
    const batch = writeBatch(db);

    if (!existingSnap.exists()) {
      batch.set(draftRef, {
        id: draftId,
        orgId: params.orgId,
        createdByUid: params.actor.uid,
        ...commonFields,
        createdAt: serverTimestamp(),
      });
    } else {
      batch.update(draftRef, commonFields);
    }

    batch.set(doc(db, 'organizations', params.orgId, 'auditLogs', logId), {
      id: logId,
      orgId: params.orgId,
      actorUid: params.actor.uid,
      actorEmail,
      action: 'brief.saved',
      targetId: draftId,
      summary: clampString(
        `Borrador comercial guardado (${commonFields.sectorId}${commonFields.offeringName ? `: ${commonFields.offeringName}` : ''}).`,
        300,
      ),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `organizations/${params.orgId}/briefDrafts/${draftId}`,
    );
  }
}

export async function saveOrgAssistantPlan(params: {
  orgId: string;
  profileMode: UserProfileMode;
  modelUsed: string;
  planPayload: AssistantPlanPayload;
  followUpAnswers: AssistantFollowUpAnswer[];
  approvedIds: string[];
  rejectedIds: string[];
  actor: User;
  auditAction: string;
  auditSummary: string;
}): Promise<void> {
  const planId = 'primary';
  const planRef = doc(db, 'organizations', params.orgId, 'assistantPlans', planId);
  const logId = generateId('log');
  const actorEmail = clampString((params.actor.email || '').toLowerCase(), 180);

  const boundedAnswers = params.followUpAnswers.slice(0, 10).map((a) => ({
    questionId: clampString(a.questionId || 'q', 64),
    question: clampString(a.question || '', 240),
    answer: clampString(a.answer || '', 500),
  }));
  const boundedApproved = Array.from(
    new Set(params.approvedIds.map((id) => clampString(id, 64)).filter(Boolean)),
  ).slice(0, 20);
  const boundedRejected = Array.from(
    new Set(params.rejectedIds.map((id) => clampString(id, 64)).filter(Boolean)),
  ).slice(0, 20);

  try {
    const existingSnap = await getDoc(planRef);
    const batch = writeBatch(db);

    if (!existingSnap.exists()) {
      batch.set(planRef, {
        id: planId,
        orgId: params.orgId,
        createdByUid: params.actor.uid,
        profileMode: params.profileMode,
        modelUsed: clampString(params.modelUsed || 'gemini-4-hydrogen', 64),
        planPayload: params.planPayload,
        followUpAnswers: boundedAnswers,
        approvedIds: [],
        rejectedIds: boundedRejected,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(planRef, {
        profileMode: params.profileMode,
        modelUsed: clampString(params.modelUsed || 'gemini-4-hydrogen', 64),
        planPayload: params.planPayload,
        followUpAnswers: boundedAnswers,
        approvedIds: boundedApproved,
        rejectedIds: boundedRejected,
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'organizations', params.orgId, 'auditLogs', logId), {
      id: logId,
      orgId: params.orgId,
      actorUid: params.actor.uid,
      actorEmail,
      action: clampString(params.auditAction, 80),
      targetId: planId,
      summary: clampString(params.auditSummary, 300),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `organizations/${params.orgId}/assistantPlans/${planId}`,
    );
  }
}

export async function createMarketReportRecord(params: {
  orgId: string;
  actor: User;
  report: Omit<MarketReportRecord, 'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'>;
}): Promise<string> {
  const reportId = generateId('rep');
  const logId = generateId('log');
  const actorEmail = clampString((params.actor.email || '').toLowerCase(), 180);
  const batch = writeBatch(db);

  batch.set(doc(db, 'organizations', params.orgId, 'marketReports', reportId), {
    id: reportId,
    orgId: params.orgId,
    createdByUid: params.actor.uid,
    sectorName: clampString(params.report.sectorName, 120),
    locationScope: clampString(params.report.locationScope, 160),
    priceReference: clampString(params.report.priceReference, 120),
    summary: clampString(params.report.summary, 4000),
    confirmedFacts: params.report.confirmedFacts.slice(0, 15).map((s) => clampString(s, 360)),
    aiEstimates: params.report.aiEstimates.slice(0, 15).map((s) => clampString(s, 360)),
    competitors: params.report.competitors.slice(0, 15).map((s) => clampString(s, 360)),
    opportunities: params.report.opportunities.slice(0, 15).map((s) => clampString(s, 360)),
    sources: params.report.sources.slice(0, 20),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'organizations', params.orgId, 'auditLogs', logId), {
    id: logId,
    orgId: params.orgId,
    actorUid: params.actor.uid,
    actorEmail,
    action: 'research.created',
    targetId: reportId,
    summary: clampString(`Informe de mercado generado para ${params.report.sectorName}.`, 300),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return reportId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `organizations/${params.orgId}/marketReports/${reportId}`);
  }
}

export async function saveSectorConfigRecord(params: {
  orgId: string;
  actor: User;
  existingId?: string;
  sector: Omit<SectorConfigRecord, 'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'>;
}): Promise<string> {
  const sectorId = params.existingId ? sanitizeId(params.existingId, 'sec') : generateId('sec');
  const logId = generateId('log');
  const actorEmail = clampString((params.actor.email || '').toLowerCase(), 180);
  const sectorRef = doc(db, 'organizations', params.orgId, 'sectorConfigs', sectorId);

  const payloadFields: Record<string, unknown> = {
    name: ensureMinString(params.sector.name, 2, 'Rubro personalizado', 120),
    category: ensureMinString(params.sector.category, 2, 'Sector configurable', 120),
    qualificationAxes: params.sector.qualificationAxes.slice(0, 12).map((s) => clampString(s, 140)),
    progressiveQuestions: params.sector.progressiveQuestions.slice(0, 12).map((s) => clampString(s, 240)),
    useBudgetRange: Boolean(params.sector.useBudgetRange),
    minBudget: clampString(params.sector.minBudget, 40),
    maxBudget: clampString(params.sector.maxBudget, 40),
    disqualifiers: params.sector.disqualifiers.slice(0, 12).map((s) => clampString(s, 180)),
    updatedAt: serverTimestamp(),
  };
  if (Array.isArray(params.sector.subSectors)) {
    payloadFields.subSectors = params.sector.subSectors
      .map((s) => clampString(s, 100))
      .filter(Boolean)
      .slice(0, 25);
  }

  try {
    const snap = await getDoc(sectorRef);
    const batch = writeBatch(db);
    if (!snap.exists()) {
      batch.set(sectorRef, {
        id: sectorId,
        orgId: params.orgId,
        createdByUid: params.actor.uid,
        ...payloadFields,
        createdAt: serverTimestamp(),
      });
    } else {
      batch.update(sectorRef, payloadFields);
    }

    batch.set(doc(db, 'organizations', params.orgId, 'auditLogs', logId), {
      id: logId,
      orgId: params.orgId,
      actorUid: params.actor.uid,
      actorEmail,
      action: 'sector.saved',
      targetId: sectorId,
      summary: clampString(`Rubro configurable guardado: ${payloadFields.name}.`, 300),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return sectorId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `organizations/${params.orgId}/sectorConfigs/${sectorId}`);
  }
}

export async function saveLeadRecord(params: {
  orgId: string;
  actor: User;
  existingId?: string;
  lead: Omit<OrganizationLeadRecord, 'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'>;
}): Promise<string> {
  const leadId = params.existingId ? sanitizeId(params.existingId, 'lead') : generateId('lead');
  const logId = generateId('log');
  const actorEmail = clampString((params.actor.email || '').toLowerCase(), 180);
  const leadRef = doc(db, 'organizations', params.orgId, 'leads', leadId);

  const fields: Record<string, unknown> = {
    fullName: clampString(params.lead.fullName, 120),
    email: clampString(params.lead.email.toLowerCase(), 180),
    phone: clampString(params.lead.phone, 50),
    sectorId: clampString(params.lead.sectorId || 'inmobiliario', 64),
    location: clampString(params.lead.location, 120),
    declaredBudget: Math.max(0, Number(params.lead.declaredBudget || 0)),
    currency: params.lead.currency,
    urgency: params.lead.urgency,
    originChannel: params.lead.originChannel,
    campaignId: clampString(params.lead.campaignId, 128),
    consentRecorded: Boolean(params.lead.consentRecorded),
    verificationStatus: params.lead.verificationStatus,
    pipelineStage: params.lead.pipelineStage,
    closedRevenue: Math.max(0, Number(params.lead.closedRevenue || 0)),
    score: Math.max(0, Math.min(100, Math.round(params.lead.score))),
    priorityLabel: params.lead.priorityLabel,
    scoreBreakdown: params.lead.scoreBreakdown.slice(0, 10).map((s) => clampString(s, 180)),
    notes: clampString(params.lead.notes, 1000),
    updatedAt: serverTimestamp(),
  };

  if (params.lead.linkedOpportunityId !== undefined) {
    fields.linkedOpportunityId = clampString(params.lead.linkedOpportunityId, 128);
  }
  if (params.lead.capitalState !== undefined) {
    fields.capitalState = params.lead.capitalState;
  }
  if (params.lead.leadCategory !== undefined) {
    fields.leadCategory = params.lead.leadCategory;
  }
  if (params.lead.meetsMandatoryRequirements !== undefined) {
    fields.meetsMandatoryRequirements = Boolean(params.lead.meetsMandatoryRequirements);
  }
  if (params.lead.disqualificationReason !== undefined) {
    fields.disqualificationReason = clampString(params.lead.disqualificationReason, 400);
  }
  if (params.lead.missingData !== undefined) {
    fields.missingData = params.lead.missingData.slice(0, 10).map((s) => clampString(s, 140)).filter(Boolean);
  }
  if (params.lead.confidenceLevel !== undefined) {
    fields.confidenceLevel = params.lead.confidenceLevel;
  }
  if (params.lead.evaluatedAt !== undefined) {
    fields.evaluatedAt = clampString(params.lead.evaluatedAt, 64);
  }
  if (params.lead.interestNotes !== undefined) {
    fields.interestNotes = clampString(params.lead.interestNotes, 500);
  }
  if (params.lead.assignedToEmail !== undefined) {
    fields.assignedToEmail = clampString(params.lead.assignedToEmail.toLowerCase(), 180);
  }
  if (params.lead.nextAction !== undefined) {
    fields.nextAction = clampString(params.lead.nextAction, 240);
  }
  if (params.lead.nextActionDate !== undefined) {
    fields.nextActionDate = clampString(params.lead.nextActionDate, 64);
  }
  if (params.lead.tags !== undefined) {
    fields.tags = params.lead.tags.slice(0, 10).map((s) => clampString(s, 48)).filter(Boolean);
  }
  if (params.lead.communications !== undefined) {
    fields.communications = params.lead.communications.slice(0, 20).map((c) => ({
      id: clampString(c.id || generateId('comm'), 64),
      channel: clampString(c.channel || 'manual', 40),
      note: clampString(c.note || '', 300),
      createdAt: clampString(c.createdAt || new Date().toISOString(), 64),
      authorEmail: clampString((c.authorEmail || actorEmail).toLowerCase(), 180),
    }));
  }
  if (params.lead.utmSource !== undefined) fields.utmSource = clampString(params.lead.utmSource, 80);
  if (params.lead.utmMedium !== undefined) fields.utmMedium = clampString(params.lead.utmMedium, 80);
  if (params.lead.utmCampaign !== undefined) fields.utmCampaign = clampString(params.lead.utmCampaign, 120);
  if (params.lead.utmContent !== undefined) fields.utmContent = clampString(params.lead.utmContent, 120);
  if (params.lead.fbclid !== undefined) fields.fbclid = clampString(params.lead.fbclid, 160);
  if (params.lead.gclid !== undefined) fields.gclid = clampString(params.lead.gclid, 160);
  if (params.lead.funnelId !== undefined) fields.funnelId = clampString(params.lead.funnelId, 128);
  if (params.lead.conversionSyncStatus !== undefined) fields.conversionSyncStatus = params.lead.conversionSyncStatus;
  if (params.lead.conversionSyncedAt !== undefined) fields.conversionSyncedAt = clampString(params.lead.conversionSyncedAt, 64);

  try {
    const snap = await getDoc(leadRef);
    const batch = writeBatch(db);
    if (!snap.exists()) {
      batch.set(leadRef, {
        id: leadId,
        orgId: params.orgId,
        createdByUid: params.actor.uid,
        ...fields,
        createdAt: serverTimestamp(),
      });
    } else {
      batch.update(leadRef, fields);
    }

    batch.set(doc(db, 'organizations', params.orgId, 'auditLogs', logId), {
      id: logId,
      orgId: params.orgId,
      actorUid: params.actor.uid,
      actorEmail,
      action: snap.exists() ? 'lead.updated' : 'lead.created',
      targetId: leadId,
      summary: clampString(
        `Lead ${fields.fullName} · puntaje ${fields.score}/100 · etapa ${fields.pipelineStage}.`,
        300,
      ),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return leadId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `organizations/${params.orgId}/leads/${leadId}`);
  }
}

export async function createAdCreativeRecord(params: {
  orgId: string;
  actor: User;
  creative: Omit<AdCreativeRecord, 'id' | 'orgId' | 'createdByUid' | 'approvalStatus' | 'createdAt' | 'updatedAt'>;
}): Promise<string> {
  const creativeId = generateId('cre');
  const logId = generateId('log');
  const actorEmail = clampString((params.actor.email || '').toLowerCase(), 180);
  const batch = writeBatch(db);

  batch.set(doc(db, 'organizations', params.orgId, 'adCreatives', creativeId), {
    id: creativeId,
    orgId: params.orgId,
    createdByUid: params.actor.uid,
    title: ensureMinString(params.creative.title, 2, 'Borrador publicitario', 140),
    format: safeCreativeFormat(params.creative.format),
    sectorName: clampString(params.creative.sectorName, 120),
    headline: clampString(params.creative.headline, 180),
    primaryCopy: clampString(params.creative.primaryCopy, 2000),
    variantBCopy: clampString(params.creative.variantBCopy, 2000),
    videoScript: clampString(params.creative.videoScript, 2500),
    landingHeadline: clampString(params.creative.landingHeadline, 200),
    policyCheckStatus:
      params.creative.policyCheckStatus === 'observaciones' ? 'observaciones' : 'conforme',
    policyNotes: clampString(params.creative.policyNotes, 1000),
    approvalStatus: 'pendiente_revision',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'organizations', params.orgId, 'auditLogs', logId), {
    id: logId,
    orgId: params.orgId,
    actorUid: params.actor.uid,
    actorEmail,
    action: 'creative.created',
    targetId: creativeId,
    summary: clampString(`Pieza publicitaria creada: ${params.creative.title}.`, 300),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return creativeId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `organizations/${params.orgId}/adCreatives/${creativeId}`);
  }
}

export async function updateAdCreativeApproval(params: {
  orgId: string;
  creativeId: string;
  title: string;
  approvalStatus: 'aprobado' | 'rechazado';
  actor: User;
}): Promise<void> {
  const logId = generateId('log');
  const actorEmail = clampString((params.actor.email || '').toLowerCase(), 180);
  const batch = writeBatch(db);

  batch.update(doc(db, 'organizations', params.orgId, 'adCreatives', params.creativeId), {
    approvalStatus: params.approvalStatus,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'organizations', params.orgId, 'auditLogs', logId), {
    id: logId,
    orgId: params.orgId,
    actorUid: params.actor.uid,
    actorEmail,
    action: `creative.${params.approvalStatus}`,
    targetId: params.creativeId,
    summary: clampString(`Creatividad "${params.title}" marcada como ${params.approvalStatus}.`, 300),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `organizations/${params.orgId}/adCreatives/${params.creativeId}`);
  }
}

export async function createCampaignRecord(params: {
  orgId: string;
  actor: User;
  campaign: {
    name: string;
    channel: AdCampaignRecord['channel'];
    metaAccountId: string;
    creativeId: string;
    dailyBudget: number;
    currency: CurrencyCode;
    linkedOpportunityId?: string;
    targetKeywords?: string[];
    negativeKeywords?: string[];
    pixelOrConversionId?: string;
    capiEnabled?: boolean;
  };
}): Promise<string> {
  const campaignId = generateId('cmp');
  const logId = generateId('log');
  const actorEmail = clampString((params.actor.email || '').toLowerCase(), 180);
  const batch = writeBatch(db);

  const payload: Record<string, unknown> = {
    id: campaignId,
    orgId: params.orgId,
    createdByUid: params.actor.uid,
    name: ensureMinString(params.campaign.name, 2, 'Campaña comercial', 140),
    channel: safeCampaignChannel(params.campaign.channel),
    metaAccountId: clampString(params.campaign.metaAccountId, 80),
    creativeId: clampString(params.campaign.creativeId, 128),
    dailyBudget: Math.max(0, Number(params.campaign.dailyBudget || 0)),
    currency: safeCurrency(params.campaign.currency),
    spendApproved: false,
    status: 'pendiente_aprobacion',
    recordedSpend: 0,
    recordedClicks: 0,
    recordedImpressions: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (params.campaign.linkedOpportunityId !== undefined) {
    payload.linkedOpportunityId = clampString(params.campaign.linkedOpportunityId, 128);
  }
  if (params.campaign.targetKeywords !== undefined) {
    payload.targetKeywords = params.campaign.targetKeywords
      .slice(0, 30)
      .map((s) => clampString(s, 100))
      .filter(Boolean);
  }
  if (params.campaign.negativeKeywords !== undefined) {
    payload.negativeKeywords = params.campaign.negativeKeywords
      .slice(0, 30)
      .map((s) => clampString(s, 100))
      .filter(Boolean);
  }
  if (params.campaign.pixelOrConversionId !== undefined) {
    payload.pixelOrConversionId = clampString(params.campaign.pixelOrConversionId, 80);
  }
  if (params.campaign.capiEnabled !== undefined) {
    payload.capiEnabled = Boolean(params.campaign.capiEnabled);
  }

  batch.set(doc(db, 'organizations', params.orgId, 'campaigns', campaignId), payload);

  batch.set(doc(db, 'organizations', params.orgId, 'auditLogs', logId), {
    id: logId,
    orgId: params.orgId,
    actorUid: params.actor.uid,
    actorEmail,
    action: 'campaign.created',
    targetId: campaignId,
    summary: clampString(`Campaña "${params.campaign.name}" (${payload.channel}) preparada para aprobación.`, 300),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return campaignId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `organizations/${params.orgId}/campaigns/${campaignId}`);
  }
}

export async function updateCampaignState(params: {
  orgId: string;
  campaignId: string;
  campaignName: string;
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
  actor: User;
  auditSummary: string;
}): Promise<void> {
  const logId = generateId('log');
  const actorEmail = clampString((params.actor.email || '').toLowerCase(), 180);
  const batch = writeBatch(db);

  const sanitizedUpdates: Record<string, unknown> = {
    ...params.updates,
    updatedAt: serverTimestamp(),
  };
  if (params.updates.recordedClicks !== undefined) {
    sanitizedUpdates.recordedClicks = Math.max(0, Math.floor(Number(params.updates.recordedClicks || 0)));
  }
  if (params.updates.recordedImpressions !== undefined) {
    sanitizedUpdates.recordedImpressions = Math.max(0, Math.floor(Number(params.updates.recordedImpressions || 0)));
  }

  batch.update(doc(db, 'organizations', params.orgId, 'campaigns', params.campaignId), sanitizedUpdates);
  batch.set(doc(db, 'organizations', params.orgId, 'auditLogs', logId), {
    id: logId,
    orgId: params.orgId,
    actorUid: params.actor.uid,
    actorEmail,
    action: 'campaign.updated',
    targetId: params.campaignId,
    summary: clampString(`${params.campaignName}: ${params.auditSummary}`, 300),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `organizations/${params.orgId}/campaigns/${params.campaignId}`);
  }
}

export async function createCaptureWithLead(params: {
  orgId: string;
  actor: User;
  capture: {
    channel: CaptureEntryRecord['channel'];
    senderName: string;
    contactInfo: string;
    messageSummary: string;
    assignedBranch: string;
  };
  leadData: Omit<OrganizationLeadRecord, 'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'>;
  existingLeadId?: string;
}): Promise<{ captureId: string; leadId: string }> {
  const captureId = generateId('cap');
  const leadId = params.existingLeadId
    ? sanitizeId(params.existingLeadId, 'lead')
    : generateId('lead');
  const logId = generateId('log');
  const actorEmail = clampString((params.actor.email || '').toLowerCase(), 180);
  const batch = writeBatch(db);

  const leadRef = doc(db, 'organizations', params.orgId, 'leads', leadId);
  const leadFields: Record<string, unknown> = {
    fullName: ensureMinString(params.leadData.fullName, 1, 'Contacto', 120),
    email: clampString(params.leadData.email.toLowerCase(), 180),
    phone: clampString(params.leadData.phone, 50),
    sectorId: ensureMinString(params.leadData.sectorId || 'inmobiliario', 1, 'inmobiliario', 64),
    location: clampString(params.leadData.location, 120),
    declaredBudget: Math.max(0, Number(params.leadData.declaredBudget || 0)),
    currency: safeCurrency(params.leadData.currency),
    urgency: params.leadData.urgency,
    originChannel: params.leadData.originChannel,
    campaignId: clampString(params.leadData.campaignId, 128),
    consentRecorded: Boolean(params.leadData.consentRecorded),
    verificationStatus: params.leadData.verificationStatus,
    pipelineStage: params.leadData.pipelineStage,
    closedRevenue: Math.max(0, Number(params.leadData.closedRevenue || 0)),
    score: Math.max(0, Math.min(100, Math.round(params.leadData.score))),
    priorityLabel: params.leadData.priorityLabel,
    scoreBreakdown: params.leadData.scoreBreakdown.slice(0, 10).map((s) => clampString(s, 180)),
    notes: clampString(params.leadData.notes, 1000),
    updatedAt: serverTimestamp(),
  };

  if (params.leadData.linkedOpportunityId !== undefined) {
    leadFields.linkedOpportunityId = clampString(params.leadData.linkedOpportunityId, 128);
  }
  if (params.leadData.capitalState !== undefined) {
    leadFields.capitalState = params.leadData.capitalState;
  }
  if (params.leadData.leadCategory !== undefined) {
    leadFields.leadCategory = params.leadData.leadCategory;
  }
  if (params.leadData.meetsMandatoryRequirements !== undefined) {
    leadFields.meetsMandatoryRequirements = Boolean(params.leadData.meetsMandatoryRequirements);
  }
  if (params.leadData.disqualificationReason !== undefined) {
    leadFields.disqualificationReason = clampString(params.leadData.disqualificationReason, 400);
  }
  if (params.leadData.missingData !== undefined) {
    leadFields.missingData = params.leadData.missingData
      .slice(0, 10)
      .map((s) => clampString(s, 140))
      .filter(Boolean);
  }
  if (params.leadData.confidenceLevel !== undefined) {
    leadFields.confidenceLevel = params.leadData.confidenceLevel;
  }
  if (params.leadData.evaluatedAt !== undefined) {
    leadFields.evaluatedAt = clampString(params.leadData.evaluatedAt, 64);
  }
  if (params.leadData.interestNotes !== undefined) {
    leadFields.interestNotes = clampString(params.leadData.interestNotes, 500);
  }
  if (params.leadData.assignedToEmail !== undefined) {
    leadFields.assignedToEmail = clampString(params.leadData.assignedToEmail.toLowerCase(), 180);
  }
  if (params.leadData.nextAction !== undefined) {
    leadFields.nextAction = clampString(params.leadData.nextAction, 240);
  }
  if (params.leadData.nextActionDate !== undefined) {
    leadFields.nextActionDate = clampString(params.leadData.nextActionDate, 64);
  }
  if (params.leadData.tags !== undefined) {
    leadFields.tags = params.leadData.tags
      .slice(0, 10)
      .map((s) => clampString(s, 48))
      .filter(Boolean);
  }
  if (params.leadData.communications !== undefined) {
    leadFields.communications = params.leadData.communications.slice(0, 20).map((c) => ({
      id: clampString(c.id || generateId('comm'), 64),
      channel: clampString(c.channel || 'manual', 40),
      note: clampString(c.note || '', 300),
      createdAt: clampString(c.createdAt || new Date().toISOString(), 64),
      authorEmail: clampString((c.authorEmail || actorEmail).toLowerCase(), 180),
    }));
  }

  if (params.leadData.utmSource !== undefined) leadFields.utmSource = clampString(params.leadData.utmSource, 80);
  if (params.leadData.utmMedium !== undefined) leadFields.utmMedium = clampString(params.leadData.utmMedium, 80);
  if (params.leadData.utmCampaign !== undefined) leadFields.utmCampaign = clampString(params.leadData.utmCampaign, 120);
  if (params.leadData.utmContent !== undefined) leadFields.utmContent = clampString(params.leadData.utmContent, 120);
  if (params.leadData.fbclid !== undefined) leadFields.fbclid = clampString(params.leadData.fbclid, 160);
  if (params.leadData.gclid !== undefined) leadFields.gclid = clampString(params.leadData.gclid, 160);
  if (params.leadData.funnelId !== undefined) leadFields.funnelId = clampString(params.leadData.funnelId, 128);
  if (params.leadData.conversionSyncStatus !== undefined) leadFields.conversionSyncStatus = params.leadData.conversionSyncStatus;
  if (params.leadData.conversionSyncedAt !== undefined) leadFields.conversionSyncedAt = clampString(params.leadData.conversionSyncedAt, 64);

  if (!params.existingLeadId) {
    batch.set(leadRef, {
      id: leadId,
      orgId: params.orgId,
      createdByUid: params.actor.uid,
      ...leadFields,
      createdAt: serverTimestamp(),
    });
  } else {
    batch.update(leadRef, leadFields);
  }

  const capturePayload: Record<string, unknown> = {
    id: captureId,
    orgId: params.orgId,
    createdByUid: params.actor.uid,
    channel: params.capture.channel,
    senderName: clampString(params.capture.senderName, 120),
    contactInfo: clampString(params.capture.contactInfo, 180),
    messageSummary: clampString(params.capture.messageSummary, 1000),
    assignedBranch: clampString(params.capture.assignedBranch, 120),
    linkedLeadId: leadId,
    leadScore: leadFields.score,
    status: 'nuevo',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (params.leadData.utmSource) capturePayload.utmSource = clampString(params.leadData.utmSource, 80);
  if (params.leadData.utmMedium) capturePayload.utmMedium = clampString(params.leadData.utmMedium, 80);
  if (params.leadData.utmCampaign) capturePayload.utmCampaign = clampString(params.leadData.utmCampaign, 120);
  if (params.leadData.utmContent) capturePayload.utmContent = clampString(params.leadData.utmContent, 120);
  if (params.leadData.fbclid) capturePayload.fbclid = clampString(params.leadData.fbclid, 160);
  if (params.leadData.gclid) capturePayload.gclid = clampString(params.leadData.gclid, 160);
  if (params.leadData.funnelId) capturePayload.funnelId = clampString(params.leadData.funnelId, 128);

  batch.set(doc(db, 'organizations', params.orgId, 'captures', captureId), capturePayload);

  batch.set(doc(db, 'organizations', params.orgId, 'auditLogs', logId), {
    id: logId,
    orgId: params.orgId,
    actorUid: params.actor.uid,
    actorEmail,
    action: 'capture.recorded',
    targetId: captureId,
    summary: clampString(
      `Consulta registrada vía ${params.capture.channel} (${params.capture.senderName}, ${leadFields.score}/100).`,
      300,
    ),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return { captureId, leadId };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `organizations/${params.orgId}/captures/${captureId}`);
  }
}

export async function updateCaptureStatus(params: {
  orgId: string;
  captureId: string;
  status: CaptureEntryRecord['status'];
  assignedBranch: string;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'organizations', params.orgId, 'captures', params.captureId), {
      status: params.status,
      assignedBranch: clampString(params.assignedBranch, 120),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `organizations/${params.orgId}/captures/${params.captureId}`);
  }
}

export async function saveAutomationRule(params: {
  orgId: string;
  actor: User;
  existingId?: string;
  rule: {
    agentType: AutomationRuleRecord['agentType'];
    title: string;
    triggerCondition: string;
    involvesSpend: boolean;
    requiresHumanApproval: boolean;
    enabled: boolean;
  };
}): Promise<string> {
  const ruleId = params.existingId ? sanitizeId(params.existingId, 'rule') : generateId('rule');
  const logId = generateId('log');
  const actorEmail = clampString((params.actor.email || '').toLowerCase(), 180);
  const ruleRef = doc(db, 'organizations', params.orgId, 'automationRules', ruleId);
  const enforcedApproval = params.rule.involvesSpend ? true : Boolean(params.rule.requiresHumanApproval);

  try {
    const snap = await getDoc(ruleRef);
    const batch = writeBatch(db);
    const safeAgent = safeAgentType(params.rule.agentType);
    const safeTitle = ensureMinString(params.rule.title, 2, 'Regla automática', 140);
    if (!snap.exists()) {
      batch.set(ruleRef, {
        id: ruleId,
        orgId: params.orgId,
        createdByUid: params.actor.uid,
        agentType: safeAgent,
        title: safeTitle,
        triggerCondition: clampString(params.rule.triggerCondition, 300),
        involvesSpend: Boolean(params.rule.involvesSpend),
        requiresHumanApproval: enforcedApproval,
        enabled: Boolean(params.rule.enabled),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(ruleRef, {
        title: safeTitle,
        triggerCondition: clampString(params.rule.triggerCondition, 300),
        requiresHumanApproval: enforcedApproval,
        enabled: Boolean(params.rule.enabled),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'organizations', params.orgId, 'auditLogs', logId), {
      id: logId,
      orgId: params.orgId,
      actorUid: params.actor.uid,
      actorEmail,
      action: 'automation.rule_saved',
      targetId: ruleId,
      summary: clampString(`Regla de agente ${params.rule.agentType}: ${params.rule.title}.`, 300),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return ruleId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `organizations/${params.orgId}/automationRules/${ruleId}`);
  }
}

export async function addApprovalQueueItems(params: {
  orgId: string;
  actor: User;
  items: Array<{
    agentType: ApprovalQueueItemRecord['agentType'];
    title: string;
    rationale: string;
    requiresSpendPermission: boolean;
  }>;
}): Promise<void> {
  const batch = writeBatch(db);
  const actorEmail = clampString((params.actor.email || '').toLowerCase(), 180);
  const logId = generateId('log');

  for (const item of params.items.slice(0, 5)) {
    const itemId = generateId('apr');
    batch.set(doc(db, 'organizations', params.orgId, 'approvalQueue', itemId), {
      id: itemId,
      orgId: params.orgId,
      createdByUid: params.actor.uid,
      agentType: safeAgentType(item.agentType),
      title: ensureMinString(item.title, 2, 'Propuesta de agente', 160),
      rationale: clampString(item.rationale, 800),
      requiresSpendPermission: Boolean(item.requiresSpendPermission),
      status: 'pendiente',
      decidedByEmail: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(doc(db, 'organizations', params.orgId, 'auditLogs', logId), {
    id: logId,
    orgId: params.orgId,
    actorUid: params.actor.uid,
    actorEmail,
    action: 'automation.evaluated',
    targetId: 'approvalQueue',
    summary: clampString(`Agentes evaluaron ${params.items.length} propuestas pendientes.`, 300),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `organizations/${params.orgId}/approvalQueue`);
  }
}

export async function decideApprovalQueueItem(params: {
  orgId: string;
  itemId: string;
  itemTitle: string;
  status: 'aprobada' | 'rechazada';
  actor: User;
}): Promise<void> {
  const logId = generateId('log');
  const actorEmail = clampString((params.actor.email || '').toLowerCase(), 180);
  const batch = writeBatch(db);

  batch.update(doc(db, 'organizations', params.orgId, 'approvalQueue', params.itemId), {
    status: params.status,
    decidedByEmail: actorEmail,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'organizations', params.orgId, 'auditLogs', logId), {
    id: logId,
    orgId: params.orgId,
    actorUid: params.actor.uid,
    actorEmail,
    action: `queue.${params.status}`,
    targetId: params.itemId,
    summary: clampString(`Propuesta "${params.itemTitle}" ${params.status} por ${actorEmail}.`, 300),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `organizations/${params.orgId}/approvalQueue/${params.itemId}`);
  }
}

export async function saveOrgSubscription(params: {
  orgId: string;
  actor: User;
  planTier: OrgSubscriptionRecord['planTier'];
  billingCurrency: CurrencyCode;
  billingCycle: 'mensual' | 'anual';
}): Promise<void> {
  const subRef = doc(db, 'organizations', params.orgId, 'subscriptions', 'current');
  const logId = generateId('log');
  const actorEmail = clampString((params.actor.email || '').toLowerCase(), 180);

  try {
    const snap = await getDoc(subRef);
    const batch = writeBatch(db);
    if (!snap.exists()) {
      batch.set(subRef, {
        id: 'current',
        orgId: params.orgId,
        updatedByUid: params.actor.uid,
        planTier: params.planTier,
        billingCurrency: params.billingCurrency,
        billingCycle: params.billingCycle,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(subRef, {
        updatedByUid: params.actor.uid,
        planTier: params.planTier,
        billingCurrency: params.billingCurrency,
        billingCycle: params.billingCycle,
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'organizations', params.orgId, 'auditLogs', logId), {
      id: logId,
      orgId: params.orgId,
      actorUid: params.actor.uid,
      actorEmail,
      action: 'subscription.updated',
      targetId: 'current',
      summary: clampString(
        `Plan SaaS actualizado: ${params.planTier} (${params.billingCurrency} · ${params.billingCycle}).`,
        300,
      ),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `organizations/${params.orgId}/subscriptions/current`);
  }
}

export async function createFranchiseDossierRecord(params: {
  orgId: string;
  actor: User;
  dossier: Omit<
    FranchiseDossierRecord,
    'id' | 'orgId' | 'createdByUid' | 'linkedCreativeId' | 'linkedCampaignId' | 'createdAt' | 'updatedAt'
  >;
}): Promise<string> {
  const dossierId = generateId('frd');
  const logId = generateId('log');
  const actorEmail = clampString((params.actor.email || '').toLowerCase(), 180);
  const batch = writeBatch(db);

  batch.set(doc(db, 'organizations', params.orgId, 'franchiseDossiers', dossierId), {
    id: dossierId,
    orgId: params.orgId,
    createdByUid: params.actor.uid,
    franchiseName: ensureMinString(params.dossier.franchiseName, 2, 'Franquicia analizada', 140),
    sourceFileName: clampString(params.dossier.sourceFileName, 180),
    detectedSectorId: clampString(params.dossier.detectedSectorId || 'franquicias', 64),
    detectedSectorName: clampString(params.dossier.detectedSectorName, 120),
    detectedSubSector: clampString(params.dossier.detectedSubSector, 120),
    currency: safeCurrency(params.dossier.currency),
    investmentMin: clampString(params.dossier.investmentMin, 40),
    investmentMax: clampString(params.dossier.investmentMax, 40),
    territoryScope: clampString(params.dossier.territoryScope, 160),
    valueProposition: clampString(params.dossier.valueProposition, 1500),
    idealInvestorProfile: clampString(params.dossier.idealInvestorProfile, 1200),
    disqualificationSignals: params.dossier.disqualificationSignals.slice(0, 10).map((s) => clampString(s, 200)),
    qualificationQuestions: params.dossier.qualificationQuestions.slice(0, 10).map((s) => clampString(s, 240)),
    campaignPackage: params.dossier.campaignPackage,
    linkedCreativeId: '',
    linkedCampaignId: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'organizations', params.orgId, 'auditLogs', logId), {
    id: logId,
    orgId: params.orgId,
    actorUid: params.actor.uid,
    actorEmail,
    action: 'franchise.dossier_analyzed',
    targetId: dossierId,
    summary: clampString(
      `Dossier analizado: ${params.dossier.franchiseName} (rubro detectado: ${params.dossier.detectedSectorName}).`,
      300,
    ),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return dossierId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `organizations/${params.orgId}/franchiseDossiers/${dossierId}`);
  }
}

export async function deployFranchiseCampaignAssets(params: {
  orgId: string;
  actor: User;
  dossier: FranchiseDossierRecord;
  metaAccountId: string;
}): Promise<{ creativeId: string; campaignId: string }> {
  const creativeId = generateId('cre');
  const campaignId = generateId('cmp');
  const logId = generateId('log');
  const actorEmail = clampString((params.actor.email || '').toLowerCase(), 180);
  const batch = writeBatch(db);
  const pkg = params.dossier.campaignPackage;

  batch.set(doc(db, 'organizations', params.orgId, 'adCreatives', creativeId), {
    id: creativeId,
    orgId: params.orgId,
    createdByUid: params.actor.uid,
    title: ensureMinString(`${params.dossier.franchiseName} — ${pkg.campaignName}`, 2, 'Pieza franquicia', 140),
    format: safeCreativeFormat(pkg.recommendedFormat),
    sectorName: clampString(`${params.dossier.detectedSectorName} / ${params.dossier.detectedSubSector}`, 120),
    headline: clampString(pkg.headline, 180),
    primaryCopy: clampString(pkg.primaryCopy, 2000),
    variantBCopy: clampString(pkg.variantBCopy, 2000),
    videoScript: clampString(pkg.videoScript, 2500),
    landingHeadline: clampString(pkg.landingHeadline, 200),
    policyCheckStatus: pkg.policyCheckStatus === 'observaciones' ? 'observaciones' : 'conforme',
    policyNotes: clampString(pkg.policyNotes, 1000),
    approvalStatus: 'pendiente_revision',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'organizations', params.orgId, 'campaigns', campaignId), {
    id: campaignId,
    orgId: params.orgId,
    createdByUid: params.actor.uid,
    name: ensureMinString(
      `Franquicia ${params.dossier.franchiseName} (${params.dossier.detectedSectorName})`,
      2,
      'Campaña franquicia',
      140,
    ),
    channel: safeCampaignChannel(pkg.recommendedChannel),
    metaAccountId: clampString(params.metaAccountId, 80),
    creativeId,
    dailyBudget: Math.max(0, Number(pkg.dailyBudgetSuggestion || 25)),
    currency: safeCurrency(params.dossier.currency),
    spendApproved: false,
    status: 'pendiente_aprobacion',
    recordedSpend: 0,
    recordedClicks: 0,
    recordedImpressions: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'organizations', params.orgId, 'franchiseDossiers', params.dossier.id), {
    linkedCreativeId: creativeId,
    linkedCampaignId: campaignId,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'organizations', params.orgId, 'auditLogs', logId), {
    id: logId,
    orgId: params.orgId,
    actorUid: params.actor.uid,
    actorEmail,
    action: 'franchise.campaign_deployed',
    targetId: params.dossier.id,
    summary: clampString(
      `Campaña y pieza creadas para franquicia "${params.dossier.franchiseName}" (${params.dossier.detectedSectorName}) listas para aprobación.`,
      300,
    ),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return { creativeId, campaignId };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `organizations/${params.orgId}/franchiseDossiers/${params.dossier.id}`);
  }
}

export async function saveGovernanceSettings(params: {
  orgId: string;
  actor: User;
  settings: {
    autonomyMode: AutonomyMode;
    globalEmergencyPause: boolean;
    dailySpendLimit: number;
    weeklySpendLimit: number;
    monthlySpendLimit: number;
    currency: CurrencyCode;
  };
}): Promise<void> {
  const govRef = doc(db, 'organizations', params.orgId, 'governanceSettings', 'current');
  const logId = generateId('log');
  const actorEmail = ensureMinString(params.actor.email || 'admin@gelob.local', 3, 'admin@gelob.local', 180).toLowerCase();

  try {
    const snap = await getDoc(govRef);
    const batch = writeBatch(db);
    const commonFields = {
      updatedByUid: params.actor.uid,
      updatedByEmail: actorEmail,
      autonomyMode: params.settings.autonomyMode,
      globalEmergencyPause: Boolean(params.settings.globalEmergencyPause),
      dailySpendLimit: Math.max(0, Number(params.settings.dailySpendLimit || 0)),
      weeklySpendLimit: Math.max(0, Number(params.settings.weeklySpendLimit || 0)),
      monthlySpendLimit: Math.max(0, Number(params.settings.monthlySpendLimit || 0)),
      currency: safeCurrency(params.settings.currency),
      updatedAt: serverTimestamp(),
    };

    if (!snap.exists()) {
      batch.set(govRef, {
        id: 'current',
        orgId: params.orgId,
        ...commonFields,
        requireApprovalNewCampaigns: true,
        requireApprovalBudgetIncrease: true,
        requireApprovalCommercialTerms: true,
        requireApprovalQualificationRules: true,
        requireApprovalThirdPartyShare: true,
        createdAt: serverTimestamp(),
      });
    } else {
      batch.update(govRef, commonFields);
    }

    batch.set(doc(db, 'organizations', params.orgId, 'auditLogs', logId), {
      id: logId,
      orgId: params.orgId,
      actorUid: params.actor.uid,
      actorEmail,
      action: params.settings.globalEmergencyPause ? 'governance.emergency_pause' : 'governance.updated',
      targetId: 'current',
      summary: clampString(
        `Gobernanza IA: modo ${params.settings.autonomyMode}, pausa global ${params.settings.globalEmergencyPause ? 'ACTIVA' : 'inactiva'}, topes ${commonFields.currency} ${commonFields.dailySpendLimit}/${commonFields.weeklySpendLimit}/${commonFields.monthlySpendLimit}.`,
        300,
      ),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `organizations/${params.orgId}/governanceSettings/current`);
  }
}

export async function saveIntegrationConnection(params: {
  orgId: string;
  actor: User;
  integration: {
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
  };
}): Promise<void> {
  const integrationId = sanitizeId(params.integration.serviceId, 'int');
  const intRef = doc(db, 'organizations', params.orgId, 'integrations', integrationId);
  const logId = generateId('log');
  const actorEmail = ensureMinString(params.actor.email || 'admin@gelob.local', 3, 'admin@gelob.local', 180).toLowerCase();

  try {
    const snap = await getDoc(intRef);
    const batch = writeBatch(db);
    const payload = {
      updatedByUid: params.actor.uid,
      serviceName: ensureMinString(params.integration.serviceName, 2, 'Integración', 120),
      accountLabel: clampString(params.integration.accountLabel, 140),
      accountEmail: clampString(params.integration.accountEmail, 180),
      status: params.integration.status,
      grantedScopes: params.integration.grantedScopes.slice(0, 15).map((s) => clampString(s, 120)).filter(Boolean),
      dependentModules: params.integration.dependentModules.slice(0, 10).map((m) => clampString(m, 80)).filter(Boolean),
      lastSyncSummary: clampString(params.integration.lastSyncSummary, 400),
      lastError: clampString(params.integration.lastError, 400),
      tokenExpiresAt: clampString(params.integration.tokenExpiresAt, 64),
      updatedAt: serverTimestamp(),
    };

    if (!snap.exists()) {
      batch.set(intRef, {
        id: integrationId,
        orgId: params.orgId,
        serviceId: params.integration.serviceId,
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      batch.update(intRef, payload);
    }

    batch.set(doc(db, 'organizations', params.orgId, 'auditLogs', logId), {
      id: logId,
      orgId: params.orgId,
      actorUid: params.actor.uid,
      actorEmail,
      action: 'integration.updated',
      targetId: integrationId,
      summary: clampString(
        `Integración ${payload.serviceName}: estado "${payload.status}" (${payload.accountEmail || payload.accountLabel || 'sin cuenta asignada'}).`,
        300,
      ),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `organizations/${params.orgId}/integrations/${integrationId}`);
  }
}

export async function recordBackupExportAudit(params: {
  orgId: string;
  actor: User;
  totalRecords: number;
}): Promise<void> {
  const logId = generateId('log');
  const actorEmail = ensureMinString(params.actor.email || 'admin@gelob.local', 3, 'admin@gelob.local', 180).toLowerCase();
  try {
    await setDoc(doc(db, 'organizations', params.orgId, 'auditLogs', logId), {
      id: logId,
      orgId: params.orgId,
      actorUid: params.actor.uid,
      actorEmail,
      action: 'org.backup_exported',
      targetId: params.orgId,
      summary: clampString(
        `Copia de seguridad completa exportada en JSON (${params.totalRecords} registros respaldados).`,
        300,
      ),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `organizations/${params.orgId}/auditLogs/${logId}`);
  }
}

export async function saveOpportunityRecord(params: {
  orgId: string;
  actor: User;
  existingId?: string;
  opportunity: Omit<OpportunityRecord, 'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'>;
}): Promise<string> {
  const oppId = params.existingId ? sanitizeId(params.existingId, 'opp') : generateId('opp');
  const logId = generateId('log');
  const actorEmail = ensureMinString(params.actor.email || 'editor@gelob.local', 3, 'editor@gelob.local', 180).toLowerCase();
  const oppRef = doc(db, 'organizations', params.orgId, 'opportunities', oppId);

  const payload: Record<string, unknown> = {
    title: ensureMinString(params.opportunity.title, 2, 'Oportunidad comercial', 140),
    opportunityType: params.opportunity.opportunityType,
    sectorId: ensureMinString(params.opportunity.sectorId, 1, 'personalizado', 64),
    subSector: clampString(params.opportunity.subSector, 120),
    locationScope: clampString(params.opportunity.locationScope, 160),
    currency: safeCurrency(params.opportunity.currency),
    salePrice: Math.max(0, Number(params.opportunity.salePrice || 0)),
    initialInvestment: Math.max(0, Number(params.opportunity.initialInvestment || 0)),
    mandatoryMinimumCapital: Math.max(0, Number(params.opportunity.mandatoryMinimumCapital || 0)),
    maximumInvestment: Math.max(0, Number(params.opportunity.maximumInvestment || 0)),
    additionalCosts: clampString(params.opportunity.additionalCosts, 400),
    setupCosts: clampString(params.opportunity.setupCosts, 400),
    operatingExpensesEstimated: clampString(params.opportunity.operatingExpensesEstimated, 400),
    financingAvailable: Boolean(params.opportunity.financingAvailable),
    financingConditions: clampString(params.opportunity.financingConditions, 500),
    mandatoryRequirements: params.opportunity.mandatoryRequirements.slice(0, 12).map((s) => clampString(s, 200)).filter(Boolean),
    negotiableRequirements: params.opportunity.negotiableRequirements.slice(0, 12).map((s) => clampString(s, 200)).filter(Boolean),
    desirableRequirements: params.opportunity.desirableRequirements.slice(0, 12).map((s) => clampString(s, 200)).filter(Boolean),
    availabilityStatus: clampString(params.opportunity.availabilityStatus, 120),
    commercialConditions: clampString(params.opportunity.commercialConditions, 1000),
    documentationSummary: clampString(params.opportunity.documentationSummary, 1500),
    mediaReferences: params.opportunity.mediaReferences.slice(0, 10).map((s) => clampString(s, 240)).filter(Boolean),
    linkedDossierId: clampString(params.opportunity.linkedDossierId, 128),
    status: params.opportunity.status,
    updatedAt: serverTimestamp(),
  };
  if (params.opportunity.customScoringWeights) {
    payload.customScoringWeights = params.opportunity.customScoringWeights;
  }
  if (typeof params.opportunity.sourceDocumentAnalysisId === 'string') {
    payload.sourceDocumentAnalysisId = clampString(params.opportunity.sourceDocumentAnalysisId, 128);
  }
  if (typeof params.opportunity.sourceProvenanceSummary === 'string') {
    payload.sourceProvenanceSummary = clampString(params.opportunity.sourceProvenanceSummary, 500);
  }

  try {
    const batch = writeBatch(db);
    if (!params.existingId) {
      batch.set(oppRef, {
        id: oppId,
        orgId: params.orgId,
        createdByUid: params.actor.uid,
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      batch.update(oppRef, payload);
    }

    batch.set(doc(db, 'organizations', params.orgId, 'auditLogs', logId), {
      id: logId,
      orgId: params.orgId,
      actorUid: params.actor.uid,
      actorEmail,
      action: params.existingId ? 'opportunity.updated' : 'opportunity.created',
      targetId: oppId,
      summary: clampString(
        `Oportunidad "${String(payload.title)}" (${String(payload.opportunityType)}) · Capital mínimo obligatorio ${String(payload.currency)} ${Number(payload.mandatoryMinimumCapital).toLocaleString('es-AR')}.`,
        300,
      ),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return oppId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `organizations/${params.orgId}/opportunities/${oppId}`);
  }
}

export async function saveSmartFormRecord(params: {
  orgId: string;
  actor: User;
  existingId?: string;
  form: Omit<SmartFormRecord, 'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'>;
}): Promise<string> {
  const formId = params.existingId ? sanitizeId(params.existingId, 'frm') : generateId('frm');
  const logId = generateId('log');
  const actorEmail = ensureMinString(params.actor.email || 'editor@gelob.local', 3, 'editor@gelob.local', 180).toLowerCase();
  const formRef = doc(db, 'organizations', params.orgId, 'smartForms', formId);

  const payload = {
    title: ensureMinString(params.form.title, 2, 'Formulario de calificación', 140),
    linkedOpportunityId: clampString(params.form.linkedOpportunityId, 128),
    sectorId: ensureMinString(params.form.sectorId, 1, 'personalizado', 64),
    showMinimumInvestment: Boolean(params.form.showMinimumInvestment),
    minimumInvestmentDisplay: clampString(params.form.minimumInvestmentDisplay, 120),
    introMessage: clampString(params.form.introMessage, 500),
    questions: params.form.questions.slice(0, 12).map((q) => clampString(q, 240)).filter(Boolean),
    conditionalRules: params.form.conditionalRules.slice(0, 10).map((r) => ({
      triggerQuestion: clampString(r.triggerQuestion, 180),
      triggerOperator: r.triggerOperator,
      triggerValue: clampString(r.triggerValue, 120),
      actionLabel: clampString(r.actionLabel, 180),
    })),
    requireEmailValidation: Boolean(params.form.requireEmailValidation),
    requirePhoneValidation: Boolean(params.form.requirePhoneValidation),
    active: Boolean(params.form.active),
    submissionsCount: Math.max(0, Math.floor(Number(params.form.submissionsCount || 0))),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    if (!params.existingId) {
      batch.set(formRef, {
        id: formId,
        orgId: params.orgId,
        createdByUid: params.actor.uid,
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      batch.update(formRef, payload);
    }

    batch.set(doc(db, 'organizations', params.orgId, 'auditLogs', logId), {
      id: logId,
      orgId: params.orgId,
      actorUid: params.actor.uid,
      actorEmail,
      action: params.existingId ? 'smart_form.updated' : 'smart_form.created',
      targetId: formId,
      summary: clampString(`Formulario inteligente "${payload.title}" guardado.`, 300),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return formId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `organizations/${params.orgId}/smartForms/${formId}`);
  }
}

export async function saveLandingPageRecord(params: {
  orgId: string;
  actor: User;
  existingId?: string;
  landingPage: Omit<LandingPageRecord, 'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'>;
}): Promise<string> {
  const landingId = params.existingId ? sanitizeId(params.existingId, 'lnd') : generateId('lnd');
  const logId = generateId('log');
  const actorEmail = ensureMinString(params.actor.email || 'editor@gelob.local', 3, 'editor@gelob.local', 180).toLowerCase();
  const landingRef = doc(db, 'organizations', params.orgId, 'landingPages', landingId);

  const payload = {
    title: ensureMinString(params.landingPage.title, 2, 'Landing de conversión', 140),
    linkedOpportunityId: clampString(params.landingPage.linkedOpportunityId, 128),
    linkedFormId: clampString(params.landingPage.linkedFormId, 128),
    headline: clampString(params.landingPage.headline, 200),
    subheadline: clampString(params.landingPage.subheadline, 400),
    heroCtaText: clampString(params.landingPage.heroCtaText || 'Solicitar evaluación comercial', 80),
    valueBullets: params.landingPage.valueBullets.slice(0, 10).map((b) => clampString(b, 200)).filter(Boolean),
    requirementsSummary: clampString(params.landingPage.requirementsSummary, 500),
    faqItems: params.landingPage.faqItems.slice(0, 8).map((f) => ({
      question: clampString(f.question || '', 180),
      answer: clampString(f.answer || '', 360),
    })),
    variantBHeadline: clampString(params.landingPage.variantBHeadline, 200),
    ga4MeasurementId: clampString(params.landingPage.ga4MeasurementId, 64),
    metaPixelId: clampString(params.landingPage.metaPixelId, 64),
    status: params.landingPage.status,
    htmlPreview: clampString(params.landingPage.htmlPreview, 16000),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    if (!params.existingId) {
      batch.set(landingRef, {
        id: landingId,
        orgId: params.orgId,
        createdByUid: params.actor.uid,
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      batch.update(landingRef, payload);
    }

    batch.set(doc(db, 'organizations', params.orgId, 'auditLogs', logId), {
      id: logId,
      orgId: params.orgId,
      actorUid: params.actor.uid,
      actorEmail,
      action: params.existingId ? 'landing_page.updated' : 'landing_page.created',
      targetId: landingId,
      summary: clampString(`Landing page "${payload.title}" (${payload.status}) guardada.`, 300),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return landingId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `organizations/${params.orgId}/landingPages/${landingId}`);
  }
}

export async function saveExperienceSessionRecord(params: {
  orgId: string;
  actor: User;
  existingId?: string;
  session: Omit<
    ExperienceSessionRecord,
    'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'
  >;
  auditAction?: string;
  auditSummary?: string;
}): Promise<string> {
  const sessionId = params.existingId ? sanitizeId(params.existingId, 'exp') : generateId('exp');
  const logId = generateId('log');
  const actorEmail = ensureMinString(
    params.actor.email || 'editor@gelob.local',
    3,
    'editor@gelob.local',
    180,
  ).toLowerCase();
  const sessionRef = doc(db, 'organizations', params.orgId, 'experienceSessions', sessionId);

  const payload = {
    experienceProfile: params.session.experienceProfile,
    currentStep: Math.max(1, Math.min(5, Math.floor(Number(params.session.currentStep || 1)))),
    goalInput: clampString(params.session.goalInput, 2000),
    detectedType: params.session.detectedType,
    detectedSectorId: ensureMinString(params.session.detectedSectorId, 1, 'personalizado', 64),
    detectedSectorName: clampString(params.session.detectedSectorName, 120),
    currency: safeCurrency(params.session.currency),
    interviewQuestions: params.session.interviewQuestions.slice(0, 25),
    dynamicFilters: params.session.dynamicFilters.slice(0, 25),
    inconsistencies: params.session.inconsistencies.slice(0, 20),
    memoryEntries: params.session.memoryEntries.slice(0, 30),
    simulation: params.session.simulation ?? null,
    proactiveRecommendations: params.session.proactiveRecommendations.slice(0, 20),
    linkedOpportunityId: clampString(params.session.linkedOpportunityId, 128),
    linkedFormId: clampString(params.session.linkedFormId, 128),
    linkedCampaignId: clampString(params.session.linkedCampaignId, 128),
    status: params.session.status,
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = params.existingId ? await getDoc(sessionRef) : null;
    const batch = writeBatch(db);
    if (!snap || !snap.exists()) {
      batch.set(sessionRef, {
        id: sessionId,
        orgId: params.orgId,
        createdByUid: params.actor.uid,
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      batch.update(sessionRef, payload);
    }

    if (params.auditAction && params.auditSummary) {
      batch.set(doc(db, 'organizations', params.orgId, 'auditLogs', logId), {
        id: logId,
        orgId: params.orgId,
        actorUid: params.actor.uid,
        actorEmail,
        action: clampString(params.auditAction, 80),
        targetId: sessionId,
        summary: clampString(params.auditSummary, 300),
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return sessionId;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `organizations/${params.orgId}/experienceSessions/${sessionId}`,
    );
  }
}

export async function saveDirectorPlaybookRecord(params: {
  orgId: string;
  actor: User;
  existingId?: string;
  playbook: Omit<
    DirectorPlaybookRecord,
    'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'
  >;
  auditAction?: string;
  auditSummary?: string;
}): Promise<string> {
  const playbookId = params.existingId ? sanitizeId(params.existingId, 'dir') : generateId('dir');
  const logId = generateId('log');
  const actorEmail = ensureMinString(
    params.actor.email || 'editor@gelob.local',
    3,
    'editor@gelob.local',
    180,
  ).toLowerCase();
  const playbookRef = doc(db, 'organizations', params.orgId, 'directorPlaybooks', playbookId);

  const payload = {
    title: ensureMinString(params.playbook.title, 2, 'Plan Director de Publicidad', 160),
    linkedOpportunityId: clampString(params.playbook.linkedOpportunityId, 128),
    offeringSummary: clampString(params.playbook.offeringSummary, 2000),
    targetLocation: clampString(params.playbook.targetLocation, 180),
    currency: safeCurrency(params.playbook.currency),
    depthLevel: params.playbook.depthLevel,
    diagnostic: params.playbook.diagnostic ?? null,
    campaignChoices: params.playbook.campaignChoices.slice(0, 15),
    technicalConfig: params.playbook.technicalConfig ?? null,
    destinationPlan: params.playbook.destinationPlan ?? null,
    budgetProtection: params.playbook.budgetProtection ?? null,
    competitorResearch: params.playbook.competitorResearch ?? null,
    qaChecklist: params.playbook.qaChecklist.slice(0, 20),
    qaCriticalAuthorizedOverride: Boolean(params.playbook.qaCriticalAuthorizedOverride),
    qaOverrideReason: clampString(params.playbook.qaOverrideReason, 400),
    tutorAlerts: params.playbook.tutorAlerts.slice(0, 20),
    platformUpdates: params.playbook.platformUpdates.slice(0, 10),
    campaignStages: params.playbook.campaignStages.slice(0, 40),
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = params.existingId ? await getDoc(playbookRef) : null;
    const batch = writeBatch(db);
    if (!snap || !snap.exists()) {
      batch.set(playbookRef, {
        id: playbookId,
        orgId: params.orgId,
        createdByUid: params.actor.uid,
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      batch.update(playbookRef, payload);
    }

    if (params.auditAction && params.auditSummary) {
      batch.set(doc(db, 'organizations', params.orgId, 'auditLogs', logId), {
        id: logId,
        orgId: params.orgId,
        actorUid: params.actor.uid,
        actorEmail,
        action: clampString(params.auditAction, 80),
        targetId: playbookId,
        summary: clampString(params.auditSummary, 300),
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return playbookId;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `organizations/${params.orgId}/directorPlaybooks/${playbookId}`,
    );
  }
}

export async function saveAbExperimentRecord(params: {
  orgId: string;
  actor: User;
  existingId?: string;
  experiment: Omit<
    AbExperimentRecord,
    'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'
  >;
}): Promise<string> {
  const experimentId = params.existingId ? sanitizeId(params.existingId, 'ab') : generateId('ab');
  const logId = generateId('log');
  const actorEmail = ensureMinString(
    params.actor.email || 'editor@gelob.local',
    3,
    'editor@gelob.local',
    180,
  ).toLowerCase();
  const expRef = doc(db, 'organizations', params.orgId, 'abExperiments', experimentId);

  const cleanVar = (v: AbExperimentVariantStats, fallbackLabel: string) => ({
    label: ensureMinString(v.label, 1, fallbackLabel, 100),
    creativeOrCopySummary: clampString(v.creativeOrCopySummary, 400),
    spend: Math.max(0, Number(v.spend || 0)),
    impressions: Math.max(0, Math.round(Number(v.impressions || 0))),
    clicks: Math.max(0, Math.round(Number(v.clicks || 0))),
    totalLeads: Math.max(0, Math.round(Number(v.totalLeads || 0))),
    qualifiedLeads: Math.max(0, Math.round(Number(v.qualifiedLeads || 0))),
    premiumLeads: Math.max(0, Math.round(Number(v.premiumLeads || 0))),
    closedSales: Math.max(0, Math.round(Number(v.closedSales || 0))),
    revenue: Math.max(0, Number(v.revenue || 0)),
  });

  const payload = {
    name: ensureMinString(params.experiment.name, 2, 'Experimento A/B Comercial', 160),
    linkedOpportunityId: clampString(params.experiment.linkedOpportunityId, 128),
    channel: safeCampaignChannel(params.experiment.channel),
    hypothesis: clampString(params.experiment.hypothesis, 600),
    variableTested: params.experiment.variableTested,
    primaryGoal: params.experiment.primaryGoal,
    minBudgetRequired: Math.max(0, Number(params.experiment.minBudgetRequired || 0)),
    currency: safeCurrency(params.experiment.currency),
    variantA: cleanVar(params.experiment.variantA, 'Variante A'),
    variantB: cleanVar(params.experiment.variantB, 'Variante B'),
    winningVariant: params.experiment.winningVariant,
    learningSummary: clampString(params.experiment.learningSummary, 1000),
    recommendedAction: clampString(params.experiment.recommendedAction, 600),
    status: params.experiment.status,
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = params.existingId ? await getDoc(expRef) : null;
    const batch = writeBatch(db);
    if (!snap || !snap.exists()) {
      batch.set(expRef, {
        id: experimentId,
        orgId: params.orgId,
        createdByUid: params.actor.uid,
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      batch.update(expRef, payload);
    }

    batch.set(doc(db, 'organizations', params.orgId, 'auditLogs', logId), {
      id: logId,
      orgId: params.orgId,
      actorUid: params.actor.uid,
      actorEmail,
      action: snap && snap.exists() ? 'ab_experiment.updated' : 'ab_experiment.created',
      targetId: experimentId,
      summary: clampString(
        `Experimento A/B "${payload.name}" · resultado: ${payload.winningVariant}.`,
        300,
      ),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return experimentId;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `organizations/${params.orgId}/abExperiments/${experimentId}`,
    );
  }
}

export async function restoreOrganizationBackupRecords(params: {
  orgId: string;
  actor: User;
  existingIds: {
    sectorIds: Set<string>;
    opportunityIds: Set<string>;
    smartFormIds: Set<string>;
    leadIds: Set<string>;
  };
  snapshotData: {
    sectorConfigs?: SectorConfigRecord[];
    opportunities?: OpportunityRecord[];
    smartForms?: SmartFormRecord[];
    leads?: OrganizationLeadRecord[];
  };
}): Promise<{ restoredCount: number; skippedCount: number }> {
  let restoredCount = 0;
  let skippedCount = 0;
  const actorEmail = ensureMinString(
    params.actor.email || 'admin@gelob.local',
    3,
    'admin@gelob.local',
    180,
  ).toLowerCase();

  const sanitizeStringArray = (val: unknown, maxItems: number, maxLen: number): string[] =>
    Array.isArray(val)
      ? val
          .filter((item): item is string => typeof item === 'string')
          .map((item) => clampString(item, maxLen))
          .filter(Boolean)
          .slice(0, maxItems)
      : [];

  const safeEnum = <T extends string>(val: unknown, allowed: readonly T[], fallback: T): T =>
    typeof val === 'string' && (allowed as readonly string[]).includes(val) ? (val as T) : fallback;

  try {
    const batch = writeBatch(db);
    let batchOps = 0;

    for (const sec of (params.snapshotData.sectorConfigs ?? []).slice(0, 10)) {
      const id = sanitizeId(sec.id || '', 'sec');
      if (params.existingIds.sectorIds.has(id)) {
        skippedCount += 1;
        continue;
      }
      batch.set(doc(db, 'organizations', params.orgId, 'sectorConfigs', id), {
        id,
        orgId: params.orgId,
        createdByUid: params.actor.uid,
        name: ensureMinString(sec.name, 2, 'Rubro restaurado', 120),
        category: ensureMinString(sec.category, 2, 'Comercial', 120),
        qualificationAxes: sanitizeStringArray(sec.qualificationAxes, 12, 160),
        progressiveQuestions: sanitizeStringArray(sec.progressiveQuestions, 12, 240),
        useBudgetRange: Boolean(sec.useBudgetRange),
        minBudget: clampString(String(sec.minBudget ?? ''), 40),
        maxBudget: clampString(String(sec.maxBudget ?? ''), 40),
        disqualifiers: sanitizeStringArray(sec.disqualifiers, 12, 200),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      restoredCount += 1;
      batchOps += 1;
    }

    for (const opp of (params.snapshotData.opportunities ?? []).slice(0, 15)) {
      const id = sanitizeId(opp.id || '', 'opp');
      if (params.existingIds.opportunityIds.has(id)) {
        skippedCount += 1;
        continue;
      }
      batch.set(doc(db, 'organizations', params.orgId, 'opportunities', id), {
        id,
        orgId: params.orgId,
        createdByUid: params.actor.uid,
        title: ensureMinString(opp.title, 2, 'Oportunidad restaurada', 140),
        opportunityType: safeEnum(
          opp.opportunityType,
          ['producto', 'servicio', 'negocio', 'franquicia', 'proyecto', 'inmueble', 'otro'],
          'producto',
        ),
        sectorId: ensureMinString(opp.sectorId || 'inmobiliario', 1, 'personalizado', 64),
        subSector: clampString(opp.subSector || '', 120),
        locationScope: clampString(opp.locationScope || '', 160),
        currency: safeCurrency(opp.currency),
        salePrice: Math.max(0, Number(opp.salePrice || 0)),
        initialInvestment: Math.max(0, Number(opp.initialInvestment || 0)),
        mandatoryMinimumCapital: Math.max(0, Number(opp.mandatoryMinimumCapital || 0)),
        maximumInvestment: Math.max(0, Number(opp.maximumInvestment || 0)),
        additionalCosts: clampString(opp.additionalCosts || '', 400),
        setupCosts: clampString(opp.setupCosts || '', 400),
        operatingExpensesEstimated: clampString(opp.operatingExpensesEstimated || '', 400),
        financingAvailable: Boolean(opp.financingAvailable),
        financingConditions: clampString(opp.financingConditions || '', 500),
        mandatoryRequirements: sanitizeStringArray(opp.mandatoryRequirements, 12, 240),
        negotiableRequirements: sanitizeStringArray(opp.negotiableRequirements, 12, 240),
        desirableRequirements: sanitizeStringArray(opp.desirableRequirements, 12, 240),
        availabilityStatus: clampString(opp.availabilityStatus || '', 120),
        commercialConditions: clampString(opp.commercialConditions || '', 1000),
        documentationSummary: clampString(opp.documentationSummary || '', 1500),
        mediaReferences: sanitizeStringArray(opp.mediaReferences, 10, 300),
        linkedDossierId: clampString(opp.linkedDossierId || '', 128),
        status: safeEnum(opp.status, ['borrador', 'activa', 'pausada', 'cerrada'], 'borrador'),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      restoredCount += 1;
      batchOps += 1;
    }

    for (const form of (params.snapshotData.smartForms ?? []).slice(0, 15)) {
      const id = sanitizeId(form.id || '', 'frm');
      if (params.existingIds.smartFormIds.has(id)) {
        skippedCount += 1;
        continue;
      }
      const sanitizedRules = Array.isArray(form.conditionalRules)
        ? form.conditionalRules
            .filter((r): r is NonNullable<typeof r> => Boolean(r && typeof r === 'object'))
            .slice(0, 10)
            .map((r) => ({
              triggerQuestion: clampString(String(r.triggerQuestion || ''), 180),
              triggerOperator: safeEnum(
                r.triggerOperator,
                ['contains', 'below_minimum', 'equals'],
                'contains',
              ),
              triggerValue: clampString(String(r.triggerValue || ''), 160),
              actionLabel: clampString(String(r.actionLabel || ''), 180),
            }))
        : [];
      batch.set(doc(db, 'organizations', params.orgId, 'smartForms', id), {
        id,
        orgId: params.orgId,
        createdByUid: params.actor.uid,
        title: ensureMinString(form.title, 2, 'Formulario restaurado', 140),
        linkedOpportunityId: clampString(form.linkedOpportunityId || '', 128),
        sectorId: ensureMinString(form.sectorId || 'inmobiliario', 1, 'personalizado', 64),
        showMinimumInvestment: Boolean(form.showMinimumInvestment),
        minimumInvestmentDisplay: clampString(form.minimumInvestmentDisplay || '', 120),
        introMessage: clampString(form.introMessage || '', 500),
        questions: sanitizeStringArray(form.questions, 12, 240),
        conditionalRules: sanitizedRules,
        requireEmailValidation: Boolean(form.requireEmailValidation ?? true),
        requirePhoneValidation: Boolean(form.requirePhoneValidation ?? true),
        active: Boolean(form.active ?? true),
        submissionsCount: Math.max(0, Math.round(Number(form.submissionsCount || 0))),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      restoredCount += 1;
      batchOps += 1;
    }

    for (const lead of (params.snapshotData.leads ?? []).slice(0, 30)) {
      const id = sanitizeId(lead.id || '', 'lead');
      if (params.existingIds.leadIds.has(id)) {
        skippedCount += 1;
        continue;
      }
      const leadDoc: Record<string, unknown> = {
        id,
        orgId: params.orgId,
        createdByUid: params.actor.uid,
        fullName: ensureMinString(lead.fullName, 1, 'Contacto restaurado', 120),
        email: clampString((lead.email || '').toLowerCase(), 180),
        phone: clampString(lead.phone || '', 50),
        sectorId: ensureMinString(lead.sectorId || 'inmobiliario', 1, 'personalizado', 64),
        location: clampString(lead.location || '', 120),
        declaredBudget: Math.max(0, Number(lead.declaredBudget || 0)),
        currency: safeCurrency(lead.currency),
        urgency: safeEnum(lead.urgency, ['inmediata', '30_dias', '90_dias', 'explorando'], '30_dias'),
        originChannel: safeEnum(
          lead.originChannel,
          ['whatsapp', 'instagram', 'facebook', 'formulario', 'manual'],
          'manual',
        ),
        campaignId: clampString(lead.campaignId || '', 128),
        consentRecorded: Boolean(lead.consentRecorded),
        verificationStatus: safeEnum(
          lead.verificationStatus,
          ['declarado', 'corroborado', 'formalmente_verificado', 'inferido', 'verificado'],
          'declarado',
        ),
        pipelineStage: safeEnum(
          lead.pipelineStage,
          [
            'nuevo',
            'pendiente_validacion',
            'en_evaluacion',
            'calificado',
            'premium',
            'en_seguimiento',
            'reunion_coordinada',
            'propuesta_enviada',
            'negociacion',
            'venta_concretada',
            'no_calificado',
            'descartado',
            'sin_respuesta',
            'contactado',
            'en_negociacion',
            'vendido',
          ],
          'nuevo',
        ),
        closedRevenue: Math.max(0, Number(lead.closedRevenue || 0)),
        score: Math.max(0, Math.min(100, Math.round(Number(lead.score || 0)))),
        priorityLabel: safeEnum(
          lead.priorityLabel,
          ['prioridad_alta', 'potencial', 'requiere_seguimiento', 'no_calificado'],
          'requiere_seguimiento',
        ),
        scoreBreakdown: sanitizeStringArray(lead.scoreBreakdown, 10, 180),
        notes: clampString(lead.notes || '', 1000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      if (typeof lead.linkedOpportunityId === 'string') {
        leadDoc.linkedOpportunityId = clampString(lead.linkedOpportunityId, 128);
      }
      if (lead.capitalState !== undefined) {
        leadDoc.capitalState = safeEnum(
          lead.capitalState,
          [
            'liquido_disponible_hoy',
            'capital_conseguible_futuro',
            'comprometido_otro_proyecto',
            'sujeto_a_venta_pendiente',
            'financiacion_solicitada',
            'financiacion_aprobada',
            'sin_capital_suficiente',
            'no_informado',
          ],
          'no_informado',
        );
      }
      if (lead.leadCategory !== undefined) {
        leadDoc.leadCategory = safeEnum(
          lead.leadCategory,
          ['premium', 'calificado', 'en_desarrollo', 'no_calificado', 'invalido', 'pendiente_validacion'],
          'pendiente_validacion',
        );
      }
      if (lead.meetsMandatoryRequirements !== undefined) {
        leadDoc.meetsMandatoryRequirements = Boolean(lead.meetsMandatoryRequirements);
      }
      if (typeof lead.disqualificationReason === 'string') {
        leadDoc.disqualificationReason = clampString(lead.disqualificationReason, 400);
      }
      if (Array.isArray(lead.missingData)) {
        leadDoc.missingData = sanitizeStringArray(lead.missingData, 10, 140);
      }
      if (lead.confidenceLevel !== undefined) {
        leadDoc.confidenceLevel = safeEnum(lead.confidenceLevel, ['alto', 'medio', 'bajo'], 'medio');
      }
      if (typeof lead.evaluatedAt === 'string') {
        leadDoc.evaluatedAt = clampString(lead.evaluatedAt, 64);
      }
      if (typeof lead.interestNotes === 'string') {
        leadDoc.interestNotes = clampString(lead.interestNotes, 500);
      }
      if (typeof lead.assignedToEmail === 'string') {
        leadDoc.assignedToEmail = clampString(lead.assignedToEmail.toLowerCase(), 180);
      }
      if (typeof lead.nextAction === 'string') {
        leadDoc.nextAction = clampString(lead.nextAction, 240);
      }
      if (typeof lead.nextActionDate === 'string') {
        leadDoc.nextActionDate = clampString(lead.nextActionDate, 64);
      }
      if (Array.isArray(lead.tags)) {
        leadDoc.tags = sanitizeStringArray(lead.tags, 10, 48);
      }
      if (Array.isArray(lead.communications)) {
        leadDoc.communications = lead.communications
          .filter((c): c is NonNullable<typeof c> => Boolean(c && typeof c === 'object'))
          .slice(0, 20)
          .map((c) => ({
            id: clampString(String(c.id || generateId('comm')), 64),
            channel: clampString(String(c.channel || 'manual'), 40),
            note: clampString(String(c.note || ''), 300),
            createdAt: clampString(String(c.createdAt || new Date().toISOString()), 64),
            authorEmail: clampString(String(c.authorEmail || actorEmail).toLowerCase(), 180),
          }));
      }

      batch.set(doc(db, 'organizations', params.orgId, 'leads', id), leadDoc);
      restoredCount += 1;
      batchOps += 1;
    }

    if (batchOps > 0) {
      const logId = generateId('log');
      batch.set(doc(db, 'organizations', params.orgId, 'auditLogs', logId), {
        id: logId,
        orgId: params.orgId,
        actorUid: params.actor.uid,
        actorEmail,
        action: 'org.backup_restored',
        targetId: params.orgId,
        summary: clampString(
          `Restauración controlada desde respaldo: ${restoredCount} registro(s) recuperado(s), ${skippedCount} existente(s) preservado(s).`,
          300,
        ),
        createdAt: serverTimestamp(),
      });
      await batch.commit();
    }

    return { restoredCount, skippedCount };
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `organizations/${params.orgId}/restoreBackup`,
    );
  }
}

export async function saveDocumentAnalysisRecord(params: {
  orgId: string;
  actor: User;
  existingId?: string;
  analysis: Omit<
    DocumentAnalysisRecord,
    'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'
  >;
  auditAction?: string;
  auditSummary?: string;
}): Promise<string> {
  const analysisId = params.existingId ? sanitizeId(params.existingId, 'doca') : generateId('doca');
  const logId = generateId('log');
  const actorEmail = ensureMinString(
    params.actor.email || 'editor@gelob.local',
    3,
    'editor@gelob.local',
    180,
  ).toLowerCase();
  const docRef = doc(db, 'organizations', params.orgId, 'documentAnalyses', analysisId);

  const safeTitle = ensureMinString(params.analysis.title, 2, 'Análisis documental comercial', 160);
  const mutableFields = {
    title: safeTitle,
    linkedOpportunityId: clampString(params.analysis.linkedOpportunityId || '', 128),
    linkedFormId: clampString(params.analysis.linkedFormId || '', 128),
    taxonomyClassification: params.analysis.taxonomyClassification,
    economicExtraction: params.analysis.economicExtraction,
    commercialCard: params.analysis.commercialCard,
    provenance: params.analysis.provenance.slice(0, 30),
    contradictionsAndErrors: params.analysis.contradictionsAndErrors.slice(0, 20),
    smartFormBlueprint: params.analysis.smartFormBlueprint,
    adaptiveScoringBlueprint: params.analysis.adaptiveScoringBlueprint,
    versionDiff: params.analysis.versionDiff ?? null,
    reviewStatus: params.analysis.reviewStatus,
    updatedAt: serverTimestamp(),
  };

  try {
    const existingSnap = params.existingId ? await getDoc(docRef) : null;
    const batch = writeBatch(db);
    if (!existingSnap || !existingSnap.exists()) {
      batch.set(docRef, {
        id: analysisId,
        orgId: params.orgId,
        createdByUid: params.actor.uid,
        versionNumber: Math.max(1, Math.min(500, Math.round(params.analysis.versionNumber || 1))),
        parentAnalysisId: clampString(params.analysis.parentAnalysisId || '', 128),
        analyzedFiles: params.analysis.analyzedFiles.slice(0, 10),
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
    } else {
      batch.update(docRef, mutableFields);
    }

    batch.set(doc(db, 'organizations', params.orgId, 'auditLogs', logId), {
      id: logId,
      orgId: params.orgId,
      actorUid: params.actor.uid,
      actorEmail,
      action: clampString(
        params.auditAction || (existingSnap?.exists() ? 'document.analysis_updated' : 'document.analysis_created'),
        80,
      ),
      targetId: analysisId,
      summary: clampString(
        params.auditSummary ||
          `Análisis documental "${safeTitle}" (v${params.analysis.versionNumber}) · estado: ${params.analysis.reviewStatus}.`,
        300,
      ),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return analysisId;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `organizations/${params.orgId}/documentAnalyses/${analysisId}`,
    );
  }
}

export function getPublicFunnelId(sourceId: string): string {
  return sanitizeId(`pub_${sourceId}`, 'pub').slice(0, 128);
}

export async function publishPublicFunnelRecord(params: {
  orgId: string;
  orgDisplayName: string;
  sourceId: string;
  funnelType: PublicFunnelType;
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
  conditionalRules: SmartFormRecord['conditionalRules'];
  requireEmailValidation: boolean;
  requirePhoneValidation: boolean;
  ga4MeasurementId: string;
  metaPixelId: string;
  linkedOpportunityId: string;
  linkedFormId: string;
  sectorId: string;
  financingAvailable: boolean;
  active: boolean;
}): Promise<string> {
  const funnelId = getPublicFunnelId(params.sourceId);
  const ref = doc(db, 'publicFunnels', funnelId);
  const mutableFields = {
    orgDisplayName: clampString(params.orgDisplayName, 120),
    title: ensureMinString(params.title, 2, 'Oportunidad Comercial GELOB', 140),
    opportunityTitle: clampString(params.opportunityTitle, 140),
    currency: safeCurrency(params.currency),
    minimumCapital: Math.max(0, Number(params.minimumCapital || 0)),
    showMinimumInvestment: Boolean(params.showMinimumInvestment),
    minimumInvestmentDisplay: clampString(params.minimumInvestmentDisplay, 120),
    introMessage: clampString(params.introMessage, 500),
    headline: clampString(params.headline, 200),
    variantBHeadline: clampString(params.variantBHeadline, 200),
    subheadline: clampString(params.subheadline, 400),
    heroCtaText: clampString(params.heroCtaText || 'Solicitar evaluación comercial', 80),
    valueBullets: params.valueBullets.slice(0, 10).map((b) => clampString(b, 200)).filter(Boolean),
    requirementsSummary: clampString(params.requirementsSummary, 500),
    faqItems: params.faqItems.slice(0, 8).map((f) => ({
      question: clampString(f.question || '', 180),
      answer: clampString(f.answer || '', 360),
    })),
    questions: params.questions.slice(0, 12).map((q) => clampString(q, 240)).filter(Boolean),
    conditionalRules: params.conditionalRules.slice(0, 10).map((r) => ({
      triggerQuestion: clampString(r.triggerQuestion || '', 180),
      triggerOperator: r.triggerOperator || 'contains',
      triggerValue: clampString(r.triggerValue || '', 120),
      actionLabel: clampString(r.actionLabel || '', 180),
    })),
    requireEmailValidation: Boolean(params.requireEmailValidation),
    requirePhoneValidation: Boolean(params.requirePhoneValidation),
    ga4MeasurementId: clampString(params.ga4MeasurementId, 64),
    metaPixelId: clampString(params.metaPixelId, 64),
    linkedOpportunityId: clampString(params.linkedOpportunityId, 128),
    linkedFormId: clampString(params.linkedFormId, 128),
    sectorId: clampString(params.sectorId || 'personalizado', 64),
    financingAvailable: Boolean(params.financingAvailable),
    active: Boolean(params.active),
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        id: funnelId,
        orgId: params.orgId,
        sourceId: sanitizeId(params.sourceId, 'src'),
        funnelType: params.funnelType,
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, mutableFields);
    }
    return funnelId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `publicFunnels/${funnelId}`);
  }
}

export async function getPublicFunnelById(funnelId: string): Promise<PublicFunnelRecord | null> {
  const safeFunnelId = sanitizeId(funnelId, 'pub');
  try {
    const snap = await getDoc(doc(db, 'publicFunnels', safeFunnelId));
    if (!snap.exists()) return null;
    const raw = snap.data();
    return {
      id: String(raw.id || safeFunnelId),
      orgId: String(raw.orgId || ''),
      sourceId: String(raw.sourceId || ''),
      funnelType: raw.funnelType === 'landing' ? 'landing' : 'form',
      orgDisplayName: String(raw.orgDisplayName || ''),
      title: String(raw.title || ''),
      opportunityTitle: String(raw.opportunityTitle || ''),
      currency: safeCurrency(raw.currency),
      minimumCapital: Number(raw.minimumCapital || 0),
      showMinimumInvestment: Boolean(raw.showMinimumInvestment),
      minimumInvestmentDisplay: String(raw.minimumInvestmentDisplay || ''),
      introMessage: String(raw.introMessage || ''),
      headline: String(raw.headline || ''),
      variantBHeadline: String(raw.variantBHeadline || ''),
      subheadline: String(raw.subheadline || ''),
      heroCtaText: String(raw.heroCtaText || 'Enviar consulta'),
      valueBullets: Array.isArray(raw.valueBullets) ? raw.valueBullets : [],
      requirementsSummary: String(raw.requirementsSummary || ''),
      faqItems: Array.isArray(raw.faqItems) ? (raw.faqItems as LandingPageFaqItem[]) : [],
      questions: Array.isArray(raw.questions) ? raw.questions : [],
      conditionalRules: Array.isArray(raw.conditionalRules) ? raw.conditionalRules : [],
      requireEmailValidation: Boolean(raw.requireEmailValidation ?? true),
      requirePhoneValidation: Boolean(raw.requirePhoneValidation ?? true),
      ga4MeasurementId: String(raw.ga4MeasurementId || ''),
      metaPixelId: String(raw.metaPixelId || ''),
      linkedOpportunityId: String(raw.linkedOpportunityId || ''),
      linkedFormId: String(raw.linkedFormId || ''),
      sectorId: String(raw.sectorId || 'personalizado'),
      financingAvailable: Boolean(raw.financingAvailable),
      active: Boolean(raw.active),
      createdAt: formatTimestamp(raw.createdAt),
      updatedAt: formatTimestamp(raw.updatedAt),
    };
  } catch {
    return null;
  }
}

export async function submitPublicFunnelInquiry(params: {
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
  urgency: PublicSubmissionRecord['urgency'];
  answersSummary: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  utmContent: string;
  fbclid: string;
  gclid: string;
  originChannel: PublicSubmissionRecord['originChannel'];
}): Promise<string> {
  const subId = generateId('sub');
  const orgId = sanitizeId(params.orgId, 'org');
  const funnelId = sanitizeId(params.funnelId, 'pub');

  await setDoc(doc(db, 'organizations', orgId, 'publicSubmissions', subId), {
    id: subId,
    orgId,
    funnelId,
    funnelType: params.funnelType,
    abVariant: params.abVariant === 'B' ? 'B' : 'A',
    fullName: ensureMinString(params.fullName, 2, 'Interesado', 120),
    email: clampString(params.email.toLowerCase(), 180),
    phone: clampString(params.phone, 50),
    location: clampString(params.location, 120),
    declaredBudget: Math.max(0, Math.min(1000000000, Number(params.declaredBudget || 0))),
    currency: safeCurrency(params.currency),
    capitalState: params.capitalState,
    urgency: params.urgency,
    answersSummary: clampString(params.answersSummary, 1000),
    consentRecorded: true,
    utmSource: clampString(params.utmSource, 80),
    utmMedium: clampString(params.utmMedium, 80),
    utmCampaign: clampString(params.utmCampaign, 120),
    utmContent: clampString(params.utmContent, 120),
    fbclid: clampString(params.fbclid, 160),
    gclid: clampString(params.gclid, 160),
    originChannel: params.originChannel,
    status: 'pendiente_sync',
    linkedLeadId: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return subId;
}

export async function markPublicSubmissionSynced(params: {
  orgId: string;
  submissionId: string;
  linkedLeadId: string;
  status?: 'sincronizado' | 'descartado';
}): Promise<void> {
  try {
    await updateDoc(
      doc(db, 'organizations', params.orgId, 'publicSubmissions', params.submissionId),
      {
        status: params.status || 'sincronizado',
        linkedLeadId: clampString(params.linkedLeadId, 128),
        updatedAt: serverTimestamp(),
      },
    );
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `organizations/${params.orgId}/publicSubmissions/${params.submissionId}`,
    );
  }
}





