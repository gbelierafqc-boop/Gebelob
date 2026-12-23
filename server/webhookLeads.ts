import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { parseMoneyInput } from '../src/utils/moneyParsing';

export interface QueuedLead {
  id: string;
  orgId: string;
  sourcePlatform: 'meta_lead_ads' | 'whatsapp_cloud' | 'zapier_make' | 'simulacion';
  channel: 'whatsapp' | 'instagram' | 'facebook' | 'formulario' | 'manual';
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
  /** ID del lead en Meta cuyos datos todavía no se pudieron descargar. */
  pendingMetaLeadId: string;
}

type Dict = Record<string, unknown>;

const asDict = (v: unknown): Dict => (v && typeof v === 'object' ? (v as Dict) : {});
const asList = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const text = (v: unknown, max: number): string =>
  typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, max) : '';

export function timingSafeEqualStr(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

/** ID estable: si la plataforma reintenta el mismo aviso, no se duplica el lead. */
function stableId(kind: string, externalId: string, fallback: unknown): string {
  const seed = externalId || JSON.stringify(fallback ?? null);
  return `whk_${crypto.createHash('sha256').update(`${kind}:${seed}`).digest('hex').slice(0, 24)}`;
}

function emptyLead(orgId: string): QueuedLead {
  return {
    id: '',
    orgId,
    sourcePlatform: 'zapier_make',
    channel: 'formulario',
    fullName: '',
    email: '',
    phone: '',
    location: '',
    declaredBudget: 0,
    messageSummary: '',
    campaignId: '',
    utmSource: '',
    utmMedium: '',
    utmCampaign: '',
    utmContent: '',
    fbclid: '',
    gclid: '',
    receivedAt: new Date().toISOString(),
    pendingMetaLeadId: '',
  };
}

function pick(map: Record<string, string>, exact: string[], contains: string[] = []): string {
  for (const key of exact) if (map[key]) return map[key];
  for (const part of contains) {
    const key = Object.keys(map).find((k) => k.includes(part));
    if (key && map[key]) return map[key];
  }
  return '';
}

/** Completa un lead con las respuestas del formulario instantáneo de Meta. */
export function applyMetaFieldData(lead: QueuedLead, fieldData: unknown): QueuedLead {
  const map: Record<string, string> = {};
  for (const raw of asList(fieldData)) {
    const field = asDict(raw);
    const key = text(field.name, 160)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    const value = text(asList(field.values)[0], 240);
    if (key && value) map[key] = value;
  }
  if (Object.keys(map).length === 0) return lead;

  const composedName = `${map.first_name || ''} ${map.last_name || ''}`.trim();
  const known = /^(full_name|nombre_completo|first_name|last_name|email|correo|phone_number|telefono|platform)$/;
  const answers = Object.entries(map)
    .filter(([k]) => !known.test(k))
    .map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v.replace(/_/g, ' ')}`)
    .join(' | ');

  return {
    ...lead,
    channel: map.platform === 'ig' ? 'instagram' : lead.channel,
    utmSource: map.platform === 'ig' ? 'instagram' : lead.utmSource,
    fullName: (pick(map, ['full_name', 'nombre_completo']) || composedName || lead.fullName).slice(0, 120),
    email: pick(map, ['email', 'correo'], ['correo', 'email']).toLowerCase().slice(0, 180),
    phone: pick(map, ['phone_number', 'telefono', 'whatsapp'], ['telefono', 'phone', 'whatsapp']).slice(0, 50),
    location: pick(map, ['city', 'ciudad', 'location'], ['ciudad', 'localidad', 'provincia', 'zona']).slice(0, 120),
    declaredBudget: parseMoneyInput(
      pick(map, ['budget', 'capital', 'presupuesto'], ['capital', 'presupuesto', 'inversion', 'invertir', 'budget']),
    ),
    messageSummary: (answers || lead.messageSummary).slice(0, 900),
    pendingMetaLeadId: '',
  };
}

export function normalizeWebhookPayload(
  orgId: string,
  payload: unknown,
  forcedPlatform?: QueuedLead['sourcePlatform'],
): QueuedLead[] {
  const body = asDict(payload);
  const results: QueuedLead[] = [];

  if (body.object === 'whatsapp_business_account') {
    // Los avisos de entregado/leído llegan sin "messages" y no son consultas.
    for (const entry of asList(body.entry)) {
      for (const change of asList(asDict(entry).changes)) {
        const value = asDict(asDict(change).value);
        const contacts = asList(value.contacts).map(asDict);
        for (const raw of asList(value.messages)) {
          const msg = asDict(raw);
          const phone = text(msg.from, 50);
          const contact = contacts.find((c) => text(c.wa_id, 50) === phone) ?? contacts[0];
          const referral = asDict(msg.referral);
          results.push({
            ...emptyLead(orgId),
            id: stableId('wa', text(msg.id, 200), msg),
            sourcePlatform: forcedPlatform || 'whatsapp_cloud',
            channel: 'whatsapp',
            fullName:
              text(asDict(contact?.profile).name, 120) || `Contacto WhatsApp ${phone.slice(-4)}`.trim(),
            phone,
            messageSummary:
              text(asDict(msg.text).body, 800) ||
              text(asDict(msg.button).text, 800) ||
              `Mensaje de WhatsApp (${text(msg.type, 40) || 'sin texto'}).`,
            campaignId: text(referral.source_id, 128),
            utmSource: 'whatsapp',
            utmMedium: referral.source_id ? 'click_to_wa' : 'organico',
            utmContent: text(referral.source_id, 120),
          });
        }
      }
    }
    return results;
  }

  if (body.object === 'page') {
    for (const entry of asList(body.entry)) {
      for (const change of asList(asDict(entry).changes)) {
        const ch = asDict(change);
        const value = asDict(ch.value);
        const leadgenId = text(value.leadgen_id, 64);
        if ((ch.field && ch.field !== 'leadgen') || (!leadgenId && !value.field_data)) continue;
        const base: QueuedLead = {
          ...emptyLead(orgId),
          id: stableId('meta', leadgenId, value),
          sourcePlatform: forcedPlatform || 'meta_lead_ads',
          channel: 'facebook',
          fullName: 'Prospecto Meta Lead Ads',
          messageSummary: `Lead instantáneo Meta ID ${leadgenId}`,
          campaignId: text(value.ad_id || value.form_id, 128),
          utmSource: 'facebook',
          utmMedium: 'lead_ads',
          utmCampaign: text(value.form_id, 120),
          utmContent: text(value.ad_id, 120),
          pendingMetaLeadId: leadgenId,
        };
        results.push(applyMetaFieldData(base, value.field_data));
      }
    }
    return results;
  }

  // Zapier, Make o JSON propio. Exige algún dato útil para no crear leads vacíos.
  const fullName = text(body.fullName || body.name || body.senderName, 120);
  const email = text(body.email, 180).toLowerCase();
  const phone = text(body.phone || body.whatsapp, 50);
  if (!fullName && !email && !phone) return results;

  const hint = text(body.channel || body.utm_source || body.utmSource, 40).toLowerCase();
  const channel =
    (['whatsapp', 'instagram', 'facebook', 'manual'] as const).find((c) => hint.includes(c)) ?? 'formulario';
  results.push({
    ...emptyLead(orgId),
    id: stableId('json', text(body.id || body.leadId, 200), body),
    sourcePlatform: forcedPlatform || 'zapier_make',
    channel,
    fullName: fullName.length >= 2 ? fullName : 'Contacto Webhook',
    email,
    phone,
    location: text(body.location || body.city, 120),
    declaredBudget: parseMoneyInput(body.declaredBudget ?? body.budget),
    messageSummary: text(body.messageSummary || body.message, 900) || 'Consulta recibida vía webhook externo.',
    campaignId: text(body.campaignId, 128),
    utmSource: text(body.utmSource || body.utm_source, 80) || channel,
    utmMedium: text(body.utmMedium || body.utm_medium, 80) || 'webhook',
    utmCampaign: text(body.utmCampaign || body.utm_campaign, 120),
    utmContent: text(body.utmContent || body.utm_content, 120),
    fbclid: text(body.fbclid, 160),
    gclid: text(body.gclid, 160),
  });
  return results;
}

/**
 * Meta avisa solo con un ID: los datos se piden aparte a la Graph API.
 * Si falla, el lead vuelve igual con pendingMetaLeadId para reintentar luego.
 */
export async function enrichMetaLead(
  lead: QueuedLead,
  options: { accessToken: string; graphVersion: string; fetchImpl?: typeof fetch },
): Promise<QueuedLead> {
  if (!lead.pendingMetaLeadId || !options.accessToken) return lead;
  if (!/^\d+$/.test(lead.pendingMetaLeadId)) return lead;
  try {
    const url = new URL(`https://graph.facebook.com/${options.graphVersion}/${lead.pendingMetaLeadId}`);
    url.searchParams.set('fields', 'field_data,ad_id,form_id,campaign_name,platform');
    const resp = await (options.fetchImpl ?? fetch)(url, {
      headers: { Authorization: `Bearer ${options.accessToken}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) {
      console.error(`Meta devolvió HTTP ${resp.status} al pedir un lead.`);
      return lead;
    }
    const data = asDict(await resp.json());
    const instagram = text(data.platform, 20) === 'ig';
    return applyMetaFieldData(
      {
        ...lead,
        channel: instagram ? 'instagram' : lead.channel,
        utmSource: instagram ? 'instagram' : lead.utmSource,
        utmCampaign: text(data.campaign_name, 120) || lead.utmCampaign,
      },
      data.field_data,
    );
  } catch (error) {
    console.error('No se pudo descargar el lead de Meta:', error instanceof Error ? error.message : error);
    return lead;
  }
}

export interface LeadQueue {
  add(leads: QueuedLead[]): Promise<void>;
  list(orgId: string): Promise<QueuedLead[]>;
  update(lead: QueuedLead): Promise<void>;
  acknowledge(orgId: string, ids: string[]): Promise<void>;
}

const HANDLED_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

/** Cola en disco para desarrollo o un servidor propio con disco persistente. */
export class FileLeadQueue implements LeadQueue {
  private chain: Promise<unknown> = Promise.resolve();
  constructor(private readonly filePath: string) {}

  private async read(): Promise<{ leads: QueuedLead[]; handled: Record<string, number> }> {
    try {
      return JSON.parse(await fs.readFile(this.filePath, 'utf8'));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { leads: [], handled: {} };
      throw error;
    }
  }

  private mutate(change: (state: { leads: QueuedLead[]; handled: Record<string, number> }) => void): Promise<void> {
    const run = this.chain.then(async () => {
      const state = await this.read();
      change(state);
      const limit = Date.now() - HANDLED_RETENTION_MS;
      for (const key of Object.keys(state.handled)) if (state.handled[key] < limit) delete state.handled[key];
      await fs.mkdir(path.dirname(this.filePath), { recursive: true });
      const temp = `${this.filePath}.tmp`;
      await fs.writeFile(temp, JSON.stringify(state), { mode: 0o600 });
      await fs.rename(temp, this.filePath);
    });
    this.chain = run.catch(() => undefined);
    return run;
  }

  add(leads: QueuedLead[]): Promise<void> {
    return this.mutate((state) => {
      for (const lead of leads) {
        const key = `${lead.orgId}/${lead.id}`;
        const exists = state.leads.some((l) => l.orgId === lead.orgId && l.id === lead.id);
        if (!exists && !state.handled[key]) state.leads.push(lead);
      }
    });
  }

  async list(orgId: string): Promise<QueuedLead[]> {
    await this.chain;
    const { leads } = await this.read();
    return leads.filter((l) => l.orgId === orgId).slice(0, 100);
  }

  update(lead: QueuedLead): Promise<void> {
    return this.mutate((state) => {
      state.leads = state.leads.map((l) => (l.orgId === lead.orgId && l.id === lead.id ? lead : l));
    });
  }

  acknowledge(orgId: string, ids: string[]): Promise<void> {
    const wanted = new Set(ids);
    return this.mutate((state) => {
      state.leads = state.leads.filter((l) => {
        if (l.orgId !== orgId || !wanted.has(l.id)) return true;
        state.handled[`${orgId}/${l.id}`] = Date.now();
        return false;
      });
    });
  }
}

/** Cola en Firestore, para producción. Las reglas bloquean esta colección al navegador. */
export class FirestoreLeadQueue implements LeadQueue {
  constructor(private readonly db: import('firebase-admin/firestore').Firestore) {}

  private collection(orgId: string) {
    return this.db.collection('organizations').doc(orgId).collection('webhookLeads');
  }

  async add(leads: QueuedLead[]): Promise<void> {
    await Promise.all(
      leads.map(async (lead) => {
        try {
          await this.collection(lead.orgId).doc(lead.id).create({ ...lead, handled: false });
        } catch (error) {
          // 6 = ALREADY_EXISTS: es un reintento del mismo aviso.
          if ((error as { code?: number }).code !== 6) throw error;
        }
      }),
    );
  }

  async list(orgId: string): Promise<QueuedLead[]> {
    const snap = await this.collection(orgId).where('handled', '==', false).limit(100).get();
    return snap.docs
      .map((d) => {
        const { handled: _handled, ...lead } = d.data();
        return lead as QueuedLead;
      })
      .sort((a, b) => a.receivedAt.localeCompare(b.receivedAt));
  }

  async update(lead: QueuedLead): Promise<void> {
    await this.collection(lead.orgId).doc(lead.id).update({ ...lead });
  }

  async acknowledge(orgId: string, ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const batch = this.db.batch();
    for (const id of ids.slice(0, 200)) {
      // Se conserva solo el ID, sin datos personales, para reconocer reintentos.
      batch.set(this.collection(orgId).doc(id), { handled: true, handledAt: new Date().toISOString() });
    }
    await batch.commit();
  }
}

export async function createLeadQueue(options: {
  mode: 'firestore' | 'file';
  projectId: string;
  databaseId: string;
  serviceAccountJson: string;
  filePath: string;
}): Promise<LeadQueue> {
  if (options.mode === 'file') return new FileLeadQueue(options.filePath);
  const { initializeApp, applicationDefault, cert } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  const app = initializeApp({
    projectId: options.projectId,
    credential: options.serviceAccountJson
      ? cert(JSON.parse(options.serviceAccountJson))
      : applicationDefault(),
  });
  return new FirestoreLeadQueue(getFirestore(app, options.databaseId));
}
