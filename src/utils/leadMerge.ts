import { LeadCapitalState, LeadPipelineStage, OrganizationLeadRecord } from '../types/gelob';

export type LeadWriteData = Omit<
  OrganizationLeadRecord,
  'id' | 'orgId' | 'createdByUid' | 'createdAt' | 'updatedAt'
>;

const VERIFICATION_RANK: Record<OrganizationLeadRecord['verificationStatus'], number> = {
  inferido: 0,
  declarado: 1,
  corroborado: 2,
  verificado: 3,
  formalmente_verificado: 4,
};

/** Etapas automáticas: una consulta nueva puede actualizarlas sin pisar trabajo humano. */
const AUTOMATIC_STAGES = new Set<LeadPipelineStage>([
  'nuevo',
  'pendiente_validacion',
  'sin_respuesta',
]);

/** Capital que se puede asumir de una consulta entrante, sin inventar liquidez. */
export function inferCapitalState(declaredBudget: number): LeadCapitalState {
  return declaredBudget > 0 ? 'liquido_disponible_hoy' : 'no_informado';
}

/**
 * Combina una consulta nueva con un lead existente sin perder el avance comercial:
 * conserva etapa, venta cerrada, verificación, responsable y datos ya cargados.
 */
export function mergeIncomingLead(
  existing: OrganizationLeadRecord,
  incoming: LeadWriteData,
): LeadWriteData {
  const keepStage = !AUTOMATIC_STAGES.has(existing.pipelineStage);
  const incomingHasBudget = incoming.declaredBudget > 0;
  const keepQualification = !incomingHasBudget && existing.declaredBudget > 0;
  const note = incoming.notes.trim();
  const previousNotes = existing.notes.trim();

  const merged: LeadWriteData = {
    ...incoming,
    fullName: existing.fullName.trim() || incoming.fullName,
    email: incoming.email.trim() || existing.email,
    phone: incoming.phone.trim() || existing.phone,
    location: incoming.location.trim() || existing.location,
    declaredBudget: incomingHasBudget ? incoming.declaredBudget : existing.declaredBudget,
    currency: incomingHasBudget ? incoming.currency : existing.currency,
    campaignId: existing.campaignId || incoming.campaignId,
    consentRecorded: existing.consentRecorded || incoming.consentRecorded,
    originChannel: existing.originChannel,
    pipelineStage: keepStage ? existing.pipelineStage : incoming.pipelineStage,
    closedRevenue: Math.max(existing.closedRevenue || 0, incoming.closedRevenue || 0),
    verificationStatus:
      VERIFICATION_RANK[existing.verificationStatus] > VERIFICATION_RANK[incoming.verificationStatus]
        ? existing.verificationStatus
        : incoming.verificationStatus,
    linkedOpportunityId: existing.linkedOpportunityId || incoming.linkedOpportunityId,
    notes: !note || previousNotes.includes(note)
      ? previousNotes || note
      : [note, previousNotes].filter(Boolean).join('\n'),
  };

  if (keepQualification) {
    merged.score = existing.score;
    merged.priorityLabel = existing.priorityLabel;
    merged.scoreBreakdown = existing.scoreBreakdown;
    merged.capitalState = existing.capitalState;
    merged.leadCategory = existing.leadCategory;
    merged.meetsMandatoryRequirements = existing.meetsMandatoryRequirements;
    merged.disqualificationReason = existing.disqualificationReason;
    merged.missingData = existing.missingData;
    merged.confidenceLevel = existing.confidenceLevel;
    merged.evaluatedAt = existing.evaluatedAt;
  }

  // Atribución: gana el primer contacto conocido.
  for (const key of ['utmSource', 'utmMedium', 'utmCampaign', 'utmContent', 'fbclid', 'gclid'] as const) {
    if (existing[key]) merged[key] = existing[key];
  }
  return merged;
}
