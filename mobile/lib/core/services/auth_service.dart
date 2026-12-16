import 'package:firebase_auth/firebase_auth.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../data/models/user_model.dart';

// Auth state stream provider
final authStateProvider = StreamProvider<User?>((ref) {
  return FirebaseAuth.instance.authStateChanges();
});

// Current user document provider
final currentUserProvider = StreamProvider<UserModel?>((ref) {
  final auth = ref.watch(authStateProvider);
  return auth.when(
    data: (user) {
      if (user == null) return Stream.value(null);
      return FirebaseFirestore.instance
          .collection('users')
          .doc(user.uid)
          .snapshots()
          .map((snap) => snap.exists ? UserModel.fromFirestore(snap) : null);
    },
    loading: () => Stream.value(null),
    error: (_, __) => Stream.value(null),
  );
});

class AuthService {
  final FirebaseAuth _auth = FirebaseAuth.instance;
  final FirebaseFirestore _firestore = FirebaseFirestore.instance;

  User? get currentUser => _auth.currentUser;

  // Register with email and password
  Future<UserCredential> registerWithEmail({
    required String email,
    required String password,
    required String displayName,
  }) async {
    final credential = await _auth.createUserWithEmailAndPassword(
      email: email,
      password: password,
    );

    await credential.user?.updateDisplayName(displayName);
    await credential.user?.sendEmailVerification();

    // Create Firestore user document
    if (credential.user != null) {
      await _createUserDocument(credential.user!, displayName);
    }

    return credential;
  }

  // Sign in with email and password
  Future<UserCredential> signInWithEmail({
    required String email,
    required String password,
  }) async {
    return await _auth.signInWithEmailAndPassword(
      email: email,
      password: password,
    );
  }

  // Google sign-in (requires platform-specific setup)
  Future<UserCredential> signInWithGoogle() async {
    final GoogleAuthProvider googleProvider = GoogleAuthProvider();
    googleProvider.addScope('email');
    googleProvider.addScope('profile');

    final credential = await _auth.signInWithPopup(googleProvider);

    // Create user document if new user
    if (credential.additionalUserInfo?.isNewUser == true && credential.user != null) {
      await _createUserDocument(
        credential.user!,
        credential.user!.displayName ?? 'User',
      );
    }

    return credential;
  }

  // Send password reset email
  Future<void> sendPasswordResetEmail(String email) async {
    await _auth.sendPasswordResetEmail(email: email);
  }

  // Resend email verification
  Future<void> resendVerificationEmail() async {
    await _auth.currentUser?.sendEmailVerification();
  }

  // Sign out
  Future<void> signOut() async {
    await _auth.signOut();
  }

  // Delete account
  Future<void> deleteAccount() async {
    final user = _auth.currentUser;
    if (user == null) return;

    // Soft-delete user document (retain for legal/safety purposes, mark deleted)
    await _firestore.collection('users').doc(user.uid).update({
      'accountStatus': 'deleted',
      'deletedAt': FieldValue.serverTimestamp(),
      'email': '[deleted]',
      'displayName': '[deleted]',
      'photoURL': null,
      'discoverable': false,
      'availabilityStatus': 'offline',
    });

    await user.delete();
  }

  // Create Firestore user document
  Future<void> _createUserDocument(User user, String displayName) async {
    final userRef = _firestore.collection('users').doc(user.uid);
    final exists = (await userRef.get()).exists;

    if (!exists) {
      await userRef.set({
        'uid': user.uid,
        'email': user.email,
        'displayName': displayName,
        'photoURL': user.photoURL,
        'emailVerified': user.emailVerified,
        'phoneVerified': false,
        'rating': 0.0,
        'ratingCount': 0,
        'completedWalks': 0,
        'availabilityStatus': 'offline',
        'discoverable': false,
        'accountStatus': 'active',
        'ageEligibilityConfirmed': false,
        'preferredLanguage': 'en',
        'createdAt': FieldValue.serverTimestamp(),
        'updatedAt': FieldValue.serverTimestamp(),
      });

      // Create default preferences document
      await _firestore.collection('userPreferences').doc(user.uid).set({
        'uid': user.uid,
        'walkingSpeed': 'moderate',
        'accessibilityNeeds': [],
        'locationSharingDefault': 'friends',
        'notificationsEnabled': true,
        'partnerDiscovery': false,
        'emergencyContactsOnly': false,
        'updatedAt': FieldValue.serverTimestamp(),
      });
    }
  }
}

final authServiceProvider = Provider<AuthService>((ref) => AuthService());
