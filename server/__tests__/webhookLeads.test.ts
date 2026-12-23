import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { describe, expect, it, vi } from 'vitest';
import { getActiveOrgRole } from '../access';
import { enrichMetaLead, FileLeadQueue, normalizeWebhookPayload } from '../webhookLeads';

const META_NOTICE = {
  object: 'page',
  entry: [{ changes: [{ field: 'leadgen', value: { leadgen_id: '123456', form_id: '99', ad_id: '77' } }] }],
};

const whatsapp = (value: unknown) => ({
  object: 'whatsapp_business_account',
  entry: [{ changes: [{ value }] }],
});

describe('avisos entrantes', () => {
  it('descarga de Meta los datos que el aviso no trae', async () => {
    const [lead] = normalizeWebhookPayload('org_1', META_NOTICE);
    expect(lead.pendingMetaLeadId).toBe('123456');
    const fetchImpl = vi.fn(async () =>
      Response.json({
        platform: 'ig',
        field_data: [
          { name: 'full_name', values: ['Ana Pérez'] },
          { name: 'phone_number', values: ['+5491155550199'] },
          { name: '¿con_qué_capital_contás?', values: ['50.000_a_100.000_usd'] },
        ],
      }),
    );
    const full = await enrichMetaLead(lead, {
      accessToken: 'token',
      graphVersion: 'v27.0',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(full).toMatchObject({
      fullName: 'Ana Pérez',
      phone: '+5491155550199',
      channel: 'instagram',
      declaredBudget: 50000,
      pendingMetaLeadId: '',
    });
    expect(String((fetchImpl.mock.calls as unknown[][])[0][0])).not.toContain('token');
  });

  it('si Meta falla, conserva el lead para reintentar', async () => {
    const [lead] = normalizeWebhookPayload('org_1', META_NOTICE);
    const fetchImpl = vi.fn(async () => new Response('', { status: 500 }));
    const same = await enrichMetaLead(lead, {
      accessToken: 'token',
      graphVersion: 'v27.0',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(same.pendingMetaLeadId).toBe('123456');
  });

  it('no crea leads por avisos de entregado o leído de WhatsApp', () => {
    expect(normalizeWebhookPayload('org_1', whatsapp({ statuses: [{ id: 'x', status: 'read' }] }))).toEqual([]);
  });

  it('lee mensajes de WhatsApp y da el mismo ID ante un reintento', () => {
    const payload = whatsapp({
      contacts: [{ wa_id: '5491155550199', profile: { name: 'Luis' } }],
      messages: [{ id: 'wamid.1', from: '5491155550199', type: 'text', text: { body: 'Quiero info' } }],
    });
    const [a] = normalizeWebhookPayload('org_1', payload);
    const [b] = normalizeWebhookPayload('org_1', payload);
    expect(a).toMatchObject({ fullName: 'Luis', messageSummary: 'Quiero info', channel: 'whatsapp' });
    expect(a.id).toBe(b.id);
  });

  it('ignora JSON sin ningún dato de contacto', () => {
    expect(normalizeWebhookPayload('org_1', { hola: 1 })).toEqual([]);
  });
});

describe('cola de leads', () => {
  it('sobrevive un reinicio, no duplica reintentos y separa organizaciones', async () => {
    const file = path.join(await fs.mkdtemp(path.join(os.tmpdir(), 'gelob-')), 'cola.json');
    const [mine] = normalizeWebhookPayload('org_1', { name: 'Ana', phone: '1155550199' });
    const [other] = normalizeWebhookPayload('org_2', { name: 'Beto', phone: '1155550188' });
    await Promise.all([new FileLeadQueue(file).add([mine])]);
    const restarted = new FileLeadQueue(file);
    await Promise.all([restarted.add([mine]), restarted.add([other])]);
    expect((await restarted.list('org_1')).map((l) => l.fullName)).toEqual(['Ana']);

    await restarted.acknowledge('org_1', [mine.id, other.id]);
    await restarted.add([mine]);
    expect(await restarted.list('org_1')).toEqual([]);
    expect(await restarted.list('org_2')).toHaveLength(1);
  });
});

describe('acceso por organización', () => {
  const ask = (response: Response) =>
    getActiveOrgRole({
      projectId: 'p',
      databaseId: 'd',
      orgId: 'org_1',
      uid: 'u',
      idToken: 't',
      fetchImpl: (async () => response) as unknown as typeof fetch,
    });
  const member = (role: string, status: string) =>
    Response.json({ fields: { role: { stringValue: role }, status: { stringValue: status } } });

  it('acepta miembros activos y rechaza ajenos o suspendidos', async () => {
    expect(await ask(member('editor', 'active'))).toBe('editor');
    expect(await ask(member('editor', 'suspended'))).toBeNull();
    expect(await ask(new Response('', { status: 404 }))).toBeNull();
    expect(await ask(new Response('', { status: 403 }))).toBeNull();
    await expect(ask(new Response('', { status: 500 }))).rejects.toThrow();
  });
});
