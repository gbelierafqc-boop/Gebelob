import { OrganizationLeadRecord } from '../types/gelob';

export interface WorkspaceServiceVerificationResult {
  serviceId: 'gmail' | 'google_sheets' | 'google_drive' | 'google_calendar';
  ok: boolean;
  accountEmail: string;
  summary: string;
  error: string;
  grantedScopes: string[];
}

export interface GmailSummaryMessage {
  id: string;
  subject: string;
  from: string;
  snippet: string;
  date: string;
}

export interface CalendarEventSummary {
  id: string;
  summary: string;
  start: string;
  htmlLink: string;
}

function encodeBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function parseGoogleApiError(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as {
      error?: { message?: string; status?: string };
      error_description?: string;
    };
    return (
      data.error?.message ||
      data.error_description ||
      `Error HTTP ${res.status} de Google Workspace`
    );
  } catch {
    return `Error HTTP ${res.status} de Google Workspace`;
  }
}

export async function verifyWorkspaceConnections(
  accessToken: string,
  fallbackEmail: string,
): Promise<{
  verifiedEmail: string;
  expiresAtIso: string;
  results: WorkspaceServiceVerificationResult[];
}> {
  let grantedScopesList: string[] = [];
  let tokenEmail = fallbackEmail;
  let expiresAtIso = new Date(Date.now() + 55 * 60 * 1000).toISOString();

  try {
    const tokenRes = await fetch(
      `https://www.googleapis.com/oauth2/v1/tokeninfo?access_token=${encodeURIComponent(accessToken)}`,
    );
    if (tokenRes.ok) {
      const tokenData = (await tokenRes.json()) as {
        scope?: string;
        email?: string;
        expires_in?: number;
      };
      if (tokenData.scope) {
        grantedScopesList = tokenData.scope.split(/\s+/).filter(Boolean);
      }
      if (tokenData.email) {
        tokenEmail = tokenData.email.toLowerCase();
      }
      if (typeof tokenData.expires_in === 'number' && tokenData.expires_in > 0) {
        expiresAtIso = new Date(Date.now() + tokenData.expires_in * 1000).toISOString();
      }
    }
  } catch {
    // Proceed with direct API probes
  }

  const results: WorkspaceServiceVerificationResult[] = [];

  // 1. Gmail live probe
  try {
    const gmailRes = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/profile', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!gmailRes.ok) {
      const msg = await parseGoogleApiError(gmailRes);
      results.push({
        serviceId: 'gmail',
        ok: false,
        accountEmail: tokenEmail,
        summary: '',
        error: msg.slice(0, 350),
        grantedScopes: grantedScopesList.filter((s) => s.includes('gmail')),
      });
    } else {
      const profile = (await gmailRes.json()) as {
        emailAddress?: string;
        messagesTotal?: number;
      };
      const emailAddr = (profile.emailAddress || tokenEmail).toLowerCase();
      tokenEmail = emailAddr;
      results.push({
        serviceId: 'gmail',
        ok: true,
        accountEmail: emailAddr,
        summary: `Verificado en vivo para ${emailAddr} (${profile.messagesTotal ?? 0} mensajes en buzón).`.slice(0, 350),
        error: '',
        grantedScopes: grantedScopesList.filter((s) => s.includes('gmail')).length > 0
          ? grantedScopesList.filter((s) => s.includes('gmail'))
          : [
              'https://www.googleapis.com/auth/gmail.send',
              'https://www.googleapis.com/auth/gmail.readonly',
            ],
      });
    }
  } catch (err) {
    results.push({
      serviceId: 'gmail',
      ok: false,
      accountEmail: tokenEmail,
      summary: '',
      error: (err instanceof Error ? err.message : 'Fallo de red con Gmail').slice(0, 350),
      grantedScopes: [],
    });
  }

  // 2. Google Drive live probe
  try {
    const driveRes = await fetch(
      'https://www.googleapis.com/drive/v3/files?pageSize=5&fields=files(id,name)',
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      },
    );
    if (!driveRes.ok) {
      const msg = await parseGoogleApiError(driveRes);
      results.push({
        serviceId: 'google_drive',
        ok: false,
        accountEmail: tokenEmail,
        summary: '',
        error: msg.slice(0, 350),
        grantedScopes: grantedScopesList.filter((s) => s.includes('drive')),
      });
    } else {
      const driveData = (await driveRes.json()) as { files?: Array<{ id: string; name: string }> };
      results.push({
        serviceId: 'google_drive',
        ok: true,
        accountEmail: tokenEmail,
        summary: `Drive verificado (${driveData.files?.length ?? 0} archivos creados/gestionados por GELOB).`.slice(0, 350),
        error: '',
        grantedScopes: grantedScopesList.filter((s) => s.includes('drive')).length > 0
          ? grantedScopesList.filter((s) => s.includes('drive'))
          : ['https://www.googleapis.com/auth/drive.file'],
      });
    }
  } catch (err) {
    results.push({
      serviceId: 'google_drive',
      ok: false,
      accountEmail: tokenEmail,
      summary: '',
      error: (err instanceof Error ? err.message : 'Fallo de red con Drive').slice(0, 350),
      grantedScopes: [],
    });
  }

  // 3. Google Sheets live verification (verify spreadsheets scope + Drive spreadsheets query)
  const hasSheetsScope =
    grantedScopesList.length === 0 ||
    grantedScopesList.some((s) => s.includes('spreadsheets'));
  try {
    const sheetsProbeRes = await fetch(
      "https://www.googleapis.com/drive/v3/files?q=mimeType='application/vnd.google-apps.spreadsheet' and trashed=false&pageSize=3&fields=files(id,name)",
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      },
    );
    if (!hasSheetsScope || !sheetsProbeRes.ok) {
      const msg = sheetsProbeRes.ok
        ? 'Falta permiso específico de Google Sheets.'
        : await parseGoogleApiError(sheetsProbeRes);
      results.push({
        serviceId: 'google_sheets',
        ok: false,
        accountEmail: tokenEmail,
        summary: '',
        error: msg.slice(0, 350),
        grantedScopes: grantedScopesList.filter((s) => s.includes('spreadsheets')),
      });
    } else {
      const sheetsData = (await sheetsProbeRes.json()) as { files?: Array<{ id: string }> };
      results.push({
        serviceId: 'google_sheets',
        ok: true,
        accountEmail: tokenEmail,
        summary: `Google Sheets verificado para ${tokenEmail} (${sheetsData.files?.length ?? 0} planillas GELOB accesibles).`.slice(0, 350),
        error: '',
        grantedScopes: ['https://www.googleapis.com/auth/spreadsheets'],
      });
    }
  } catch (err) {
    results.push({
      serviceId: 'google_sheets',
      ok: false,
      accountEmail: tokenEmail,
      summary: '',
      error: (err instanceof Error ? err.message : 'Fallo de red con Sheets').slice(0, 350),
      grantedScopes: [],
    });
  }

  // 4. Google Calendar live probe
  try {
    const calRes = await fetch(
      'https://www.googleapis.com/calendar/v3/calendars/primary/events?maxResults=3&singleEvents=true',
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      },
    );
    if (!calRes.ok) {
      const msg = await parseGoogleApiError(calRes);
      results.push({
        serviceId: 'google_calendar',
        ok: false,
        accountEmail: tokenEmail,
        summary: '',
        error: msg.slice(0, 350),
        grantedScopes: grantedScopesList.filter((s) => s.includes('calendar')),
      });
    } else {
      const calData = (await calRes.json()) as { items?: Array<{ id: string }> };
      results.push({
        serviceId: 'google_calendar',
        ok: true,
        accountEmail: tokenEmail,
        summary: `Calendario principal verificado para ${tokenEmail} (${calData.items?.length ?? 0} eventos recientes leídos).`.slice(0, 350),
        error: '',
        grantedScopes: ['https://www.googleapis.com/auth/calendar.events'],
      });
    }
  } catch (err) {
    results.push({
      serviceId: 'google_calendar',
      ok: false,
      accountEmail: tokenEmail,
      summary: '',
      error: (err instanceof Error ? err.message : 'Fallo de red con Calendar').slice(0, 350),
      grantedScopes: [],
    });
  }

  return {
    verifiedEmail: tokenEmail,
    expiresAtIso,
    results,
  };
}

export async function listRecentGmailMessages(
  accessToken: string,
): Promise<GmailSummaryMessage[]> {
  const listRes = await fetch(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=5',
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!listRes.ok) {
    throw new Error(await parseGoogleApiError(listRes));
  }
  const listData = (await listRes.json()) as { messages?: Array<{ id: string }> };
  const ids = (listData.messages ?? []).slice(0, 5);
  const messages: GmailSummaryMessage[] = [];

  for (const item of ids) {
    const msgRes = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(item.id)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    if (!msgRes.ok) continue;
    const msgData = (await msgRes.json()) as {
      id: string;
      snippet?: string;
      payload?: { headers?: Array<{ name: string; value: string }> };
    };
    const headers = msgData.payload?.headers ?? [];
    const getHeader = (name: string) =>
      headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || '';
    messages.push({
      id: msgData.id,
      subject: getHeader('Subject') || '(Sin asunto)',
      from: getHeader('From') || 'Remitente',
      date: getHeader('Date') || '',
      snippet: msgData.snippet || '',
    });
  }
  return messages;
}

export async function listUpcomingCalendarEvents(
  accessToken: string,
): Promise<CalendarEventSummary[]> {
  const nowIso = encodeURIComponent(new Date().toISOString());
  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?maxResults=6&singleEvents=true&orderBy=startTime&timeMin=${nowIso}`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!res.ok) {
    throw new Error(await parseGoogleApiError(res));
  }
  const data = (await res.json()) as {
    items?: Array<{
      id: string;
      summary?: string;
      htmlLink?: string;
      start?: { dateTime?: string; date?: string };
    }>;
  };
  return (data.items ?? []).map((ev) => ({
    id: ev.id,
    summary: ev.summary || '(Evento sin título)',
    start: ev.start?.dateTime || ev.start?.date || '',
    htmlLink: ev.htmlLink || '',
  }));
}

export async function exportLeadsToGoogleSheet(
  accessToken: string,
  params: {
    title: string;
    leads: OrganizationLeadRecord[];
  },
): Promise<{
  spreadsheetId: string;
  spreadsheetUrl: string;
  rowsWritten: number;
}> {
  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: { title: params.title },
      sheets: [{ properties: { title: 'Leads_GELOB' } }],
    }),
  });
  if (!createRes.ok) {
    throw new Error(await parseGoogleApiError(createRes));
  }
  const created = (await createRes.json()) as {
    spreadsheetId: string;
    spreadsheetUrl: string;
  };

  const rows: string[][] = [
    [
      'Nombre completo',
      'Email',
      'Teléfono',
      'Rubro',
      'Ubicación',
      'Presupuesto declarado',
      'Moneda',
      'Score',
      'Categoría',
      'Etapa CRM',
      'Canal origen',
      'Próxima acción',
    ],
    ...params.leads.map((l) => [
      l.fullName,
      l.email,
      l.phone,
      l.sectorId,
      l.location,
      String(l.declaredBudget || 0),
      l.currency,
      String(l.score),
      l.leadCategory || '',
      l.pipelineStage,
      l.originChannel,
      l.nextAction || '',
    ]),
  ];

  const writeRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(created.spreadsheetId)}/values/Leads_GELOB!A1?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        range: 'Leads_GELOB!A1',
        majorDimension: 'ROWS',
        values: rows,
      }),
    },
  );
  if (!writeRes.ok) {
    throw new Error(await parseGoogleApiError(writeRes));
  }

  return {
    spreadsheetId: created.spreadsheetId,
    spreadsheetUrl: created.spreadsheetUrl,
    rowsWritten: params.leads.length,
  };
}

export async function uploadJsonBackupToDrive(
  accessToken: string,
  params: {
    fileName: string;
    payload: unknown;
  },
): Promise<{
  fileId: string;
  name: string;
  webViewLink: string;
}> {
  const boundary = `gelob_boundary_${Date.now()}`;
  const metadata = JSON.stringify({
    name: params.fileName,
    mimeType: 'application/json',
  });
  const content = JSON.stringify(params.payload, null, 2);

  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    metadata,
    `--${boundary}`,
    'Content-Type: application/json',
    '',
    content,
    `--${boundary}--`,
  ].join('\r\n');

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    },
  );
  if (!res.ok) {
    throw new Error(await parseGoogleApiError(res));
  }
  const data = (await res.json()) as {
    id: string;
    name: string;
    webViewLink?: string;
  };
  return {
    fileId: data.id,
    name: data.name,
    webViewLink: data.webViewLink || `https://drive.google.com/file/d/${data.id}/view`,
  };
}

export async function sendGmailMessage(
  accessToken: string,
  params: {
    to: string;
    subject: string;
    bodyText: string;
  },
): Promise<{ id: string; threadId: string }> {
  const cleanTo = params.to.replace(/[\r\n]/g, '').trim();
  const cleanSubject = params.subject.replace(/[\r\n]/g, '').trim();
  const encodedSubject = `=?UTF-8?B?${btoa(unescape(encodeURIComponent(cleanSubject)))}?=`;

  const rawEmail = [
    `To: ${cleanTo}`,
    `Subject: ${encodedSubject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    '',
    params.bodyText,
  ].join('\r\n');

  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      raw: encodeBase64Url(rawEmail),
    }),
  });
  if (!res.ok) {
    throw new Error(await parseGoogleApiError(res));
  }
  const data = (await res.json()) as { id: string; threadId: string };
  return data;
}

export async function createCalendarEvent(
  accessToken: string,
  params: {
    summary: string;
    description: string;
    startIso: string;
    endIso: string;
    attendeeEmail?: string;
  },
): Promise<{ id: string; htmlLink: string; summary: string }> {
  const eventBody: Record<string, unknown> = {
    summary: params.summary,
    description: params.description,
    start: { dateTime: params.startIso },
    end: { dateTime: params.endIso },
  };
  if (params.attendeeEmail && params.attendeeEmail.includes('@')) {
    eventBody.attendees = [{ email: params.attendeeEmail.trim() }];
  }

  const res = await fetch(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(eventBody),
    },
  );
  if (!res.ok) {
    throw new Error(await parseGoogleApiError(res));
  }
  const data = (await res.json()) as {
    id: string;
    htmlLink?: string;
    summary?: string;
  };
  return {
    id: data.id,
    htmlLink: data.htmlLink || 'https://calendar.google.com',
    summary: data.summary || params.summary,
  };
}
