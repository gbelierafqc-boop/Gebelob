/** Sesión ficticia: reemplaza firebase/auth solo en la compilación de la demo. */
export const DEMO_USER = {
  uid: 'demo_user',
  displayName: 'Usuario Demo',
  email: 'demo@ejemplo.com',
  emailVerified: true,
  isAnonymous: false,
  tenantId: null,
  providerData: [],
  getIdToken: async () => 'demo',
};
export type User = typeof DEMO_USER;

type Listener = (user: User | null) => void;
const listeners = new Set<Listener>();
const auth = { currentUser: DEMO_USER as User | null };

function setUser(user: User | null) {
  auth.currentUser = user;
  listeners.forEach((l) => l(user));
}

export const getAuth = () => auth;
export function onAuthStateChanged(_auth: unknown, listener: Listener) {
  listeners.add(listener);
  queueMicrotask(() => listeners.has(listener) && listener(auth.currentUser));
  return () => listeners.delete(listener);
}
export async function signInWithPopup() {
  setUser(DEMO_USER);
  return { user: DEMO_USER };
}
export async function signOut() {
  setUser(null);
}
export async function reauthenticateWithPopup(): Promise<never> {
  throw new Error('En la demo no se conectan cuentas reales de Google.');
}
export class GoogleAuthProvider {
  addScope() {}
  setCustomParameters() {}
  static credentialFromResult() {
    return null;
  }
}
