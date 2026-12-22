import { initializeApp } from 'firebase/app';
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  addDoc,
  getDoc,
  getDocs,
  query,
  where,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';

export const firebaseConfig = {
  apiKey: 'AIzaSyDD7_DU-MOjxndIKsygiOfW7ySXoJsuwhU',
  authDomain: 'safewalk-safety-app.firebaseapp.com',
  projectId: 'safewalk-safety-app',
  storageBucket: 'safewalk-safety-app.firebasestorage.app',
  messagingSenderId: '987254168196',
  appId: '1:987254168196:web:0c056b27688bb4021740d1',
  measurementId: 'G-K52KK17BZZ',
};

export const firebaseApp = initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);
export const db = getFirestore(firebaseApp);
export const functions = getFunctions(firebaseApp, 'asia-south1');

export async function signInFirebase(email: string, password: string) {
  const cred = await signInWithEmailAndPassword(auth, email, password);
  const token = await cred.user.getIdTokenResult();
  let isAdmin = token.claims?.admin === true;
  if (!isAdmin) {
    try {
      const adminSnap = await getDoc(doc(db, 'admins', cred.user.uid));
      if (adminSnap.exists() && adminSnap.data()?.active !== false) isAdmin = true;
    } catch {
      // Ignore permission errors when user is not an admin
    }
  }
  if (!isAdmin) {
    try {
      const userSnap = await getDoc(doc(db, 'users', cred.user.uid));
      if (userSnap.exists() && userSnap.data()?.role === 'admin') isAdmin = true;
    } catch {
      // Ignore read fallback errors
    }
  }
  return {
    user: cred.user,
    isAdmin,
  };
}

export async function registerFirebase(email: string, password: string, displayName: string) {
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  await setDoc(
    doc(db, 'users', cred.user.uid),
    {
      uid: cred.user.uid,
      email,
      displayName,
      rating: 0.0,
      ratingCount: 0,
      completedWalks: 0,
      availabilityStatus: 'online',
      accountStatus: 'active',
      discoverable: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
  return cred.user;
}

export async function signOutFirebase() {
  await signOut(auth);
}

export async function syncLocationFirebase(lat: number, lng: number, accuracy = 15) {
  const user = auth.currentUser;
  if (!user) return;
  await setDoc(
    doc(db, 'activeLocations', user.uid),
    { uid: user.uid, lat, lng, accuracy, timestamp: serverTimestamp() },
    { merge: true }
  );
}

export async function callFindMatches(route: {
  departureLat: number;
  departureLng: number;
  destinationLat: number;
  destinationLng: number;
}) {
  const fn = httpsCallable(functions, 'findMatches');
  const res = await fn(route);
  return res.data;
}

export async function submitReportFirebase(
  reportedUid: string,
  reportedName: string,
  reason: string,
  details: string
) {
  const user = auth.currentUser;
  if (!user) return null;
  const ref = await addDoc(collection(db, 'reports'), {
    reporterUid: user.uid,
    reportedUid,
    reportedName,
    reason,
    details,
    status: 'pending',
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

export async function triggerSosFirebase(lat: number, lng: number) {
  const user = auth.currentUser;
  if (!user) return null;
  try {
    const fn = httpsCallable(functions, 'sendSOSAlert');
    return (await fn({ lat, lng, accuracy: 15 })).data;
  } catch {
    const ref = await addDoc(collection(db, 'emergencyAlerts'), {
      uid: user.uid,
      displayName: user.displayName || 'SafeWalk User',
      lat,
      lng,
      status: 'active',
      createdAt: serverTimestamp(),
    });
    return { alertId: ref.id };
  }
}

export async function fetchDiscoverableWalkers() {
  if (!auth.currentUser) return [];
  const q = query(
    collection(db, 'users'),
    where('discoverable', '==', true),
    where('accountStatus', '==', 'active'),
    limit(20)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ uid: d.id, ...d.data() }));
}
