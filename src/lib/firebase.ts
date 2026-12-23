import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

const parsedFirebaseConfig = firebaseConfig as {
  projectId: string;
  firestoreDatabaseId?: string;
};

export const GELOB_FIREBASE_PROJECT_ID = parsedFirebaseConfig.projectId;
export const GELOB_FIRESTORE_DATABASE_ID =
  parsedFirebaseConfig.firestoreDatabaseId ||
  'ai-studio-gelob-735cd812-363e-4832-8c7f-5405afb88d78';

export const db = getFirestore(app, GELOB_FIRESTORE_DATABASE_ID);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/calendar.events',
] as const;

export const workspaceGoogleProvider = new GoogleAuthProvider();
WORKSPACE_SCOPES.forEach((scope) => {
  workspaceGoogleProvider.addScope(scope);
});
workspaceGoogleProvider.setCustomParameters({
  prompt: 'consent select_account',
});

// Cache OAuth access token strictly in memory (never in localStorage/sessionStorage).
let cachedWorkspaceAccessToken: string | null = null;
let cachedWorkspaceEmail: string | null = null;
let cachedWorkspaceExpiresAtIso: string | null = null;

onAuthStateChanged(auth, (nextUser) => {
  if (!nextUser) {
    cachedWorkspaceAccessToken = null;
    cachedWorkspaceEmail = null;
    cachedWorkspaceExpiresAtIso = null;
  }
});

export async function connectGoogleWorkspace(loginHint?: string): Promise<{
  accessToken: string;
  email: string;
  expiresAtIso: string;
}> {
  if (loginHint) {
    workspaceGoogleProvider.setCustomParameters({
      prompt: 'consent select_account',
      login_hint: loginHint,
    });
  }

  const result = auth.currentUser
    ? await reauthenticateWithPopup(auth.currentUser, workspaceGoogleProvider)
    : await signInWithPopup(auth, workspaceGoogleProvider);

  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error(
      'No se recibió token de acceso de Google Workspace. Verificá los permisos solicitados en la ventana emergente.',
    );
  }

  const expiresAtIso = new Date(Date.now() + 55 * 60 * 1000).toISOString();
  cachedWorkspaceAccessToken = credential.accessToken;
  cachedWorkspaceEmail = (result.user.email || loginHint || '').toLowerCase();
  cachedWorkspaceExpiresAtIso = expiresAtIso;

  return {
    accessToken: cachedWorkspaceAccessToken,
    email: cachedWorkspaceEmail,
    expiresAtIso,
  };
}

export function getWorkspaceAccessToken(): string | null {
  if (!cachedWorkspaceAccessToken || !cachedWorkspaceExpiresAtIso) {
    return null;
  }
  if (Date.parse(cachedWorkspaceExpiresAtIso) <= Date.now()) {
    cachedWorkspaceAccessToken = null;
    return null;
  }
  return cachedWorkspaceAccessToken;
}

export function getWorkspaceSessionInfo(): {
  connected: boolean;
  email: string | null;
  expiresAtIso: string | null;
} {
  const token = getWorkspaceAccessToken();
  return {
    connected: Boolean(token),
    email: token ? cachedWorkspaceEmail : null,
    expiresAtIso: token ? cachedWorkspaceExpiresAtIso : null,
  };
}

export function clearWorkspaceAccessToken(): void {
  cachedWorkspaceAccessToken = null;
  cachedWorkspaceEmail = null;
  cachedWorkspaceExpiresAtIso = null;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) ?? [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<'connected' | 'offline' | 'error'> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return 'connected';
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return 'offline';
    }
    // Permission denied on closed /test/connection confirms live server reachability
    return 'connected';
  }
}
