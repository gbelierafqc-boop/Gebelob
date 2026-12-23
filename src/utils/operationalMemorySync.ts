import {
  AbExperimentMetricGoal,
  AbExperimentVariantStats,
  AdCampaignRecord,
  DirectorPlaybookRecord,
  ExperienceSessionRecord,
  OpportunityRecord,
  SmartFormRecord,
} from '../types/gelob';
import { parseNumericValue } from './leadScoring';

export interface OperationalDriftAlert {
  id: string;
  opportunityId: string;
  opportunityTitle: string;
  targetType: 'formulario' | 'campana' | 'sesion' | 'director';
  targetId: string;
  targetName: string;
  severity: 'alta' | 'media';
  driftReason: string;
  recommendedFix: string;
  expectedMinDisplay: string;
}

export function detectOutdatedConfigsForOpportunities(params: {
  opportunities: OpportunityRecord[];
  smartForms: SmartFormRecord[];
  campaigns: AdCampaignRecord[];
  experienceSessions: ExperienceSessionRecord[];
  directorPlaybooks: DirectorPlaybookRecord[];
}): OperationalDriftAlert[] {
  const alerts: OperationalDriftAlert[] = [];

  for (const opp of params.opportunities) {
    if (opp.status === 'cerrada') continue;
    const minCap = opp.mandatoryMinimumCapital || opp.initialInvestment || 0;
    const expectedDisplay = `${opp.currency} ${minCap.toLocaleString('es-AR')}`;

    // 1. Check SmartForms linked to this opportunity
    const linkedForms = params.smartForms.filter((f) => f.linkedOpportunityId === opp.id);
    for (const form of linkedForms) {
      const formCap = parseNumericValue(form.minimumInvestmentDisplay);
      if (minCap > 0 && form.showMinimumInvestment && formCap > 0 && Math.abs(formCap - minCap) > 1) {
        alerts.push({
          id: `drift_form_${opp.id}_${form.id}`,
          opportunityId: opp.id,
          opportunityTitle: opp.title,
          targetType: 'formulario',
          targetId: form.id,
          targetName: form.title,
          severity: 'alta',
          driftReason: `El formulario muestra "${form.minimumInvestmentDisplay}" pero la oportunidad exige ${expectedDisplay}.`,
          recommendedFix: `Sincronizar inversión mínima del formulario a ${expectedDisplay}.`,
          expectedMinDisplay: expectedDisplay,
        });
      }
      if (minCap > 0 && form.showMinimumInvestment && !form.minimumInvestmentDisplay.trim()) {
        alerts.push({
          id: `drift_form_empty_${opp.id}_${form.id}`,
          opportunityId: opp.id,
          opportunityTitle: opp.title,
          targetType: 'formulario',
          targetId: form.id,
          targetName: form.title,
          severity: 'media',
          driftReason: 'El formulario tiene activo el filtro visible pero no define monto de inversión mínima.',
          recommendedFix: `Completar automáticamente con ${expectedDisplay}.`,
          expectedMinDisplay: expectedDisplay,
        });
      }
    }

    // 2. Check Campaigns linked to this opportunity whose currency differs from opportunity currency
    const linkedCampaigns = params.campaigns.filter((c) => c.linkedOpportunityId === opp.id);
    for (const cmp of linkedCampaigns) {
      if (cmp.status === 'pausada') continue;
      if (opp.status === 'pausada' && cmp.status === 'lista_para_meta') {
        alerts.push({
          id: `drift_cmp_paused_${opp.id}_${cmp.id}`,
          opportunityId: opp.id,
          opportunityTitle: opp.title,
          targetType: 'campana',
          targetId: cmp.id,
          targetName: cmp.name,
          severity: 'alta',
          driftReason: `La oportunidad "${opp.title}" está pausada pero su campaña vinculada sigue habilitada.`,
          recommendedFix: 'Pausar la campaña o reactivar la oportunidad comercial.',
          expectedMinDisplay: expectedDisplay,
        });
      }
    }

    // 3. Check Experience Sessions linked to this opportunity
    const linkedSessions = params.experienceSessions.filter(
      (s) => s.linkedOpportunityId === opp.id && s.status !== 'archivado',
    );
    for (const session of linkedSessions) {
      const capEntry = session.memoryEntries.find(
        (m) =>
          m.fieldKey.toLowerCase().includes('capital') ||
          m.fieldKey.toLowerCase().includes('inversion') ||
          m.fieldKey.toLowerCase().includes('precio'),
      );
      if (capEntry && minCap > 0) {
        const memVal = parseNumericValue(capEntry.value);
        if (memVal > 0 && Math.abs(memVal - minCap) > Math.max(10, minCap * 0.05)) {
          alerts.push({
            id: `drift_session_${opp.id}_${session.id}`,
            opportunityId: opp.id,
            opportunityTitle: opp.title,
            targetType: 'sesion',
            targetId: session.id,
            targetName: session.goalInput.slice(0, 60) || 'Sesión guiada',
            severity: 'media',
            driftReason: `La memoria operativa registra "${capEntry.value}", distinto al mínimo vigente (${expectedDisplay}).`,
            recommendedFix: 'Recalibrar los filtros dinámicos y el simulador con el nuevo capital mínimo.',
            expectedMinDisplay: expectedDisplay,
          });
        }
      }
    }

    // 4. Check Director Playbooks linked to this opportunity
    const linkedPlaybooks = params.directorPlaybooks.filter(
      (p) => p.linkedOpportunityId === opp.id,
    );
    for (const pb of linkedPlaybooks) {
      if (
        opp.locationScope.trim() &&
        pb.targetLocation.trim() &&
        !pb.targetLocation.toLowerCase().includes(opp.locationScope.toLowerCase().slice(0, 8)) &&
        !opp.locationScope.toLowerCase().includes(pb.targetLocation.toLowerCase().slice(0, 8))
      ) {
        alerts.push({
          id: `drift_pb_loc_${opp.id}_${pb.id}`,
          opportunityId: opp.id,
          opportunityTitle: opp.title,
          targetType: 'director',
          targetId: pb.id,
          targetName: pb.title,
          severity: 'media',
          driftReason: `La zona del Director (${pb.targetLocation}) difiere de la oportunidad (${opp.locationScope}).`,
          recommendedFix: 'Re-ejecutar el diagnóstico del Director con la ubicación actualizada.',
          expectedMinDisplay: expectedDisplay,
        });
      }
    }
  }

  return alerts;
}

export function evaluateAbExperimentQuality(params: {
  variantA: AbExperimentVariantStats;
  variantB: AbExperimentVariantStats;
  minBudgetRequired: number;
  primaryGoal: AbExperimentMetricGoal;
  currency: string;
}): {
  winningVariant: 'A' | 'B' | 'empate' | 'insuficiente';
  hasSufficientSample: boolean;
  learningSummary: string;
  recommendedAction: string;
  costPerQualifiedA: number | null;
  costPerQualifiedB: number | null;
} {
  const { variantA, variantB, minBudgetRequired, primaryGoal, currency } = params;
  const totalSpend = (variantA.spend || 0) + (variantB.spend || 0);
  const totalLeads = (variantA.totalLeads || 0) + (variantB.totalLeads || 0);
  const totalClicks = (variantA.clicks || 0) + (variantB.clicks || 0);

  const costPerQualifiedA =
    variantA.spend > 0 && variantA.qualifiedLeads > 0
      ? variantA.spend / variantA.qualifiedLeads
      : null;
  const costPerQualifiedB =
    variantB.spend > 0 && variantB.qualifiedLeads > 0
      ? variantB.spend / variantB.qualifiedLeads
      : null;

  const minTarget = Math.max(10, minBudgetRequired);
  const hasSufficientSample =
    totalSpend >= minTarget && (totalLeads >= 4 || totalClicks >= 60);

  if (!hasSufficientSample) {
    return {
      winningVariant: 'insuficiente',
      hasSufficientSample: false,
      costPerQualifiedA,
      costPerQualifiedB,
      learningSummary: `Muestra insuficiente: inversión acumulada ${currency} ${totalSpend.toFixed(0)} de ${currency} ${minTarget.toFixed(0)} requeridos (${totalLeads} leads, ${totalClicks} clics). No conviene declarar ganador todavía para evitar decisiones engañosas.`,
      recommendedAction:
        'Mantener el experimento corriendo hasta alcanzar el presupuesto mínimo estadístico antes de reasignar pauta.',
    };
  }

  const scoreVariant = (v: AbExperimentVariantStats): number => {
    if (primaryGoal === 'ventas_cerradas') {
      return v.closedSales * 100 + v.premiumLeads * 20 + v.qualifiedLeads * 8 - v.spend * 0.05;
    }
    if (primaryGoal === 'leads_premium') {
      return v.premiumLeads * 40 + v.qualifiedLeads * 12 + v.closedSales * 60 - v.spend * 0.05;
    }
    return v.qualifiedLeads * 25 + v.premiumLeads * 35 + v.closedSales * 80 - v.spend * 0.05;
  };

  const scoreA = scoreVariant(variantA);
  const scoreB = scoreVariant(variantB);

  const diff = Math.abs(scoreA - scoreB);
  if (diff < 8) {
    return {
      winningVariant: 'empate',
      hasSufficientSample: true,
      costPerQualifiedA,
      costPerQualifiedB,
      learningSummary: `Empate técnico en calidad comercial (${variantA.qualifiedLeads} vs ${variantB.qualifiedLeads} calificados; ${variantA.closedSales} vs ${variantB.closedSales} ventas). Ninguna variante justifica apagar la otra por clics baratos.`,
      recommendedAction:
        'Probar un diferencial más marcado en propuesta de valor o requisito de capital mínimo.',
    };
  }

  const winner = scoreA > scoreB ? 'A' : 'B';
  const winVar = winner === 'A' ? variantA : variantB;
  const loseVar = winner === 'A' ? variantB : variantA;
  const winCost = winner === 'A' ? costPerQualifiedA : costPerQualifiedB;

  return {
    winningVariant: winner,
    hasSufficientSample: true,
    costPerQualifiedA,
    costPerQualifiedB,
    learningSummary: `La Variante ${winner} ("${winVar.label}") supera en calidad comercial: ${winVar.qualifiedLeads} calificados (${winVar.premiumLeads} PREMIUM, ${winVar.closedSales} ventas) frente a ${loseVar.qualifiedLeads} calificados en la alternativa.${winCost !== null ? ` Costo por calificado: ${currency} ${winCost.toFixed(2)}.` : ''}`,
    recommendedAction: `Pausar la variante perdedora previa aprobación humana y escalar presupuesto únicamente hacia "${winVar.label}".`,
  };
}
