import React, { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  BrainCircuit,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Printer,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  AdCampaignRecord,
  AgentType,
  CaptureEntryRecord,
  GovernanceSettingsRecord,
  NavigationSectionId,
  OpportunityRecord,
  OrganizationLeadRecord,
  OrganizationRecord,
  UserProfileMode,
} from '../../types/gelob';
import {
  detectLostSalesAndOpportunities,
  evaluateCampaignTrafficLights,
} from '../../utils/commercialHealth';
import { OrgAccessGuard } from './OrgAccessGuard';

interface ProfitabilityViewProps {
  user: User | null;
  authReady: boolean;
  onSignIn: () => Promise<void>;
  profileMode: UserProfileMode;
  activeOrg: OrganizationRecord | null;
  canEdit: boolean;
  campaigns: AdCampaignRecord[];
  leads: OrganizationLeadRecord[];
  opportunities: OpportunityRecord[];
  captures: CaptureEntryRecord[];
  governanceSettings: GovernanceSettingsRecord | null;
  onAddQueueItems: (
    items: Array<{
      agentType: AgentType;
      title: string;
      rationale: string;
      requiresSpendPermission: boolean;
    }>,
  ) => Promise<void>;
  onNavigateSection: (section: NavigationSectionId) => void;
}

interface LearningResult {
  executiveDiagnosis: string;
  winningPatterns: string[];
  disqualificationPatterns: string[];
  proposedOptimizations: Array<{
    agentType: AgentType;
    title: string;
    rationale: string;
    expectedImpact: string;
    requiresSpendPermission: boolean;
  }>;
  auditNote: string;
}

type AttributionDimension = 'campaign' | 'opportunity' | 'channel' | 'owner';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatMoneyOrInsufficient(
  value: number | null,
  currency: string,
): string {
  if (value === null || !Number.isFinite(value)) return 'Datos insuficientes';
  return `${currency} ${value.toLocaleString('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export const ProfitabilityView: React.FC<ProfitabilityViewProps> = ({
  user,
  authReady,
  onSignIn,
  profileMode,
  activeOrg,
  canEdit,
  campaigns,
  leads,
  opportunities,
  captures,
  governanceSettings,
  onAddQueueItems,
  onNavigateSection,
}) => {
  const [dimension, setDimension] = useState<AttributionDimension>('campaign');
  const [filterDays, setFilterDays] = useState<'all' | '7' | '30' | '90'>('all');
  const [filterOppId, setFilterOppId] = useState<string>('todas');
  const [filterChannel, setFilterChannel] = useState<string>('todos');
  const [filterOwner, setFilterOwner] = useState<string>('todos');
  const [analyzing, setAnalyzing] = useState(false);
  const [insights, setInsights] = useState<{
    diagnosis: string;
    recommendations: string[];
    dataGaps: string[];
  } | null>(null);

  const [learningBusy, setLearningBusy] = useState(false);
  const [learningResult, setLearningResult] = useState<LearningResult | null>(null);
  const [queueingOptimizations, setQueueingOptimizations] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const ownerOptions = useMemo(
    () =>
      Array.from(
        new Set(leads.map((l) => (l.assignedToEmail || '').trim()).filter(Boolean)),
      ),
    [leads],
  );

  const scopedCampaigns = useMemo(() => {
    return campaigns.filter((c) => {
      if (filterOppId !== 'todas' && c.linkedOpportunityId !== filterOppId) return false;
      if (filterChannel !== 'todos') {
        if (filterChannel === 'manual') return false;
        if (filterChannel === 'whatsapp' && !c.channel.includes('whatsapp')) return false;
        if (filterChannel === 'instagram' && c.channel !== 'meta_instagram') return false;
        if (filterChannel === 'facebook' && c.channel !== 'meta_facebook') return false;
        if (filterChannel === 'formulario' && c.channel !== 'formulario_web') return false;
        if (filterChannel === 'google' && !c.channel.startsWith('google_')) return false;
        if (filterChannel === 'tiktok_ads' && c.channel !== 'tiktok_ads') return false;
        if (filterChannel === 'linkedin_ads' && c.channel !== 'linkedin_ads') return false;
        if (filterChannel === 'email_marketing' && c.channel !== 'email_marketing') return false;
      }
      return true;
    });
  }, [campaigns, filterChannel, filterOppId]);

  const scopedLeads = useMemo(() => {
    const cutoffMs =
      filterDays === 'all' ? 0 : Date.now() - Number(filterDays) * 24 * 60 * 60 * 1000;
    const adPlatformFilters = new Set(['google', 'tiktok_ads', 'linkedin_ads', 'email_marketing']);
    const matchingCampaignIds = new Set(scopedCampaigns.map((c) => c.id));
    return leads.filter((l) => {
      if (filterOppId !== 'todas' && l.linkedOpportunityId !== filterOppId) return false;
      if (filterChannel !== 'todos') {
        if (adPlatformFilters.has(filterChannel)) {
          if (!l.campaignId || !matchingCampaignIds.has(l.campaignId)) return false;
        } else if (l.originChannel !== filterChannel) {
          return false;
        }
      }
      if (
        filterOwner !== 'todos' &&
        ((l.assignedToEmail || '').trim() || 'sin_asignar') !== filterOwner
      ) {
        return false;
      }
      if (cutoffMs > 0) {
        const ts = Date.parse(l.createdAt || l.updatedAt || '');
        if (!Number.isNaN(ts) && ts < cutoffMs) return false;
      }
      return true;
    });
  }, [filterChannel, filterDays, filterOppId, filterOwner, leads, scopedCampaigns]);

  const scopedCaptures = useMemo(() => {
    const cutoffMs =
      filterDays === 'all' ? 0 : Date.now() - Number(filterDays) * 24 * 60 * 60 * 1000;
    const leadIdsInScope = new Set(scopedLeads.map((l) => l.id));
    return captures.filter((cap) => {
      if (filterChannel !== 'todos' && cap.channel !== filterChannel) {
        if (!cap.linkedLeadId || !leadIdsInScope.has(cap.linkedLeadId)) return false;
      }
      if (filterOppId !== 'todas' || filterOwner !== 'todos') {
        if (cap.linkedLeadId && !leadIdsInScope.has(cap.linkedLeadId)) return false;
      }
      if (cutoffMs > 0) {
        const ts = Date.parse(cap.createdAt || cap.updatedAt || '');
        if (!Number.isNaN(ts) && ts < cutoffMs) return false;
      }
      return true;
    });
  }, [captures, filterChannel, filterDays, filterOppId, filterOwner, scopedLeads]);

  const trafficLights = useMemo(
    () =>
      evaluateCampaignTrafficLights({
        campaigns: scopedCampaigns,
        leads: scopedLeads,
        governanceSettings,
      }),
    [governanceSettings, scopedCampaigns, scopedLeads],
  );

  const lostSalesAlerts = useMemo(
    () =>
      detectLostSalesAndOpportunities({
        leads: scopedLeads,
        captures: scopedCaptures,
        campaigns: scopedCampaigns,
        opportunities,
      }),
    [opportunities, scopedCampaigns, scopedCaptures, scopedLeads],
  );

  const funnel = useMemo(() => {
    const totalImpressions = scopedCampaigns.reduce(
      (a, c) => a + (c.recordedImpressions || 0),
      0,
    );
    const totalClicks = scopedCampaigns.reduce((a, c) => a + (c.recordedClicks || 0), 0);
    const totalCaptures = scopedCaptures.length;
    const totalLeads = scopedLeads.length;
    const validContacts = scopedLeads.filter(
      (l) => l.leadCategory !== 'invalido' && (Boolean(l.email.trim()) || Boolean(l.phone.trim())),
    );
    const compliantLeads = scopedLeads.filter(
      (l) =>
        l.meetsMandatoryRequirements !== false &&
        l.capitalState !== 'sin_capital_suficiente' &&
        l.leadCategory !== 'invalido' &&
        l.leadCategory !== 'no_calificado',
    );
    const qualifiedLeads = scopedLeads.filter(
      (l) =>
        l.leadCategory === 'calificado' ||
        l.leadCategory === 'premium' ||
        l.score >= 55,
    );
    const premiumLeads = scopedLeads.filter(
      (l) => l.leadCategory === 'premium' || l.score >= 80,
    );
    const negotiationLeads = scopedLeads.filter(
      (l) =>
        l.pipelineStage === 'reunion_coordinada' ||
        l.pipelineStage === 'propuesta_enviada' ||
        l.pipelineStage === 'negociacion' ||
        l.pipelineStage === 'en_negociacion',
    );
    const soldLeads = scopedLeads.filter(
      (l) => l.pipelineStage === 'vendido' || l.pipelineStage === 'venta_concretada',
    );

    const totalSpend = scopedCampaigns.reduce((acc, c) => acc + (c.recordedSpend || 0), 0);
    const attributedRevenue = soldLeads.reduce((acc, l) => acc + (l.closedRevenue || 0), 0);

    const rawCpl = totalSpend > 0 && totalLeads > 0 ? totalSpend / totalLeads : null;
    const costPerQualified =
      totalSpend > 0 && qualifiedLeads.length > 0 ? totalSpend / qualifiedLeads.length : null;
    const costPerPremium =
      totalSpend > 0 && premiumLeads.length > 0 ? totalSpend / premiumLeads.length : null;
    const cac = totalSpend > 0 && soldLeads.length > 0 ? totalSpend / soldLeads.length : null;
    const roas = totalSpend > 0 && attributedRevenue > 0 ? attributedRevenue / totalSpend : null;
    const realRoiPct =
      totalSpend > 0 && attributedRevenue > 0
        ? ((attributedRevenue - totalSpend) / totalSpend) * 100
        : null;

    return {
      levels: [
        { step: 1, label: 'Impresiones registradas', count: totalImpressions },
        { step: 2, label: 'Clics registrados', count: totalClicks },
        { step: 3, label: 'Consultas captadas', count: totalCaptures },
        { step: 4, label: 'Leads únicos en CRM', count: totalLeads },
        { step: 5, label: 'Contactos válidos verificables', count: validContacts.length },
        { step: 6, label: 'Cumplen requisitos y capital', count: compliantLeads.length },
        { step: 7, label: 'Calificados (>= 55 pts)', count: qualifiedLeads.length },
        { step: 8, label: 'Leads PREMIUM (>= 80 pts)', count: premiumLeads.length },
        { step: 9, label: 'Reunión / Propuesta / Negociación', count: negotiationLeads.length },
        { step: 10, label: 'Ventas concretadas', count: soldLeads.length },
      ],
      totalImpressions,
      totalClicks,
      totalCaptures,
      totalLeads,
      validCount: validContacts.length,
      compliantCount: compliantLeads.length,
      qualifiedCount: qualifiedLeads.length,
      premiumCount: premiumLeads.length,
      negotiationCount: negotiationLeads.length,
      closedSales: soldLeads.length,
      totalSpend,
      attributedRevenue,
      rawCpl,
      costPerQualified,
      costPerPremium,
      cac,
      roas,
      realRoiPct,
    };
  }, [captures.length, scopedCampaigns, scopedLeads]);

  const attributionRows = useMemo(() => {
    const isSold = (l: OrganizationLeadRecord) =>
      l.pipelineStage === 'vendido' || l.pipelineStage === 'venta_concretada';
    const isQual = (l: OrganizationLeadRecord) =>
      l.leadCategory === 'calificado' || l.leadCategory === 'premium' || l.score >= 55;
    const isPrem = (l: OrganizationLeadRecord) =>
      l.leadCategory === 'premium' || l.score >= 80;

    if (dimension === 'campaign') {
      return scopedCampaigns.map((cmp) => {
        const subset = scopedLeads.filter((l) => l.campaignId === cmp.id);
        const qual = subset.filter(isQual).length;
        const prem = subset.filter(isPrem).length;
        const sales = subset.filter(isSold);
        const rev = sales.reduce((a, l) => a + (l.closedRevenue || 0), 0);
        return {
          key: cmp.id,
          label: cmp.name,
          sublabel: cmp.channel,
          spend: cmp.recordedSpend,
          leads: subset.length,
          qualified: qual,
          premium: prem,
          sales: sales.length,
          revenue: rev,
          costPerQualified: cmp.recordedSpend > 0 && qual > 0 ? cmp.recordedSpend / qual : null,
        };
      });
    }

    if (dimension === 'opportunity') {
      return opportunities.map((opp) => {
        const subset = scopedLeads.filter((l) => l.linkedOpportunityId === opp.id);
        const linkedCmps = scopedCampaigns.filter((c) => c.linkedOpportunityId === opp.id);
        const spend = linkedCmps.reduce((a, c) => a + (c.recordedSpend || 0), 0);
        const qual = subset.filter(isQual).length;
        const prem = subset.filter(isPrem).length;
        const sales = subset.filter(isSold);
        const rev = sales.reduce((a, l) => a + (l.closedRevenue || 0), 0);
        return {
          key: opp.id,
          label: opp.title,
          sublabel: `${opp.opportunityType} · Cap. mín ${opp.currency} ${opp.mandatoryMinimumCapital.toLocaleString('es-AR')}`,
          spend,
          leads: subset.length,
          qualified: qual,
          premium: prem,
          sales: sales.length,
          revenue: rev,
          costPerQualified: spend > 0 && qual > 0 ? spend / qual : null,
        };
      });
    }

    if (dimension === 'channel') {
      const channels = Array.from(new Set(scopedLeads.map((l) => l.originChannel)));
      return channels.map((ch) => {
        const subset = scopedLeads.filter((l) => l.originChannel === ch);
        const qual = subset.filter(isQual).length;
        const prem = subset.filter(isPrem).length;
        const sales = subset.filter(isSold);
        const rev = sales.reduce((a, l) => a + (l.closedRevenue || 0), 0);
        return {
          key: ch,
          label: ch,
          sublabel: 'Canal de origen de lead',
          spend: 0,
          leads: subset.length,
          qualified: qual,
          premium: prem,
          sales: sales.length,
          revenue: rev,
          costPerQualified: null as number | null,
        };
      });
    }

    // dimension === 'owner'
    const owners = Array.from(
      new Set(scopedLeads.map((l) => (l.assignedToEmail || '').trim() || 'Sin asignar')),
    );
    return owners.map((owner) => {
      const subset = scopedLeads.filter(
        (l) => ((l.assignedToEmail || '').trim() || 'Sin asignar') === owner,
      );
      const qual = subset.filter(isQual).length;
      const prem = subset.filter(isPrem).length;
      const sales = subset.filter(isSold);
      const rev = sales.reduce((a, l) => a + (l.closedRevenue || 0), 0);
      return {
        key: owner,
        label: owner,
        sublabel: 'Responsable asignado',
        spend: 0,
        leads: subset.length,
        qualified: qual,
        premium: prem,
        sales: sales.length,
        revenue: rev,
        costPerQualified: null as number | null,
      };
    });
  }, [dimension, opportunities, scopedCampaigns, scopedLeads]);

  if (!authReady || !user || !activeOrg) {
    return (
      <OrgAccessGuard
        user={user}
        authReady={authReady}
        activeOrg={activeOrg}
        modulePhaseLabel="Fases 7 y 8 · Analítica, Atribución y Aprendizaje Continuo"
        moduleTitle="Inteligencia de Rentabilidad"
        moduleDescription="Medí el embudo completo de 10 niveles, costo por comprador calificado y ROI real por campaña u oportunidad, y generá optimizaciones auditables."
        onSignIn={onSignIn}
        onNavigateSection={onNavigateSection}
      />
    );
  }

  const handleAnalyzeWithAi = async () => {
    setAnalyzing(true);
    setErrorMsg(null);
    try {
      const idToken = await user.getIdToken();
      const summaryStats = [
        `Organización: ${activeOrg.name} (${activeOrg.defaultCurrency})`,
        `Campañas registradas: ${campaigns.length}`,
        `Gasto publicitario total verificado: ${activeOrg.defaultCurrency} ${funnel.totalSpend}`,
        `Embudo: ${funnel.totalImpressions} impresiones -> ${funnel.totalClicks} clics -> ${funnel.totalLeads} leads -> ${funnel.qualifiedCount} calificados -> ${funnel.premiumCount} PREMIUM -> ${funnel.closedSales} ventas`,
        `Facturación atribuida: ${activeOrg.defaultCurrency} ${funnel.attributedRevenue}`,
        `Costo por lead calificado: ${formatMoneyOrInsufficient(funnel.costPerQualified, activeOrg.defaultCurrency)}`,
        `Costo por lead PREMIUM: ${formatMoneyOrInsufficient(funnel.costPerPremium, activeOrg.defaultCurrency)}`,
        `CAC: ${formatMoneyOrInsufficient(funnel.cac, activeOrg.defaultCurrency)}`,
        `ROI real: ${funnel.realRoiPct !== null ? `${funnel.realRoiPct.toFixed(1)}%` : 'Datos insuficientes'}`,
      ].join('\n');

      const resp = await fetch('/api/analytics/insights', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ summaryStats }),
      });

      const data = (await resp.json()) as {
        insights?: {
          diagnosis: string;
          recommendations: string[];
          dataGaps: string[];
        };
        error?: string;
      };
      if (!resp.ok || !data.insights) {
        throw new Error(data.error || 'No se pudo generar el diagnóstico.');
      }
      setInsights(data.insights);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Error al analizar rentabilidad con IA.',
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleRunContinuousLearning = async () => {
    setLearningBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const idToken = await user.getIdToken();
      const noCapitalCount = leads.filter((l) => l.capitalState === 'sin_capital_suficiente').length;
      const noQualCount = leads.filter((l) => l.leadCategory === 'no_calificado').length;
      const invalidCount = leads.filter((l) => l.leadCategory === 'invalido').length;
      const lostCount = leads.filter(
        (l) => l.pipelineStage === 'descartado' || l.pipelineStage === 'sin_respuesta',
      ).length;

      const channelCounts = leads.reduce<Record<string, { total: number; qual: number; sales: number }>>(
        (acc, l) => {
          const cur = acc[l.originChannel] ?? { total: 0, qual: 0, sales: 0 };
          cur.total += 1;
          if (l.score >= 55) cur.qual += 1;
          if (l.pipelineStage === 'vendido' || l.pipelineStage === 'venta_concretada') cur.sales += 1;
          acc[l.originChannel] = cur;
          return acc;
        },
        {},
      );

      const funnelSummary = [
        `Organización: ${activeOrg.name} (${activeOrg.defaultCurrency})`,
        `Oportunidades registradas: ${opportunities.length} · Campañas: ${campaigns.length}`,
        `Inversión total verificada: ${activeOrg.defaultCurrency} ${funnel.totalSpend}`,
        `Embudo real: ${funnel.levels.map((lv) => `${lv.label}: ${lv.count}`).join(' | ')}`,
        `Costo por calificado: ${formatMoneyOrInsufficient(funnel.costPerQualified, activeOrg.defaultCurrency)} | Costo por PREMIUM: ${formatMoneyOrInsufficient(funnel.costPerPremium, activeOrg.defaultCurrency)} | CAC: ${formatMoneyOrInsufficient(funnel.cac, activeOrg.defaultCurrency)}`,
        `Motivos de descalificación / pérdida: sin_capital_suficiente=${noCapitalCount}, no_calificado=${noQualCount}, invalido=${invalidCount}, sin_respuesta_o_descartado=${lostCount}`,
        `Desempeño por canal: ${Object.entries(channelCounts).map(([ch, st]) => `${ch} (${st.total} leads, ${st.qual} calificados, ${st.sales} ventas)`).join('; ') || 'Sin leads por canal'}`,
      ].join('\n');

      const resp = await fetch('/api/analytics/learning', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          funnelSummary,
          autonomyMode: governanceSettings?.autonomyMode ?? 'supervisado',
        }),
      });
      const data = (await resp.json()) as {
        learning?: LearningResult;
        error?: string;
      };
      if (!resp.ok || !data.learning) {
        throw new Error(data.error || 'No se pudo ejecutar el aprendizaje continuo.');
      }
      setLearningResult(data.learning);
      setStatusMsg('Ciclo de aprendizaje continuo completado con propuestas auditables.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Error al ejecutar el aprendizaje continuo.',
      );
    } finally {
      setLearningBusy(false);
    }
  };

  const handleSendOptimizationsToQueue = async () => {
    if (!canEdit || !learningResult || learningResult.proposedOptimizations.length === 0) return;
    setQueueingOptimizations(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await onAddQueueItems(
        learningResult.proposedOptimizations.map((opt) => ({
          agentType: opt.agentType,
          title: opt.title,
          rationale: `${opt.rationale} · Impacto esperado: ${opt.expectedImpact}`.slice(0, 750),
          requiresSpendPermission: opt.requiresSpendPermission,
        })),
      );
      setStatusMsg(
        `${learningResult.proposedOptimizations.length} optimizaciones enviadas a Cola de Aprobación humana.`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudieron enviar las optimizaciones.',
      );
    } finally {
      setQueueingOptimizations(false);
    }
  };

  const handleExportCsv = () => {
    const header = [
      'Dimensión',
      'Nombre',
      'Detalle',
      'Inversión',
      'Leads',
      'Calificados',
      'PREMIUM',
      'Ventas',
      'Facturación',
      'Costo por calificado',
    ];
    const rows = attributionRows.map((r) => [
      dimension,
      r.label,
      r.sublabel,
      String(r.spend),
      String(r.leads),
      String(r.qualified),
      String(r.premium),
      String(r.sales),
      String(r.revenue),
      r.costPerQualified !== null ? r.costPerQualified.toFixed(2) : 'Datos insuficientes',
    ]);
    const csvLines = [header, ...rows]
      .map((cols) => cols.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([`\ufeff${csvLines}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gelob-atribucion-${dimension}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const buildExecutiveReportHtml = () => {
    const funnelRowsHtml = funnel.levels
      .map(
        (lv) =>
          `<tr><td>${lv.step}. ${escapeHtml(lv.label)}</td><td style="text-align:right;font-family:monospace">${lv.count.toLocaleString('es-AR')}</td></tr>`,
      )
      .join('');
    const attrRowsHtml = attributionRows
      .map(
        (r) =>
          `<tr><td>${escapeHtml(r.label)}</td><td>${escapeHtml(r.sublabel)}</td><td style="text-align:right">${r.leads}</td><td style="text-align:right">${r.qualified}</td><td style="text-align:right">${r.premium}</td><td style="text-align:right">${r.sales}</td><td style="text-align:right">${escapeHtml(activeOrg.defaultCurrency)} ${r.revenue.toLocaleString('es-AR')}</td></tr>`,
      )
      .join('');
    return `<!doctype html>
<html lang="es"><head><meta charset="utf-8" /><title>Reporte Ejecutivo GELOB · ${escapeHtml(activeOrg.name)}</title>
<style>body{font-family:system-ui,-apple-system,sans-serif;max-width:920px;margin:40px auto;padding:0 20px;color:#0f172a}table{width:100%;border-collapse:collapse;margin:16px 0}th,td{border-bottom:1px solid #e2e8f0;padding:8px 10px;font-size:13px;text-align:left}th{color:#475569}@media print{body{margin:16px}}</style></head>
<body>
<h1>Reporte Comercial GELOB · ${escapeHtml(activeOrg.name)}</h1>
<p>Generado: ${escapeHtml(new Date().toLocaleString('es-AR'))} · Moneda: ${escapeHtml(activeOrg.defaultCurrency)}</p>
<h2>Métricas Económicas Reales</h2>
<ul>
  <li>Inversión verificada: ${escapeHtml(activeOrg.defaultCurrency)} ${funnel.totalSpend.toLocaleString('es-AR')}</li>
  <li>Costo por lead calificado: ${escapeHtml(formatMoneyOrInsufficient(funnel.costPerQualified, activeOrg.defaultCurrency))}</li>
  <li>Costo por lead PREMIUM: ${escapeHtml(formatMoneyOrInsufficient(funnel.costPerPremium, activeOrg.defaultCurrency))}</li>
  <li>CAC (Costo por venta): ${escapeHtml(formatMoneyOrInsufficient(funnel.cac, activeOrg.defaultCurrency))}</li>
  <li>ROAS: ${funnel.roas !== null ? `${funnel.roas.toFixed(2)}x` : 'Datos insuficientes'}</li>
  <li>ROI real: ${funnel.realRoiPct !== null ? `${funnel.realRoiPct.toFixed(1)}%` : 'Datos insuficientes'}</li>
</ul>
<h2>Embudo Comercial de 10 Niveles</h2>
<table><thead><tr><th>Etapa</th><th style="text-align:right">Cantidad</th></tr></thead><tbody>${funnelRowsHtml}</tbody></table>
<h2>Atribución (${escapeHtml(dimension)})</h2>
<table><thead><tr><th>Elemento</th><th>Detalle</th><th style="text-align:right">Leads</th><th style="text-align:right">Calif.</th><th style="text-align:right">PREMIUM</th><th style="text-align:right">Ventas</th><th style="text-align:right">Facturación</th></tr></thead><tbody>${attrRowsHtml}</tbody></table>
</body></html>`;
  };

  const handleExportHtmlReport = () => {
    const html = buildExecutiveReportHtml();
    const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gelob-reporte-ejecutivo-${new Date().toISOString().slice(0, 10)}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportExcel = () => {
    const cell = (v: string | number, type: 'String' | 'Number' = 'String') =>
      `<Cell><Data ss:Type="${type}">${escapeHtml(String(v))}</Data></Cell>`;
    const attrXml = attributionRows
      .map(
        (r) =>
          `<Row>${cell(r.label)}${cell(r.sublabel)}${cell(r.spend, 'Number')}${cell(r.leads, 'Number')}${cell(r.qualified, 'Number')}${cell(r.premium, 'Number')}${cell(r.sales, 'Number')}${cell(r.revenue, 'Number')}</Row>`,
      )
      .join('');
    const funnelXml = funnel.levels
      .map(
        (lv) =>
          `<Row>${cell(`${lv.step}. ${lv.label}`)}${cell(lv.count, 'Number')}</Row>`,
      )
      .join('');
    const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Worksheet ss:Name="Atribucion">
    <Table>
      <Row>${cell('Elemento')}${cell('Detalle')}${cell('Inversion')}${cell('Leads')}${cell('Calificados')}${cell('PREMIUM')}${cell('Ventas')}${cell('Facturacion')}</Row>
      ${attrXml}
    </Table>
  </Worksheet>
  <Worksheet ss:Name="Embudo">
    <Table>
      <Row>${cell('Etapa')}${cell('Cantidad')}</Row>
      ${funnelXml}
    </Table>
  </Worksheet>
</Workbook>`;
    const blob = new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gelob-rentabilidad-${new Date().toISOString().slice(0, 10)}.xls`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setStatusMsg('Planilla Excel (.xls) descargada con Atribución y Embudo.');
  };

  const handlePrintPdfReport = () => {
    const html = buildExecutiveReportHtml();
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.srcdoc = html;
    document.body.appendChild(iframe);
    const cleanup = () => {
      if (iframe.parentNode) iframe.remove();
    };
    const fallbackTimer = window.setTimeout(cleanup, 60000);
    iframe.onload = () => {
      try {
        if (iframe.contentWindow) {
          iframe.contentWindow.onafterprint = () => {
            window.clearTimeout(fallbackTimer);
            cleanup();
          };
          iframe.contentWindow.focus();
          iframe.contentWindow.print();
        }
      } catch {
        window.clearTimeout(fallbackTimer);
        cleanup();
      }
    };
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5 max-w-3xl">
          <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
            Fases 7 y 8 · Embudo, Atribución y Aprendizaje Continuo
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            {profileMode === 'emprendedor'
              ? 'Resultados, Ventas y Mejora Continua'
              : 'Inteligencia de Rentabilidad y Atribución'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Priorizamos el costo por comprador económicamente calificado sobre formularios vacíos. Basado únicamente en registros reales de {activeOrg.name}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36]"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36]"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Excel (.xls)</span>
          </button>
          <button
            type="button"
            onClick={handlePrintPdfReport}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36]"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Imprimir / PDF</span>
          </button>
          <button
            type="button"
            onClick={handleExportHtmlReport}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-[#273859] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#131e36]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>HTML</span>
          </button>
          <button
            type="button"
            disabled={analyzing}
            onClick={handleAnalyzeWithAi}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{analyzing ? 'Analizando...' : 'Diagnóstico IA'}</span>
          </button>
        </div>
      </section>

      <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-4 flex flex-wrap items-center gap-2.5 text-xs">
        <span className="font-medium text-slate-500 dark:text-slate-400 mr-1">Filtros:</span>
        <select
          aria-label="Período"
          value={filterDays}
          onChange={(e) => setFilterDays(e.target.value as 'all' | '7' | '30' | '90')}
          className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs"
        >
          <option value="all">Todo el período</option>
          <option value="7">Últimos 7 días</option>
          <option value="30">Últimos 30 días</option>
          <option value="90">Últimos 90 días</option>
        </select>
        <select
          aria-label="Oportunidad"
          value={filterOppId}
          onChange={(e) => setFilterOppId(e.target.value)}
          className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs max-w-[200px]"
        >
          <option value="todas">Todas las oportunidades</option>
          {opportunities.map((o) => (
            <option key={o.id} value={o.id}>
              {o.title}
            </option>
          ))}
        </select>
        <select
          aria-label="Canal"
          value={filterChannel}
          onChange={(e) => setFilterChannel(e.target.value)}
          className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs"
        >
          <option value="todos">Todos los canales</option>
          <option value="whatsapp">WhatsApp</option>
          <option value="instagram">Instagram</option>
          <option value="facebook">Facebook</option>
          <option value="google">Google Ads (Search/PMax/YouTube/Display)</option>
          <option value="tiktok_ads">TikTok Ads</option>
          <option value="linkedin_ads">LinkedIn Ads</option>
          <option value="email_marketing">Email Marketing</option>
          <option value="formulario">Formulario</option>
          <option value="manual">Manual</option>
        </select>
        <select
          aria-label="Responsable"
          value={filterOwner}
          onChange={(e) => setFilterOwner(e.target.value)}
          className="rounded-lg border border-slate-300 dark:border-[#273859] bg-white dark:bg-[#070d1b] px-2.5 py-1.5 text-xs max-w-[180px]"
        >
          <option value="todos">Todos los responsables</option>
          <option value="sin_asignar">Sin asignar</option>
          {ownerOptions.map((owner) => (
            <option key={owner} value={owner}>
              {owner}
            </option>
          ))}
        </select>
      </section>

      {(errorMsg || statusMsg) && (
        <div
          role={errorMsg ? 'alert' : 'status'}
          className={`rounded-xl border px-4 py-3 text-sm ${
            errorMsg
              ? 'border-red-300 bg-red-50 text-red-800 dark:border-red-800/60 dark:bg-red-950/40 dark:text-red-300'
              : 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300'
          }`}
        >
          {errorMsg ?? statusMsg}
        </div>
      )}

      {/* Primary KPI Grid (7 Core Metrics) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-[#1e2d4a]">
        <div className="p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Inversión verificada</div>
          <div className="mt-2 font-mono-tabular text-xl font-semibold text-slate-900 dark:text-slate-50">
            {activeOrg.defaultCurrency} {funnel.totalSpend.toLocaleString('es-AR')}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            En {scopedCampaigns.length} campañas · CPL crudo: {formatMoneyOrInsufficient(funnel.rawCpl, activeOrg.defaultCurrency)}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Costo por lead calificado
          </div>
          <div className="mt-2 font-mono-tabular text-xl font-semibold text-slate-900 dark:text-slate-50">
            {formatMoneyOrInsufficient(funnel.costPerQualified, activeOrg.defaultCurrency)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {funnel.qualifiedCount} calificados / {funnel.totalLeads} totales
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Costo por lead PREMIUM
          </div>
          <div className="mt-2 font-mono-tabular text-xl font-semibold text-emerald-700 dark:text-emerald-400">
            {formatMoneyOrInsufficient(funnel.costPerPremium, activeOrg.defaultCurrency)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {funnel.premiumCount} leads PREMIUM · CAC: {formatMoneyOrInsufficient(funnel.cac, activeOrg.defaultCurrency)}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">ROAS y ROI real atribuido</div>
          <div className="mt-2 font-mono-tabular text-xl font-semibold text-blue-600 dark:text-blue-400">
            {funnel.realRoiPct !== null ? `${funnel.realRoiPct.toFixed(1)}%` : 'Datos insuficientes'}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono-tabular">
            ROAS: {funnel.roas !== null ? `${funnel.roas.toFixed(2)}x` : 'Datos insuficientes'} · Ingresos: {activeOrg.defaultCurrency} {funnel.attributedRevenue.toLocaleString('es-AR')}
          </div>
        </div>
      </section>

      {/* 10-Level Commercial Funnel */}
      <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
              Embudo Comercial de 10 Niveles
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Medición continua desde impresiones hasta ventas concretadas, filtrando contactos inválidos y perfiles sin capital.
            </p>
          </div>
          <span className="text-xs font-mono-tabular text-slate-500">
            Conversión lead → venta:{' '}
            {funnel.totalLeads > 0
              ? `${((funnel.closedSales / funnel.totalLeads) * 100).toFixed(1)}%`
              : 'Datos insuficientes'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3">
          {funnel.levels.map((lv, idx) => {
            const maxBase = Math.max(
              1,
              funnel.totalImpressions || funnel.totalClicks || funnel.totalLeads || 1,
            );
            const barWidth = Math.min(100, Math.round((lv.count / maxBase) * 100));
            const prevCount = idx > 0 ? funnel.levels[idx - 1].count : null;
            const stepRate =
              prevCount !== null && prevCount > 0
                ? `${Math.min(100, Math.round((lv.count / prevCount) * 100))}% paso`
                : null;
            return (
              <div key={lv.step} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {lv.step}. {lv.label}
                  </span>
                  <span className="font-mono-tabular text-slate-900 dark:text-slate-100 font-semibold">
                    {lv.count.toLocaleString('es-AR')}
                    {stepRate && (
                      <span className="text-slate-400 font-normal ml-1.5">({stepRate})</span>
                    )}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 dark:bg-[#131e36] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      lv.step >= 8
                        ? 'bg-emerald-600'
                        : lv.step >= 5
                          ? 'bg-blue-600'
                          : 'bg-slate-400 dark:bg-slate-600'
                    }`}
                    style={{ width: `${lv.count > 0 ? Math.max(3, barWidth) : 0}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {insights && (
        <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-blue-600 dark:text-blue-400">
            <TrendingUp className="h-4 w-4" />
            <span>Diagnóstico comercial basado en datos reales</span>
          </div>
          <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
            {insights.diagnosis}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-3 border-t border-slate-200 dark:border-[#1e2d4a] text-xs">
            <div className="space-y-1.5">
              <div className="font-semibold text-slate-700 dark:text-slate-300">
                Recomendaciones concretas
              </div>
              <ul className="space-y-1.5 text-slate-600 dark:text-slate-400">
                {insights.recommendations.map((rec, i) => (
                  <li key={i}>• {rec}</li>
                ))}
              </ul>
            </div>
            <div className="space-y-1.5">
              <div className="font-semibold text-amber-700 dark:text-amber-400">
                Datos faltantes para mayor precisión
              </div>
              <ul className="space-y-1.5 text-slate-600 dark:text-slate-400">
                {insights.dataGaps.map((gap, i) => (
                  <li key={i}>• {gap}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {/* Segmented Attribution Table */}
      <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-[#1e2d4a] flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
            Atribución y Rentabilidad Segmentada
          </h2>

          <div
            role="tablist"
            aria-label="Dimensión de atribución"
            className="inline-flex flex-wrap p-1 rounded-lg bg-slate-100 dark:bg-[#131e36] border border-slate-200 dark:border-[#273859]"
          >
            {(
              [
                ['campaign', 'Por Campaña'],
                ['opportunity', 'Por Oportunidad'],
                ['channel', 'Por Canal'],
                ['owner', 'Por Responsable'],
              ] as Array<[AttributionDimension, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={dimension === id}
                onClick={() => setDimension(id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  dimension === id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-[#0e1629] dark:text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {attributionRows.length === 0 ? (
          <div className="p-8 text-sm text-slate-500 dark:text-slate-400">
            No hay registros suficientes para segmentar por esta dimensión todavía.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#1e2d4a] text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-6">Elemento</th>
                  <th className="py-2.5 px-4">Gasto</th>
                  <th className="py-2.5 px-4">Leads</th>
                  <th className="py-2.5 px-4">Calificados</th>
                  <th className="py-2.5 px-4">PREMIUM</th>
                  <th className="py-2.5 px-4">Costo / Calif.</th>
                  <th className="py-2.5 px-4">Ventas</th>
                  <th className="py-2.5 px-6 text-right">Facturación</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-[#1e2d4a] text-sm">
                {attributionRows.map((row) => (
                  <tr key={row.key}>
                    <td className="py-3 px-6">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {row.label}
                      </div>
                      <div className="text-xs text-slate-500">{row.sublabel}</div>
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-slate-700 dark:text-slate-300">
                      {row.spend > 0
                        ? `${activeOrg.defaultCurrency} ${row.spend.toLocaleString('es-AR')}`
                        : '—'}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-slate-700 dark:text-slate-300">
                      {row.leads}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-slate-700 dark:text-slate-300">
                      {row.qualified}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
                      {row.premium}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-slate-600 dark:text-slate-400">
                      {formatMoneyOrInsufficient(row.costPerQualified, activeOrg.defaultCurrency)}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-slate-700 dark:text-slate-300">
                      {row.sales}
                    </td>
                    <td className="py-3 px-6 text-right font-mono-tabular text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {activeOrg.defaultCurrency} {row.revenue.toLocaleString('es-AR')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Semáforo Inteligente de Campañas & Detector de Ventas Perdidas */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50">
                Semáforo Inteligente de Campañas
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Evaluación real por calidad económica de leads, gobernanza y etapa de aprendizaje.
              </p>
            </div>
            <span className="text-xs font-mono-tabular text-slate-500">
              {trafficLights.length} campaña(s)
            </span>
          </div>

          {trafficLights.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No hay campañas en el filtro actual para evaluar semáforo.
            </p>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-[#1e2d4a]">
              {trafficLights.map((tl) => {
                const dotColor =
                  tl.color === 'verde'
                    ? 'bg-emerald-500'
                    : tl.color === 'rojo'
                      ? 'bg-red-500'
                      : 'bg-amber-500';
                const textColor =
                  tl.color === 'verde'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : tl.color === 'rojo'
                      ? 'text-red-700 dark:text-red-400'
                      : 'text-amber-700 dark:text-amber-400';
                return (
                  <li key={tl.campaignId} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {tl.campaignName}
                      </span>
                      <span className={`inline-flex items-center gap-1.5 font-mono-tabular font-semibold shrink-0 ${textColor}`}>
                        <span className={`h-2 w-2 rounded-full ${dotColor}`} aria-hidden="true" />
                        <span className="uppercase">{tl.color}</span>
                      </span>
                    </div>
                    <div className={`font-medium ${textColor}`}>{tl.statusLabel}</div>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{tl.reason}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {tl.learningNote} · Acción: {tl.recommendedAction}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="lg:col-span-6 bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                <span>Detector de Ventas Perdidas y Objeciones</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Detecta consultas sin responder, seguimientos vencidos, estancamientos y oportunidades de remarketing.
              </p>
            </div>
            <span className="text-xs font-mono-tabular text-slate-500">
              {lostSalesAlerts.length} hallazgo(s)
            </span>
          </div>

          {lostSalesAlerts.length === 0 ? (
            <p className="text-xs text-emerald-700 dark:text-emerald-400">
              Sin fugas comerciales detectadas: consultas atendidas, CRM al día y sin objeciones repetidas.
            </p>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-[#1e2d4a]">
              {lostSalesAlerts.map((al) => (
                <li key={al.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {al.title}
                    </span>
                    <span
                      className={`font-mono-tabular text-[11px] font-semibold uppercase ${
                        al.severity === 'alta'
                          ? 'text-red-700 dark:text-red-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      Prioridad {al.severity}
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{al.detail}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <span className="text-[11px] text-slate-500">{al.recommendedAction}</span>
                    <button
                      type="button"
                      onClick={() => onNavigateSection(al.targetSection)}
                      className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                    >
                      Atender ahora →
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Etapa 8: Continuous Learning & Auditable Optimization */}
      <section className="bg-white dark:bg-[#0e1629] border border-slate-200 dark:border-[#1e2d4a] rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-semibold text-blue-600 dark:text-blue-400">
              <BrainCircuit className="h-4 w-4" />
              <span>Etapa 8 · Aprendizaje Continuo y Optimización Auditable</span>
            </div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
              Detección de patrones reales y propuestas explicables
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Analiza qué canales generan leads PREMIUM y qué motivos producen descalificaciones. Nunca baja automáticamente el capital mínimo obligatorio de ninguna oportunidad.
            </p>
          </div>

          <button
            type="button"
            disabled={learningBusy}
            onClick={handleRunContinuousLearning}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 hover:bg-slate-800 text-white dark:bg-blue-600 dark:hover:bg-blue-700 shrink-0 disabled:opacity-50"
          >
            <BrainCircuit className="h-4 w-4" />
            <span>
              {learningBusy ? 'Evaluando patrones...' : 'Ejecutar aprendizaje continuo'}
            </span>
          </button>
        </div>

        {learningResult && (
          <div className="space-y-5 pt-4 border-t border-slate-200 dark:border-[#1e2d4a]">
            <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
              {learningResult.executiveDiagnosis}
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
              <div className="space-y-1.5">
                <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                  Patrones ganadores detectados
                </div>
                <ul className="space-y-1.5 text-slate-600 dark:text-slate-400">
                  {learningResult.winningPatterns.map((p, i) => (
                    <li key={i}>• {p}</li>
                  ))}
                </ul>
              </div>
              <div className="space-y-1.5">
                <div className="font-semibold text-amber-700 dark:text-amber-400">
                  Causas de descalificación o pérdida
                </div>
                <ul className="space-y-1.5 text-slate-600 dark:text-slate-400">
                  {learningResult.disqualificationPatterns.map((p, i) => (
                    <li key={i}>• {p}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Propuestas auditables para mejorar ROI ({learningResult.proposedOptimizations.length})
                </h3>
                <button
                  type="button"
                  disabled={!canEdit || queueingOptimizations}
                  onClick={handleSendOptimizationsToQueue}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>
                    {queueingOptimizations
                      ? 'Enviando...'
                      : 'Enviar optimizaciones a Cola de Aprobación'}
                  </span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {learningResult.proposedOptimizations.map((opt, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-lg border border-slate-200 dark:border-[#1e2d4a] bg-slate-50 dark:bg-[#070d1b]/60 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular text-blue-600 dark:text-blue-400">
                      <span>{opt.agentType}</span>
                      <span>{opt.requiresSpendPermission ? 'Requiere permiso gasto' : 'Sin gasto'}</span>
                    </div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {opt.title}
                    </div>
                    <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                      {opt.rationale}
                    </p>
                    <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                      Impacto: {opt.expectedImpact}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="text-xs text-slate-500 dark:text-slate-400">
              Nota de auditoría: {learningResult.auditNote}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
