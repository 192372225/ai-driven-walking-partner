import 'package:cloud_firestore/cloud_firestore.dart';

enum SharingDuration { none, minutes15, hour1, session, continuous }

class Friend {
  final String uid;
  final String displayName;
  final String? photoURL;
  final bool isOnline;
  final bool isTrustedEmergencyContact;
  final SharingDuration sharingWithMe; // Are they sharing with me?
  final SharingDuration sharingWithThem; // Am I sharing with them?
  final double? latitude;
  final double? longitude;
  final DateTime? lastLocationUpdate;

  Friend({
    required this.uid,
    required this.displayName,
    this.photoURL,
    this.isOnline = false,
    this.isTrustedEmergencyContact = false,
    this.sharingWithMe = SharingDuration.none,
    this.sharingWithThem = SharingDuration.none,
    this.latitude,
    this.longitude,
    this.lastLocationUpdate,
  });

  factory Friend.fromMap(Map<String, dynamic> map, String uid) {
    return Friend(
      uid: uid,
      displayName: map['displayName'] ?? 'Friend',
      photoURL: map['photoURL'],
      isOnline: map['isOnline'] ?? false,
      isTrustedEmergencyContact: map['isTrustedEmergencyContact'] ?? false,
      sharingWithMe: SharingDuration.values.firstWhere(
        (e) => e.name == map['sharingWithMe'],
        orElse: () => SharingDuration.none,
      ),
      sharingWithThem: SharingDuration.values.firstWhere(
        (e) => e.name == map['sharingWithThem'],
        orElse: () => SharingDuration.none,
      ),
      latitude: map['latitude']?.toDouble(),
      longitude: map['longitude']?.toDouble(),
      lastLocationUpdate: (map['lastLocationUpdate'] as Timestamp?)?.toDate(),
    );
  }
}
