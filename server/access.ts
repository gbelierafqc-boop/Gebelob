import type { RequestHandler } from 'express';

export type OrgRole = 'owner' | 'admin' | 'editor' | 'viewer';

/**
 * Lee la membresía con la sesión del propio usuario, así las reglas de Firestore
 * siguen siendo la autoridad. Devuelve null si no pertenece o está suspendido.
 */
export async function getActiveOrgRole(params: {
  projectId: string;
  databaseId: string;
  orgId: string;
  uid: string;
  idToken: string;
  fetchImpl?: typeof fetch;
}): Promise<OrgRole | null> {
  const url =
    `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(params.projectId)}` +
    `/databases/${encodeURIComponent(params.databaseId)}/documents/organizations/` +
    `${encodeURIComponent(params.orgId)}/members/${encodeURIComponent(params.uid)}`;
  const resp = await (params.fetchImpl ?? fetch)(url, {
    headers: { Authorization: `Bearer ${params.idToken}` },
    signal: AbortSignal.timeout(8000),
  });
  if (resp.status === 403 || resp.status === 404) return null;
  if (!resp.ok) throw new Error('No se pudo comprobar tu acceso a la organización.');
  const data = (await resp.json()) as {
    fields?: Record<string, { stringValue?: string }>;
  };
  if (data.fields?.status?.stringValue !== 'active') return null;
  const role = data.fields?.role?.stringValue;
  return role === 'owner' || role === 'admin' || role === 'editor' || role === 'viewer' ? role : null;
}

/** Límite simple por IP y ventana, para que nadie agote la cuota de IA. */
export function createRateLimiter(options: { windowMs: number; max: number }): RequestHandler {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req, res, next) => {
    const now = Date.now();
    if (hits.size > 5000) for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
    const key = req.ip || 'desconocida';
    const current = hits.get(key);
    if (!current || current.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }
    current.count += 1;
    if (current.count > options.max) {
      res.setHeader('Retry-After', String(Math.ceil((current.resetAt - now) / 1000)));
      res.status(429).json({ error: 'Hiciste muchas consultas seguidas. Esperá un minuto y probá de nuevo.' });
      return;
    }
    next();
  };
}
