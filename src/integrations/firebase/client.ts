import { initializeApp, getApps, getApp, type FirebaseApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updatePassword,
  signOut,
  type Auth,
} from "firebase/auth";

export type FirebaseClientConfig = {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
};

/** Reads public `VITE_FIREBASE_*` config from `import.meta.env`. */
export function getFirebaseConfig(
  env: Record<string, string | undefined> = import.meta.env,
): FirebaseClientConfig | null {
  const apiKey = env.VITE_FIREBASE_API_KEY?.trim();
  const authDomain = env.VITE_FIREBASE_AUTH_DOMAIN?.trim();
  const projectId = env.VITE_FIREBASE_PROJECT_ID?.trim();
  const appId = env.VITE_FIREBASE_APP_ID?.trim();

  if (!apiKey || !authDomain || !projectId || !appId) return null;

  return {
    apiKey,
    authDomain,
    projectId,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || undefined,
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || undefined,
    appId,
  };
}

/** Returns true when required Firebase Web App env vars are configured. */
export function isFirebaseConfigured(
  env: Record<string, string | undefined> = import.meta.env,
): boolean {
  return getFirebaseConfig(env) !== null;
}

function getFirebaseAppInstance(): FirebaseApp | null {
  if (typeof window === "undefined") return null;
  const config = getFirebaseConfig();
  if (!config) return null;
  return getApps().length > 0 ? getApp() : initializeApp(config);
}

/** Returns the browser Firebase Auth instance, or null if unconfigured / SSR. */
export function getFirebaseAuth(): Auth | null {
  const app = getFirebaseAppInstance();
  return app ? getAuth(app) : null;
}

/** Signs in with Google via Firebase Auth popup. */
export async function signInWithFirebaseGoogle() {
  const auth = getFirebaseAuth();
  if (!auth) throw new Error("Firebase is not configured yet.");
  const provider = new GoogleAuthProvider();
  return signInWithPopup(auth, provider);
}

/** Signs in with email and password via Firebase Auth. */
export async function signInWithFirebaseEmail(email: string, password: string) {
  const auth = getFirebaseAuth();
  if (!auth) throw new Error("Firebase is not configured yet.");
  return signInWithEmailAndPassword(auth, email, password);
}

/** Creates a user account with email and password via Firebase Auth. */
export async function signUpWithFirebaseEmail(email: string, password: string) {
  const auth = getFirebaseAuth();
  if (!auth) throw new Error("Firebase is not configured yet.");
  return createUserWithEmailAndPassword(auth, email, password);
}

/** Sends a Firebase password reset email. */
export async function sendFirebasePasswordReset(email: string) {
  const auth = getFirebaseAuth();
  if (!auth) return;
  await sendPasswordResetEmail(auth, email);
}

/** Updates the active Firebase user's password, if signed in. */
export async function updateFirebasePassword(newPassword: string) {
  const auth = getFirebaseAuth();
  if (!auth?.currentUser) return;
  await updatePassword(auth.currentUser, newPassword);
}

/** Signs out of Firebase Auth if initialized. */
export async function signOutFirebase() {
  const auth = getFirebaseAuth();
  if (auth) await signOut(auth);
}
