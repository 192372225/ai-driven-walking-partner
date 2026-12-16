// Firebase Web Client for SafeWalk (project: safewalk-safety-app)
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signOut as fbSignOut,
  onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  addDoc,
  getDocs,
  getDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  orderBy,
  onSnapshot,
  serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import {
  getFunctions,
  httpsCallable
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-functions.js';

export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyDD7_DU-MOjxndIKsygiOfW7ySXoJsuwhU',
  authDomain: 'safewalk-safety-app.firebaseapp.com',
  projectId: 'safewalk-safety-app',
  storageBucket: 'safewalk-safety-app.firebasestorage.app',
  messagingSenderId: '987254168196',
  appId: '1:987254168196:web:0c056b27688bb4021740d1',
  measurementId: 'G-K52KK17BZZ'
};

const app = initializeApp(FIREBASE_CONFIG);
const auth = getAuth(app);
const db = getFirestore(app);
const functions = getFunctions(app, 'asia-south1');

const callFn = (name, payload) => httpsCallable(functions, name)(payload).then((r) => r.data);

export const SafeWalkFirebase = {
  projectId: FIREBASE_CONFIG.projectId,
  auth,
  db,
  functions,

  get currentUser() {
    return auth.currentUser;
  },

  onAuthChange(cb) {
    return onAuthStateChanged(auth, cb);
  },

  async signIn(email, password) {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    const tokenResult = await cred.user.getIdTokenResult();
    let roleFromDoc = false;
    try {
      const uSnap = await getDoc(doc(db, 'users', cred.user.uid));
      if (uSnap.exists() && uSnap.data().role === 'admin') roleFromDoc = true;
    } catch (_) {}
    return {
      user: cred.user,
      isAdmin: tokenResult.claims?.admin === true || roleFromDoc
    };
  },

  async register(email, password, displayName) {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    if (displayName) {
      await updateProfile(cred.user, { displayName });
    }
    await setDoc(doc(db, 'users', cred.user.uid), {
      uid: cred.user.uid,
      email,
      displayName: displayName || email.split('@')[0],
      photoURL: null,
      emailVerified: cred.user.emailVerified,
      phoneVerified: false,
      rating: 0.0,
      ratingCount: 0,
      completedWalks: 0,
      availabilityStatus: 'online',
      accountStatus: 'active',
      discoverable: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    }, { merge: true });
    return { user: cred.user, isAdmin: false };
  },

  async signOut() {
    await fbSignOut(auth);
  },

  async syncActiveLocation(lat, lng, accuracy = 15) {
    const u = auth.currentUser;
    if (!u) return false;
    await setDoc(doc(db, 'activeLocations', u.uid), {
      uid: u.uid,
      lat,
      lng,
      accuracy,
      timestamp: serverTimestamp()
    }, { merge: true });
    return true;
  },

  async findMatches(route) {
    if (!auth.currentUser) throw new Error('Not signed in to Firebase');
    return callFn('findMatches', route);
  },

  async loadDiscoverableUsers() {
    if (!auth.currentUser) return [];
    const q = query(
      collection(db, 'users'),
      where('discoverable', '==', true),
      where('accountStatus', '==', 'active'),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ uid: d.id, ...d.data() }));
  },

  async sendPartnerRequest(toUid, routeData) {
    if (!auth.currentUser) return null;
    try {
      return await callFn('sendPartnerRequest', { toUid, routeData });
    } catch {
      const ref = await addDoc(collection(db, 'partnerRequests'), {
        fromUid: auth.currentUser.uid,
        toUid,
        routeData: routeData || null,
        status: 'pending',
        createdAt: serverTimestamp()
      });
      return { requestId: ref.id, fallback: true };
    }
  },

  async submitSafetyReport(reportedUid, reportedName, reason, details) {
    const u = auth.currentUser;
    if (!u) return null;
    const ref = await addDoc(collection(db, 'reports'), {
      reporterUid: u.uid,
      reportedUid: reportedUid ? String(reportedUid) : 'unknown',
      reportedName: reportedName || 'Walker',
      reason,
      details,
      status: 'pending',
      createdAt: serverTimestamp()
    });
    return ref.id;
  },

  async triggerSOS(lat, lng, accuracy = 15) {
    const u = auth.currentUser;
    if (!u) return null;
    try {
      return await callFn('sendSOSAlert', { lat, lng, accuracy });
    } catch {
      const ref = await addDoc(collection(db, 'emergencyAlerts'), {
        uid: u.uid,
        displayName: u.displayName || 'SafeWalk User',
        lat,
        lng,
        accuracy,
        status: 'active',
        createdAt: serverTimestamp()
      });
      return { alertId: ref.id, fallback: true };
    }
  },

  subscribeReports(cb) {
    if (!auth.currentUser) return () => {};
    const q = query(collection(db, 'reports'), orderBy('createdAt', 'desc'), limit(30));
    return onSnapshot(q, (snap) => {
      cb(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    }, () => {});
  },

  async loadAdminUsers() {
    if (!auth.currentUser) return [];
    const q = query(collection(db, 'users'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ uid: d.id, ...d.data() }));
  },

  async adminReviewReport(reportId, status, suspendUser = false) {
    if (!auth.currentUser) return null;
    try {
      return await callFn('reviewReport', { reportId, status, suspendUser });
    } catch {
      await updateDoc(doc(db, 'reports', String(reportId)), {
        status,
        reviewedBy: auth.currentUser.uid,
        updatedAt: serverTimestamp()
      });
      return { success: true, fallback: true };
    }
  },

  async adminManageUser(action, targetUid, userPayload) {
    if (!auth.currentUser) return null;
    try {
      return await callFn('adminManageUser', { action, targetUid, userPayload });
    } catch {
      if (action === 'create_profile' && userPayload) {
        const ref = doc(collection(db, 'users'));
        await setDoc(ref, {
          uid: ref.id,
          displayName: userPayload.displayName || 'SafeWalk User',
          phone: userPayload.phone || '',
          email: userPayload.email || '',
          rating: 5.0,
          ratingCount: 1,
          completedWalks: 0,
          availabilityStatus: 'online',
          accountStatus: 'active',
          discoverable: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
        return { success: true, uid: ref.id, fallback: true };
      }
      if (action === 'delete' && targetUid) {
        await deleteDoc(doc(db, 'users', String(targetUid)));
        return { success: true, fallback: true };
      }
      if ((action === 'suspend' || action === 'activate') && targetUid) {
        await updateDoc(doc(db, 'users', String(targetUid)), {
          accountStatus: action === 'suspend' ? 'suspended' : 'active',
          discoverable: action !== 'suspend',
          updatedAt: serverTimestamp()
        });
        return { success: true, fallback: true };
      }
      return null;
    }
  }
};

window.SafeWalkFirebase = SafeWalkFirebase;
window.dispatchEvent(new CustomEvent('safewalk:firebase-ready', { detail: SafeWalkFirebase }));
