import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  setPersistence,
  type Auth,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const db: Firestore = firebaseConfig.firestoreDatabaseId
  ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
  : getFirestore(app);

export const auth: Auth = getAuth(app);

// Keep users signed in across reloads/sessions until they explicitly click Sign Out
export const persistenceReadyPromise: Promise<void> = setPersistence(
  auth,
  browserLocalPersistence
).catch((err) => {
  console.warn('[RE:SOURCE] Failed to configure browserLocalPersistence:', err);
});

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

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
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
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
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function mapFirebaseAuthError(error: unknown, fallback = 'Authentication failed. Please try again.'): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const rawMessage = error instanceof Error ? error.message : String(error || '');

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
      return 'Incorrect password or email. Please check your PSG iTech credentials and try again.';
    case 'auth/user-not-found':
      return 'No account found for this @psgitech.ac.in email. Switch to Create Account to register.';
    case 'auth/email-already-in-use':
      return 'An account with this @psgitech.ac.in email is already registered. Please sign in instead.';
    case 'auth/weak-password':
      return 'Password is too weak. Please enter a stronger password (at least 6 characters).';
    case 'auth/invalid-email':
      return 'Invalid email format. Please enter a valid @psgitech.ac.in email address.';
    case 'auth/network-request-failed':
      return 'Network error while connecting to authentication server. Please check your internet connection and try again.';
    case 'auth/too-many-requests':
      return 'Too many unsuccessful attempts. Please wait a moment before trying again or reset your password.';
    case 'auth/user-disabled':
      return 'This account has been suspended. Contact the Main Creator administrator.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not yet enabled in Firebase Console (Authentication -> Sign-in method).';
    default:
      if (/network-request-failed/i.test(rawMessage)) {
        return 'Network error while connecting to authentication server. Please check your internet connection.';
      }
      if (/email-already-in-use/i.test(rawMessage)) {
        return 'An account with this @psgitech.ac.in email is already registered.';
      }
      if (/weak-password/i.test(rawMessage)) {
        return 'Password is too weak. Please enter at least 6 characters.';
      }
      if (/wrong-password|invalid-credential/i.test(rawMessage)) {
        return 'Incorrect email or password. Please verify your credentials.';
      }
      return fallback;
  }
}
