// 웹 앱용 공개 설정값이다. 데이터는 firestore.rules로 보호한다.
import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, signInAnonymously } from 'firebase/auth'
import { connectFirestoreEmulator, initializeFirestore, memoryLocalCache, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore'
import { route } from './route'
const app = initializeApp({
  apiKey: 'AIzaSyAXaOa7yTqX9SRsdjkfy2BXxpF3pNQRLCU',
  authDomain: 'woori-when.firebaseapp.com',
  projectId: 'woori-when',
  storageBucket: 'woori-when.firebasestorage.app',
  messagingSenderId: '623300235751',
  appId: '1:623300235751:web:4fefae7f25426839fd2d42',
})
export const auth = getAuth(app)
// 주최자 화면은 오프라인에서도 열리도록 기기에 보관한다. 신청 화면은 남의 휴대폰일 수 있어 남기지 않는다.
export const db = initializeFirestore(app, {
  localCache: route.page === 'apply' ? memoryLocalCache() : persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
})
if (import.meta.env.VITE_EMULATOR) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8085)
}
export async function ensureUser() {
  await auth.authStateReady()
  return auth.currentUser ?? (await signInAnonymously(auth)).user
}
