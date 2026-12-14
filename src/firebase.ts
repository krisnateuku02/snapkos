import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

const configuredDatabaseId = (
  firebaseConfig as { firestoreDatabaseId?: string }
).firestoreDatabaseId;

export const db = configuredDatabaseId
  ? getFirestore(app, configuredDatabaseId)
  : getFirestore(app);

export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account',
});

// Keep OAuth access tokens strictly in memory—never persist to localStorage/sessionStorage
let inMemoryCalendarAccessToken: string | null = null;
const tokenListeners = new Set<(token: string | null) => void>();

function setInMemoryCalendarToken(token: string | null) {
  inMemoryCalendarAccessToken = token;
  tokenListeners.forEach((listener) => listener(token));
}

export function getCalendarAccessToken(): string | null {
  return inMemoryCalendarAccessToken;
}

export function subscribeCalendarToken(listener: (token: string | null) => void): () => void {
  tokenListeners.add(listener);
  return () => {
    tokenListeners.delete(listener);
  };
}

export async function signInWithGoogle(): Promise<{
  user: User;
  calendarAccessToken: string | null;
}> {
  const result = await signInWithPopup(auth, googleProvider);
  return {
    user: result.user,
    calendarAccessToken: null,
  };
}

export async function connectGoogleCalendar(): Promise<string> {
  const calendarOnlyProvider = new GoogleAuthProvider();
  calendarOnlyProvider.addScope('https://www.googleapis.com/auth/calendar.events');
  if (auth.currentUser?.email) {
    calendarOnlyProvider.setCustomParameters({
      login_hint: auth.currentUser.email,
    });
  }
  const result = await signInWithPopup(auth, calendarOnlyProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const token = credential?.accessToken ?? null;
  if (!token) {
    throw new Error('Izin akses Google Calendar belum diberikan.');
  }
  setInMemoryCalendarToken(token);
  return token;
}

export async function logOut(): Promise<void> {
  setInMemoryCalendarToken(null);
  await signOut(auth);
}

export function clearInMemoryCalendarToken(): void {
  setInMemoryCalendarToken(null);
}

export { onAuthStateChanged };

async function testConnection() {
  if (typeof window === 'undefined') return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
