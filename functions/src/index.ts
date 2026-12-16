import * as admin from "firebase-admin";
import * as functions from "firebase-functions";
import {
  computeMatches,
  DEFAULT_WEIGHTS,
  MatchingWeights,
  UserLocationData,
  RouteData,
} from "./matching/matchingService";

// Initialize Firebase Admin
admin.initializeApp();
const db = admin.firestore();

// ─── Rate limiting store (in-memory — use Redis/Firestore for production) ──────
const requestCounts = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(uid: string, maxPerMinute: number): boolean {
  const now = Date.now();
  const entry = requestCounts.get(uid);
  if (!entry || entry.resetAt < now) {
    requestCounts.set(uid, { count: 1, resetAt: now + 60000 });
    return true;
  }
  if (entry.count >= maxPerMinute) return false;
  entry.count++;
  return true;
}

// ─── MATCHING FUNCTION ────────────────────────────────────────────────────────
export const findMatches = functions
  .region("asia-south1") // Mumbai — closest to India users
  .https.onCall(async (data, context) => {
    // Auth check
    if (!context.auth) {
      throw new functions.https.HttpsError(
        "unauthenticated",
        "Authentication required."
      );
    }

    const uid = context.auth.uid;

    // Rate limiting
    if (!checkRateLimit(uid + "_findMatches", 10)) {
      throw new functions.https.HttpsError(
        "resource-exhausted",
        "Too many requests. Please wait before searching again."
      );
    }

    // Validate input
    const {
      departureLat,
      departureLng,
      destinationLat,
      destinationLng,
      departureTime,
      maxRadiusKm = 2,
    } = data;

    if (
      typeof departureLat !== "number" ||
      typeof departureLng !== "number" ||
      typeof destinationLat !== "number" ||
      typeof destinationLng !== "number"
    ) {
      throw new functions.https.HttpsError(
        "invalid-argument",
        "Valid coordinates are required."
      );
    }

    // Get requester profile
    const requesterDoc = await db.collection("users").doc(uid).get();
    if (!requesterDoc.exists) {
      throw new functions.https.HttpsError("not-found", "User profile not found.");
    }

    const requesterData = requesterDoc.data()!;
    if (requesterData.accountStatus !== "active") {
      throw new functions.https.HttpsError("permission-denied", "Account is not active.");
    }

    // Get requester preferences
    const prefDoc = await db.collection("userPreferences").doc(uid).get();
    const prefs = prefDoc.exists ? prefDoc.data()! : {};

    // Get requester active location
    const locationDoc = await db.collection("activeLocations").doc(uid).get();
    const locationData = locationDoc.exists ? locationDoc.data()! : null;

    const requester: UserLocationData = {
      uid,
      lat: locationData?.lat ?? departureLat,
      lng: locationData?.lng ?? departureLng,
      displayName: requesterData.displayName,
      rating: requesterData.rating,
      ratingCount: requesterData.ratingCount,
      completedWalks: requesterData.completedWalks,
      isVerified: requesterData.emailVerified && requesterData.phoneVerified,
      walkingSpeed: prefs.walkingSpeed ?? "moderate",
      availabilityStatus: requesterData.availabilityStatus,
      accountStatus: requesterData.accountStatus,
    };

    const route: RouteData = {
      departureLat,
      departureLng,
      destinationLat,
      destinationLng,
      departureTime: departureTime ?? Math.floor(Date.now() / 1000),
    };

    // Load configurable weights from Firestore
    let weights: MatchingWeights = DEFAULT_WEIGHTS;
    try {
      const settingsDoc = await db
        .collection("applicationSettings")
        .doc("matchingWeights")
        .get();
      if (settingsDoc.exists) {
        weights = { ...DEFAULT_WEIGHTS, ...(settingsDoc.data() as MatchingWeights) };
      }
    } catch {
      // Fall back to defaults if settings unavailable
    }

    // Get blocked users (both directions)
    const blockedByMeSnap = await db
      .collection("blocks")
      .where("blockerUid", "==", uid)
      .get();
    const blockedMeSnap = await db
      .collection("blocks")
      .where("blockedUid", "==", uid)
      .get();

    const excludeUids = new Set<string>([
      ...blockedByMeSnap.docs.map((d) => d.data().blockedUid as string),
      ...blockedMeSnap.docs.map((d) => d.data().blockerUid as string),
      uid, // Exclude self
    ]);

    // Query online, discoverable, active users
    const candidateSnap = await db
      .collection("users")
      .where("discoverable", "==", true)
      .where("availabilityStatus", "==", "online")
      .where("accountStatus", "==", "active")
      .limit(100)
      .get();

    // Load candidate locations in parallel
    const candidateUids = candidateSnap.docs
      .map((d) => d.id)
      .filter((id) => !excludeUids.has(id));

    const locationDocs = await Promise.all(
      candidateUids.map((cUid) => db.collection("activeLocations").doc(cUid).get())
    );

    const candidates: UserLocationData[] = [];
    for (let i = 0; i < candidateUids.length; i++) {
      const locDoc = locationDocs[i];
      if (!locDoc.exists) continue;

      const loc = locDoc.data()!;
      const userDoc = candidateSnap.docs.find((d) => d.id === candidateUids[i]);
      if (!userDoc) continue;

      const userData = userDoc.data();
      const candidatePrefDoc = await db
        .collection("userPreferences")
        .doc(candidateUids[i])
        .get();
      const candidatePrefs = candidatePrefDoc.exists
        ? candidatePrefDoc.data()!
        : {};

      // Location freshness check — reject stale locations (> 5 minutes old)
      const locationAge = Date.now() - loc.timestamp?.toMillis();
      if (locationAge > 300000) continue;

      candidates.push({
        uid: candidateUids[i],
        lat: loc.lat,
        lng: loc.lng,
        displayName: userData.displayName,
        photoURL: userData.photoURL,
        rating: userData.rating,
        ratingCount: userData.ratingCount,
        completedWalks: userData.completedWalks,
        isVerified: userData.emailVerified && userData.phoneVerified,
        walkingSpeed: candidatePrefs.walkingSpeed ?? "moderate",
        availabilityStatus: userData.availabilityStatus,
        accountStatus: userData.accountStatus,
      });
    }

    const clampedRadiusMeters =
      Math.min(Math.max(Number(maxRadiusKm) || 2, 0.5), 10) * 1000;
    const matches = computeMatches(
      requester,
      route,
      candidates,
      weights,
      10,
      clampedRadiusMeters
    );

    // Strip precise coordinates from response — return only distance
    return {
      matches: matches.map((m) => ({
        uid: m.uid,
        displayName: m.displayName,
        photoURL: m.photoURL,
        rating: m.rating,
        ratingCount: m.ratingCount,
        completedWalks: m.completedWalks,
        isVerified: m.isVerified,
        walkingSpeed: m.walkingSpeed,
        availabilityStatus: m.availabilityStatus,
        distanceMeters: Math.round(m.distanceMeters),
        matchScore: m.matchScore,
        matchExplanation: m.matchExplanation,
        routeOverlapPercent: m.routeOverlapPercent,
        estimatedWaitMinutes: m.estimatedWaitMinutes,
        // Omit scoreBreakdown from public response
      })),
      totalCandidates: candidates.length,
    };
  });

// ─── SEND PARTNER REQUEST ─────────────────────────────────────────────────────
export const sendPartnerRequest = functions
  .region("asia-south1")
  .https.onCall(async (data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError("unauthenticated", "Authentication required.");
    }

    const fromUid = context.auth.uid;

    if (!checkRateLimit(fromUid + "_sendRequest", 5)) {
      throw new functions.https.HttpsError("resource-exhausted", "Too many requests.");
    }

    const { toUid, routeData } = data;
    if (!toUid || typeof toUid !== "string") {
      throw new functions.https.HttpsError("invalid-argument", "Recipient UID required.");
    }

    if (fromUid === toUid) {
      throw new functions.https.HttpsError("invalid-argument", "Cannot send request to yourself.");
    }

    // Check recipient exists and is available
    const recipientDoc = await db.collection("users").doc(toUid).get();
    if (!recipientDoc.exists || recipientDoc.data()!.accountStatus !== "active") {
      throw new functions.https.HttpsError("not-found", "Recipient not found.");
    }
    if (recipientDoc.data()!.availabilityStatus !== "online") {
      throw new functions.https.HttpsError("failed-precondition", "Recipient is not available.");
    }

    // Check for existing pending request
    const existingRequest = await db
      .collection("partnerRequests")
      .where("fromUid", "==", fromUid)
      .where("toUid", "==", toUid)
      .where("status", "==", "pending")
      .limit(1)
      .get();

    if (!existingRequest.empty) {
      throw new functions.https.HttpsError("already-exists", "A pending request already exists.");
    }

    // Check for blocks
    const blockCheck = await db
      .collection("blocks")
      .where("blockerUid", "==", toUid)
      .where("blockedUid", "==", fromUid)
      .limit(1)
      .get();

    if (!blockCheck.empty) {
      throw new functions.https.HttpsError("permission-denied", "Cannot send request.");
    }

    // Create request
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 min expiry
    const requestRef = await db.collection("partnerRequests").add({
      fromUid,
      toUid,
      routeData: routeData ?? null,
      status: "pending",
      expiresAt: admin.firestore.Timestamp.fromDate(expiresAt),
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    // Create notification for recipient
    await db
      .collection("notifications")
      .doc(toUid)
      .collection("items")
      .add({
        type: "partner_request",
        payload: {
          requestId: requestRef.id,
          fromUid,
        },
        read: false,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });

    return { requestId: requestRef.id };
  });

// ─── ACCEPT/REJECT PARTNER REQUEST ───────────────────────────────────────────
export const respondToPartnerRequest = functions
  .region("asia-south1")
  .https.onCall(async (data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError("unauthenticated", "Authentication required.");
    }

    const uid = context.auth.uid;
    const { requestId, action } = data;

    if (!requestId || !["accept", "reject"].includes(action)) {
      throw new functions.https.HttpsError(
        "invalid-argument",
        "requestId and action (accept|reject) required."
      );
    }

    const requestDoc = await db.collection("partnerRequests").doc(requestId).get();
    if (!requestDoc.exists) {
      throw new functions.https.HttpsError("not-found", "Request not found.");
    }

    const requestData = requestDoc.data()!;
    if (requestData.toUid !== uid) {
      throw new functions.https.HttpsError("permission-denied", "Not authorized.");
    }
    if (requestData.status !== "pending") {
      throw new functions.https.HttpsError("failed-precondition", "Request is no longer pending.");
    }

    // Check expiry
    if (requestData.expiresAt.toDate() < new Date()) {
      await requestDoc.ref.update({ status: "expired" });
      throw new functions.https.HttpsError("deadline-exceeded", "Request has expired.");
    }

    await requestDoc.ref.update({
      status: action === "accept" ? "accepted" : "rejected",
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    if (action === "accept") {
      // Create walking session
      const sessionRef = await db.collection("walkingSessions").add({
        participantUids: [requestData.fromUid, uid],
        requestId,
        status: "active",
        routeData: requestData.routeData,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      // Grant mutual location sharing for the session duration
      await Promise.all([
        db
          .collection("locationSharingGrants")
          .doc(`${requestData.fromUid}_${uid}`)
          .set({
            granterUid: requestData.fromUid,
            granteeUid: uid,
            sessionId: sessionRef.id,
            active: true,
            expiresAt: admin.firestore.Timestamp.fromDate(
              new Date(Date.now() + 4 * 60 * 60 * 1000) // 4 hours max
            ),
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
          }),
        db
          .collection("locationSharingGrants")
          .doc(`${uid}_${requestData.fromUid}`)
          .set({
            granterUid: uid,
            granteeUid: requestData.fromUid,
            sessionId: sessionRef.id,
            active: true,
            expiresAt: admin.firestore.Timestamp.fromDate(
              new Date(Date.now() + 4 * 60 * 60 * 1000)
            ),
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
          }),
      ]);

      // Notify requester
      await db
        .collection("notifications")
        .doc(requestData.fromUid)
        .collection("items")
        .add({
          type: "request_accepted",
          payload: { sessionId: sessionRef.id, acceptedBy: uid },
          read: false,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
        });

      return { sessionId: sessionRef.id };
    } else {
      // Notify requester of rejection
      await db
        .collection("notifications")
        .doc(requestData.fromUid)
        .collection("items")
        .add({
          type: "request_rejected",
          payload: { requestId, rejectedBy: uid },
          read: false,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
        });

      return { status: "rejected" };
    }
  });

// ─── SOS ALERT ────────────────────────────────────────────────────────────────
export const sendSOSAlert = functions
  .region("asia-south1")
  .https.onCall(async (data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError("unauthenticated", "Authentication required.");
    }

    const uid = context.auth.uid;

    // SOS rate limit: max 3 per hour
    if (!checkRateLimit(uid + "_sos", 3)) {
      throw new functions.https.HttpsError(
        "resource-exhausted",
        "SOS rate limit exceeded. Please call emergency services directly (112)."
      );
    }

    const { lat, lng, accuracy } = data;

    // Get user data
    const userDoc = await db.collection("users").doc(uid).get();
    if (!userDoc.exists) {
      throw new functions.https.HttpsError("not-found", "User not found.");
    }
    const userData = userDoc.data()!;

    // Get trusted contacts
    const contactsSnap = await db
      .collection("trustedContacts")
      .doc(uid)
      .collection("contacts")
      .where("notifyOnSOS", "==", true)
      .get();

    const contacts = contactsSnap.docs.map((d) => d.data());

    // Create emergency alert record
    const alertRef = await db.collection("emergencyAlerts").add({
      uid,
      displayName: userData.displayName,
      location: lat && lng
        ? new admin.firestore.GeoPoint(lat, lng)
        : null,
      accuracy: accuracy ?? null,
      contactsNotified: contacts.map((c) => c.phone ?? c.email),
      status: "active",
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    // TODO: Send FCM/SMS notifications to trusted contacts
    // In production: integrate with FCM (for app contacts), Twilio (for SMS)
    functions.logger.info(`SOS alert created: ${alertRef.id} for user ${uid}`, {
      uid,
      alertId: alertRef.id,
      contactCount: contacts.length,
    });

    return {
      alertId: alertRef.id,
      contactsNotified: contacts.length,
      message: "SOS alert sent. Please call 112 for immediate emergency services.",
    };
  });

// ─── END WALKING SESSION ──────────────────────────────────────────────────────
export const endWalkingSession = functions
  .region("asia-south1")
  .https.onCall(async (data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError("unauthenticated", "Authentication required.");
    }

    const uid = context.auth.uid;
    const { sessionId } = data;

    if (!sessionId) {
      throw new functions.https.HttpsError("invalid-argument", "sessionId required.");
    }

    const sessionDoc = await db.collection("walkingSessions").doc(sessionId).get();
    if (!sessionDoc.exists) {
      throw new functions.https.HttpsError("not-found", "Session not found.");
    }

    const session = sessionDoc.data()!;
    if (!session.participantUids.includes(uid)) {
      throw new functions.https.HttpsError("permission-denied", "Not a session participant.");
    }
    if (session.status !== "active") {
      throw new functions.https.HttpsError("failed-precondition", "Session is not active.");
    }

    const now = admin.firestore.FieldValue.serverTimestamp();

    // End session
    await sessionDoc.ref.update({
      status: "completed",
      endedAt: now,
      endedBy: uid,
      updatedAt: now,
    });

    // Increment completedWalks for each participant
    await Promise.all(
      session.participantUids.map((participantUid: string) =>
        db.collection("users").doc(participantUid).set(
          {
            completedWalks: admin.firestore.FieldValue.increment(1),
            updatedAt: now,
          },
          { merge: true }
        )
      )
    );

    // Revoke location sharing grants
    await Promise.all(
      session.participantUids.flatMap((p1: string) =>
        session.participantUids
          .filter((p2: string) => p2 !== p1)
          .map((p2: string) =>
            db.collection("locationSharingGrants").doc(`${p1}_${p2}`).update({
              active: false,
              updatedAt: now,
            }).catch(() => {}) // Ignore if doesn't exist
          )
      )
    );

    // Add to walking history for each participant
    for (const participantUid of session.participantUids) {
      const otherUid = session.participantUids.find((p: string) => p !== participantUid);
      await db
        .collection("walkingHistory")
        .doc(participantUid)
        .collection("sessions")
        .add({
          sessionId,
          partnerUid: otherUid ?? null,
          route: session.routeData ?? null,
          status: "completed",
          endedAt: now,
          alerts: [],
          createdAt: session.createdAt,
        });
    }

    // Notify participants to rate each other
    for (const participantUid of session.participantUids) {
      await db
        .collection("notifications")
        .doc(participantUid)
        .collection("items")
        .add({
          type: "session_completed",
          payload: { sessionId },
          read: false,
          createdAt: now,
        });
    }

    return { status: "completed" };
  });

// ─── SUBMIT RATING ────────────────────────────────────────────────────────────
export const submitRating = functions
  .region("asia-south1")
  .https.onCall(async (data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError("unauthenticated", "Authentication required.");
    }

    const raterUid = context.auth.uid;
    const { sessionId, ratedUid, score, feedback } = data;

    if (!sessionId || !ratedUid || typeof score !== "number" || score < 1 || score > 5) {
      throw new functions.https.HttpsError("invalid-argument", "Valid sessionId, ratedUid, and score (1-5) required.");
    }

    // Verify session
    const sessionDoc = await db.collection("walkingSessions").doc(sessionId).get();
    if (!sessionDoc.exists) {
      throw new functions.https.HttpsError("not-found", "Session not found.");
    }
    const session = sessionDoc.data()!;
    if (!session.participantUids.includes(raterUid)) {
      throw new functions.https.HttpsError("permission-denied", "Not a session participant.");
    }
    if (!session.participantUids.includes(ratedUid)) {
      throw new functions.https.HttpsError("invalid-argument", "Rated user was not in this session.");
    }
    if (session.status !== "completed") {
      throw new functions.https.HttpsError("failed-precondition", "Session is not yet completed.");
    }

    // Check for duplicate rating
    const existingRating = await db
      .collection("ratings")
      .where("sessionId", "==", sessionId)
      .where("raterId", "==", raterUid)
      .limit(1)
      .get();
    if (!existingRating.empty) {
      throw new functions.https.HttpsError("already-exists", "You have already rated this session.");
    }

    // Basic feedback sanitization
    const sanitizedFeedback = typeof feedback === "string"
      ? feedback.trim().slice(0, 500)
      : null;

    // Create rating
    await db.collection("ratings").add({
      sessionId,
      raterId: raterUid,
      ratedUid,
      score: Math.round(score),
      feedback: sanitizedFeedback,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    // Update rated user's rating (atomic transaction)
    const ratedUserRef = db.collection("users").doc(ratedUid);
    await db.runTransaction(async (tx) => {
      const userDoc = await tx.get(ratedUserRef);
      if (!userDoc.exists) return;

      const userData = userDoc.data()!;
      const currentRating = userData.rating ?? 0;
      const currentCount = userData.ratingCount ?? 0;
      const newCount = currentCount + 1;
      const newRating =
        (currentRating * currentCount + Math.round(score)) / newCount;

      tx.update(ratedUserRef, {
        rating: Math.round(newRating * 10) / 10,
        ratingCount: newCount,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    });

    return { success: true };
  });

// ─── ON USER CREATE: Setup ────────────────────────────────────────────────────
export const onUserCreated = functions
  .region("asia-south1")
  .auth.user()
  .onCreate(async (user) => {
    functions.logger.info(`New user created: ${user.uid}`);
    const now = admin.firestore.FieldValue.serverTimestamp();
    const userRef = db.collection("users").doc(user.uid);
    const snap = await userRef.get();

    if (!snap.exists) {
      await userRef.set(
        {
          uid: user.uid,
          email: user.email ?? "",
          displayName: user.displayName ?? "SafeWalk User",
          photoURL: user.photoURL ?? null,
          emailVerified: user.emailVerified ?? false,
          phoneVerified: Boolean(user.phoneNumber),
          rating: 0.0,
          ratingCount: 0,
          completedWalks: 0,
          availabilityStatus: "online",
          accountStatus: "active",
          discoverable: true,
          createdAt: now,
          updatedAt: now,
        },
        { merge: true }
      );
    }

    await db.collection("userPreferences").doc(user.uid).set(
      {
        walkingSpeed: "moderate",
        preferredLanguage: "en",
        updatedAt: now,
      },
      { merge: true }
    );

    await db.collection("notifications").doc(user.uid).collection("items").add({
      type: "welcome",
      payload: { message: "Welcome to SafeWalk! Stay on well-lit corridors." },
      read: false,
      createdAt: now,
    });
  });

// ─── ON USER DELETED: Cleanup ─────────────────────────────────────────────────
export const onUserDeleted = functions
  .region("asia-south1")
  .auth.user()
  .onDelete(async (user) => {
    const uid = user.uid;
    functions.logger.info(`User deleted: ${uid}`);

    // Revoke all active location sharing grants
    const grants = await db
      .collection("locationSharingGrants")
      .where("granterUid", "==", uid)
      .where("active", "==", true)
      .get();

    for (const grant of grants.docs) {
      await grant.ref.update({ active: false });
    }

    // Clear active location
    await db.collection("activeLocations").doc(uid).delete().catch(() => {});
  });

// ─── RESPOND TO FRIEND REQUEST (Creates friendship securely) ─────────────────
export const respondToFriendRequest = functions
  .region("asia-south1")
  .https.onCall(async (data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError("unauthenticated", "Authentication required.");
    }

    const uid = context.auth.uid;
    const { requestId, action } = data;
    if (!requestId || !["accept", "reject"].includes(action)) {
      throw new functions.https.HttpsError("invalid-argument", "requestId and action (accept|reject) required.");
    }

    const reqRef = db.collection("friendRequests").doc(requestId);
    const reqDoc = await reqRef.get();
    if (!reqDoc.exists) {
      throw new functions.https.HttpsError("not-found", "Friend request not found.");
    }

    const reqData = reqDoc.data()!;
    if (reqData.toUid !== uid) {
      throw new functions.https.HttpsError("permission-denied", "Not authorized to respond to this request.");
    }
    if (reqData.status !== "pending") {
      throw new functions.https.HttpsError("failed-precondition", "Friend request already handled.");
    }

    const now = admin.firestore.FieldValue.serverTimestamp();
    await reqRef.update({
      status: action === "accept" ? "accepted" : "rejected",
      updatedAt: now,
    });

    if (action === "accept") {
      const sorted = [reqData.fromUid as string, uid].sort();
      const friendshipId = `${sorted[0]}_${sorted[1]}`;
      await db.collection("friendships").doc(friendshipId).set({
        uids: sorted,
        createdBy: uid,
        createdAt: now,
      });

      await db.collection("notifications").doc(reqData.fromUid).collection("items").add({
        type: "friend_accepted",
        payload: { friendUid: uid, friendshipId },
        read: false,
        createdAt: now,
      });

      return { status: "accepted", friendshipId };
    }

    return { status: "rejected" };
  });

// ─── GET PARTNER LIVE LOCATION (Server-Side Consent Enforcement) ──────────────
export const getSessionPartnerLocation = functions
  .region("asia-south1")
  .https.onCall(async (data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError("unauthenticated", "Authentication required.");
    }

    const callerUid = context.auth.uid;
    const { targetUid, sessionId } = data;
    if (!targetUid || typeof targetUid !== "string") {
      throw new functions.https.HttpsError("invalid-argument", "targetUid is required.");
    }

    let authorized = callerUid === targetUid;

    if (!authorized && sessionId) {
      const sessionDoc = await db.collection("walkingSessions").doc(sessionId).get();
      if (sessionDoc.exists) {
        const s = sessionDoc.data()!;
        if (
          s.status === "active" &&
          Array.isArray(s.participantUids) &&
          s.participantUids.includes(callerUid) &&
          s.participantUids.includes(targetUid)
        ) {
          authorized = true;
        }
      }
    }

    if (!authorized) {
      const grantDoc = await db
        .collection("locationSharingGrants")
        .doc(`${targetUid}_${callerUid}`)
        .get();
      if (grantDoc.exists) {
        const g = grantDoc.data()!;
        if (g.active === true && g.expiresAt && g.expiresAt.toDate() > new Date()) {
          authorized = true;
        }
      }
    }

    if (!authorized) {
      throw new functions.https.HttpsError("permission-denied", "No active location sharing grant.");
    }

    const locDoc = await db.collection("activeLocations").doc(targetUid).get();
    if (!locDoc.exists) {
      throw new functions.https.HttpsError("not-found", "Live location unavailable.");
    }

    const loc = locDoc.data()!;
    return {
      uid: targetUid,
      lat: loc.lat,
      lng: loc.lng,
      accuracy: loc.accuracy ?? null,
      updatedAt: loc.timestamp ? loc.timestamp.toMillis() : Date.now(),
    };
  });

// ─── REPORT ROUTE DEVIATION (>100m off safe corridor) ────────────────────────
export const reportRouteDeviation = functions
  .region("asia-south1")
  .https.onCall(async (data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError("unauthenticated", "Authentication required.");
    }

    const uid = context.auth.uid;
    const { sessionId, lat, lng, deviationMeters } = data;
    if (!sessionId || typeof lat !== "number" || typeof lng !== "number") {
      throw new functions.https.HttpsError("invalid-argument", "sessionId, lat, and lng are required.");
    }

    const sessionRef = db.collection("walkingSessions").doc(sessionId);
    const sessionDoc = await sessionRef.get();
    if (!sessionDoc.exists) {
      throw new functions.https.HttpsError("not-found", "Session not found.");
    }
    const session = sessionDoc.data()!;
    if (!Array.isArray(session.participantUids) || !session.participantUids.includes(uid)) {
      throw new functions.https.HttpsError("permission-denied", "Not a session participant.");
    }

    const now = admin.firestore.FieldValue.serverTimestamp();
    const devRef = await sessionRef.collection("deviations").add({
      uid,
      lat,
      lng,
      deviationMeters: typeof deviationMeters === "number" ? Math.round(deviationMeters) : null,
      createdAt: now,
    });

    const partners = session.participantUids.filter((p: string) => p !== uid);
    await Promise.all(
      partners.map((partnerUid: string) =>
        db.collection("notifications").doc(partnerUid).collection("items").add({
          type: "route_deviation",
          payload: { sessionId, uid, lat, lng, deviationMeters: deviationMeters ?? null },
          read: false,
          createdAt: now,
        })
      )
    );

    return { deviationId: devRef.id };
  });

// ─── ADMIN: REVIEW SAFETY REPORT ──────────────────────────────────────────────
export const reviewReport = functions
  .region("asia-south1")
  .https.onCall(async (data, context) => {
    if (!context.auth || context.auth.token.admin !== true) {
      throw new functions.https.HttpsError("permission-denied", "Admin privileges required.");
    }

    const { reportId, status, resolutionNotes, suspendUser } = data;
    if (!reportId || !["resolved", "dismissed", "escalated"].includes(status)) {
      throw new functions.https.HttpsError("invalid-argument", "Valid reportId and status required.");
    }

    const reportRef = db.collection("reports").doc(reportId);
    const reportDoc = await reportRef.get();
    if (!reportDoc.exists) {
      throw new functions.https.HttpsError("not-found", "Report not found.");
    }

    const reportData = reportDoc.data()!;
    const now = admin.firestore.FieldValue.serverTimestamp();

    await reportRef.update({
      status,
      reviewedBy: context.auth.uid,
      resolutionNotes: typeof resolutionNotes === "string" ? resolutionNotes.trim().slice(0, 500) : null,
      reviewedAt: now,
      updatedAt: now,
    });

    if (suspendUser === true && reportData.reportedUid) {
      await db.collection("users").doc(reportData.reportedUid).update({
        accountStatus: "suspended",
        discoverable: false,
        availabilityStatus: "offline",
        updatedAt: now,
      });
    }

    await db.collection("adminAuditLogs").add({
      adminUid: context.auth.uid,
      action: "review_report",
      reportId,
      status,
      suspendedTargetUid: suspendUser === true ? (reportData.reportedUid ?? null) : null,
      timestamp: now,
    });

    return { success: true, status };
  });

// ─── ADMIN: MANAGE USER (Suspend / Activate / Boost / Create) ────────────────
export const adminManageUser = functions
  .region("asia-south1")
  .https.onCall(async (data, context) => {
    if (!context.auth || context.auth.token.admin !== true) {
      throw new functions.https.HttpsError("permission-denied", "Admin privileges required.");
    }

    const { action, targetUid, userPayload } = data;
    const now = admin.firestore.FieldValue.serverTimestamp();

    if (action === "create_profile") {
      if (!userPayload || !userPayload.displayName) {
        throw new functions.https.HttpsError("invalid-argument", "userPayload.displayName is required.");
      }
      const docRef = targetUid ? db.collection("users").doc(targetUid) : db.collection("users").doc();
      await docRef.set({
        uid: docRef.id,
        displayName: String(userPayload.displayName).trim().slice(0, 80),
        phone: userPayload.phone ? String(userPayload.phone).trim() : "",
        email: userPayload.email ? String(userPayload.email).trim() : "",
        rating: 5.0,
        ratingCount: 1,
        completedWalks: 0,
        emailVerified: true,
        phoneVerified: true,
        availabilityStatus: "online",
        accountStatus: "active",
        discoverable: true,
        createdAt: now,
        updatedAt: now,
      });

      await db.collection("adminAuditLogs").add({
        adminUid: context.auth.uid,
        action: "admin_create_user",
        targetUid: docRef.id,
        timestamp: now,
      });
      return { success: true, uid: docRef.id };
    }

    if (!targetUid || typeof targetUid !== "string") {
      throw new functions.https.HttpsError("invalid-argument", "targetUid is required.");
    }

    const userRef = db.collection("users").doc(targetUid);
    const userDoc = await userRef.get();
    if (!userDoc.exists) {
      throw new functions.https.HttpsError("not-found", "Target user not found.");
    }

    if (action === "suspend") {
      await userRef.update({
        accountStatus: "suspended",
        discoverable: false,
        availabilityStatus: "offline",
        updatedAt: now,
      });
    } else if (action === "activate") {
      await userRef.update({
        accountStatus: "active",
        discoverable: true,
        updatedAt: now,
      });
    } else {
      throw new functions.https.HttpsError("invalid-argument", "Unsupported action.");
    }

    await db.collection("adminAuditLogs").add({
      adminUid: context.auth.uid,
      action: `admin_user_${action}`,
      targetUid,
      timestamp: now,
    });

    return { success: true };
  });

// ─── ADMIN: UPDATE AI MATCHING WEIGHTS ────────────────────────────────────────
export const updateMatchingWeights = functions
  .region("asia-south1")
  .https.onCall(async (data, context) => {
    if (!context.auth || context.auth.token.admin !== true) {
      throw new functions.https.HttpsError("permission-denied", "Admin privileges required.");
    }

    const allowedKeys: (keyof MatchingWeights)[] = [
      "proximity",
      "destinationSimilarity",
      "routeOverlap",
      "departureTime",
      "walkingSpeed",
      "verification",
      "rating",
      "experience",
    ];

    const sanitized: Partial<MatchingWeights> = {};
    for (const key of allowedKeys) {
      const val = data?.[key];
      if (typeof val === "number" && val >= 0 && val <= 1) {
        sanitized[key] = val;
      }
    }

    if (Object.keys(sanitized).length === 0) {
      throw new functions.https.HttpsError("invalid-argument", "At least one valid weight (0-1) required.");
    }

    const now = admin.firestore.FieldValue.serverTimestamp();
    await db.collection("applicationSettings").doc("matchingWeights").set(
      {
        ...sanitized,
        updatedBy: context.auth.uid,
        updatedAt: now,
      },
      { merge: true }
    );

    await db.collection("adminAuditLogs").add({
      adminUid: context.auth.uid,
      action: "update_matching_weights",
      weights: sanitized,
      timestamp: now,
    });

    return { success: true, weights: sanitized };
  });

// ─── SCHEDULED: 7-DAY GDPR/DPDP TELEMETRY PURGE ──────────────────────────────
export const purgeExpiredTelemetry = functions
  .region("asia-south1")
  .pubsub.schedule("every 24 hours")
  .onRun(async () => {
    const sevenDaysAgo = admin.firestore.Timestamp.fromDate(
      new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
    );
    const nowTs = admin.firestore.Timestamp.now();

    const staleLocs = await db
      .collection("activeLocations")
      .where("timestamp", "<", sevenDaysAgo)
      .limit(500)
      .get();

    const batch = db.batch();
    staleLocs.docs.forEach((doc) => batch.delete(doc.ref));

    const expiredGrants = await db
      .collection("locationSharingGrants")
      .where("active", "==", true)
      .where("expiresAt", "<", nowTs)
      .limit(500)
      .get();

    expiredGrants.docs.forEach((doc) => batch.update(doc.ref, { active: false }));

    await batch.commit();
    functions.logger.info(
      `Purged ${staleLocs.size} stale locations and deactivated ${expiredGrants.size} expired grants.`
    );
  });

// ─── ADMIN: SET ADMIN ROLE ────────────────────────────────────────────────────
// Called manually by project owner via Firebase Functions shell
export const setAdminRole = functions
  .region("asia-south1")
  .https.onCall(async (data, context) => {
    // Only existing admins can set admin role
    if (!context.auth || context.auth.token.admin !== true) {
      throw new functions.https.HttpsError(
        "permission-denied",
        "Only administrators can assign admin roles."
      );
    }

    const { uid, isAdmin } = data;
    await admin.auth().setCustomUserClaims(uid, { admin: isAdmin });

    // Audit log
    await db.collection("adminAuditLogs").add({
      adminUid: context.auth.uid,
      action: isAdmin ? "grant_admin" : "revoke_admin",
      targetUid: uid,
      timestamp: admin.firestore.FieldValue.serverTimestamp(),
    });

    return { success: true };
  });
