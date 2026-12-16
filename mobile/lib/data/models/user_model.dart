import 'package:cloud_firestore/cloud_firestore.dart';

class UserModel {
  final String uid;
  final String email;
  final String displayName;
  final String? photoURL;
  final bool emailVerified;
  final bool phoneVerified;
  final double rating;
  final int ratingCount;
  final int completedWalks;
  final String availabilityStatus; // 'online', 'offline', 'walking', 'unavailable'
  final bool discoverable;
  final String accountStatus; // 'active', 'suspended', 'deleted'
  final bool ageEligibilityConfirmed;
  final String preferredLanguage;
  final DateTime? createdAt;
  final DateTime? updatedAt;

  const UserModel({
    required this.uid,
    required this.email,
    required this.displayName,
    this.photoURL,
    required this.emailVerified,
    required this.phoneVerified,
    required this.rating,
    required this.ratingCount,
    required this.completedWalks,
    required this.availabilityStatus,
    required this.discoverable,
    required this.accountStatus,
    required this.ageEligibilityConfirmed,
    required this.preferredLanguage,
    this.createdAt,
    this.updatedAt,
  });

  factory UserModel.fromFirestore(DocumentSnapshot doc) {
    final data = doc.data() as Map<String, dynamic>;
    return UserModel(
      uid: doc.id,
      email: data['email'] ?? '',
      displayName: data['displayName'] ?? '',
      photoURL: data['photoURL'],
      emailVerified: data['emailVerified'] ?? false,
      phoneVerified: data['phoneVerified'] ?? false,
      rating: (data['rating'] ?? 0.0).toDouble(),
      ratingCount: data['ratingCount'] ?? 0,
      completedWalks: data['completedWalks'] ?? 0,
      availabilityStatus: data['availabilityStatus'] ?? 'offline',
      discoverable: data['discoverable'] ?? false,
      accountStatus: data['accountStatus'] ?? 'active',
      ageEligibilityConfirmed: data['ageEligibilityConfirmed'] ?? false,
      preferredLanguage: data['preferredLanguage'] ?? 'en',
      createdAt: (data['createdAt'] as Timestamp?)?.toDate(),
      updatedAt: (data['updatedAt'] as Timestamp?)?.toDate(),
    );
  }

  Map<String, dynamic> toFirestore() {
    return {
      'uid': uid,
      'email': email,
      'displayName': displayName,
      'photoURL': photoURL,
      'emailVerified': emailVerified,
      'phoneVerified': phoneVerified,
      'rating': rating,
      'ratingCount': ratingCount,
      'completedWalks': completedWalks,
      'availabilityStatus': availabilityStatus,
      'discoverable': discoverable,
      'accountStatus': accountStatus,
      'ageEligibilityConfirmed': ageEligibilityConfirmed,
      'preferredLanguage': preferredLanguage,
      'updatedAt': FieldValue.serverTimestamp(),
    };
  }

  UserModel copyWith({
    String? displayName,
    String? photoURL,
    bool? emailVerified,
    bool? phoneVerified,
    double? rating,
    int? ratingCount,
    int? completedWalks,
    String? availabilityStatus,
    bool? discoverable,
    String? accountStatus,
    bool? ageEligibilityConfirmed,
    String? preferredLanguage,
  }) {
    return UserModel(
      uid: uid,
      email: email,
      displayName: displayName ?? this.displayName,
      photoURL: photoURL ?? this.photoURL,
      emailVerified: emailVerified ?? this.emailVerified,
      phoneVerified: phoneVerified ?? this.phoneVerified,
      rating: rating ?? this.rating,
      ratingCount: ratingCount ?? this.ratingCount,
      completedWalks: completedWalks ?? this.completedWalks,
      availabilityStatus: availabilityStatus ?? this.availabilityStatus,
      discoverable: discoverable ?? this.discoverable,
      accountStatus: accountStatus ?? this.accountStatus,
      ageEligibilityConfirmed: ageEligibilityConfirmed ?? this.ageEligibilityConfirmed,
      preferredLanguage: preferredLanguage ?? this.preferredLanguage,
      createdAt: createdAt,
      updatedAt: updatedAt,
    );
  }
}
