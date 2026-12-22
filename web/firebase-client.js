// Firebase Web Client for SafeWalk (project: safewalk-safety-app)
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  sendPasswordResetEmail,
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
  serverTimestamp,
  Timestamp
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

  async verifyUserRole(user) {
    if (!user) return { isAdmin: false, profile: null };
    const tokenResult = await user.getIdTokenResult();
    let isAdmin = tokenResult.claims?.admin === true;
    let profile = null;
    try {
      const adminSnap = await getDoc(doc(db, 'admins', user.uid));
      if (adminSnap.exists() && adminSnap.data()?.active !== false) isAdmin = true;
    } catch (_) {}
    try {
      const uSnap = await getDoc(doc(db, 'users', user.uid));
      if (uSnap.exists()) {
        profile = { uid: uSnap.id, ...uSnap.data() };
        if (profile.role === 'admin') isAdmin = true;
      }
    } catch (_) {}
    return { isAdmin, profile };
  },

  async signIn(email, password) {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    const { isAdmin, profile } = await this.verifyUserRole(cred.user);
    return { user: cred.user, isAdmin, profile };
  },

  async register(email, password, displayName, age = 22) {
    const cleanName = (displayName || email.split('@')[0] || 'SafeWalk User').trim();
    const validAge = Math.max(18, Math.min(100, parseInt(age, 10) || 22));
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    if (cleanName) {
      await updateProfile(cred.user, { displayName: cleanName });
    }
    const baseUser = {
      uid: cred.user.uid,
      email: email.toLowerCase(),
      displayName: cleanName,
      age: validAge,
      ageEligibilityConfirmed: true,
      photoURL: null,
      emailVerified: cred.user.emailVerified,
      phoneVerified: false,
      rating: 0.0,
      ratingCount: 0,
      completedWalks: 0,
      walkingSpeed: 'moderate',
      preferredDistanceKm: 3,
      preferredTime: 'evening',
      preferredArea: 'mg_road',
      profileCompleted: false,
      availabilityStatus: 'online',
      accountStatus: 'active',
      discoverable: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    await setDoc(doc(db, 'users', cred.user.uid), baseUser, { merge: true });
    await setDoc(doc(db, 'userPreferences', cred.user.uid), {
      walkingSpeed: 'moderate',
      preferredDistanceKm: 3,
      preferredTime: 'evening',
      preferredArea: 'mg_road',
      updatedAt: serverTimestamp()
    }, { merge: true });
    // Self-registration NEVER creates an admin account
    return { user: cred.user, isAdmin: false, profile: baseUser };
  },

  async sendResetEmail(email) {
    await sendPasswordResetEmail(auth, email);
  },

  async signOut() {
    await fbSignOut(auth);
  },

  async loadMyProfile() {
    const u = auth.currentUser;
    if (!u) return null;
    const snap = await getDoc(doc(db, 'users', u.uid));
    return snap.exists() ? { uid: snap.id, ...snap.data() } : null;
  },

  async saveMyProfile(patch) {
    const u = auth.currentUser;
    if (!u) throw new Error('Sign in required.');
    const safePatch = {
      displayName: patch.displayName,
      phone: patch.phone || '',
      age: Math.max(18, Math.min(100, parseInt(patch.age, 10) || 22)),
      gender: patch.gender || '',
      photoURL: patch.photoURL || null,
      walkingSpeed: patch.walkingSpeed || 'moderate',
      preferredDistanceKm: Number(patch.preferredDistanceKm) || 3,
      preferredTime: patch.preferredTime || 'evening',
      preferredArea: patch.preferredArea || 'mg_road',
      preferredLocations: patch.preferredLocations || '',
      discoverable: patch.discoverable !== false,
      profileCompleted: true,
      updatedAt: serverTimestamp()
    };
    await updateDoc(doc(db, 'users', u.uid), safePatch);
    await setDoc(doc(db, 'userPreferences', u.uid), {
      walkingSpeed: safePatch.walkingSpeed,
      preferredDistanceKm: safePatch.preferredDistanceKm,
      preferredTime: safePatch.preferredTime,
      preferredArea: safePatch.preferredArea,
      updatedAt: serverTimestamp()
    }, { merge: true });
    if (safePatch.displayName) {
      await updateProfile(u, { displayName: safePatch.displayName });
    }
    return safePatch;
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
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ uid: d.id, ...d.data() }));
  },

  async sendPartnerRequest(toUid, toName, routeData) {
    const u = auth.currentUser;
    if (!u) throw new Error('Please sign in first.');
    if (toUid === u.uid) throw new Error('Cannot send request to yourself.');
    const existing = await getDocs(
      query(collection(db, 'partnerRequests'), where('fromUid', '==', u.uid), where('toUid', '==', toUid), where('status', '==', 'pending'))
    );
    if (!existing.empty) throw new Error('A pending request to this user already exists.');
    const ref = await addDoc(collection(db, 'partnerRequests'), {
      fromUid: u.uid,
      fromName: u.displayName || 'SafeWalk User',
      toUid,
      toName: toName || 'Walking Partner',
      routeData: routeData || null,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    await addDoc(collection(db, 'notifications', toUid, 'items'), {
      type: 'partner_request',
      title: 'New Walking Partner Request',
      body: `${u.displayName || 'A nearby walker'} wants to walk together.`,
      fromUid: u.uid,
      read: false,
      createdAt: serverTimestamp()
    }).catch(() => {});
    return { requestId: ref.id };
  },

  async loadPartnerRequests() {
    const u = auth.currentUser;
    if (!u) return { incoming: [], outgoing: [] };
    const [inSnap, outSnap] = await Promise.all([
      getDocs(query(collection(db, 'partnerRequests'), where('toUid', '==', u.uid), limit(30))),
      getDocs(query(collection(db, 'partnerRequests'), where('fromUid', '==', u.uid), limit(30)))
    ]);
    return {
      incoming: inSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      outgoing: outSnap.docs.map((d) => ({ id: d.id, ...d.data() }))
    };
  },

  async respondPartnerRequest(requestId, status, otherUid) {
    const u = auth.currentUser;
    if (!u) return;
    await updateDoc(doc(db, 'partnerRequests', requestId), {
      status,
      updatedAt: serverTimestamp()
    });
    if (otherUid) {
      await addDoc(collection(db, 'notifications', otherUid, 'items'), {
        type: status === 'accepted' ? 'request_accepted' : 'request_rejected',
        title: status === 'accepted' ? 'Partner Request Accepted' : 'Partner Request Declined',
        body: `${u.displayName || 'A walker'} ${status} your walking request.`,
        fromUid: u.uid,
        read: false,
        createdAt: serverTimestamp()
      }).catch(() => {});
    }
  },

  async startWalkingSession({ partnerUid, partnerName, originName, destinationName, distanceKm, durationMin }) {
    const u = auth.currentUser;
    if (!u) throw new Error('Sign in required.');
    const participantUids = partnerUid && partnerUid !== u.uid ? [u.uid, partnerUid] : [u.uid];
    const ref = await addDoc(collection(db, 'walkingSessions'), {
      initiatorUid: u.uid,
      initiatorName: u.displayName || 'SafeWalk User',
      partnerUid: partnerUid || '',
      partnerName: partnerName || 'Solo Safe Walk',
      participantUids,
      originName,
      destinationName,
      distanceKm: Number(distanceKm) || 0,
      durationMinutes: Number(durationMin) || 0,
      status: 'active',
      flagged: false,
      startedAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    if (partnerUid && partnerUid !== u.uid) {
      const expiresAt = Timestamp.fromMillis(Date.now() + 3 * 3600 * 1000);
      await setDoc(doc(db, 'locationSharingGrants', `${u.uid}_${partnerUid}`), {
        granterUid: u.uid,
        granteeUid: partnerUid,
        sessionId: ref.id,
        active: true,
        expiresAt,
        updatedAt: serverTimestamp()
      });
    }
    return { sessionId: ref.id };
  },

  async endWalkingSession(session) {
    const u = auth.currentUser;
    if (!u || !session?.id) return;
    await updateDoc(doc(db, 'walkingSessions', session.id), {
      status: 'completed',
      endedAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    const historyPayload = {
      sessionId: session.id,
      uid: u.uid,
      partnerUid: session.partnerUid || '',
      partnerName: session.partnerName || 'Solo Walk',
      originName: session.originName || '',
      destinationName: session.destinationName || '',
      distanceKm: Number(session.distanceKm) || 0,
      durationMinutes: Number(session.durationMinutes) || 0,
      status: 'completed',
      completedAt: serverTimestamp()
    };
    await setDoc(doc(db, 'walkingHistory', u.uid, 'sessions', session.id), historyPayload);
    if (session.partnerUid && session.partnerUid !== u.uid) {
      await deleteDoc(doc(db, 'locationSharingGrants', `${u.uid}_${session.partnerUid}`)).catch(() => {});
    }
  },

  async loadWalkingHistory() {
    const u = auth.currentUser;
    if (!u) return [];
    const snap = await getDocs(query(collection(db, 'walkingHistory', u.uid, 'sessions'), limit(30)));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  },

  subscribeActiveSessions(cb) {
    const u = auth.currentUser;
    if (!u) return () => {};
    const q = query(
      collection(db, 'walkingSessions'),
      where('participantUids', 'array-contains', u.uid),
      limit(10)
    );
    return onSnapshot(q, (snap) => {
      cb(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    }, () => {});
  },

  async sendFriendRequestByEmail(email) {
    const u = auth.currentUser;
    if (!u) throw new Error('Sign in required.');
    const snap = await getDocs(query(collection(db, 'users'), where('email', '==', email.trim().toLowerCase()), limit(1)));
    if (snap.empty) throw new Error('No registered SafeWalk user found with that email.');
    const target = snap.docs[0];
    if (target.id === u.uid) throw new Error('Cannot send friend request to yourself.');
    await addDoc(collection(db, 'friendRequests'), {
      fromUid: u.uid,
      fromName: u.displayName || 'SafeWalk User',
      toUid: target.id,
      toName: target.data().displayName || email,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    return target.data().displayName || email;
  },

  async loadFriendsAndRequests() {
    const u = auth.currentUser;
    if (!u) return { friends: [], incoming: [], grants: [] };
    const [frSnap, reqSnap, grantsSnap] = await Promise.all([
      getDocs(query(collection(db, 'friendships'), where('uids', 'array-contains', u.uid), limit(30))),
      getDocs(query(collection(db, 'friendRequests'), where('toUid', '==', u.uid), where('status', '==', 'pending'), limit(25))),
      getDocs(query(collection(db, 'locationSharingGrants'), where('granterUid', '==', u.uid), limit(25)))
    ]);
    return {
      friends: frSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      incoming: reqSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      grants: grantsSnap.docs.map((d) => ({ id: d.id, ...d.data() }))
    };
  },

  async respondFriendRequest(reqId, fromUid, fromName, status) {
    const u = auth.currentUser;
    if (!u) return;
    await updateDoc(doc(db, 'friendRequests', reqId), { status, updatedAt: serverTimestamp() });
    if (status === 'accepted') {
      const sorted = [u.uid, fromUid].sort();
      await setDoc(doc(db, 'friendships', `${sorted[0]}_${sorted[1]}`), {
        uids: sorted,
        names: { [u.uid]: u.displayName || 'User', [fromUid]: fromName || 'Friend' },
        createdAt: serverTimestamp()
      });
    }
  },

  async removeFriend(friendshipId) {
    await deleteDoc(doc(db, 'friendships', friendshipId));
  },

  async toggleLocationShare(targetUid, active) {
    const u = auth.currentUser;
    if (!u) return;
    const grantId = `${u.uid}_${targetUid}`;
    if (!active) {
      await deleteDoc(doc(db, 'locationSharingGrants', grantId)).catch(() => {});
      return false;
    }
    await setDoc(doc(db, 'locationSharingGrants', grantId), {
      granterUid: u.uid,
      granteeUid: targetUid,
      active: true,
      expiresAt: Timestamp.fromMillis(Date.now() + 2 * 3600 * 1000),
      updatedAt: serverTimestamp()
    });
    return true;
  },

  async loadTrustedContacts() {
    const u = auth.currentUser;
    if (!u) return [];
    const snap = await getDocs(collection(db, 'trustedContacts', u.uid, 'contacts'));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  },

  async saveTrustedContact(contactId, payload) {
    const u = auth.currentUser;
    if (!u) throw new Error('Sign in required.');
    const ref = contactId
      ? doc(db, 'trustedContacts', u.uid, 'contacts', contactId)
      : doc(collection(db, 'trustedContacts', u.uid, 'contacts'));
    await setDoc(ref, {
      name: payload.name,
      phone: payload.phone,
      relationship: payload.relationship || 'Family',
      updatedAt: serverTimestamp()
    }, { merge: true });
    return ref.id;
  },

  async deleteTrustedContact(contactId) {
    const u = auth.currentUser;
    if (!u) return;
    await deleteDoc(doc(db, 'trustedContacts', u.uid, 'contacts', contactId));
  },

  async loadBusStopReviews() {
    if (!auth.currentUser) return [];
    const snap = await getDocs(query(collection(db, 'locationRatings'), limit(40)));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  },

  async submitBusStopReview({ stopName, category = 'bus_stop', rating, reviewText }) {
    const u = auth.currentUser;
    if (!u) throw new Error('Sign in required.');
    const ref = await addDoc(collection(db, 'locationRatings'), {
      spotName: stopName,
      category,
      rating: Math.min(5, Math.max(1, Number(rating) || 4)),
      review: reviewText,
      authorUid: u.uid,
      authorName: u.displayName || 'SafeWalk User',
      createdAt: serverTimestamp()
    });
    return ref.id;
  },

  async submitPartnerRating({ targetUid, targetName, rating, comment, sessionId }) {
    const u = auth.currentUser;
    if (!u) throw new Error('Sign in required.');
    const ref = await addDoc(collection(db, 'user_ratings'), {
      fromUid: u.uid,
      fromName: u.displayName || 'SafeWalk User',
      toUid: targetUid || 'unknown',
      toName: targetName || 'Partner',
      sessionId: sessionId || '',
      rating: Math.min(5, Math.max(1, Number(rating) || 5)),
      comment: comment || '',
      createdAt: serverTimestamp()
    });
    return ref.id;
  },

  subscribeNotifications(cb) {
    const u = auth.currentUser;
    if (!u) return () => {};
    const q = query(collection(db, 'notifications', u.uid, 'items'), limit(25));
    return onSnapshot(q, (snap) => {
      cb(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    }, () => {});
  },

  async markAllNotificationsRead(ids) {
    const u = auth.currentUser;
    if (!u || !Array.isArray(ids)) return;
    await Promise.all(
      ids.map((id) =>
        updateDoc(doc(db, 'notifications', u.uid, 'items', id), {
          read: true,
          readAt: serverTimestamp()
        }).catch(() => {})
      )
    );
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

  async triggerSOS(lat, lng, accuracy = 15, contacts = [], session = null) {
    const u = auth.currentUser;
    if (!u) return null;
    const ref = await addDoc(collection(db, 'emergencyAlerts'), {
      uid: u.uid,
      displayName: u.displayName || 'SafeWalk User',
      lat,
      lng,
      accuracy,
      sessionId: session?.id || null,
      routeSummary: session ? `${session.originName} -> ${session.destinationName}` : null,
      notifiedContacts: contacts.map((c) => c.name),
      status: 'active',
      createdAt: serverTimestamp()
    });
    return { alertId: ref.id, storedInFirestore: true };
  },

  subscribeReports(cb) {
    if (!auth.currentUser) return () => {};
    const q = query(collection(db, 'reports'), orderBy('createdAt', 'desc'), limit(40));
    return onSnapshot(q, (snap) => {
      cb(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    }, () => {});
  },

  async loadAdminUsers() {
    if (!auth.currentUser) return [];
    const q = query(collection(db, 'users'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ uid: d.id, ...d.data() }));
  },

  async loadAdminSessions() {
    if (!auth.currentUser) return [];
    const snap = await getDocs(query(collection(db, 'walkingSessions'), limit(50)));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  },

  async updateAdminSession(sessionId, patch) {
    await updateDoc(doc(db, 'walkingSessions', sessionId), {
      ...patch,
      updatedAt: serverTimestamp()
    });
  },

  async loadAdminEmergencyAlerts() {
    if (!auth.currentUser) return [];
    const snap = await getDocs(query(collection(db, 'emergencyAlerts'), limit(40)));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  },

  async updateEmergencyAlertStatus(alertId, status) {
    await updateDoc(doc(db, 'emergencyAlerts', alertId), {
      status,
      resolvedAt: status === 'resolved' ? serverTimestamp() : null
    });
  },

  async adminDeleteReview(reviewId) {
    await deleteDoc(doc(db, 'locationRatings', reviewId));
  },

  async loadMatchingWeights() {
    const snap = await getDoc(doc(db, 'applicationSettings', 'matchingWeights'));
    return snap.exists() ? snap.data() : null;
  },

  async saveMatchingWeights(weights) {
    await setDoc(doc(db, 'applicationSettings', 'matchingWeights'), {
      ...weights,
      updatedAt: serverTimestamp()
    }, { merge: true });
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
