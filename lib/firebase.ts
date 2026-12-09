import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, getAuth, type Auth } from "firebase/auth";
import { clearIndexedDbPersistence, connectFirestoreEmulator, getFirestore, initializeFirestore, persistentLocalCache,
  persistentMultipleTabManager, terminate, type Firestore } from "firebase/firestore";
import { assertIsolatedFirebase, emulatorAddress, ISOLATED_FIREBASE_PROJECT } from "./firebase-isolation";

// Client SDK config, read from NEXT_PUBLIC_* env vars (see .env.example).
// These values are not secret — Firestore/Auth security rules are the access boundary.
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

const isolated = process.env.NEXT_PUBLIC_FIREBASE_ISOLATED === "1";
const firestoreEmulator = process.env.NEXT_PUBLIC_FIRESTORE_EMULATOR_HOST;
const authEmulator = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST;
if (isolated || firebaseConfig.projectId === ISOLATED_FIREBASE_PROJECT) {
  if (!isolated) throw new Error("Demo Firebase requires isolated mode");
  assertIsolatedFirebase(firebaseConfig.projectId, firestoreEmulator, authEmulator);
}

// Use a separate app name so a hot reload cannot reuse a production client in isolated mode.
const appName = isolated ? "reshape-isolated" : "[DEFAULT]";
export const firebaseApp: FirebaseApp =
  getApps().some((app) => app.name === appName) ? getApp(appName) : initializeApp(firebaseConfig, appName);

if (firebaseApp.options.projectId !== firebaseConfig.projectId) {
  throw new Error("Firebase app project changed; reload the page");
}

// The browser keeps Firestore's cache in IndexedDB, so a reload re-syncs only what changed
// instead of re-reading whole collections (the member roster). Sign-out clears it.
function browserFirestore(): Firestore {
  if (typeof window === "undefined") return getFirestore(firebaseApp);
  try {
    return initializeFirestore(firebaseApp, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  } catch {
    return getFirestore(firebaseApp); // A hot reload reuses the instance already configured.
  }
}
export const db: Firestore = browserFirestore();

/** Removes this device's cached Firestore data. The Firestore instance is unusable afterwards: reload the page. */
export async function clearLocalFirestore(): Promise<void> {
  await terminate(db);
  // Best effort: fails while another tab of the dashboard still holds the cache open.
  await clearIndexedDbPersistence(db).catch((err) => console.warn("[firebase] cached data not cleared", err));
}
export const auth: Auth = getAuth(firebaseApp);

// Keep connection state across module reloads, before consumers can issue requests.
const emulatorApp = firebaseApp as FirebaseApp & { reshapeEmulatorsConnected?: boolean };
if (isolated && !emulatorApp.reshapeEmulatorsConnected) {
  const firestore = emulatorAddress(firestoreEmulator);
  connectFirestoreEmulator(db, firestore.host, firestore.port);
  connectAuthEmulator(auth, `http://${authEmulator}`, { disableWarnings: true });
  emulatorApp.reshapeEmulatorsConnected = true;
}
