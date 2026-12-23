/** Firestore en memoria con la parte de la API que usa GELOB. Solo para la demo. */
const STORAGE_KEY = 'gelob_demo_db_v1';

export class Timestamp {
  constructor(readonly ms: number) {}
  toDate() {
    return new Date(this.ms);
  }
}
type Data = Record<string, unknown>;
type Ref = { path: string; id: string };
type Constraint = { kind: 'limit'; count: number } | { kind: 'orderBy'; field: string; desc: boolean };
type Query = { path: string; constraints: Constraint[] };

const SERVER_TIME = { serverTime: true };
const docs = new Map<string, Data>();
let tick = 0;

function save() {
  try {
    const plain = [...docs].map(([path, data]) => [
      path,
      Object.fromEntries(
        Object.entries(data).map(([k, v]) => [k, v instanceof Timestamp ? { demoTs: v.ms } : v]),
      ),
    ]);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(plain));
  } catch {
    // Sin almacenamiento la demo funciona igual hasta cerrar la página.
  }
}

export function restoreDemoData(): boolean {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]') as Array<[string, Data]>;
    for (const [path, data] of raw) {
      docs.set(
        path,
        Object.fromEntries(
          Object.entries(data).map(([k, v]) => {
            const ts = (v as { demoTs?: number } | null)?.demoTs;
            return [k, typeof ts === 'number' ? new Timestamp(ts) : v];
          }),
        ),
      );
    }
    return raw.length > 0;
  } catch {
    docs.clear();
    return false;
  }
}

export function clearDemoData() {
  docs.clear();
  try {
    Object.keys(localStorage).filter((k) => k.startsWith('gelob')).forEach((k) => localStorage.removeItem(k));
  } catch {
    // Nada que borrar.
  }
}

export function patchDemoDoc(path: string, data: Data) {
  docs.set(path, { ...docs.get(path), ...data });
  save();
}

function resolve(data: Data): Data {
  // Un milisegundo de diferencia mantiene el orden de lo creado en el mismo instante.
  const now = new Timestamp(Date.now() + (tick++ % 1000));
  const out: Data = {};
  for (const [k, v] of Object.entries(data)) {
    if (v === undefined) throw new Error(`Valor indefinido en el campo ${k}`);
    out[k] = v === SERVER_TIME ? now : v;
  }
  return out;
}

const write = {
  set: (ref: Ref, data: Data) => void docs.set(ref.path, resolve(data)),
  update: (ref: Ref, data: Data) => {
    const current = docs.get(ref.path);
    if (!current) throw new Error('El registro no existe.');
    docs.set(ref.path, { ...current, ...resolve(data) });
  },
};
const snapshot = (path: string) => ({
  id: path.split('/').pop() as string,
  exists: () => docs.has(path),
  data: () => ({ ...docs.get(path) }),
});

export const getFirestore = () => ({});
export const doc = (_db: unknown, ...parts: string[]): Ref => ({
  path: parts.join('/'),
  id: parts[parts.length - 1],
});
export const collection = (_db: unknown, ...parts: string[]): Query => ({ path: parts.join('/'), constraints: [] });
export const query = (base: Query, ...constraints: Constraint[]): Query => ({ ...base, constraints });
export const limit = (count: number): Constraint => ({ kind: 'limit', count });
export const orderBy = (field: string, dir = 'asc'): Constraint => ({ kind: 'orderBy', field, desc: dir === 'desc' });
export const serverTimestamp = () => SERVER_TIME;

export const getDoc = async (ref: Ref) => snapshot(ref.path);
export const getDocFromServer = getDoc;
export async function getDocs(q: Query) {
  const depth = q.path.split('/').length + 1;
  let paths = [...docs.keys()].filter((p) => p.startsWith(`${q.path}/`) && p.split('/').length === depth);
  for (const c of q.constraints) {
    if (c.kind === 'limit') paths = paths.slice(0, c.count);
    else {
      const key = (p: string) => (docs.get(p)?.[c.field] as Timestamp | undefined)?.ms ?? 0;
      paths.sort((a, b) => (c.desc ? key(b) - key(a) : key(a) - key(b)));
    }
  }
  return { docs: paths.map(snapshot), size: paths.length, empty: paths.length === 0 };
}
export async function setDoc(ref: Ref, data: Data) {
  write.set(ref, data);
  save();
}
export async function updateDoc(ref: Ref, data: Data) {
  write.update(ref, data);
  save();
}
export function writeBatch() {
  const ops: Array<() => void> = [];
  return {
    set: (ref: Ref, data: Data) => void ops.push(() => write.set(ref, data)),
    update: (ref: Ref, data: Data) => void ops.push(() => write.update(ref, data)),
    commit: async () => {
      ops.forEach((op) => op());
      save();
    },
  };
}
