import { FirebaseApp, getApps, initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
  Auth,
} from 'firebase/auth';
import {
  doc,
  Firestore,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
} from 'firebase/firestore';

// User-provided Firebase client configuration for project: gen-lang-client-0694864679
export const firebaseConfig = {
  apiKey: 'AIzaSyAkqsGPlm3rbVXzhbqas7qxDDk060Y3cc4',
  authDomain: 'gen-lang-client-0694864679.firebaseapp.com',
  projectId: 'gen-lang-client-0694864679',
  storageBucket: 'gen-lang-client-0694864679.firebasestorage.app',
  messagingSenderId: '233520604904',
  appId: '1:233520604904:web:eec44d74b8d9b147094b5d',
};

export const REQUIRED_AUTHORIZED_DOMAINS = [
  'ais-dev-hp6nzac6pwq5ghlaky6iu6-168037118773.europe-west3.run.app',
  'ais-pre-hp6nzac6pwq5ghlaky6iu6-168037118773.europe-west3.run.app',
];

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

let cachedApp: FirebaseApp | null = null;
let cachedDb: Firestore | null = null;
let cachedAuth: Auth | null = null;
let cachedGoogleProvider: GoogleAuthProvider | null = null;
let connectionTestStarted = false;

export function getFirebaseApp(): FirebaseApp {
  if (!cachedApp) {
    cachedApp = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  }
  return cachedApp;
}

export function getFirebaseAuth(): Auth {
  if (!cachedAuth) {
    cachedAuth = getAuth(getFirebaseApp());
    // Persist Google session across reloads on mobile & desktop browsers
    void setPersistence(cachedAuth, browserLocalPersistence).catch(() => {
      // Fallback silently if browser blocks persistent storage in restricted webviews
    });
  }
  return cachedAuth;
}

export function getGoogleProvider(): GoogleAuthProvider {
  if (!cachedGoogleProvider) {
    cachedGoogleProvider = new GoogleAuthProvider();
    cachedGoogleProvider.setCustomParameters({
      prompt: 'select_account',
    });
  }
  return cachedGoogleProvider;
}

export function getFirebaseDb(): Firestore {
  if (!cachedDb) {
    const app = getFirebaseApp();
    try {
      // Auto-detect long polling prevents Firestore 'unavailable' errors inside
      // iframes, proxies, Vercel deployments, and strict mobile carrier networks.
      cachedDb = initializeFirestore(app, {
        experimentalAutoDetectLongPolling: true,
      });
    } catch {
      cachedDb = getFirestore(app);
    }
  }
  return cachedDb;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const auth = getFirebaseAuth();
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) ?? [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export interface FirebaseConnectionStatus {
  reachable: boolean;
  code?: string;
  message?: string;
}

export async function testFirestoreConnection(): Promise<FirebaseConnectionStatus> {
  try {
    const db = getFirebaseDb();
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { reachable: true };
  } catch (error) {
    const code = (error as { code?: string })?.code ?? '';
    const msg = error instanceof Error ? error.message : String(error);
    // permission-denied on test/connection proves the Firestore server IS reachable and responding!
    if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
      return { reachable: true, code: 'permission-denied' };
    }
    if (code === 'not-found') {
      return {
        reachable: false,
        code,
        message: 'قاعدة بيانات Cloud Firestore غير مفعّلة بعد في مشروع gen-lang-client-0694864679.',
      };
    }
    if (msg.includes('the client is offline') || code === 'unavailable') {
      console.error('Please check your Firebase configuration and Cloud Firestore status.');
      return {
        reachable: false,
        code: code || 'unavailable',
        message:
          'تعذر الوصول إلى خادم Cloud Firestore. تحقق من الإنترنت أو تأكد من إنشاء قاعدة البيانات وتفعيل الاتصال في مشروع gen-lang-client-0694864679.',
      };
    }
    return {
      reachable: false,
      code,
      message: diagnoseFirebaseError(error),
    };
  }
}

export function ensureInitialConnectionTest(): void {
  if (connectionTestStarted) return;
  connectionTestStarted = true;
  void testFirestoreConnection();
}

export function diagnoseFirebaseError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  let code = (err as { code?: string })?.code ?? '';

  // Support errors wrapped by handleFirestoreError JSON
  if (!code && raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      const inner = parsed.error || '';
      if (inner.includes('permission-denied') || inner.includes('Missing or insufficient permissions')) {
        code = 'permission-denied';
      } else if (inner.includes('unavailable') || inner.includes('offline')) {
        code = 'unavailable';
      } else if (inner.includes('not-found')) {
        code = 'not-found';
      }
    } catch {
      // ignore parse errors
    }
  }

  const host = typeof window !== 'undefined' ? window.location.hostname : '';

  if (code === 'auth/unauthorized-domain') {
    return `هذا النطاق (${host || 'النطاق الحالي'}) غير مضاف في Authorized domains داخل Firebase Console ← Authentication ← Settings ← Authorized domains. أضف هذا النطاق وأعد المحاولة.`;
  }
  if (code === 'auth/operation-not-allowed') {
    return 'تسجيل الدخول عبر Google غير مفعّل في مشروع Firebase. فعّل Google من Firebase Console ← Authentication ← Sign-in method.';
  }
  if (code === 'auth/popup-blocked') {
    return 'تم حظر نافذة تسجيل الدخول المنبثقة. اسمح بالنوافذ المنبثقة أو افتح اللعبة مباشرة في متصفح Chrome / Safari.';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'تم إلغاء تسجيل الدخول بحساب Google. اضغط على الزر للمحاولة مرة أخرى.';
  }
  if (code === 'auth/network-request-failed') {
    return 'فشل الاتصال بخدمة Google Authentication — تحقق من اتصال الإنترنت أو تعطيل مانع الإعلانات.';
  }
  if (code === 'auth/invalid-api-key' || code === 'auth/app-not-authorized') {
    return 'إعدادات Firebase API Key أو النطاق غير مصرح بها لمشروع gen-lang-client-0694864679.';
  }
  if (code === 'permission-denied' || raw.includes('Missing or insufficient permissions')) {
    return 'تم رفض الوصول من قواعد Firestore (permission-denied). افتح Firebase Console ← مشروع gen-lang-client-0694864679 ← Firestore Database ← Rules وانشر محتوى ملف firestore.rules ثم أعد المحاولة.';
  }
  if (code === 'not-found') {
    return 'قاعدة بيانات Cloud Firestore غير مُنشأة بعد في مشروع gen-lang-client-0694864679. افتح Firebase Console ← Build ← Firestore Database ← Create database.';
  }
  if (code === 'unavailable' || raw.includes('client is offline')) {
    return 'تعذر الوصول إلى خادم Firebase حالياً. تحقق من الإنترنت، وتأكد من إنشاء قاعدة Cloud Firestore في مشروع gen-lang-client-0694864679 وعدم حجب الشبكة للاتصال.';
  }
  if (code === 'resource-exhausted') {
    return 'تم تجاوز حصة القراءة/الكتابة المؤقتة في Firestore. انتظر قليلاً ثم أعد المحاولة.';
  }
  if (code === 'failed-precondition') {
    return 'عملية Firestore تتطلب تحديث الجلسة أو تفعيل قاعدة البيانات. أعد تحميل الصفحة وحاول مجدداً.';
  }
  if (raw) {
    return `خطأ في Firebase (${code || 'عام'}): ${raw.slice(0, 180)}`;
  }
  return 'حدث خطأ غير متوقع أثناء الاتصال بخدمة Firebase.';
}
