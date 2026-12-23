/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MainDashboardPanel } from './components/dashboard/MainDashboardPanel';
import { ContextualAssistantDrawer } from './components/common/ContextualAssistantDrawer';
import { SectionSubTabs } from './components/common/SectionSubTabs';
import { GlobalSearchModal } from './components/layout/GlobalSearchModal';
import { MobileBottomNav } from './components/layout/MobileBottomNav';
import { Sidebar } from './components/layout/Sidebar';
import { TopBar, TopBarNotification } from './components/layout/TopBar';
import { PublicFunnelView } from './components/public/PublicFunnelView';
import { CreativeStudioView } from './components/views/CreativeStudioView';
import { AudiencesHubView } from './components/views/AudiencesHubView';
import { AutomationsView } from './components/views/AutomationsView';
import { CampaignHubView } from './components/views/CampaignHubView';
import { CaptureCenterView } from './components/views/CaptureCenterView';
import { CrmView } from './components/views/CrmView';
import { DirectorPublicitarioView } from './components/views/DirectorPublicitarioView';
import { DocumentIntelligenceView } from './components/views/DocumentIntelligenceView';
import { GoogleAdsWorkspaceView } from './components/views/GoogleAdsWorkspaceView';
import { HaceloPorMiView } from './components/views/HaceloPorMiView';
import { IntegrationsView } from './components/views/IntegrationsView';
import { LeadQualificationView } from './components/views/LeadQualificationView';
import { MarketResearchView } from './components/views/MarketResearchView';
import { MetaAdsWorkspaceView } from './components/views/MetaAdsWorkspaceView';
import { OpportunitiesView } from './components/views/OpportunitiesView';
import { OrganizationSecurityView } from './components/views/OrganizationSecurityView';
import { ProfitabilityView } from './components/views/ProfitabilityView';
import { SectorEngineView } from './components/views/SectorEngineView';
import { SmartDatabaseView } from './components/views/SmartDatabaseView';
import { SmartFormsView } from './components/views/SmartFormsView';
import { auth, googleProvider, testFirestoreConnection } from './lib/firebase';
import {
  acceptTeamInvitation,
  addApprovalQueueItems,
  createAdCreativeRecord,
  createCampaignRecord,
  createCaptureWithLead,
  createFranchiseDossierRecord,
  createMarketReportRecord,
  createOrganizationAtomic,
  createTeamInvitation,
  decideApprovalQueueItem,
  deployFranchiseCampaignAssets,
  fetchPendingInvitation,
  listUserOrganizations,
  LoadedOrgBundle,
  loadOrganizationBundle,
  markPublicSubmissionSynced,
  publishPublicFunnelRecord,
  recordBackupExportAudit,
  restoreOrganizationBackupRecords,
  revokeTeamInvitation,
  saveAbExperimentRecord,
  saveAutomationRule,
  saveDirectorPlaybookRecord,
  saveDocumentAnalysisRecord,
  saveExperienceSessionRecord,
  saveGovernanceSettings,
  saveIntegrationConnection,
  saveLandingPageRecord,
  saveLeadRecord,
  saveOpportunityRecord,
  saveOrgAssistantPlan,
  saveOrgBriefDraft,
  saveOrgSubscription,
  saveSectorConfigRecord,
  saveSmartFormRecord,
  syncSignedInUserProfile,
  updateAdCreativeApproval,
  updateCampaignState,
  updateCaptureStatus,
  updateMemberPermissions,
  updateOrganizationSettings,
  updateUserActivePreferences,
} from './services/gelobStore';
import {
  CampaignBlueprint,
  createEmptyBlueprint,
  loadBlueprintsFromStorage,
  saveBlueprintsToStorage,
} from './utils/campaignBlueprint';
import { LeadWriteData, mergeIncomingLead } from './utils/leadMerge';
import { findDuplicateLead, scoreLeadCompatibility } from './utils/leadScoring';
import {
  detectLostSalesAndOpportunities,
  evaluateCampaignTrafficLights,
} from './utils/commercialHealth';
import { detectOutdatedConfigsForOpportunities } from './utils/operationalMemorySync';
import {
  AbExperimentRecord,
  AdCampaignRecord,
  AdCreativeRecord,
  AgentType,
  ApprovalQueueItemRecord,
  AssistantFollowUpAnswer,
  AssistantPlanPayload,
  AutonomyMode,
  AutosaveStatus,
  CampaignChannel,
  CaptureEntryRecord,
  CaptureStatus,
  CommercialGoalDraft,
  CurrencyCode,
  DirectorPlaybookRecord,
  DocumentAnalysisRecord,
  ExperienceProfileMode,
  ExperienceSessionRecord,
  FranchiseDossierRecord,
  IntegrationServiceId,
  IntegrationStatus,
  LandingPageRecord,
  LanguageCode,
  MarketReportRecord,
  NavigationSectionId,
  OpportunityRecord,
  OrgMemberStatus,
  OrgRole,
  OrganizationLeadRecord,
  OrganizationMemberRecord,
  PlanTierId,
  SectorConfigRecord,
  SmartFormRecord,
  ThemeMode,
  UserOrgMembershipRecord,
  UserProfileMode,
  WorkspaceGuidanceMode,
} from './types/gelob';

const THEME_STORAGE_KEY = 'gelob_theme_mode';
const PROFILE_STORAGE_KEY = 'gelob_profile_mode';
const GUIDANCE_MODE_STORAGE_KEY = 'gelob_guidance_mode';
const EXPERIENCE_PROFILE_STORAGE_KEY = 'gelob_experience_profile_mode';
const BRIEF_STORAGE_KEY = 'gelob_phase1_goal_draft';

const INITIAL_GOAL_DRAFT: CommercialGoalDraft = {
  id: 'primary',
  profileMode: 'emprendedor',
  offeringName: '',
  sectorId: 'inmobiliario',
  customSectorName: '',
  locationScope: '',
  currency: 'USD',
  estimatedTicket: '',
  budgetMin: '',
  budgetMax: '',
  useBudgetRange: false,
  commercialObjective: '',
  updatedAt: '',
};

function readInitialTheme(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') {
      return saved;
    }
  } catch {
    // Ignore storage unavailability
  }
  return 'dark';
}

function readInitialProfile(): UserProfileMode {
  try {
    const saved = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (saved === 'emprendedor' || saved === 'empresa') {
      return saved;
    }
  } catch {
    // Ignore storage unavailability
  }
  return 'emprendedor';
}

function readInitialExperienceProfile(): ExperienceProfileMode {
  try {
    const saved = window.localStorage.getItem(EXPERIENCE_PROFILE_STORAGE_KEY);
    if (
      saved === 'emprendedor' ||
      saved === 'empresa' ||
      saved === 'agencia' ||
      saved === 'inversor'
    ) {
      return saved;
    }
  } catch {
    // Ignore storage unavailability
  }
  return readInitialProfile();
}

function readInitialDraft(): CommercialGoalDraft {
  try {
    const raw = window.localStorage.getItem(BRIEF_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CommercialGoalDraft>;
      return { ...INITIAL_GOAL_DRAFT, ...parsed };
    }
  } catch {
    // Ignore invalid JSON
  }
  return INITIAL_GOAL_DRAFT;
}

function readInviteFromUrl(): { orgId: string; inviteId: string } | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const orgId = params.get('org')?.trim() ?? '';
    const inviteId = params.get('invite')?.trim() ?? '';
    if (orgId && inviteId) {
      return { orgId, inviteId };
    }
  } catch {
    // Ignore URL errors
  }
  return null;
}

function readFunnelIdFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const funnel = params.get('funnel')?.trim() ?? '';
    if (funnel && /^[a-zA-Z0-9_-]{2,128}$/.test(funnel)) {
      return funnel;
    }
  } catch {
    // Ignore URL errors
  }
  return null;
}

export default function App() {
  const [activePublicFunnelId, setActivePublicFunnelId] = useState<string | null>(
    readFunnelIdFromUrl,
  );
  const [theme, setTheme] = useState<ThemeMode>(readInitialTheme);
  const [profileMode, setProfileMode] = useState<UserProfileMode>(readInitialProfile);
  const [guidanceMode, setGuidanceMode] = useState<WorkspaceGuidanceMode>(() => {
    try {
      const saved = window.localStorage.getItem(GUIDANCE_MODE_STORAGE_KEY);
      if (saved === 'guiado' || saved === 'avanzado') return saved;
    } catch {
      // Ignore storage error
    }
    return 'guiado';
  });
  const [activeProjectId, setActiveProjectId] = useState<string>('all');
  const [assistantDrawerOpen, setAssistantDrawerOpen] = useState(false);
  const [autosaveStatus, setAutosaveStatus] = useState<AutosaveStatus>('idle');
  const [blueprints, setBlueprints] = useState<CampaignBlueprint[]>(() =>
    loadBlueprintsFromStorage('local'),
  );
  const [activeBlueprintId, setActiveBlueprintId] = useState<string | null>(null);
  const [experienceProfile, setExperienceProfile] = useState<ExperienceProfileMode>(
    readInitialExperienceProfile,
  );
  const [pendingInviteFromUrl] = useState<{ orgId: string; inviteId: string } | null>(
    readInviteFromUrl,
  );
  const [activeSection, setActiveSection] = useState<NavigationSectionId>(() =>
    readInviteFromUrl() ? 'organizacion-saas' : 'panel-principal',
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('gelob_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [goalDraft, setGoalDraft] = useState<CommercialGoalDraft>(readInitialDraft);
  // Ref para no recargar la organización (y revertir el modo) cada vez que cambia el perfil.
  const profileModeRef = useRef(profileMode);
  profileModeRef.current = profileMode;
  const syncedSubmissionsRef = useRef<Set<string>>(new Set());

  // Authenticated User & Full Active Org Bundle (Phases 2–10 + Franchises)
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [memberships, setMemberships] = useState<UserOrgMembershipRecord[]>([]);
  const [orgBundle, setOrgBundle] = useState<LoadedOrgBundle | null>(null);

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage unavailability
    }
  }, [theme]);

  useEffect(() => {
    try {
      window.localStorage.setItem('gelob_sidebar_collapsed', String(sidebarCollapsed));
    } catch {
      // Ignore storage unavailability
    }
  }, [sidebarCollapsed]);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setGlobalSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, []);

  useEffect(() => {
    void testFirestoreConnection();
  }, []);

  const loadOrgAndBundle = useCallback(async (orgId: string, uid: string) => {
    const bundle = await loadOrganizationBundle(orgId, uid);
    setOrgBundle(bundle);
    if (!bundle) return;

    setProfileMode(bundle.organization.mode);
    if (bundle.primaryBriefDraft) {
      setGoalDraft(bundle.primaryBriefDraft);
    } else {
      setGoalDraft({
        ...INITIAL_GOAL_DRAFT,
        profileMode: bundle.organization.mode,
        currency: bundle.organization.defaultCurrency,
      });
    }
  }, []);

  const refreshSignedInState = useCallback(
    async (signedInUser: User, preferredOrgId?: string) => {
      const userProfile = await syncSignedInUserProfile(signedInUser, profileModeRef.current);
      const userOrgs = await listUserOrganizations(signedInUser.uid);
      setMemberships(userOrgs);

      const targetOrgId =
        preferredOrgId ||
        (userProfile.activeOrganizationId &&
        userOrgs.some((o) => o.orgId === userProfile.activeOrganizationId)
          ? userProfile.activeOrganizationId
          : userOrgs[0]?.orgId ?? '');

      if (targetOrgId) {
        await loadOrgAndBundle(targetOrgId, signedInUser.uid);
      } else {
        setOrgBundle(null);
        setProfileMode(userProfile.defaultProfileMode);
      }
    },
    [loadOrgAndBundle],
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setErrorMessage(null);

      if (!nextUser) {
        setMemberships([]);
        setOrgBundle(null);
        return;
      }

      try {
        await refreshSignedInState(nextUser);
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'No se pudo cargar la sesión y las organizaciones.',
        );
      }
    });
    return unsubscribe;
  }, [refreshSignedInState]);

  const activeOrg = orgBundle?.organization ?? null;
  const currentMember = orgBundle?.currentMember ?? null;
  const members = orgBundle?.members ?? [];
  const invitations = orgBundle?.invitations ?? [];
  const auditLogs = orgBundle?.auditLogs ?? [];
  const assistantPlan = orgBundle?.primaryAssistantPlan ?? null;
  const marketReports = orgBundle?.marketReports ?? [];
  const sectorConfigs = orgBundle?.sectorConfigs ?? [];
  const leads = orgBundle?.leads ?? [];
  const adCreatives = orgBundle?.adCreatives ?? [];
  const campaigns = orgBundle?.campaigns ?? [];
  const captures = orgBundle?.captures ?? [];
  const automationRules = orgBundle?.automationRules ?? [];
  const approvalQueue = orgBundle?.approvalQueue ?? [];
  const governanceSettings = orgBundle?.governanceSettings ?? null;
  const integrations = orgBundle?.integrations ?? [];
  const subscription = orgBundle?.subscription ?? null;
  const franchiseDossiers = orgBundle?.franchiseDossiers ?? [];
  const opportunities = orgBundle?.opportunities ?? [];
  const smartForms = orgBundle?.smartForms ?? [];
  const landingPages = orgBundle?.landingPages ?? [];
  const experienceSessions = orgBundle?.experienceSessions ?? [];
  const directorPlaybooks = orgBundle?.directorPlaybooks ?? [];
  const abExperiments = orgBundle?.abExperiments ?? [];
  const documentAnalyses = orgBundle?.documentAnalyses ?? [];
  const publicSubmissions = orgBundle?.publicSubmissions ?? [];

  useEffect(() => {
    try {
      window.localStorage.setItem(GUIDANCE_MODE_STORAGE_KEY, guidanceMode);
    } catch {
      // Ignore storage error
    }
  }, [guidanceMode]);

  useEffect(() => {
    const scopeId = activeOrg?.id || 'local';
    const loaded = loadBlueprintsFromStorage(scopeId);
    setBlueprints(loaded);
    setActiveBlueprintId((prev) => (prev && loaded.some((b) => b.id === prev) ? prev : loaded[0]?.id ?? null));
  }, [activeOrg?.id]);

  const handleUpsertBlueprint = useCallback(
    (next: CampaignBlueprint) => {
      const scopeId = activeOrg?.id || 'local';
      setAutosaveStatus('guardando');
      setBlueprints((prev) => {
        const exists = prev.some((b) => b.id === next.id);
        const updated = exists
          ? prev.map((b) => (b.id === next.id ? next : b))
          : [next, ...prev];
        const ok = saveBlueprintsToStorage(scopeId, updated);
        setAutosaveStatus(ok ? 'guardado' : 'error');
        return updated;
      });
    },
    [activeOrg?.id],
  );

  const handleDeleteBlueprint = useCallback(
    (id: string) => {
      const scopeId = activeOrg?.id || 'local';
      setBlueprints((prev) => {
        const updated = prev.filter((b) => b.id !== id);
        saveBlueprintsToStorage(scopeId, updated);
        return updated;
      });
      setActiveBlueprintId((prev) => (prev === id ? null : prev));
    },
    [activeOrg?.id],
  );

  const handleCreateNewBlueprintAndOpen = useCallback(() => {
    const opp =
      activeProjectId !== 'all'
        ? opportunities.find((o) => o.id === activeProjectId) ?? null
        : null;
    const created = createEmptyBlueprint({
      orgId: activeOrg?.id || 'local',
      opportunity: opp,
    });
    handleUpsertBlueprint(created);
    setActiveBlueprintId(created.id);
    setActiveSection('mis-campanas');
  }, [activeOrg?.id, activeProjectId, handleUpsertBlueprint, opportunities]);

  const activeOpportunity =
    activeProjectId !== 'all'
      ? opportunities.find((o) => o.id === activeProjectId) ?? null
      : null;

  const activeBlueprint =
    blueprints.find((b) => b.id === activeBlueprintId) ??
    (activeOpportunity
      ? blueprints.find((b) => b.product.linkedOpportunityId === activeOpportunity.id) ?? null
      : blueprints[0] ?? null);

  const handleSignIn = async () => {
    setBusyAction('auth');
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await signInWithPopup(auth, googleProvider);
      setStatusMessage('Sesión iniciada correctamente con Google.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'No se pudo completar el inicio de sesión con Google.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleSignOut = async () => {
    setBusyAction('auth');
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await signOut(auth);
      setStatusMessage('Sesión cerrada.');
      setGoalDraft(readInitialDraft());
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Error al cerrar sesión.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleSelectOrganization = async (orgId: string) => {
    if (!user) return;
    setBusyAction('select-org');
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await updateUserActivePreferences(user.uid, { activeOrganizationId: orgId });
      await loadOrgAndBundle(orgId, user.uid);
      setStatusMessage('Organización activa actualizada.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'No se pudo cambiar de organización.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateOrganization = async (input: {
    name: string;
    mode: UserProfileMode;
    defaultCurrency: CurrencyCode;
    defaultLanguage: LanguageCode;
    brandsCount: number;
    branchesCount: number;
  }) => {
    if (!user) return;
    setBusyAction('create-org');
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const orgId = await createOrganizationAtomic({ user, ...input });
      await refreshSignedInState(user, orgId);
      setStatusMessage(`Organización "${input.name}" creada con aislamiento propio.`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'No se pudo crear la organización.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleUpdateOrganization = async (input: {
    name: string;
    mode: UserProfileMode;
    defaultCurrency: CurrencyCode;
    defaultLanguage: LanguageCode;
    brandsCount: number;
    branchesCount: number;
  }) => {
    if (!user || !activeOrg || !currentMember) return;
    setBusyAction('update-org');
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await updateOrganizationSettings({
        org: activeOrg,
        updates: input,
        actor: user,
        actorRole: currentMember.role,
      });
      await refreshSignedInState(user, activeOrg.id);
      setStatusMessage('Configuración de la organización guardada.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'No se pudo actualizar la organización.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateInvitation = async (input: {
    email: string;
    role: Exclude<OrgRole, 'owner'>;
    canApproveSpend: boolean;
  }): Promise<string | null> => {
    if (!user || !activeOrg) return null;
    setBusyAction('create-invite');
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const inviteId = await createTeamInvitation({
        orgId: activeOrg.id,
        orgName: activeOrg.name,
        email: input.email,
        role: input.role,
        canApproveSpend: input.canApproveSpend,
        actor: user,
      });
      await loadOrgAndBundle(activeOrg.id, user.uid);
      setStatusMessage(
        `Invitación emitida para ${input.email}. Copiá el enlace para que pueda aceptarla.`,
      );
      return inviteId;
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'No se pudo crear la invitación.',
      );
      return null;
    } finally {
      setBusyAction(null);
    }
  };

  const handleRevokeInvitation = async (inviteId: string, email: string) => {
    if (!user || !activeOrg) return;
    setBusyAction('revoke-invite');
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await revokeTeamInvitation({
        orgId: activeOrg.id,
        inviteId,
        targetEmail: email,
        actor: user,
      });
      await loadOrgAndBundle(activeOrg.id, user.uid);
      setStatusMessage(`Invitación revocada para ${email}.`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'No se pudo revocar la invitación.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleAcceptInvitationCode = async (orgId: string, inviteId: string) => {
    if (!user) return;
    setBusyAction('accept-invite');
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const invitation = await fetchPendingInvitation(orgId, inviteId);
      if (!invitation) {
        setErrorMessage('No se encontró la invitación indicada.');
        return;
      }
      if (invitation.status !== 'pending') {
        setErrorMessage('Esta invitación ya fue utilizada o revocada.');
        return;
      }
      if (invitation.email !== (user.email || '').toLowerCase()) {
        setErrorMessage(
          `Esta invitación corresponde a ${invitation.email} y tu sesión actual es ${user.email}.`,
        );
        return;
      }
      await acceptTeamInvitation({ invitation, user });
      await refreshSignedInState(user, invitation.orgId);
      setStatusMessage(`Te uniste a "${invitation.orgName}" correctamente.`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'No se pudo aceptar la invitación.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleUpdateMember = async (
    member: OrganizationMemberRecord,
    updates: {
      role: Exclude<OrgRole, 'owner'>;
      status: OrgMemberStatus;
      canApproveSpend: boolean;
    },
  ) => {
    if (!user || !activeOrg) return;
    setBusyAction(`member-${member.uid}`);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await updateMemberPermissions({
        org: activeOrg,
        member,
        updates,
        actor: user,
      });
      await loadOrgAndBundle(activeOrg.id, user.uid);
      setStatusMessage(`Permisos actualizados para ${member.email}.`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'No se pudieron actualizar los permisos.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveSubscription = async (params: {
    planTier: PlanTierId;
    billingCurrency: CurrencyCode;
    billingCycle: 'mensual' | 'anual';
  }) => {
    if (!user || !activeOrg) return;
    setBusyAction('subscription');
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await saveOrgSubscription({
        orgId: activeOrg.id,
        actor: user,
        ...params,
      });
      await loadOrgAndBundle(activeOrg.id, user.uid);
      setStatusMessage('Plan SaaS actualizado correctamente.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'No se pudo actualizar la suscripción.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleChangeProfileMode = (mode: UserProfileMode) => {
    setProfileMode(mode);
    setExperienceProfile(mode);
    setGoalDraft((prev) => ({ ...prev, profileMode: mode }));
    try {
      window.localStorage.setItem(PROFILE_STORAGE_KEY, mode);
      window.localStorage.setItem(EXPERIENCE_PROFILE_STORAGE_KEY, mode);
    } catch {
      // Ignore storage unavailability
    }
    if (user) {
      void updateUserActivePreferences(user.uid, { defaultProfileMode: mode });
    }
  };

  const handleChangeExperienceProfile = (mode: ExperienceProfileMode) => {
    setExperienceProfile(mode);
    try {
      window.localStorage.setItem(EXPERIENCE_PROFILE_STORAGE_KEY, mode);
    } catch {
      // Ignore storage unavailability
    }
    if (mode === 'emprendedor' || mode === 'empresa') {
      setProfileMode(mode);
      setGoalDraft((prev) => ({ ...prev, profileMode: mode }));
      try {
        window.localStorage.setItem(PROFILE_STORAGE_KEY, mode);
      } catch {
        // Ignore storage unavailability
      }
      if (user) {
        void updateUserActivePreferences(user.uid, { defaultProfileMode: mode });
      }
    } else if (mode === 'agencia') {
      setProfileMode('empresa');
    }
  };

  const handleUpdateGoalDraft = (nextDraft: CommercialGoalDraft) => {
    setGoalDraft(nextDraft);
    if (!activeOrg) {
      try {
        window.localStorage.setItem(BRIEF_STORAGE_KEY, JSON.stringify(nextDraft));
      } catch {
        // Ignore storage unavailability
      }
    }
  };

  const handlePersistGoalDraft = async (nextDraft: CommercialGoalDraft) => {
    setGoalDraft(nextDraft);
    if (user && activeOrg) {
      setBusyAction('save-brief');
      setErrorMessage(null);
      try {
        await saveOrgBriefDraft({
          orgId: activeOrg.id,
          draft: nextDraft,
          actor: user,
        });
        await loadOrgAndBundle(activeOrg.id, user.uid);
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'No se pudo guardar el borrador en Firestore.',
        );
      } finally {
        setBusyAction(null);
      }
    } else {
      try {
        window.localStorage.setItem(BRIEF_STORAGE_KEY, JSON.stringify(nextDraft));
      } catch {
        // Ignore storage unavailability
      }
    }
  };

  const handleResetGoalDraft = () => {
    const resetDraft: CommercialGoalDraft = {
      ...INITIAL_GOAL_DRAFT,
      profileMode,
      currency: activeOrg?.defaultCurrency ?? 'USD',
    };
    setGoalDraft(resetDraft);
    if (!activeOrg) {
      try {
        window.localStorage.removeItem(BRIEF_STORAGE_KEY);
      } catch {
        // Ignore storage unavailability
      }
    }
  };

  const handleSaveAssistantPlan = async (params: {
    planPayload: AssistantPlanPayload;
    modelUsed: string;
    followUpAnswers: AssistantFollowUpAnswer[];
    approvedIds: string[];
    rejectedIds: string[];
    auditAction: string;
    auditSummary: string;
  }) => {
    if (!user || !activeOrg) return;
    await saveOrgAssistantPlan({
      orgId: activeOrg.id,
      profileMode,
      modelUsed: params.modelUsed,
      planPayload: params.planPayload,
      followUpAnswers: params.followUpAnswers,
      approvedIds: params.approvedIds,
      rejectedIds: params.rejectedIds,
      actor: user,
      auditAction: params.auditAction,
      auditSummary: params.auditSummary,
    });
    await loadOrgAndBundle(activeOrg.id, user.uid);
  };

  // Phase 4–9 Handlers
  const handleSaveMarketReport = async (
    report: Omit<MarketReportRecord, 'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'>,
  ): Promise<string | null> => {
    if (!user || !activeOrg) return null;
    const id = await createMarketReportRecord({
      orgId: activeOrg.id,
      actor: user,
      report,
    });
    await loadOrgAndBundle(activeOrg.id, user.uid);
    return id;
  };

  const handleSaveSectorConfig = async (params: {
    existingId?: string;
    sector: Omit<SectorConfigRecord, 'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'>;
  }): Promise<string | null> => {
    if (!user || !activeOrg) return null;
    const id = await saveSectorConfigRecord({
      orgId: activeOrg.id,
      actor: user,
      existingId: params.existingId,
      sector: params.sector,
    });
    await loadOrgAndBundle(activeOrg.id, user.uid);
    return id;
  };

  const handleSaveLead = async (params: {
    existingId?: string;
    lead: Omit<OrganizationLeadRecord, 'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'>;
  }): Promise<string | null> => {
    if (!user || !activeOrg) return null;
    const id = await saveLeadRecord({
      orgId: activeOrg.id,
      actor: user,
      existingId: params.existingId,
      lead: params.lead,
    });
    await loadOrgAndBundle(activeOrg.id, user.uid);
    return id;
  };

  const handleCreateCreative = async (
    creative: Omit<
      AdCreativeRecord,
      'id' | 'orgId' | 'createdByUid' | 'approvalStatus' | 'createdAt' | 'updatedAt'
    >,
  ): Promise<string | null> => {
    if (!user || !activeOrg) return null;
    const id = await createAdCreativeRecord({
      orgId: activeOrg.id,
      actor: user,
      creative,
    });
    await loadOrgAndBundle(activeOrg.id, user.uid);
    return id;
  };

  const handleUpdateCreativeApproval = async (
    creative: AdCreativeRecord,
    decision: 'aprobado' | 'rechazado',
  ) => {
    if (!user || !activeOrg) return;
    await updateAdCreativeApproval({
      orgId: activeOrg.id,
      creativeId: creative.id,
      title: creative.title,
      approvalStatus: decision,
      actor: user,
    });
    await loadOrgAndBundle(activeOrg.id, user.uid);
  };

  const handleCreateFranchiseDossier = async (
    dossier: Omit<
      FranchiseDossierRecord,
      'id' | 'orgId' | 'createdByUid' | 'linkedCreativeId' | 'linkedCampaignId' | 'createdAt' | 'updatedAt'
    >,
  ): Promise<string | null> => {
    if (!user || !activeOrg) return null;
    const id = await createFranchiseDossierRecord({
      orgId: activeOrg.id,
      actor: user,
      dossier,
    });
    await loadOrgAndBundle(activeOrg.id, user.uid);
    return id;
  };

  const handleDeployFranchiseCampaign = async (dossier: FranchiseDossierRecord) => {
    if (!user || !activeOrg) return;
    await deployFranchiseCampaignAssets({
      orgId: activeOrg.id,
      actor: user,
      dossier,
      metaAccountId: campaigns[0]?.metaAccountId || '',
    });
    await loadOrgAndBundle(activeOrg.id, user.uid);
  };

  const handleCreateCampaign = async (campaign: {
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
  }): Promise<string | null> => {
    if (!user || !activeOrg) return null;
    const id = await createCampaignRecord({
      orgId: activeOrg.id,
      actor: user,
      campaign,
    });
    await loadOrgAndBundle(activeOrg.id, user.uid);
    return id;
  };

  const handleUpdateCampaign = async (params: {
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
  }) => {
    if (!user || !activeOrg) return;
    await updateCampaignState({
      orgId: activeOrg.id,
      campaignId: params.campaign.id,
      campaignName: params.campaign.name,
      updates: params.updates,
      actor: user,
      auditSummary: params.auditSummary,
    });
    await loadOrgAndBundle(activeOrg.id, user.uid);
  };

  const handleCreateCaptureWithLead = async (params: {
    capture: {
      channel: CaptureEntryRecord['channel'];
      senderName: string;
      contactInfo: string;
      messageSummary: string;
      assignedBranch: string;
    };
    leadData: Omit<
      OrganizationLeadRecord,
      'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'
    >;
    existingLeadId?: string;
  }) => {
    if (!user || !activeOrg) return null;
    const existing = params.existingLeadId
      ? leads.find((l) => l.id === params.existingLeadId)
      : undefined;
    const res = await createCaptureWithLead({
      orgId: activeOrg.id,
      actor: user,
      ...params,
      leadData: existing ? mergeIncomingLead(existing, params.leadData) : params.leadData,
    });
    await loadOrgAndBundle(activeOrg.id, user.uid);
    return res;
  };

  const handleUpdateCaptureStatus = async (params: {
    captureId: string;
    status: CaptureStatus;
    assignedBranch: string;
  }) => {
    if (!user || !activeOrg) return;
    await updateCaptureStatus({
      orgId: activeOrg.id,
      ...params,
    });
    await loadOrgAndBundle(activeOrg.id, user.uid);
  };

  const handleSaveRule = async (params: {
    existingId?: string;
    rule: {
      agentType: AgentType;
      title: string;
      triggerCondition: string;
      involvesSpend: boolean;
      requiresHumanApproval: boolean;
      enabled: boolean;
    };
  }) => {
    if (!user || !activeOrg) return null;
    const id = await saveAutomationRule({
      orgId: activeOrg.id,
      actor: user,
      existingId: params.existingId,
      rule: params.rule,
    });
    await loadOrgAndBundle(activeOrg.id, user.uid);
    return id;
  };

  const handleAddQueueItems = async (
    items: Array<{
      agentType: AgentType;
      title: string;
      rationale: string;
      requiresSpendPermission: boolean;
    }>,
  ) => {
    if (!user || !activeOrg) return;
    await addApprovalQueueItems({
      orgId: activeOrg.id,
      actor: user,
      items,
    });
    await loadOrgAndBundle(activeOrg.id, user.uid);
  };

  const handleDecideQueueItem = async (
    item: ApprovalQueueItemRecord,
    status: 'aprobada' | 'rechazada',
  ) => {
    if (!user || !activeOrg) return;
    await decideApprovalQueueItem({
      orgId: activeOrg.id,
      itemId: item.id,
      itemTitle: item.title,
      status,
      actor: user,
    });
    await loadOrgAndBundle(activeOrg.id, user.uid);
  };

  const handleSaveGovernanceSettings = async (settings: {
    autonomyMode: AutonomyMode;
    globalEmergencyPause: boolean;
    dailySpendLimit: number;
    weeklySpendLimit: number;
    monthlySpendLimit: number;
    currency: CurrencyCode;
  }) => {
    if (!user || !activeOrg) return;
    await saveGovernanceSettings({
      orgId: activeOrg.id,
      actor: user,
      settings,
    });
    await loadOrgAndBundle(activeOrg.id, user.uid);
  };

  const handleSaveIntegration = async (integration: {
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
  }) => {
    if (!user || !activeOrg) return;
    await saveIntegrationConnection({
      orgId: activeOrg.id,
      actor: user,
      integration,
    });
    await loadOrgAndBundle(activeOrg.id, user.uid);
  };

  const handleSaveOpportunity = async (params: {
    existingId?: string;
    opportunity: Omit<
      OpportunityRecord,
      'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'
    >;
  }): Promise<string | null> => {
    if (!user || !activeOrg) return null;
    const id = await saveOpportunityRecord({
      orgId: activeOrg.id,
      actor: user,
      existingId: params.existingId,
      opportunity: params.opportunity,
    });
    await loadOrgAndBundle(activeOrg.id, user.uid);
    return id;
  };

  const handleSaveSmartForm = async (params: {
    existingId?: string;
    form: Omit<
      SmartFormRecord,
      'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'
    >;
  }): Promise<string | null> => {
    if (!user || !activeOrg) return null;
    const id = await saveSmartFormRecord({
      orgId: activeOrg.id,
      actor: user,
      existingId: params.existingId,
      form: params.form,
    });
    const linkedOpp = opportunities.find((o) => o.id === params.form.linkedOpportunityId) ?? null;
    await publishPublicFunnelRecord({
      orgId: activeOrg.id,
      orgDisplayName: activeOrg.name,
      sourceId: id,
      funnelType: 'form',
      title: params.form.title,
      opportunityTitle: linkedOpp?.title || params.form.title,
      currency: linkedOpp?.currency || activeOrg.defaultCurrency || 'USD',
      minimumCapital: linkedOpp?.mandatoryMinimumCapital || 0,
      showMinimumInvestment: params.form.showMinimumInvestment,
      minimumInvestmentDisplay: params.form.minimumInvestmentDisplay,
      introMessage: params.form.introMessage,
      headline: params.form.title,
      variantBHeadline: '',
      subheadline: linkedOpp?.commercialConditions || params.form.introMessage,
      heroCtaText: 'Enviar evaluación comercial',
      valueBullets: linkedOpp?.desirableRequirements || [],
      requirementsSummary: linkedOpp?.mandatoryRequirements.join(' · ') || '',
      faqItems: [],
      questions: params.form.questions,
      conditionalRules: params.form.conditionalRules,
      requireEmailValidation: params.form.requireEmailValidation,
      requirePhoneValidation: params.form.requirePhoneValidation,
      ga4MeasurementId: '',
      metaPixelId: '',
      linkedOpportunityId: params.form.linkedOpportunityId,
      linkedFormId: id,
      sectorId: params.form.sectorId,
      financingAvailable: Boolean(linkedOpp?.financingAvailable),
      active: params.form.active,
    });
    await loadOrgAndBundle(activeOrg.id, user.uid);
    return id;
  };

  const handleSaveLandingPage = async (params: {
    existingId?: string;
    landingPage: Omit<
      LandingPageRecord,
      'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'
    >;
  }): Promise<string | null> => {
    if (!user || !activeOrg) return null;
    const id = await saveLandingPageRecord({
      orgId: activeOrg.id,
      actor: user,
      existingId: params.existingId,
      landingPage: params.landingPage,
    });
    const linkedOpp =
      opportunities.find((o) => o.id === params.landingPage.linkedOpportunityId) ?? null;
    const linkedForm =
      smartForms.find((f) => f.id === params.landingPage.linkedFormId) ?? null;
    await publishPublicFunnelRecord({
      orgId: activeOrg.id,
      orgDisplayName: activeOrg.name,
      sourceId: id,
      funnelType: 'landing',
      title: params.landingPage.title,
      opportunityTitle: linkedOpp?.title || params.landingPage.title,
      currency: linkedOpp?.currency || activeOrg.defaultCurrency || 'USD',
      minimumCapital: linkedOpp?.mandatoryMinimumCapital || 0,
      showMinimumInvestment:
        Boolean(linkedOpp && linkedOpp.mandatoryMinimumCapital > 0) ||
        Boolean(linkedForm?.showMinimumInvestment),
      minimumInvestmentDisplay:
        linkedForm?.minimumInvestmentDisplay ||
        (linkedOpp && linkedOpp.mandatoryMinimumCapital > 0
          ? `${linkedOpp.currency} ${linkedOpp.mandatoryMinimumCapital.toLocaleString('es-AR')}`
          : ''),
      introMessage: linkedForm?.introMessage || '',
      headline: params.landingPage.headline,
      variantBHeadline: params.landingPage.variantBHeadline,
      subheadline: params.landingPage.subheadline,
      heroCtaText: params.landingPage.heroCtaText,
      valueBullets: params.landingPage.valueBullets,
      requirementsSummary: params.landingPage.requirementsSummary,
      faqItems: params.landingPage.faqItems,
      questions: linkedForm?.questions || [],
      conditionalRules: linkedForm?.conditionalRules || [],
      requireEmailValidation: linkedForm?.requireEmailValidation ?? true,
      requirePhoneValidation: linkedForm?.requirePhoneValidation ?? true,
      ga4MeasurementId: params.landingPage.ga4MeasurementId,
      metaPixelId: params.landingPage.metaPixelId,
      linkedOpportunityId: params.landingPage.linkedOpportunityId,
      linkedFormId: params.landingPage.linkedFormId,
      sectorId: linkedOpp?.sectorId || linkedForm?.sectorId || goalDraft.sectorId,
      financingAvailable: Boolean(linkedOpp?.financingAvailable),
      active: params.landingPage.status !== 'pausada',
    });
    await loadOrgAndBundle(activeOrg.id, user.uid);
    return id;
  };

  const handleSaveExperienceSession = async (params: {
    existingId?: string;
    session: Omit<
      ExperienceSessionRecord,
      'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'
    >;
    auditAction?: string;
    auditSummary?: string;
  }): Promise<string | null> => {
    if (!user || !activeOrg) return null;
    const id = await saveExperienceSessionRecord({
      orgId: activeOrg.id,
      actor: user,
      existingId: params.existingId,
      session: params.session,
      auditAction: params.auditAction,
      auditSummary: params.auditSummary,
    });
    await loadOrgAndBundle(activeOrg.id, user.uid);
    return id;
  };

  const handleSaveDirectorPlaybook = async (params: {
    existingId?: string;
    playbook: Omit<
      DirectorPlaybookRecord,
      'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'
    >;
    auditAction?: string;
    auditSummary?: string;
  }): Promise<string | null> => {
    if (!user || !activeOrg) return null;
    const id = await saveDirectorPlaybookRecord({
      orgId: activeOrg.id,
      actor: user,
      existingId: params.existingId,
      playbook: params.playbook,
      auditAction: params.auditAction,
      auditSummary: params.auditSummary,
    });
    await loadOrgAndBundle(activeOrg.id, user.uid);
    return id;
  };

  const handleSaveAbExperiment = async (params: {
    existingId?: string;
    experiment: Omit<
      AbExperimentRecord,
      'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'
    >;
  }): Promise<string | null> => {
    if (!user || !activeOrg) return null;
    const id = await saveAbExperimentRecord({
      orgId: activeOrg.id,
      actor: user,
      existingId: params.existingId,
      experiment: params.experiment,
    });
    await loadOrgAndBundle(activeOrg.id, user.uid);
    return id;
  };

  const handleSaveDocumentAnalysis = async (params: {
    existingId?: string;
    analysis: Omit<
      DocumentAnalysisRecord,
      'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'
    >;
    auditAction?: string;
    auditSummary?: string;
  }): Promise<string | null> => {
    if (!user || !activeOrg) return null;
    const id = await saveDocumentAnalysisRecord({
      orgId: activeOrg.id,
      actor: user,
      existingId: params.existingId,
      analysis: params.analysis,
      auditAction: params.auditAction,
      auditSummary: params.auditSummary,
    });
    await loadOrgAndBundle(activeOrg.id, user.uid);
    return id;
  };

  const handleExportBackup = async (): Promise<{
    fileName: string;
    totalRecords: number;
  } | null> => {
    if (!user || !activeOrg || !orgBundle) return null;
    setBusyAction('export-backup');
    setErrorMessage(null);
    try {
      const totalRecords =
        orgBundle.leads.length +
        orgBundle.campaigns.length +
        orgBundle.adCreatives.length +
        orgBundle.franchiseDossiers.length +
        orgBundle.opportunities.length +
        orgBundle.smartForms.length +
        orgBundle.landingPages.length +
        orgBundle.experienceSessions.length +
        orgBundle.directorPlaybooks.length +
        orgBundle.abExperiments.length +
        orgBundle.documentAnalyses.length +
        orgBundle.marketReports.length +
        orgBundle.sectorConfigs.length +
        orgBundle.captures.length +
        orgBundle.automationRules.length +
        orgBundle.approvalQueue.length +
        orgBundle.integrations.length +
        orgBundle.members.length;

      const snapshot = {
        schema: 'gelob-org-backup-v1',
        exportedAt: new Date().toISOString(),
        exportedByEmail: user.email || '',
        organization: orgBundle.organization,
        data: {
          members: orgBundle.members,
          invitations: orgBundle.invitations,
          primaryBriefDraft: orgBundle.primaryBriefDraft,
          primaryAssistantPlan: orgBundle.primaryAssistantPlan,
          marketReports: orgBundle.marketReports,
          sectorConfigs: orgBundle.sectorConfigs,
          leads: orgBundle.leads,
          adCreatives: orgBundle.adCreatives,
          campaigns: orgBundle.campaigns,
          captures: orgBundle.captures,
          automationRules: orgBundle.automationRules,
          approvalQueue: orgBundle.approvalQueue,
          governanceSettings: orgBundle.governanceSettings,
          integrations: orgBundle.integrations,
          subscription: orgBundle.subscription,
          franchiseDossiers: orgBundle.franchiseDossiers,
          opportunities: orgBundle.opportunities,
          smartForms: orgBundle.smartForms,
          landingPages: orgBundle.landingPages,
          experienceSessions: orgBundle.experienceSessions,
          directorPlaybooks: orgBundle.directorPlaybooks,
          abExperiments: orgBundle.abExperiments,
          documentAnalyses: orgBundle.documentAnalyses,
        },
      };

      const fileName = `gelob-respaldo-${activeOrg.id}-${new Date().toISOString().slice(0, 10)}.json`;
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);

      await recordBackupExportAudit({
        orgId: activeOrg.id,
        actor: user,
        totalRecords,
      });
      await loadOrgAndBundle(activeOrg.id, user.uid);
      return { fileName, totalRecords };
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'No se pudo generar la copia de seguridad.',
      );
      return null;
    } finally {
      setBusyAction(null);
    }
  };

  const handleRestoreBackup = async (snapshotData: {
    sectorConfigs?: SectorConfigRecord[];
    opportunities?: OpportunityRecord[];
    smartForms?: SmartFormRecord[];
    leads?: OrganizationLeadRecord[];
  }): Promise<{ restoredCount: number; skippedCount: number } | null> => {
    if (!user || !activeOrg || !orgBundle) return null;
    setBusyAction('restore-backup');
    setErrorMessage(null);
    try {
      const result = await restoreOrganizationBackupRecords({
        orgId: activeOrg.id,
        actor: user,
        existingIds: {
          sectorIds: new Set(orgBundle.sectorConfigs.map((s) => s.id)),
          opportunityIds: new Set(orgBundle.opportunities.map((o) => o.id)),
          smartFormIds: new Set(orgBundle.smartForms.map((f) => f.id)),
          leadIds: new Set(orgBundle.leads.map((l) => l.id)),
        },
        snapshotData,
      });
      await loadOrgAndBundle(activeOrg.id, user.uid);
      return result;
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'No se pudo restaurar el respaldo.',
      );
      return null;
    } finally {
      setBusyAction(null);
    }
  };

  const handleQuickAssistant = () => {
    setAssistantDrawerOpen(true);
  };

  const canEditBrief =
    !activeOrg ||
    !currentMember ||
    currentMember.role === 'owner' ||
    currentMember.role === 'admin' ||
    currentMember.role === 'editor';

  const handleSyncPendingSubmissions = useCallback(async () => {
    if (!user || !activeOrg || !canEditBrief) return 0;
    const pending = publicSubmissions.filter(
      (s) => s.status === 'pendiente_sync' && !syncedSubmissionsRef.current.has(s.id),
    );
    if (pending.length === 0) return 0;

    let imported = 0;
    const failed: string[] = [];
    const knownLeads = [...leads];
    for (const sub of pending) {
      try {
      syncedSubmissionsRef.current.add(sub.id);
      const linkedForm = smartForms.find((f) => f.id === sub.funnelId.replace(/^pub_/, ''));
      const linkedLanding = landingPages.find((l) => l.id === sub.funnelId.replace(/^pub_/, ''));
      const oppId = linkedLanding?.linkedOpportunityId || linkedForm?.linkedOpportunityId || '';
      const opp = opportunities.find((o) => o.id === oppId) ?? null;
      const matchedCampaign = campaigns.find(
        (c) =>
          sub.utmCampaign &&
          c.name
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]+/g, '_')
            .includes(sub.utmCampaign.toLowerCase()),
      );

      const scoring = scoreLeadCompatibility({
        fullName: sub.fullName,
        email: sub.email,
        phone: sub.phone,
        declaredBudget: sub.declaredBudget,
        capitalState: sub.capitalState,
        urgency: sub.urgency,
        location: sub.location,
        originChannel: sub.originChannel,
        verificationStatus: 'declarado',
        consentRecorded: sub.consentRecorded,
        goalDraft,
        sectorId: opp?.sectorId || linkedForm?.sectorId || goalDraft.sectorId,
        sectorConfigs,
        opportunity: opp,
      });

      const dup = findDuplicateLead(knownLeads, sub.email, sub.phone);
      const leadData: LeadWriteData = {
          fullName: sub.fullName,
          email: sub.email,
          phone: sub.phone,
          sectorId: opp?.sectorId || linkedForm?.sectorId || goalDraft.sectorId,
          location: sub.location,
          declaredBudget: sub.declaredBudget,
          currency: sub.currency,
          urgency: sub.urgency,
          originChannel: sub.originChannel,
          campaignId: matchedCampaign?.id || sub.utmCampaign || '',
          consentRecorded: sub.consentRecorded,
          verificationStatus: 'declarado',
          pipelineStage:
            scoring.leadCategory === 'premium'
              ? 'premium'
              : scoring.leadCategory === 'calificado'
              ? 'calificado'
              : 'nuevo',
          closedRevenue: 0,
          score: scoring.score,
          priorityLabel: scoring.priorityLabel,
          leadCategory: scoring.leadCategory,
          capitalState: sub.capitalState,
          meetsMandatoryRequirements: scoring.meetsMandatoryRequirements,
          disqualificationReason: scoring.disqualificationReason,
          missingData: scoring.missingData,
          confidenceLevel: scoring.confidenceLevel,
          evaluatedAt: new Date().toISOString(),
          linkedOpportunityId: opp?.id,
          scoreBreakdown: scoring.scoreBreakdown,
          notes: sub.answersSummary,
          utmSource: sub.utmSource,
          utmMedium: sub.utmMedium,
          utmCampaign: sub.utmCampaign,
          utmContent: sub.utmContent,
          fbclid: sub.fbclid,
          gclid: sub.gclid,
          funnelId: sub.funnelId,
          conversionSyncStatus: sub.fbclid || sub.gclid ? 'lista_para_envio' : 'no_enviada',
        };
      const mergedLead = dup ? mergeIncomingLead(dup, leadData) : leadData;
      const { leadId } = await createCaptureWithLead({
        orgId: activeOrg.id,
        actor: user,
        existingLeadId: dup?.id,
        capture: {
          channel: sub.originChannel,
          senderName: sub.fullName,
          contactInfo: [sub.email, sub.phone].filter(Boolean).join(' · '),
          messageSummary: [
            sub.answersSummary || `Consulta desde ${sub.funnelType === 'landing' ? 'Landing' : 'Formulario'} (${sub.abVariant})`,
            sub.utmCampaign ? `Campaña: ${sub.utmCampaign}` : '',
          ]
            .filter(Boolean)
            .join(' · '),
          assignedBranch: 'Matriz',
        },
        leadData: mergedLead,
      });
      await markPublicSubmissionSynced({
        orgId: activeOrg.id,
        submissionId: sub.id,
        linkedLeadId: leadId,
      });
      imported += 1;
      const known = { ...mergedLead, id: leadId, orgId: activeOrg.id, createdByUid: user.uid };
      const knownIndex = knownLeads.findIndex((l) => l.id === leadId);
      if (knownIndex >= 0) knownLeads[knownIndex] = known;
      else knownLeads.push(known);
      } catch {
        // Se libera para reintentar en la próxima sincronización.
        failed.push(sub.id);
      }
    }
    if (failed.length > 0) {
      setErrorMessage(
        `${failed.length} consulta(s) del formulario público no se pudieron importar. Siguen pendientes: probá sincronizar de nuevo en Captación.`,
      );
    }

    if (imported > 0) {
      await loadOrgAndBundle(activeOrg.id, user.uid);
    }
    return imported;
  }, [
    user,
    activeOrg,
    canEditBrief,
    publicSubmissions,
    smartForms,
    landingPages,
    opportunities,
    campaigns,
    goalDraft,
    sectorConfigs,
    leads,
    loadOrgAndBundle,
  ]);

  useEffect(() => {
    if (
      user &&
      activeOrg &&
      canEditBrief &&
      publicSubmissions.some(
        (s) => s.status === 'pendiente_sync' && !syncedSubmissionsRef.current.has(s.id),
      )
    ) {
      void handleSyncPendingSubmissions();
    }
  }, [user, activeOrg, canEditBrief, publicSubmissions, handleSyncPendingSubmissions]);

  const activeLanguage: LanguageCode = activeOrg?.defaultLanguage ?? 'es';

  const topBarNotifications = useMemo<TopBarNotification[]>(() => {
    const items: TopBarNotification[] = [];
    const tls = evaluateCampaignTrafficLights({
      campaigns,
      leads,
      governanceSettings,
    });
    tls
      .filter((tl) => tl.color === 'rojo' || tl.color === 'amarillo')
      .slice(0, 3)
      .forEach((tl) => {
        items.push({
          id: `notif_tl_${tl.campaignId}`,
          severity: tl.color === 'rojo' ? 'error' : 'warning',
          title: `Atención en campaña: ${tl.campaignName}`,
          description: tl.reason,
          targetSection: 'rentabilidad',
        });
      });

    const lost = detectLostSalesAndOpportunities({
      leads,
      captures,
      campaigns,
      opportunities,
    });
    lost.slice(0, 3).forEach((al) => {
      items.push({
        id: `notif_ls_${al.id}`,
        severity: 'warning',
        title: al.title,
        description: al.recommendedAction || al.detail || 'Requiere seguimiento comercial.',
        targetSection: al.targetSection || 'crm',
      });
    });

    const drift = detectOutdatedConfigsForOpportunities({
      opportunities,
      smartForms,
      campaigns,
      experienceSessions,
      directorPlaybooks,
    });
    drift.slice(0, 2).forEach((dr) => {
      items.push({
        id: `notif_dr_${dr.id}`,
        severity: 'info',
        title: `Sincronización: ${dr.opportunityTitle}`,
        description: dr.driftReason,
        targetSection: 'oportunidades',
      });
    });

    return items;
  }, [
    campaigns,
    captures,
    directorPlaybooks,
    experienceSessions,
    governanceSettings,
    leads,
    opportunities,
    smartForms,
  ]);

  if (activePublicFunnelId) {
    return (
      <PublicFunnelView
        funnelId={activePublicFunnelId}
        onExitToApp={() => {
          const url = new URL(window.location.href);
          url.searchParams.delete('funnel');
          window.history.replaceState({}, '', url.toString());
          setActivePublicFunnelId(null);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen flex bg-[#f4f7fb] text-slate-900 dark:bg-[#070d1b] dark:text-slate-100">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        profileMode={profileMode}
        experienceProfile={experienceProfile}
        guidanceMode={guidanceMode}
        onChangeGuidanceMode={setGuidanceMode}
        opportunities={opportunities}
        activeProjectId={activeProjectId}
        onSelectProject={setActiveProjectId}
        language={activeLanguage}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        userEmail={user?.email ?? null}
        activeOrgName={activeOrg?.name ?? null}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          activeSection={activeSection}
          profileMode={profileMode}
          experienceProfile={experienceProfile}
          guidanceMode={guidanceMode}
          activeProjectTitle={activeOpportunity?.title ?? null}
          autosaveStatus={autosaveStatus}
          language={activeLanguage}
          userEmail={user?.email ?? null}
          notifications={topBarNotifications}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onQuickAssistant={handleQuickAssistant}
          onOpenGlobalSearch={() => setGlobalSearchOpen(true)}
          onNavigateSection={setActiveSection}
        />

        <main className="flex-1 pb-20 lg:pb-0">
          {(activeSection === 'oportunidades' ||
            activeSection === 'lector-documentos' ||
            activeSection === 'motor-rubros') && (
            <SectionSubTabs
              ariaLabel="Subsecciones de productos y servicios"
              activeSection={activeSection}
              onSelectSection={setActiveSection}
              tabs={[
                { id: 'oportunidades', label: 'Catálogo de ofertas' },
                { id: 'lector-documentos', label: 'Subir archivos e IA' },
                { id: 'motor-rubros', label: 'Rubros y campos' },
              ]}
            />
          )}

          {(activeSection === 'centro-captacion' || activeSection === 'formularios') && (
            <SectionSubTabs
              ariaLabel="Subsecciones de formularios y captación"
              activeSection={activeSection}
              onSelectSection={setActiveSection}
              tabs={[
                { id: 'centro-captacion', label: 'Bandeja y webhooks' },
                { id: 'formularios', label: 'Formularios inteligentes' },
              ]}
            />
          )}

          {activeSection === 'panel-principal' ? (
            <MainDashboardPanel
              profileMode={profileMode}
              experienceProfile={experienceProfile}
              language={activeLanguage}
              onChangeProfileMode={handleChangeProfileMode}
              onChangeExperienceProfile={handleChangeExperienceProfile}
              goalDraft={goalDraft}
              onUpdateGoalDraft={handleUpdateGoalDraft}
              onPersistGoalDraft={handlePersistGoalDraft}
              onResetGoalDraft={handleResetGoalDraft}
              onNavigateSection={setActiveSection}
              sectorConfigs={sectorConfigs}
              opportunities={opportunities}
              campaigns={campaigns}
              leads={leads}
              captures={captures}
              smartForms={smartForms}
              experienceSessions={experienceSessions}
              directorPlaybooks={directorPlaybooks}
              governanceSettings={governanceSettings}
              members={members}
              activeOrgName={activeOrg?.name ?? null}
              activeOrgMembersCount={members.length}
              activeCampaignsCount={campaigns.length}
              leadsCount={leads.length}
              qualifiedLeadsCount={leads.filter((l) => l.score >= 55).length}
              dossiersCount={franchiseDossiers.length}
              isSignedIn={Boolean(user)}
              canEditBrief={canEditBrief}
              savingBrief={busyAction === 'save-brief'}
              blueprints={blueprints}
              onCreateNewCampaign={handleCreateNewBlueprintAndOpen}
              onContinueBlueprint={(id) => {
                setActiveBlueprintId(id);
                setActiveSection('mis-campanas');
              }}
              onOpenAssistant={() => setAssistantDrawerOpen(true)}
            />
          ) : activeSection === 'mis-campanas' ? (
            <CampaignHubView
              user={user}
              onSignIn={handleSignIn}
              guidanceMode={guidanceMode}
              orgId={activeOrg?.id ?? null}
              opportunities={opportunities}
              campaigns={campaigns}
              blueprints={blueprints}
              activeBlueprintId={activeBlueprintId}
              activeProjectId={activeProjectId}
              onSelectBlueprint={setActiveBlueprintId}
              onUpsertBlueprint={handleUpsertBlueprint}
              onDeleteBlueprint={handleDeleteBlueprint}
              onOpenAssistant={() => setAssistantDrawerOpen(true)}
              onNavigateSection={setActiveSection}
            />
          ) : activeSection === 'google-ads' ? (
            <GoogleAdsWorkspaceView
              user={user}
              onSignIn={handleSignIn}
              guidanceMode={guidanceMode}
              activeOrg={activeOrg}
              opportunities={opportunities}
              campaigns={campaigns}
              leads={leads}
              landingPages={landingPages}
              integrations={integrations}
              activeBlueprint={activeBlueprint}
              onUpsertBlueprint={handleUpsertBlueprint}
              onCreateCampaign={handleCreateCampaign}
              onOpenAssistant={() => setAssistantDrawerOpen(true)}
              onNavigateSection={setActiveSection}
            />
          ) : activeSection === 'audiencias' ? (
            <AudiencesHubView
              user={user}
              authReady={authReady}
              onSignIn={handleSignIn}
              profileMode={profileMode}
              activeOrg={activeOrg}
              canEdit={canEditBrief}
              goalDraft={goalDraft}
              sectorConfigs={sectorConfigs}
              franchiseDossiers={franchiseDossiers}
              marketReports={marketReports}
              opportunities={opportunities}
              leads={leads}
              blueprints={blueprints}
              onSaveLead={handleSaveLead}
              onNavigateSection={setActiveSection}
            />
          ) : activeSection === 'hacelo-por-mi' ? (
            <HaceloPorMiView
              user={user}
              authReady={authReady}
              onSignIn={handleSignIn}
              profileMode={profileMode}
              experienceProfile={experienceProfile}
              goalDraft={goalDraft}
              onUpdateGoalDraft={handleUpdateGoalDraft}
              onPersistGoalDraft={handlePersistGoalDraft}
              activeOrg={activeOrg}
              currentMember={currentMember}
              canEditBrief={canEditBrief}
              sectorConfigs={sectorConfigs}
              persistedPlan={assistantPlan}
              onSaveAssistantPlan={handleSaveAssistantPlan}
              onCreateCreative={handleCreateCreative}
              opportunities={opportunities}
              campaigns={campaigns}
              leads={leads}
              captures={captures}
              smartForms={smartForms}
              experienceSessions={experienceSessions}
              onSaveExperienceSession={handleSaveExperienceSession}
              onSaveOpportunity={handleSaveOpportunity}
              onSaveSmartForm={handleSaveSmartForm}
              onAddQueueItems={handleAddQueueItems}
              onNavigateSection={setActiveSection}
            />
          ) : activeSection === 'oportunidades' ? (
            <OpportunitiesView
              user={user}
              authReady={authReady}
              onSignIn={handleSignIn}
              profileMode={profileMode}
              experienceProfile={experienceProfile}
              activeOrg={activeOrg}
              canEdit={canEditBrief}
              goalDraft={goalDraft}
              sectorConfigs={sectorConfigs}
              franchiseDossiers={franchiseDossiers}
              opportunities={opportunities}
              smartForms={smartForms}
              campaigns={campaigns}
              experienceSessions={experienceSessions}
              directorPlaybooks={directorPlaybooks}
              onSaveSmartForm={handleSaveSmartForm}
              onSaveOpportunity={handleSaveOpportunity}
              onNavigateSection={setActiveSection}
            />
          ) : activeSection === 'lector-documentos' ? (
            <DocumentIntelligenceView
              user={user}
              authReady={authReady}
              onSignIn={handleSignIn}
              profileMode={profileMode}
              activeOrg={activeOrg}
              canEdit={canEditBrief}
              sectorConfigs={sectorConfigs}
              opportunities={opportunities}
              smartForms={smartForms}
              campaigns={campaigns}
              documentAnalyses={documentAnalyses}
              onSaveDocumentAnalysis={handleSaveDocumentAnalysis}
              onSaveOpportunity={handleSaveOpportunity}
              onSaveSmartForm={handleSaveSmartForm}
              onSaveSectorConfig={handleSaveSectorConfig}
              onNavigateSection={setActiveSection}
            />
          ) : activeSection === 'investigacion-mercado' ? (
            <MarketResearchView
              user={user}
              authReady={authReady}
              onSignIn={handleSignIn}
              profileMode={profileMode}
              activeOrg={activeOrg}
              canEdit={canEditBrief}
              goalDraft={goalDraft}
              sectorConfigs={sectorConfigs}
              marketReports={marketReports}
              onSaveReport={handleSaveMarketReport}
              onNavigateSection={setActiveSection}
            />
          ) : activeSection === 'motor-rubros' ? (
            <SectorEngineView
              user={user}
              authReady={authReady}
              onSignIn={handleSignIn}
              profileMode={profileMode}
              activeOrg={activeOrg}
              canEdit={canEditBrief}
              sectorConfigs={sectorConfigs}
              onSaveSectorConfig={handleSaveSectorConfig}
              onNavigateSection={setActiveSection}
            />
          ) : activeSection === 'base-inteligente' ? (
            <SmartDatabaseView
              user={user}
              authReady={authReady}
              onSignIn={handleSignIn}
              profileMode={profileMode}
              activeOrg={activeOrg}
              canEdit={canEditBrief}
              goalDraft={goalDraft}
              sectorConfigs={sectorConfigs}
              marketReports={marketReports}
              leads={leads}
              onSaveLead={handleSaveLead}
              onNavigateSection={setActiveSection}
            />
          ) : activeSection === 'calificacion-leads' ? (
            <LeadQualificationView
              user={user}
              authReady={authReady}
              onSignIn={handleSignIn}
              profileMode={profileMode}
              activeOrg={activeOrg}
              canEdit={canEditBrief}
              goalDraft={goalDraft}
              sectorConfigs={sectorConfigs}
              franchiseDossiers={franchiseDossiers}
              opportunities={opportunities}
              leads={leads}
              onSaveLead={handleSaveLead}
              onNavigateSection={setActiveSection}
            />
          ) : activeSection === 'estudio-publicitario' ? (
            <CreativeStudioView
              user={user}
              authReady={authReady}
              onSignIn={handleSignIn}
              profileMode={profileMode}
              activeOrg={activeOrg}
              canEdit={canEditBrief}
              goalDraft={goalDraft}
              sectorConfigs={sectorConfigs}
              opportunities={opportunities}
              smartForms={smartForms}
              adCreatives={adCreatives}
              franchiseDossiers={franchiseDossiers}
              landingPages={landingPages}
              abExperiments={abExperiments}
              onSaveAbExperiment={handleSaveAbExperiment}
              onCreateCreative={handleCreateCreative}
              onUpdateCreativeApproval={handleUpdateCreativeApproval}
              onCreateFranchiseDossier={handleCreateFranchiseDossier}
              onDeployFranchiseCampaign={handleDeployFranchiseCampaign}
              onSaveSectorConfig={handleSaveSectorConfig}
              onSaveLandingPage={handleSaveLandingPage}
              onAddQueueItems={handleAddQueueItems}
              onNavigateSection={setActiveSection}
            />
          ) : activeSection === 'director-publicitario' ? (
            <DirectorPublicitarioView
              user={user}
              authReady={authReady}
              onSignIn={handleSignIn}
              profileMode={profileMode}
              activeOrg={activeOrg}
              currentMember={currentMember}
              canEdit={canEditBrief}
              goalDraft={goalDraft}
              sectorConfigs={sectorConfigs}
              opportunities={opportunities}
              adCreatives={adCreatives}
              campaigns={campaigns}
              leads={leads}
              smartForms={smartForms}
              landingPages={landingPages}
              integrations={integrations}
              governanceSettings={governanceSettings}
              approvalQueue={approvalQueue}
              directorPlaybooks={directorPlaybooks}
              onSaveDirectorPlaybook={handleSaveDirectorPlaybook}
              onCreateCreative={handleCreateCreative}
              onCreateCampaign={handleCreateCampaign}
              onSaveLandingPage={handleSaveLandingPage}
              onAddQueueItems={handleAddQueueItems}
              onNavigateSection={setActiveSection}
            />
          ) : activeSection === 'meta-ads-central' ? (
            <MetaAdsWorkspaceView
              user={user}
              authReady={authReady}
              onSignIn={handleSignIn}
              profileMode={profileMode}
              guidanceMode={guidanceMode}
              activeOrg={activeOrg}
              currentMember={currentMember}
              canEdit={canEditBrief}
              goalDraft={goalDraft}
              opportunities={opportunities}
              adCreatives={adCreatives}
              campaigns={campaigns}
              leads={leads}
              landingPages={landingPages}
              smartForms={smartForms}
              governanceSettings={governanceSettings}
              integrations={integrations}
              activeBlueprint={activeBlueprint}
              onUpsertBlueprint={handleUpsertBlueprint}
              onCreateCampaign={handleCreateCampaign}
              onUpdateCampaign={handleUpdateCampaign}
              onOpenAssistant={() => setAssistantDrawerOpen(true)}
              onNavigateSection={setActiveSection}
            />
          ) : activeSection === 'centro-captacion' ? (
            <CaptureCenterView
              user={user}
              authReady={authReady}
              onSignIn={handleSignIn}
              profileMode={profileMode}
              activeOrg={activeOrg}
              canEdit={canEditBrief}
              goalDraft={goalDraft}
              sectorConfigs={sectorConfigs}
              franchiseDossiers={franchiseDossiers}
              opportunities={opportunities}
              campaigns={campaigns}
              leads={leads}
              captures={captures}
              publicSubmissions={publicSubmissions}
              onSyncPublicSubmissions={handleSyncPendingSubmissions}
              onRefreshOrg={() =>
                user && activeOrg ? loadOrgAndBundle(activeOrg.id, user.uid) : Promise.resolve()
              }
              onCreateCaptureWithLead={handleCreateCaptureWithLead}
              onUpdateCaptureStatus={handleUpdateCaptureStatus}
              onSaveLead={handleSaveLead}
              onNavigateSection={setActiveSection}
            />
          ) : activeSection === 'formularios' ? (
            <SmartFormsView
              user={user}
              authReady={authReady}
              onSignIn={handleSignIn}
              profileMode={profileMode}
              activeOrg={activeOrg}
              canEdit={canEditBrief}
              goalDraft={goalDraft}
              sectorConfigs={sectorConfigs}
              opportunities={opportunities}
              leads={leads}
              smartForms={smartForms}
              onSaveSmartForm={handleSaveSmartForm}
              onCreateCaptureWithLead={handleCreateCaptureWithLead}
              onNavigateSection={setActiveSection}
            />
          ) : activeSection === 'crm' ? (
            <CrmView
              user={user}
              authReady={authReady}
              onSignIn={handleSignIn}
              profileMode={profileMode}
              activeOrg={activeOrg}
              canEdit={canEditBrief}
              members={members}
              opportunities={opportunities}
              campaigns={campaigns}
              landingPages={landingPages}
              leads={leads}
              onSaveLead={handleSaveLead}
              onNavigateSection={setActiveSection}
            />
          ) : activeSection === 'rentabilidad' ? (
            <ProfitabilityView
              user={user}
              authReady={authReady}
              onSignIn={handleSignIn}
              profileMode={profileMode}
              activeOrg={activeOrg}
              canEdit={canEditBrief}
              campaigns={campaigns}
              leads={leads}
              opportunities={opportunities}
              captures={captures}
              governanceSettings={governanceSettings}
              onAddQueueItems={handleAddQueueItems}
              onNavigateSection={setActiveSection}
            />
          ) : activeSection === 'automatizaciones' ? (
            <AutomationsView
              user={user}
              authReady={authReady}
              onSignIn={handleSignIn}
              profileMode={profileMode}
              activeOrg={activeOrg}
              currentMember={currentMember}
              canEdit={canEditBrief}
              campaigns={campaigns}
              leads={leads}
              automationRules={automationRules}
              approvalQueue={approvalQueue}
              governanceSettings={governanceSettings}
              onSaveGovernanceSettings={handleSaveGovernanceSettings}
              onSaveRule={handleSaveRule}
              onAddQueueItems={handleAddQueueItems}
              onDecideQueueItem={handleDecideQueueItem}
              onNavigateSection={setActiveSection}
            />
          ) : activeSection === 'integraciones' ? (
            <IntegrationsView
              user={user}
              authReady={authReady}
              onSignIn={handleSignIn}
              profileMode={profileMode}
              activeOrg={activeOrg}
              currentMember={currentMember}
              integrations={integrations}
              leads={leads}
              opportunities={opportunities}
              campaigns={campaigns}
              onSaveIntegration={handleSaveIntegration}
              onNavigateSection={setActiveSection}
            />
          ) : (
            <OrganizationSecurityView
              user={user}
              authReady={authReady}
              onSignIn={handleSignIn}
              onSignOut={handleSignOut}
              memberships={memberships}
              activeOrg={activeOrg}
              currentMember={currentMember}
              members={members}
              invitations={invitations}
              auditLogs={auditLogs}
              subscription={subscription}
              usageCounts={{
                leads: leads.length,
                reports: marketReports.length,
                creatives: adCreatives.length,
                dossiers: franchiseDossiers.length,
              }}
              backupSummary={{
                campaigns: campaigns.length,
                captures: captures.length,
                rules: automationRules.length,
                integrations: integrations.length,
              }}
              onExportBackup={handleExportBackup}
              onRestoreBackup={handleRestoreBackup}
              onSaveSubscription={handleSaveSubscription}
              busyAction={busyAction}
              statusMessage={statusMessage}
              errorMessage={errorMessage}
              onSelectOrganization={handleSelectOrganization}
              onCreateOrganization={handleCreateOrganization}
              onUpdateOrganization={handleUpdateOrganization}
              onCreateInvitation={handleCreateInvitation}
              onRevokeInvitation={handleRevokeInvitation}
              onAcceptInvitationCode={handleAcceptInvitationCode}
              onUpdateMember={handleUpdateMember}
              pendingInviteFromUrl={pendingInviteFromUrl}
            />
          )}
        </main>
      </div>

      <ContextualAssistantDrawer
        open={assistantDrawerOpen}
        onClose={() => setAssistantDrawerOpen(false)}
        user={user}
        onSignIn={handleSignIn}
        profileMode={profileMode}
        guidanceMode={guidanceMode}
        activeSection={activeSection}
        activeOpportunity={activeOpportunity}
        activeBlueprint={activeBlueprint}
        campaignsCount={campaigns.length}
        leadsCount={leads.length}
        qualifiedLeadsCount={leads.filter((l) => l.score >= 55).length}
        onNavigateSection={setActiveSection}
      />

      <GlobalSearchModal
        open={globalSearchOpen}
        onClose={() => setGlobalSearchOpen(false)}
        opportunities={opportunities}
        campaigns={campaigns}
        blueprints={blueprints}
        leads={leads}
        smartForms={smartForms}
        onNavigateSection={setActiveSection}
        onSelectProject={setActiveProjectId}
        onContinueBlueprint={(id) => {
          setActiveBlueprintId(id);
          setActiveSection('mis-campanas');
        }}
      />

      <MobileBottomNav
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        onOpenMoreMenu={() => setMobileMenuOpen(true)}
        onCreateNewCampaign={handleCreateNewBlueprintAndOpen}
      />
    </div>
  );
}
