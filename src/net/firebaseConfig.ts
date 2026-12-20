import { FirebaseApp, getApps, initializeApp } from 'firebase/app';
import { Firestore, getFirestore } from 'firebase/firestore';

// User-provided Firebase client configuration for real-time Team vs Team PvP
export const firebaseConfig = {
  apiKey: 'AIzaSyAkqsGPlm3rbVXzhbqas7qxDDk060Y3cc4',
  authDomain: 'gen-lang-client-0694864679.firebaseapp.com',
  projectId: 'gen-lang-client-0694864679',
  storageBucket: 'gen-lang-client-0694864679.firebasestorage.app',
  messagingSenderId: '233520604904',
  appId: '1:233520604904:web:eec44d74b8d9b147094b5d',
};

let cachedApp: FirebaseApp | null = null;
let cachedDb: Firestore | null = null;

export function getFirebaseApp(): FirebaseApp {
  if (!cachedApp) {
    cachedApp = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  }
  return cachedApp;
}

export function getFirebaseDb(): Firestore {
  if (!cachedDb) {
    cachedDb = getFirestore(getFirebaseApp());
  }
  return cachedDb;
}
