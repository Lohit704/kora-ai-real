import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type User } from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { AssistantSettings } from '../types/app';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

testConnection();

function sanitizeBankId(raw: string): string {
  const cleaned = raw.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 64);
  return cleaned || 'personal-workspace';
}

function sanitizeDisplayName(user: User): string {
  const candidate = (user.displayName || user.email?.split('@')[0] || 'Member').trim();
  return candidate.slice(0, 80) || 'Member';
}

function resolveProvider(user: User): 'google.com' | 'password' {
  const usesGoogle = user.providerData.some((p) => p.providerId === 'google.com');
  return usesGoogle ? 'google.com' : 'password';
}

export async function syncUserProfileToFirestore(
  user: User,
  settings: AssistantSettings
): Promise<void> {
  if (!user.emailVerified) return;

  const profilePath = `users/${user.uid}`;
  const profileRef = doc(db, 'users', user.uid);
  const displayName = sanitizeDisplayName(user);
  const activeBankId = sanitizeBankId(settings.activeBankId);
  const systemInstruction = (settings.systemInstruction || '').slice(0, 2000);
  const photoURL = user.photoURL ? user.photoURL.slice(0, 512) : undefined;

  try {
    const snap = await getDoc(profileRef);
    if (!snap.exists()) {
      await setDoc(profileRef, {
        uid: user.uid,
        displayName,
        ...(photoURL ? { photoURL } : {}),
        activeBankId,
        model: settings.model,
        thinkingDepth: settings.thinkingDepth,
        systemInstruction,
        autoRecallMemory: settings.autoRecallMemory,
        theme: settings.theme,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(profileRef, {
        displayName,
        ...(photoURL ? { photoURL } : {}),
        activeBankId,
        model: settings.model,
        thinkingDepth: settings.thinkingDepth,
        systemInstruction,
        autoRecallMemory: settings.autoRecallMemory,
        theme: settings.theme,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, profilePath);
  }

  // Isolate email & provider metadata inside private/account
  if (user.email) {
    const privatePath = `users/${user.uid}/private/account`;
    const privateRef = doc(db, 'users', user.uid, 'private', 'account');
    const provider = resolveProvider(user);
    const email = user.email.trim().slice(0, 254);

    try {
      const snap = await getDoc(privateRef);
      if (!snap.exists()) {
        await setDoc(privateRef, {
          uid: user.uid,
          email,
          provider,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(privateRef, {
          email,
          provider,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, privatePath);
    }
  }
}

export async function loadUserPreferencesFromFirestore(
  user: User
): Promise<Partial<Omit<AssistantSettings, 'userId'>> | null> {
  if (!user.emailVerified) return null;

  const path = `users/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', user.uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      activeBankId:
        typeof data.activeBankId === 'string' ? data.activeBankId : undefined,
      model:
        data.model === 'gemini-4-hydrogen' || data.model === 'gemini-3.5-flash-lite'
          ? data.model
          : undefined,
      thinkingDepth:
        data.thinkingDepth === 'low' ||
        data.thinkingDepth === 'medium' ||
        data.thinkingDepth === 'high'
          ? data.thinkingDepth
          : undefined,
      systemInstruction:
        typeof data.systemInstruction === 'string' ? data.systemInstruction : undefined,
      autoRecallMemory:
        typeof data.autoRecallMemory === 'boolean' ? data.autoRecallMemory : undefined,
      theme: data.theme === 'light' || data.theme === 'dark' ? data.theme : undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}
