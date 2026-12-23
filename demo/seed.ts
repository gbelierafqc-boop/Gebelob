import type { User } from 'firebase/auth';
import {
  addApprovalQueueItems,
  createAdCreativeRecord,
  createCampaignRecord,
  createCaptureWithLead,
  createOrganizationAtomic,
  publishPublicFunnelRecord,
  saveAutomationRule,
  saveGovernanceSettings,
  saveLeadRecord,
  saveOpportunityRecord,
  saveOrgBriefDraft,
  saveSmartFormRecord,
  syncSignedInUserProfile,
  updateCampaignState,
  updateCaptureStatus,
} from '../src/services/gelobStore';
import {
  CommercialGoalDraft,
  LeadOriginChannel,
  LeadPipelineStage,
  LeadUrgency,
  OpportunityRecord,
} from '../src/types/gelob';
import { inferCapitalState } from '../src/utils/leadMerge';
import { scoreLeadCompatibility } from '../src/utils/leadScoring';
import { DEMO_USER } from './firebaseAuth';
import { patchDemoDoc, Timestamp } from './firebaseFirestore';

const actor = DEMO_USER as unknown as User;
const DAY = 86_400_000;
const ago = (days: number) => new Timestamp(Date.now() - days * DAY);
const dateIn = (days: number) => new Date(Date.now() + days * DAY).toISOString().slice(0, 10);

type SeedLead = {
  name: string; phone: string; email?: string; city: string; budget: number; urgency: LeadUrgency;
  channel: LeadOriginChannel; campaign: 0 | 1 | 2; days: number; message: string;
  stage?: LeadPipelineStage; revenue?: number; next?: [string, number]; captured?: 'nuevo' | 'en_atencion';
};

const LEADS: SeedLead[] = [
  { name: 'Mariana Sosa', phone: '+5491155550101', email: 'mariana@ejemplo.com', city: 'Rosario', budget: 65000, urgency: 'inmediata', channel: 'instagram', campaign: 0, days: 0.1, message: 'Tengo local propio en el centro y quiero abrir este verano.', captured: 'nuevo' },
  { name: 'Diego Ferreyra', phone: '+5493515550102', email: 'diego@ejemplo.com', city: 'Córdoba', budget: 52000, urgency: '30_dias', channel: 'whatsapp', campaign: 1, days: 0.3, message: 'Hola, ¿cuánto sale la franquicia y qué incluye?', captured: 'nuevo' },
  { name: 'Lucía Benítez', phone: '+5491155550103', city: 'La Plata', budget: 0, urgency: 'explorando', channel: 'whatsapp', campaign: 1, days: 0.5, message: 'Info por favor', captured: 'nuevo' },
  { name: 'Hernán Acosta', phone: '+5492615550104', email: 'hernan@ejemplo.com', city: 'Mendoza', budget: 80000, urgency: 'inmediata', channel: 'formulario', campaign: 2, days: 2, message: 'Ya tengo dos locales gastronómicos.', stage: 'reunion_coordinada', next: ['Videollamada con números del local', 1] },
  { name: 'Paula Giménez', phone: '+5491155550105', email: 'paula@ejemplo.com', city: 'Buenos Aires', budget: 55000, urgency: '30_dias', channel: 'instagram', campaign: 0, days: 4, message: 'Busco invertir con mi hermana.', stage: 'propuesta_enviada', next: ['Llamar para resolver dudas del contrato', -1] },
  { name: 'Ramiro Quiroga', phone: '+5493425550106', city: 'Santa Fe', budget: 12000, urgency: '90_dias', channel: 'facebook', campaign: 0, days: 5, message: '¿Se puede arrancar con menos?', stage: 'no_calificado' },
  { name: 'Carolina Vidal', phone: '+5491155550107', email: 'carolina@ejemplo.com', city: 'Pilar', budget: 70000, urgency: 'inmediata', channel: 'formulario', campaign: 2, days: 21, message: 'Local confirmado en un paseo comercial.', stage: 'venta_concretada', revenue: 48000 },
  { name: 'Tomás Ledesma', phone: '+5493815550108', email: 'tomas@ejemplo.com', city: 'Tucumán', budget: 40000, urgency: '30_dias', channel: 'whatsapp', campaign: 1, days: 7, message: 'Me falta una parte del capital.', stage: 'en_seguimiento', next: ['Consultar si consiguió socio', 3] },
  { name: 'Florencia Ibarra', phone: '+5491155550109', email: 'florencia@ejemplo.com', city: 'Tigre', budget: 58000, urgency: '30_dias', channel: 'instagram', campaign: 0, days: 9, message: 'Me interesa zona norte.', stage: 'negociacion', next: ['Enviar versión final del acuerdo', 0] },
  { name: 'Gustavo Peralta', phone: '+5492235550110', city: 'Mar del Plata', budget: 5000, urgency: 'explorando', channel: 'facebook', campaign: 0, days: 11, message: 'Quería saber el precio nomás.', stage: 'no_calificado' },
];

export async function seedDemo(): Promise<void> {
  await syncSignedInUserProfile(actor, 'empresa');
  const orgId = await createOrganizationAtomic({
    user: actor, name: 'Consultora Demo', mode: 'empresa', defaultCurrency: 'USD', defaultLanguage: 'es', brandsCount: 1, branchesCount: 1,
  });
  const goalDraft: CommercialGoalDraft = {
    id: 'primary', profileMode: 'empresa', offeringName: 'Franquicia Café Andén', sectorId: 'franquicias', customSectorName: '',
    locationScope: 'Todo el país', currency: 'USD', estimatedTicket: '48000', budgetMin: '48000', budgetMax: '75000', useBudgetRange: true,
    commercialObjective: 'Sumar franquiciados con capital disponible y ubicación definida', updatedAt: new Date().toISOString(),
  };
  await saveOrgBriefDraft({ orgId, draft: goalDraft, actor });

  const opportunity: Omit<OpportunityRecord, 'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'> = {
    title: 'Franquicia Café Andén (marca ficticia)', opportunityType: 'franquicia', sectorId: 'franquicias', subSector: 'Cafetería al paso',
    locationScope: 'Todo el país', currency: 'USD', salePrice: 0, initialInvestment: 48000, mandatoryMinimumCapital: 48000, maximumInvestment: 75000,
    additionalCosts: 'Depósito y adecuación del local', setupCosts: 'Obra, equipamiento y stock inicial', operatingExpensesEstimated: 'Según ciudad y alquiler',
    financingAvailable: false, financingConditions: '', mandatoryRequirements: ['Capital propio desde USD 48.000', 'Local de 30 m² o más'],
    negotiableRequirements: ['Experiencia gastronómica'], desirableRequirements: ['Capacitación inicial incluida', 'Manual de operación', 'Acompañamiento en la apertura'],
    availabilityStatus: 'Zonas abiertas', commercialConditions: 'Datos inventados para la demo. No es una oferta real.', documentationSummary: 'Dossier comercial de ejemplo',
    mediaReferences: [], linkedDossierId: '', status: 'activa',
  };
  const oppId = await saveOpportunityRecord({ orgId, actor, opportunity });

  const creativeId = await createAdCreativeRecord({
    orgId, actor,
    creative: {
      title: 'Abrí tu café', format: 'feed', sectorName: 'Franquicias', headline: 'Abrí tu propio Café Andén',
      primaryCopy: 'Formato chico, capacitación incluida y acompañamiento en la apertura. Inversión desde USD 48.000. Dejá tus datos y revisamos tu zona.',
      variantBCopy: '¿Tenés local y capital desde USD 48.000? Contanos en qué ciudad querés abrir.',
      videoScript: 'Plano del local abriendo, barista sirviendo, cartel con la inversión mínima.', landingHeadline: 'Tu café al paso, con respaldo',
      policyCheckStatus: 'conforme', policyNotes: 'No promete ganancias.',
    },
  });

  const campaignSpecs = [
    { name: 'Franquicia Instagram Reels', channel: 'meta_instagram' as const, dailyBudget: 18, spend: 310, clicks: 640, impressions: 41200 },
    { name: 'Franquicia WhatsApp directo', channel: 'meta_whatsapp' as const, dailyBudget: 12, spend: 145, clicks: 290, impressions: 17800 },
    { name: 'Franquicia búsqueda Google', channel: 'google_search' as const, dailyBudget: 20, spend: 260, clicks: 175, impressions: 6100 },
  ];
  const campaignIds: string[] = [];
  for (const c of campaignSpecs) {
    const id = await createCampaignRecord({
      orgId, actor,
      campaign: { name: c.name, channel: c.channel, metaAccountId: '', creativeId, dailyBudget: c.dailyBudget, currency: 'USD', linkedOpportunityId: oppId },
    });
    await updateCampaignState({
      orgId, campaignId: id, campaignName: c.name, actor, auditSummary: 'Métricas de ejemplo cargadas.',
      updates: { spendApproved: true, status: 'lista_para_meta', recordedSpend: c.spend, recordedClicks: c.clicks, recordedImpressions: c.impressions },
    });
    campaignIds.push(id);
  }

  const form = {
    title: 'Evaluación para franquiciados', linkedOpportunityId: oppId, sectorId: 'franquicias', showMinimumInvestment: true,
    minimumInvestmentDisplay: 'USD 48.000', introMessage: 'Respondé estas preguntas y revisamos si tu perfil encaja.',
    questions: ['¿Ya tenés local?', '¿En qué plazo querés abrir?', '¿Tenés experiencia en gastronomía?'],
    conditionalRules: [{ triggerQuestion: 'Capital', triggerOperator: 'below_minimum' as const, triggerValue: '', actionLabel: 'El capital indicado está por debajo del mínimo. Podés enviarlo igual y lo revisamos.' }],
    requireEmailValidation: true, requirePhoneValidation: true, active: true, submissionsCount: 0,
  };
  const formId = await saveSmartFormRecord({ orgId, actor, form });
  const funnelId = await publishPublicFunnelRecord({
    orgId, orgDisplayName: 'Consultora Demo', sourceId: formId, funnelType: 'form', title: form.title, opportunityTitle: opportunity.title,
    currency: 'USD', minimumCapital: 48000, showMinimumInvestment: true, minimumInvestmentDisplay: form.minimumInvestmentDisplay,
    introMessage: form.introMessage, headline: 'Abrí tu propio Café Andén', variantBHeadline: '', subheadline: opportunity.commercialConditions,
    heroCtaText: 'Enviar evaluación', valueBullets: opportunity.desirableRequirements, requirementsSummary: opportunity.mandatoryRequirements.join(' · '),
    faqItems: [], questions: form.questions, conditionalRules: form.conditionalRules, requireEmailValidation: true, requirePhoneValidation: true,
    ga4MeasurementId: '', metaPixelId: '', linkedOpportunityId: oppId, linkedFormId: formId, sectorId: 'franquicias', financingAvailable: false, active: true,
  });
  patchDemoDoc('demo/meta', { funnelId });

  const oppRecord = { ...opportunity, id: oppId, orgId, createdByUid: actor.uid };
  for (const l of LEADS) {
    const capitalState = inferCapitalState(l.budget);
    const s = scoreLeadCompatibility({
      declaredBudget: l.budget, urgency: l.urgency, location: l.city, originChannel: l.channel, verificationStatus: 'declarado', consentRecorded: true,
      goalDraft, sectorId: 'franquicias', opportunity: oppRecord, capitalState, fullName: l.name, email: l.email ?? '', phone: l.phone,
    });
    const lead = {
      fullName: l.name, email: l.email ?? '', phone: l.phone, sectorId: 'franquicias', location: l.city, declaredBudget: l.budget, currency: 'USD' as const,
      urgency: l.urgency, originChannel: l.channel, campaignId: campaignIds[l.campaign], consentRecorded: true, verificationStatus: 'declarado' as const,
      pipelineStage: l.stage ?? (s.leadCategory === 'premium' || s.leadCategory === 'calificado' || s.leadCategory === 'pendiente_validacion' ? s.leadCategory : ('nuevo' as const)),
      closedRevenue: l.revenue ?? 0, score: s.score, priorityLabel: s.priorityLabel, scoreBreakdown: s.scoreBreakdown, notes: l.message,
      linkedOpportunityId: oppId, capitalState, leadCategory: s.leadCategory, meetsMandatoryRequirements: s.meetsMandatoryRequirements,
      disqualificationReason: s.disqualificationReason, missingData: s.missingData, confidenceLevel: s.confidenceLevel, evaluatedAt: s.evaluatedAt,
      nextAction: l.next?.[0] ?? '', nextActionDate: l.next ? dateIn(l.next[1]) : '',
    };
    const when = { createdAt: ago(l.days), updatedAt: ago(Math.min(l.days, 3)) };
    if (l.captured) {
      const { captureId, leadId } = await createCaptureWithLead({
        orgId, actor, leadData: lead,
        capture: { channel: l.channel, senderName: l.name, contactInfo: [l.email, l.phone].filter(Boolean).join(' · '), messageSummary: l.message, assignedBranch: 'Casa Central' },
      });
      if (l.captured !== 'nuevo') await updateCaptureStatus({ orgId, captureId, status: l.captured, assignedBranch: 'Casa Central' });
      patchDemoDoc(`organizations/${orgId}/captures/${captureId}`, when);
      patchDemoDoc(`organizations/${orgId}/leads/${leadId}`, when);
    } else {
      const leadId = await saveLeadRecord({ orgId, actor, lead });
      patchDemoDoc(`organizations/${orgId}/leads/${leadId}`, when);
    }
  }

  await saveGovernanceSettings({
    orgId, actor,
    settings: { autonomyMode: 'supervisado', globalEmergencyPause: false, dailySpendLimit: 60, weeklySpendLimit: 350, monthlySpendLimit: 1200, currency: 'USD' },
  });
  await saveAutomationRule({
    orgId, actor,
    rule: { agentType: 'calificacion', title: 'Avisar cuando entra un lead premium', triggerCondition: 'Puntaje de 82 o más con capital disponible', involvesSpend: false, requiresHumanApproval: true, enabled: true },
  });
  await addApprovalQueueItems({
    orgId, actor,
    items: [{ agentType: 'media_buyer', title: 'Subir a USD 25 por día la campaña de búsqueda', rationale: 'Trajo la única venta de ejemplo y dos perfiles premium.', requiresSpendPermission: true }],
  });
}
