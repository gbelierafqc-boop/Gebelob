import {
  CommercialGoalDraft,
  LeadCapitalState,
  LeadCategory,
  LeadConfidenceLevel,
  LeadOriginChannel,
  LeadPriorityLabel,
  LeadScoringWeights,
  LeadUrgency,
  LeadVerificationStatus,
  OpportunityRecord,
  OrganizationLeadRecord,
  SectorConfigRecord,
} from '../types/gelob';
import { parseMoneyInput } from './moneyParsing';

export const DEFAULT_LEAD_SCORING_WEIGHTS: LeadScoringWeights = {
  economicCapacity: 35,
  realInterest: 20,
  requirementsMatch: 20,
  purchaseUrgency: 10,
  dataCoherence: 10,
  locationAndConsent: 5,
};

export const CAPITAL_STATE_LABELS: Record<LeadCapitalState, string> = {
  liquido_disponible_hoy: 'Líquido disponible hoy',
  financiacion_aprobada: 'Financiación aprobada',
  capital_conseguible_futuro: 'Capital conseguible a futuro',
  financiacion_solicitada: 'Financiación solicitada / en trámite',
  sujeto_a_venta_pendiente: 'Sujeto a venta previa pendiente',
  comprometido_otro_proyecto: 'Comprometido en otro proyecto',
  sin_capital_suficiente: 'Sin capital suficiente',
  no_informado: 'No informado',
};

export const LEAD_CATEGORY_LABELS: Record<LeadCategory, string> = {
  premium: 'Lead PREMIUM',
  calificado: 'Calificado',
  en_desarrollo: 'En desarrollo',
  no_calificado: 'No calificado',
  invalido: 'Inválido / Spam',
  pendiente_validacion: 'Pendiente de validación',
};

export function parseNumericValue(raw: string | number): number {
  return parseMoneyInput(raw);
}

export function validateContactData(params: {
  fullName: string;
  email: string;
  phone: string;
  declaredBudget: number;
  capitalState?: LeadCapitalState;
}): {
  isValid: boolean;
  isIncomplete: boolean;
  issues: string[];
} {
  const issues: string[] = [];
  const name = params.fullName.trim();
  const email = params.email.trim().toLowerCase();
  const phoneDigits = params.phone.replace(/[^\d]/g, '');

  const spamPattern = /^(test|prueba|asdf|qwer|xxxx|aaaa|1234|sin nombre)$/i;
  if (name.length < 2 || spamPattern.test(name)) {
    issues.push('Nombre inválido o patrón de prueba/spam');
  }

  if (email) {
    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
    const disposablePattern = /(mailinator|tempmail|10minutemail|yopmail|trashmail)\./i;
    if (!emailOk || disposablePattern.test(email)) {
      issues.push('Correo electrónico inválido o temporal');
    }
  }

  if (params.phone.trim()) {
    const repeatedDigits = /^(\d)\1{6,}$/.test(phoneDigits);
    if (phoneDigits.length < 7 || repeatedDigits) {
      issues.push('Teléfono inválido o secuencia repetitiva');
    }
  }

  if (
    params.capitalState === 'liquido_disponible_hoy' &&
    params.declaredBudget <= 0
  ) {
    issues.push('Inconsistencia: declara capital líquido hoy pero monto en 0');
  }

  const isIncomplete = !email && phoneDigits.length < 7;
  if (isIncomplete) {
    issues.push('Falta medio de contacto válido (correo o teléfono)');
  }

  const hardInvalid = issues.some(
    (msg) =>
      msg.includes('spam') ||
      msg.includes('inválido') ||
      msg.includes('repetitiva'),
  );

  return {
    isValid: !hardInvalid,
    isIncomplete,
    issues,
  };
}

export function scoreLeadCompatibility(params: {
  declaredBudget: number;
  urgency: LeadUrgency;
  location: string;
  originChannel: LeadOriginChannel;
  verificationStatus: LeadVerificationStatus;
  consentRecorded: boolean;
  goalDraft: CommercialGoalDraft;
  sectorId?: string;
  sectorConfigs?: SectorConfigRecord[];
  opportunity?: OpportunityRecord | null;
  capitalState?: LeadCapitalState;
  realInterestScoreRatio?: number; // 0..1
  requirementsMetRatio?: number; // 0..1
  weights?: LeadScoringWeights;
  overrideMin?: number;
  overrideMax?: number;
  fullName?: string;
  email?: string;
  phone?: string;
}): {
  score: number;
  priorityLabel: LeadPriorityLabel;
  leadCategory: LeadCategory;
  meetsMandatoryRequirements: boolean;
  disqualificationReason: string;
  missingData: string[];
  confidenceLevel: LeadConfidenceLevel;
  evaluatedAt: string;
  scoreBreakdown: string[];
} {
  const weights =
    params.weights ??
    params.opportunity?.customScoringWeights ??
    DEFAULT_LEAD_SCORING_WEIGHTS;
  const totalWeight =
    weights.economicCapacity +
    weights.realInterest +
    weights.requirementsMatch +
    weights.purchaseUrgency +
    weights.dataCoherence +
    weights.locationAndConsent || 100;

  const scale = (rawRatio: number, weightVal: number) =>
    Math.round((Math.max(0, Math.min(1, rawRatio)) * weightVal * 100) / totalWeight);

  const breakdown: string[] = [];
  const missingData: string[] = [];
  let score = 0;

  const matchedSector = params.sectorConfigs?.find(
    (s) => s.id === (params.sectorId || params.goalDraft.sectorId),
  );
  const sectorMin = matchedSector?.useBudgetRange ? parseNumericValue(matchedSector.minBudget) : 0;
  const sectorMax = matchedSector?.useBudgetRange ? parseNumericValue(matchedSector.maxBudget) : 0;

  const oppMin =
    params.opportunity?.mandatoryMinimumCapital && params.opportunity.mandatoryMinimumCapital > 0
      ? params.opportunity.mandatoryMinimumCapital
      : params.opportunity?.initialInvestment ?? 0;
  const oppMax = params.opportunity?.maximumInvestment ?? 0;

  const targetMin =
    params.overrideMin !== undefined && params.overrideMin > 0
      ? params.overrideMin
      : oppMin > 0
        ? oppMin
        : sectorMin > 0
          ? sectorMin
          : params.goalDraft.useBudgetRange || params.goalDraft.sectorId === 'franquicias'
            ? parseNumericValue(params.goalDraft.budgetMin)
            : parseNumericValue(params.goalDraft.estimatedTicket);

  const targetMax =
    params.overrideMax !== undefined && params.overrideMax > 0
      ? params.overrideMax
      : oppMax > 0
        ? oppMax
        : sectorMax > 0
          ? sectorMax
          : params.goalDraft.useBudgetRange || params.goalDraft.sectorId === 'franquicias'
            ? parseNumericValue(params.goalDraft.budgetMax)
            : 0;

  const capitalState: LeadCapitalState =
    params.capitalState ??
    (params.declaredBudget > 0 ? 'liquido_disponible_hoy' : 'no_informado');

  // Validation / anti-spam check
  const contactCheck =
    params.fullName !== undefined || params.email !== undefined || params.phone !== undefined
      ? validateContactData({
          fullName: params.fullName ?? 'Prospecto',
          email: params.email ?? '',
          phone: params.phone ?? '',
          declaredBudget: params.declaredBudget,
          capitalState,
        })
      : { isValid: true, isIncomplete: false, issues: [] };

  if (params.declaredBudget <= 0) missingData.push('Presupuesto o capital disponible');
  if (!params.location.trim()) missingData.push('Ciudad o zona de operación');
  if (capitalState === 'no_informado') missingData.push('Estado real de liquidez del capital');
  if (contactCheck.isIncomplete) missingData.push('Medio de contacto completo (email o teléfono)');

  // 1. Economic capacity & liquidity (default 35 pts)
  const liquidityMultiplier: Record<LeadCapitalState, number> = {
    liquido_disponible_hoy: 1,
    financiacion_aprobada: 0.95,
    capital_conseguible_futuro: 0.65,
    financiacion_solicitada: 0.55,
    sujeto_a_venta_pendiente: 0.45,
    comprometido_otro_proyecto: 0.35,
    sin_capital_suficiente: 0.1,
    no_informado: 0.25,
  };
  const liqFactor = liquidityMultiplier[capitalState] ?? 0.5;

  let econRatio = 0.2;
  if (targetMin > 0) {
    if (params.declaredBudget >= targetMin) {
      if (targetMax > targetMin && params.declaredBudget > targetMax * 1.6) {
        econRatio = 0.88 * liqFactor;
        breakdown.push(
          `+${scale(econRatio, weights.economicCapacity)} Capacidad declarada superior al rango (${CAPITAL_STATE_LABELS[capitalState]})`,
        );
      } else {
        econRatio = 1 * liqFactor;
        breakdown.push(
          `+${scale(econRatio, weights.economicCapacity)} Capital compatible con mínimo obligatorio (${CAPITAL_STATE_LABELS[capitalState]})`,
        );
      }
    } else if (params.declaredBudget >= targetMin * 0.7) {
      econRatio = 0.55 * liqFactor;
      breakdown.push(
        `+${scale(econRatio, weights.economicCapacity)} Presupuesto parcial (70%–99% del mínimo requerido)`,
      );
    } else if (params.declaredBudget > 0) {
      econRatio = 0.15 * liqFactor;
      breakdown.push(
        `+${scale(econRatio, weights.economicCapacity)} Presupuesto por debajo del mínimo obligatorio`,
      );
    } else {
      econRatio = 0;
      breakdown.push('+0 Sin capital declarado');
    }
  } else if (params.declaredBudget > 0) {
    econRatio = 0.8 * liqFactor;
    breakdown.push(
      `+${scale(econRatio, weights.economicCapacity)} Capital informado (${CAPITAL_STATE_LABELS[capitalState]})`,
    );
  } else {
    econRatio = 0.25;
    breakdown.push(
      `+${scale(econRatio, weights.economicCapacity)} Capacidad económica pendiente de relevamiento`,
    );
  }
  score += scale(econRatio, weights.economicCapacity);

  // 2. Real interest & understanding (default 20 pts)
  const interestRatio =
    params.realInterestScoreRatio !== undefined
      ? params.realInterestScoreRatio
      : params.urgency === 'inmediata'
        ? 0.95
        : params.urgency === '30_dias'
          ? 0.8
          : params.urgency === '90_dias'
            ? 0.6
            : 0.35;
  const interestPts = scale(interestRatio, weights.realInterest);
  score += interestPts;
  breakdown.push(`+${interestPts} Interés genuino y comprensión de la propuesta`);

  // 3. Mandatory requirements & sector fit (default 20 pts)
  const financingCovers =
    Boolean(params.opportunity?.financingAvailable) &&
    (capitalState === 'financiacion_aprobada' ||
      (capitalState === 'financiacion_solicitada' && params.declaredBudget >= targetMin * 0.5));

  // No informar presupuesto no es lo mismo que no tenerlo: se valida, no se descarta.
  const budgetUnknown = params.declaredBudget <= 0 && capitalState === 'no_informado';

  const meetsMinimumCapital =
    targetMin <= 0 ||
    budgetUnknown ||
    params.declaredBudget >= targetMin ||
    financingCovers;

  const meetsCapitalState = capitalState !== 'sin_capital_suficiente';
  const meetsMandatoryRequirements =
    meetsMinimumCapital && meetsCapitalState && contactCheck.isValid;

  const reqRatio =
    params.requirementsMetRatio !== undefined
      ? params.requirementsMetRatio
      : meetsMandatoryRequirements
        ? 0.95
        : 0.2;
  const reqPts = scale(reqRatio, weights.requirementsMatch);
  score += reqPts;
  breakdown.push(
    meetsMandatoryRequirements
      ? `+${reqPts} Cumple requisitos obligatorios y encaje de rubro`
      : `+${reqPts} Bloqueo por incumplimiento de requisito mínimo obligatorio`,
  );

  // 4. Purchase urgency (default 10 pts)
  const urgencyRatioMap: Record<LeadUrgency, number> = {
    inmediata: 1,
    '30_dias': 0.8,
    '90_dias': 0.5,
    explorando: 0.2,
  };
  const urgPts = scale(urgencyRatioMap[params.urgency] ?? 0.4, weights.purchaseUrgency);
  score += urgPts;
  breakdown.push(`+${urgPts} Plazo de compra (${params.urgency.replace('_', ' ')})`);

  // 5. Data coherence & corroboration (default 10 pts)
  const verRatioMap: Record<LeadVerificationStatus, number> = {
    formalmente_verificado: 1,
    verificado: 1,
    corroborado: 0.8,
    declarado: 0.55,
    inferido: 0.3,
  };
  const baseVerRatio = verRatioMap[params.verificationStatus] ?? 0.5;
  const coherenceRatio = contactCheck.issues.length > 0 ? Math.min(0.25, baseVerRatio) : baseVerRatio;
  const cohPts = scale(coherenceRatio, weights.dataCoherence);
  score += cohPts;
  breakdown.push(
    `+${cohPts} Coherencia y corroboración (${params.verificationStatus.replace(/_/g, ' ')})`,
  );

  // 6. Geographic fit, consent & traceable channel (default 5 pts)
  const targetLoc = (
    params.opportunity?.locationScope ||
    params.goalDraft.locationScope ||
    ''
  )
    .trim()
    .toLowerCase();
  const leadLoc = params.location.trim().toLowerCase();
  let locRatio = 0.2;
  if (leadLoc) {
    if (
      !targetLoc ||
      targetLoc.includes('todo') ||
      targetLoc.includes(leadLoc) ||
      leadLoc.includes(targetLoc)
    ) {
      locRatio = params.consentRecorded ? 1 : 0.7;
    } else {
      locRatio = params.consentRecorded ? 0.55 : 0.3;
    }
  }
  const locPts = scale(locRatio, weights.locationAndConsent);
  score += locPts;
  breakdown.push(
    `+${locPts} Ubicación y consentimiento vía ${params.originChannel}`,
  );

  let finalScore = Math.max(0, Math.min(100, Math.round(score)));
  let disqualificationReason = '';

  if (!contactCheck.isValid) {
    finalScore = Math.min(finalScore, 15);
    disqualificationReason = contactCheck.issues.join(' · ');
  } else if (!meetsMinimumCapital) {
    finalScore = Math.min(finalScore, 42);
    disqualificationReason = `Capital declarado (${params.declaredBudget.toLocaleString('es-AR')}) inferior al mínimo obligatorio (${targetMin.toLocaleString('es-AR')}).`;
  } else if (!meetsCapitalState) {
    finalScore = Math.min(finalScore, 35);
    disqualificationReason = 'Prospecto indicó no contar con capital suficiente.';
  }

  let leadCategory: LeadCategory;
  if (!contactCheck.isValid) {
    leadCategory = 'invalido';
  } else if (!meetsMandatoryRequirements) {
    leadCategory = 'no_calificado';
  } else if (budgetUnknown || contactCheck.isIncomplete || missingData.length >= 3) {
    leadCategory = 'pendiente_validacion';
  } else if (
    finalScore >= 82 &&
    (capitalState === 'liquido_disponible_hoy' || capitalState === 'financiacion_aprobada')
  ) {
    leadCategory = 'premium';
  } else if (finalScore >= 62) {
    leadCategory = 'calificado';
  } else if (finalScore >= 40) {
    leadCategory = 'en_desarrollo';
  } else {
    leadCategory = 'no_calificado';
  }

  const priorityLabel: LeadPriorityLabel =
    leadCategory === 'premium'
      ? 'prioridad_alta'
      : leadCategory === 'calificado'
        ? 'potencial'
        : leadCategory === 'en_desarrollo' || leadCategory === 'pendiente_validacion'
          ? 'requiere_seguimiento'
          : 'no_calificado';

  const confidenceLevel: LeadConfidenceLevel =
    (params.verificationStatus === 'formalmente_verificado' ||
      params.verificationStatus === 'verificado' ||
      params.verificationStatus === 'corroborado') &&
    missingData.length === 0
      ? 'alto'
      : missingData.length <= 1 && contactCheck.issues.length === 0
        ? 'medio'
        : 'bajo';

  return {
    score: finalScore,
    priorityLabel,
    leadCategory,
    meetsMandatoryRequirements,
    disqualificationReason,
    missingData,
    confidenceLevel,
    evaluatedAt: new Date().toISOString(),
    scoreBreakdown: breakdown,
  };
}

/** Últimos 10 dígitos: iguala "+54 9 11 5555-0199", "011 5555-0199" y "1155550199". */
function comparablePhone(phone: string): string {
  return phone.replace(/[^\d]/g, '').slice(-10);
}

export function findDuplicateLead(
  leads: OrganizationLeadRecord[],
  email: string,
  phone: string,
): OrganizationLeadRecord | null {
  const normEmail = email.trim().toLowerCase();
  const normPhone = comparablePhone(phone);
  return (
    leads.find((lead) => {
      if (normEmail && lead.email.trim().toLowerCase() === normEmail) return true;
      if (normPhone.length >= 7 && comparablePhone(lead.phone) === normPhone) return true;
      return false;
    }) ?? null
  );
}

export function sanitizeCsvCell(value: string | number | boolean): string {
  const str = String(value ?? '');
  const trimmed = str.replace(/\r?\n/g, ' ');
  const safe = /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
  return `"${safe.replace(/"/g, '""')}"`;
}
