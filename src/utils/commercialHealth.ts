import {
  AdCampaignRecord,
  CaptureEntryRecord,
  GovernanceSettingsRecord,
  NavigationSectionId,
  OpportunityRecord,
  OrganizationLeadRecord,
} from '../types/gelob';

export type TrafficLightColor = 'verde' | 'amarillo' | 'rojo';

export interface CampaignTrafficLightResult {
  campaignId: string;
  campaignName: string;
  channel: AdCampaignRecord['channel'];
  color: TrafficLightColor;
  statusLabel: string;
  reason: string;
  learningNote: string;
  recommendedAction: string;
  spend: number;
  leadsCount: number;
  qualifiedCount: number;
  premiumCount: number;
  salesCount: number;
  costPerQualified: number | null;
}

export interface LostSaleAlert {
  id: string;
  category:
    | 'captacion_sin_respuesta'
    | 'seguimiento_vencido'
    | 'negociacion_estancada'
    | 'lead_calificado_sin_accion'
    | 'objecion_frecuente'
    | 'campana_baja_calidad'
    | 'oportunidad_remarketing';
  severity: 'alta' | 'media';
  title: string;
  detail: string;
  recommendedAction: string;
  targetSection: NavigationSectionId;
  affectedCount: number;
}

export function evaluateCampaignTrafficLights(params: {
  campaigns: AdCampaignRecord[];
  leads: OrganizationLeadRecord[];
  governanceSettings: GovernanceSettingsRecord | null;
}): CampaignTrafficLightResult[] {
  const dailyCap = params.governanceSettings?.dailySpendLimit ?? 0;
  const globalPaused = Boolean(params.governanceSettings?.globalEmergencyPause);

  return params.campaigns.map((cmp) => {
    const linkedLeads = params.leads.filter((l) => l.campaignId === cmp.id);
    const qualified = linkedLeads.filter(
      (l) => l.leadCategory === 'calificado' || l.leadCategory === 'premium' || l.score >= 55,
    );
    const premium = linkedLeads.filter(
      (l) => l.leadCategory === 'premium' || l.score >= 80,
    );
    const sales = linkedLeads.filter(
      (l) => l.pipelineStage === 'vendido' || l.pipelineStage === 'venta_concretada',
    );
    const invalidOrBad = linkedLeads.filter(
      (l) => l.leadCategory === 'invalido' || l.leadCategory === 'no_calificado',
    );

    const spend = Number(cmp.recordedSpend || 0);
    const impressions = Number(cmp.recordedImpressions || 0);
    const costPerQualified =
      spend > 0 && qualified.length > 0 ? spend / qualified.length : null;

    if (globalPaused) {
      return {
        campaignId: cmp.id,
        campaignName: cmp.name,
        channel: cmp.channel,
        color: 'amarillo',
        statusLabel: 'Pausa global de emergencia activa',
        reason: 'Todas las campañas están detenidas por gobernanza.',
        learningNote: 'No se acumulan impresiones ni gasto mientras la pausa siga activa.',
        recommendedAction: 'Revisar límites antes de reanudar en Agentes y Automatización.',
        spend,
        leadsCount: linkedLeads.length,
        qualifiedCount: qualified.length,
        premiumCount: premium.length,
        salesCount: sales.length,
        costPerQualified,
      };
    }

    if (!cmp.spendApproved || cmp.status === 'borrador' || cmp.status === 'pendiente_aprobacion') {
      return {
        campaignId: cmp.id,
        campaignName: cmp.name,
        channel: cmp.channel,
        color: 'amarillo',
        statusLabel: 'Esperando aprobación humana',
        reason: 'Campaña preparada sin gasto autorizado aún.',
        learningNote: 'Sin datos reales de entrega hasta su aprobación y envío a plataforma.',
        recommendedAction: 'Completar auditoría QA y aprobar presupuesto diario.',
        spend,
        leadsCount: linkedLeads.length,
        qualifiedCount: qualified.length,
        premiumCount: premium.length,
        salesCount: sales.length,
        costPerQualified,
      };
    }

    if (dailyCap > 0 && cmp.dailyBudget > dailyCap) {
      return {
        campaignId: cmp.id,
        campaignName: cmp.name,
        channel: cmp.channel,
        color: 'rojo',
        statusLabel: 'Supera tope diario autorizado',
        reason: `Presupuesto diario (${cmp.currency} ${cmp.dailyBudget}) excede el tope de gobernanza (${cmp.currency} ${dailyCap}).`,
        learningNote: 'Bloqueo preventivo de inversión.',
        recommendedAction: 'Reducir el presupuesto diario o actualizar el tope autorizado.',
        spend,
        leadsCount: linkedLeads.length,
        qualifiedCount: qualified.length,
        premiumCount: premium.length,
        salesCount: sales.length,
        costPerQualified,
      };
    }

    if (
      (spend >= 60 && qualified.length === 0) ||
      (linkedLeads.length >= 4 && invalidOrBad.length / linkedLeads.length >= 0.75)
    ) {
      return {
        campaignId: cmp.id,
        campaignName: cmp.name,
        channel: cmp.channel,
        color: 'rojo',
        statusLabel: 'Rendimiento comercial crítico',
        reason:
          qualified.length === 0
            ? `Inversión de ${cmp.currency} ${spend.toFixed(0)} sin compradores calificados ni PREMIUM.`
            : `${invalidOrBad.length} de ${linkedLeads.length} leads llegaron sin capital suficiente o con datos inválidos.`,
        learningNote: `Volumen suficiente (${linkedLeads.length} leads) para detectar descalce de segmentación.`,
        recommendedAction:
          'Pausar conjunto de anuncios, transparentar inversión mínima en el copy y ajustar palabras clave negativas.',
        spend,
        leadsCount: linkedLeads.length,
        qualifiedCount: qualified.length,
        premiumCount: premium.length,
        salesCount: sales.length,
        costPerQualified,
      };
    }

    if (spend < 40 && impressions < 1500 && qualified.length === 0) {
      return {
        campaignId: cmp.id,
        campaignName: cmp.name,
        channel: cmp.channel,
        color: 'amarillo',
        statusLabel: 'En fase de aprendizaje / pocos datos',
        reason: 'El volumen de impresiones y gasto todavía es bajo para sacar conclusiones definitivas.',
        learningNote: `Registradas ${impressions.toLocaleString('es-AR')} impresiones y ${cmp.currency} ${spend.toFixed(0)} invertidos.`,
        recommendedAction: 'Sostener prueba controlada hasta completar ventana inicial de aprendizaje.',
        spend,
        leadsCount: linkedLeads.length,
        qualifiedCount: qualified.length,
        premiumCount: premium.length,
        salesCount: sales.length,
        costPerQualified,
      };
    }

    if (sales.length > 0 || premium.length > 0 || qualified.length >= 2) {
      return {
        campaignId: cmp.id,
        campaignName: cmp.name,
        channel: cmp.channel,
        color: 'verde',
        statusLabel: 'Captación comercial saludable',
        reason: `${qualified.length} calificados (${premium.length} PREMIUM) y ${sales.length} ventas atribuidas.`,
        learningNote:
          costPerQualified !== null
            ? `Costo por comprador calificado: ${cmp.currency} ${costPerQualified.toFixed(2)}.`
            : 'Generando prospectos compatibles.',
        recommendedAction:
          'Mantener segmentación ganadora y testear variante B solo si hay presupuesto excedente autorizado.',
        spend,
        leadsCount: linkedLeads.length,
        qualifiedCount: qualified.length,
        premiumCount: premium.length,
        salesCount: sales.length,
        costPerQualified,
      };
    }

    return {
      campaignId: cmp.id,
      campaignName: cmp.name,
      channel: cmp.channel,
      color: 'amarillo',
      statusLabel: 'Requiere revisión comercial',
      reason: `${linkedLeads.length} leads captados, ${qualified.length} calificados. Conviene revisar formularios y calidad del anuncio.`,
      learningNote: `Impresiones: ${impressions.toLocaleString('es-AR')}.`,
      recommendedAction: 'Revisar preguntas de filtro y objeciones en CRM.',
      spend,
      leadsCount: linkedLeads.length,
      qualifiedCount: qualified.length,
      premiumCount: premium.length,
      salesCount: sales.length,
      costPerQualified,
    };
  });
}

export function detectLostSalesAndOpportunities(params: {
  leads: OrganizationLeadRecord[];
  captures: CaptureEntryRecord[];
  campaigns: AdCampaignRecord[];
  opportunities: OpportunityRecord[];
  nowDate?: Date;
}): LostSaleAlert[] {
  const now = params.nowDate ?? new Date();
  const todayIso = now.toISOString().slice(0, 10);
  const alerts: LostSaleAlert[] = [];

  // 1. Unanswered captures
  const unanswered = params.captures.filter((c) => c.status === 'nuevo');
  if (unanswered.length > 0) {
    alerts.push({
      id: 'lost_unanswered_captures',
      category: 'captacion_sin_respuesta',
      severity: unanswered.length >= 3 ? 'alta' : 'media',
      title: `${unanswered.length} consulta(s) nueva(s) sin respuesta`,
      detail: 'Los prospectos pierden interés si pasan horas sin atención comercial.',
      recommendedAction: 'Responder desde la Bandeja Unificada usando sugerencias IA aprobadas.',
      targetSection: 'centro-captacion',
      affectedCount: unanswered.length,
    });
  }

  // 2. Overdue CRM follow-ups
  const terminalStages = new Set(['venta_concretada', 'vendido', 'no_calificado', 'descartado']);
  const overdue = params.leads.filter(
    (l) =>
      Boolean(l.nextActionDate) &&
      !terminalStages.has(l.pipelineStage) &&
      (l.nextActionDate as string) <= todayIso,
  );
  if (overdue.length > 0) {
    alerts.push({
      id: 'lost_overdue_crm',
      category: 'seguimiento_vencido',
      severity: 'alta',
      title: `${overdue.length} seguimiento(s) vencido(s) en CRM`,
      detail: `Incluye prospectos como ${overdue.slice(0, 2).map((l) => l.fullName).join(', ')}.`,
      recommendedAction: 'Ejecutar hoy las próximas acciones agendadas o reprogramar.',
      targetSection: 'crm',
      affectedCount: overdue.length,
    });
  }

  // 3. Qualified/PREMIUM leads stuck without nextAction
  const qualifiedWithoutPlan = params.leads.filter(
    (l) =>
      (l.score >= 65 || l.leadCategory === 'premium' || l.leadCategory === 'calificado') &&
      !terminalStages.has(l.pipelineStage) &&
      !(l.nextAction || '').trim(),
  );
  if (qualifiedWithoutPlan.length > 0) {
    alerts.push({
      id: 'lost_qualified_idle',
      category: 'lead_calificado_sin_accion',
      severity: 'alta',
      title: `${qualifiedWithoutPlan.length} comprador(es) calificado(s) sin próxima acción`,
      detail: 'Tienen capacidad económica o alto puntaje pero no tienen responsable/fecha asignada.',
      recommendedAction: 'Asignar responsable y agendar reunión en CRM Comercial.',
      targetSection: 'crm',
      affectedCount: qualifiedWithoutPlan.length,
    });
  }

  // 4. Stalled negotiations (>5 days)
  const fiveDaysAgoMs = now.getTime() - 5 * 24 * 60 * 60 * 1000;
  const stalled = params.leads.filter((l) => {
    if (
      l.pipelineStage !== 'reunion_coordinada' &&
      l.pipelineStage !== 'propuesta_enviada' &&
      l.pipelineStage !== 'negociacion' &&
      l.pipelineStage !== 'en_negociacion'
    ) {
      return false;
    }
    const ts = Date.parse(l.updatedAt || l.createdAt || '');
    return !Number.isNaN(ts) && ts < fiveDaysAgoMs;
  });
  if (stalled.length > 0) {
    alerts.push({
      id: 'lost_stalled_neg',
      category: 'negociacion_estancada',
      severity: 'media',
      title: `${stalled.length} negociación(es) estancada(s) hace más de 5 días`,
      detail: 'Reuniones o propuestas enviadas sin avance reciente.',
      recommendedAction: 'Enviar seguimiento de cierre o detectar objeciones pendientes.',
      targetSection: 'crm',
      affectedCount: stalled.length,
    });
  }

  // 5. Frequent objections extracted from notes / disqualification reasons
  const objectionKeywords: Array<{ label: string; pattern: RegExp }> = [
    { label: 'Capital o inversión inicial elevada', pattern: /(capital|caro|precio|monto|plata|financiaci)/i },
    { label: 'Zona geográfica sin cobertura', pattern: /(zona|ciudad|provincia|ubicacion|ubicación|distancia)/i },
    { label: 'Falta de tiempo o experiencia', pattern: /(tiempo|experiencia|horario|operar)/i },
  ];
  for (const kw of objectionKeywords) {
    const matched = params.leads.filter((l) =>
      kw.pattern.test(`${l.disqualificationReason || ''} ${l.notes || ''}`),
    );
    if (matched.length >= 2) {
      alerts.push({
        id: `lost_obj_${kw.label.slice(0, 10)}`,
        category: 'objecion_frecuente',
        severity: 'media',
        title: `Objeción frecuente detectada: ${kw.label}`,
        detail: `Aparece en ${matched.length} prospectos evaluados.`,
        recommendedAction:
          'Reforzar aclaración temprana en anuncios, formularios inteligentes y FAQ de la landing.',
        targetSection: 'estudio-publicitario',
        affectedCount: matched.length,
      });
    }
  }

  // 6. Remarketing candidates
  const remarketingCandidates = params.leads.filter(
    (l) =>
      (l.leadCategory === 'en_desarrollo' ||
        l.pipelineStage === 'sin_respuesta' ||
        l.pipelineStage === 'propuesta_enviada') &&
      l.declaredBudget > 0 &&
      l.consentRecorded,
  );
  if (remarketingCandidates.length >= 2) {
    alerts.push({
      id: 'lost_remarketing_pool',
      category: 'oportunidad_remarketing',
      severity: 'media',
      title: `${remarketingCandidates.length} prospectos aptos para campaña de remarketing`,
      detail: 'Ya manifestaron interés y presupuesto parcial con consentimiento registrado.',
      recommendedAction:
        'Activar secuencia de remarketing educativo o envío de casos reales previa aprobación.',
      targetSection: 'director-publicitario',
      affectedCount: remarketingCandidates.length,
    });
  }

  return alerts;
}
