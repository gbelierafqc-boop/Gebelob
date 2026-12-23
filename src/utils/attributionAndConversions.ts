import {
  CaptureEntryRecord,
  LeadOriginChannel,
  OrganizationLeadRecord,
} from '../types/gelob';
import { sanitizeCsvCell } from './leadScoring';

export interface AttributionTrackingData {
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  utmContent: string;
  utmTerm: string;
  fbclid: string;
  gclid: string;
  abVariant: 'A' | 'B';
}

function cleanParam(value: string | null, maxLen = 120): string {
  return (value || '')
    .replace(/[\r\n<>"]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function extractAttributionFromSearch(search: string): AttributionTrackingData {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const rawVariant = cleanParam(params.get('v') || params.get('variant'), 8).toUpperCase();
  return {
    utmSource: cleanParam(params.get('utm_source'), 80),
    utmMedium: cleanParam(params.get('utm_medium'), 80),
    utmCampaign: cleanParam(params.get('utm_campaign'), 120),
    utmContent: cleanParam(params.get('utm_content'), 120),
    utmTerm: cleanParam(params.get('utm_term'), 120),
    fbclid: cleanParam(params.get('fbclid'), 160),
    gclid: cleanParam(params.get('gclid'), 160),
    abVariant: rawVariant === 'B' ? 'B' : 'A',
  };
}

export function detectOriginChannelFromUtm(
  attr: AttributionTrackingData,
  fallback: LeadOriginChannel = 'formulario',
): LeadOriginChannel {
  const src = attr.utmSource.toLowerCase();
  if (src.includes('instagram') || src === 'ig') return 'instagram';
  if (src.includes('facebook') || src === 'fb' || attr.fbclid) return 'facebook';
  if (src.includes('whatsapp') || src === 'wa') return 'whatsapp';
  if (src.includes('google') || attr.gclid) return 'formulario';
  return fallback;
}

export function buildTrackedDestinationUrl(params: {
  baseOrigin: string;
  funnelId: string;
  channel?: string;
  campaignName?: string;
  contentLabel?: string;
  abVariant?: 'A' | 'B';
}): string {
  const cleanOrigin = params.baseOrigin.replace(/\/+$/, '');
  const searchParams = new URLSearchParams();
  searchParams.set('funnel', params.funnelId.trim());

  if (params.abVariant === 'B') {
    searchParams.set('v', 'B');
  }

  const normalizedChannel = (params.channel || '').trim().toLowerCase();
  if (normalizedChannel) {
    if (normalizedChannel.includes('instagram')) {
      searchParams.set('utm_source', 'instagram');
      searchParams.set('utm_medium', 'paid_social');
    } else if (normalizedChannel.includes('facebook')) {
      searchParams.set('utm_source', 'facebook');
      searchParams.set('utm_medium', 'paid_social');
    } else if (normalizedChannel.includes('whatsapp')) {
      searchParams.set('utm_source', 'whatsapp');
      searchParams.set('utm_medium', 'click_to_wa');
    } else if (normalizedChannel.includes('google_search')) {
      searchParams.set('utm_source', 'google');
      searchParams.set('utm_medium', 'cpc');
    } else if (normalizedChannel.includes('google')) {
      searchParams.set('utm_source', 'google');
      searchParams.set('utm_medium', 'paid_media');
    } else if (normalizedChannel.includes('tiktok')) {
      searchParams.set('utm_source', 'tiktok');
      searchParams.set('utm_medium', 'paid_social');
    } else if (normalizedChannel.includes('linkedin')) {
      searchParams.set('utm_source', 'linkedin');
      searchParams.set('utm_medium', 'paid_social');
    } else {
      searchParams.set('utm_source', normalizedChannel.slice(0, 60));
      searchParams.set('utm_medium', 'campaign');
    }
  }

  if (params.campaignName && params.campaignName.trim()) {
    const slug = params.campaignName
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 64);
    if (slug) {
      searchParams.set('utm_campaign', slug);
    }
  }

  if (params.contentLabel && params.contentLabel.trim()) {
    const slug = params.contentLabel
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 64);
    if (slug) {
      searchParams.set('utm_content', slug);
    }
  }

  return `${cleanOrigin}/?${searchParams.toString()}`;
}

function formatGoogleAdsConversionTime(isoString?: string): string {
  const dt = isoString ? new Date(isoString) : new Date();
  const safe = Number.isNaN(dt.getTime()) ? new Date() : dt;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${safe.getUTCFullYear()}-${pad(safe.getUTCMonth() + 1)}-${pad(safe.getUTCDate())} ${pad(safe.getUTCHours())}:${pad(safe.getUTCMinutes())}:${pad(safe.getUTCSeconds())}+0000`;
}

export function generateGoogleOfflineConversionsCsv(
  leads: OrganizationLeadRecord[],
  conversionName = 'Lead_Calificado_GELOB',
): string {
  const header = [
    'Google Click ID',
    'Conversion Name',
    'Conversion Time',
    'Conversion Value',
    'Conversion Currency',
  ].join(',');

  const eligible = leads.filter(
    (lead) =>
      Boolean(lead.gclid && lead.gclid.trim()) &&
      (lead.leadCategory === 'premium' ||
        lead.leadCategory === 'calificado' ||
        lead.pipelineStage === 'calificado' ||
        lead.pipelineStage === 'premium' ||
        lead.pipelineStage === 'venta_concretada' ||
        lead.pipelineStage === 'vendido'),
  );

  const rows = eligible.map((lead) => {
    const value =
      lead.closedRevenue > 0
        ? lead.closedRevenue
        : lead.leadCategory === 'premium'
        ? Math.max(100, Math.round(lead.declaredBudget * 0.02))
        : 50;
    const convName =
      lead.pipelineStage === 'venta_concretada' || lead.pipelineStage === 'vendido'
        ? 'Venta_Cerrada_GELOB'
        : conversionName;

    return [
      sanitizeCsvCell(lead.gclid || ''),
      sanitizeCsvCell(convName),
      sanitizeCsvCell(formatGoogleAdsConversionTime(lead.updatedAt || lead.evaluatedAt)),
      sanitizeCsvCell(value),
      sanitizeCsvCell(lead.currency || 'USD'),
    ].join(',');
  });

  return [header, ...rows].join('\n');
}

export function isHighPrioritySpeedToLead(
  lead: OrganizationLeadRecord,
  captures: CaptureEntryRecord[] = [],
): boolean {
  const isAlreadyClosedOrDead =
    lead.pipelineStage === 'venta_concretada' ||
    lead.pipelineStage === 'vendido' ||
    lead.pipelineStage === 'descartado' ||
    lead.pipelineStage === 'no_calificado' ||
    lead.pipelineStage === 'reunion_coordinada' ||
    lead.pipelineStage === 'propuesta_enviada' ||
    lead.pipelineStage === 'negociacion';

  if (isAlreadyClosedOrDead) return false;

  const isTopScore = lead.score >= 80 || lead.leadCategory === 'premium';
  if (!isTopScore) return false;

  const hasResolvedCapture = captures.some(
    (c) => c.linkedLeadId === lead.id && c.status === 'resuelto',
  );
  if (hasResolvedCapture && lead.pipelineStage !== 'nuevo' && lead.pipelineStage !== 'premium') {
    return false;
  }

  return (
    lead.pipelineStage === 'nuevo' ||
    lead.pipelineStage === 'premium' ||
    lead.pipelineStage === 'calificado' ||
    lead.pipelineStage === 'en_evaluacion'
  );
}
