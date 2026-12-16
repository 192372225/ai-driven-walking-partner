import 'package:cloud_firestore/cloud_firestore.dart';

class WalkingPartnerMatch {
  final String uid;
  final String displayName;
  final String? photoURL;
  final double rating;
  final int completedWalks;
  final bool isVerified;
  final double distanceKm;
  final int matchScore; // 0-100
  final double routeOverlapPercent;
  final String preferredSpeed; // 'slow', 'moderate', 'brisk'
  final String destinationName;
  final String matchReason;
  final int estimatedWaitMinutes;

  const WalkingPartnerMatch({
    required this.uid,
    required this.displayName,
    this.photoURL,
    required this.rating,
    required this.completedWalks,
    required this.isVerified,
    required this.distanceKm,
    required this.matchScore,
    required this.routeOverlapPercent,
    required this.preferredSpeed,
    required this.destinationName,
    required this.matchReason,
    this.estimatedWaitMinutes = 3,
  });

  factory WalkingPartnerMatch.fromMap(Map<String, dynamic> map) {
    return WalkingPartnerMatch(
      uid: map['uid'] ?? '',
      displayName: map['displayName'] ?? 'Walking Partner',
      photoURL: map['photoURL'],
      rating: (map['rating'] ?? 5.0).toDouble(),
      completedWalks: map['completedWalks'] ?? 0,
      isVerified: map['isVerified'] ?? false,
      distanceKm: (map['distanceKm'] ?? 0.5).toDouble(),
      matchScore: map['matchScore'] ?? 85,
      routeOverlapPercent: (map['routeOverlapPercent'] ?? 75.0).toDouble(),
      preferredSpeed: map['preferredSpeed'] ?? 'moderate',
      destinationName: map['destinationName'] ?? 'Destination',
      matchReason: map['matchReason'] ?? 'High route overlap and compatible pace',
      estimatedWaitMinutes: map['estimatedWaitMinutes'] ?? 3,
    );
  }
}

enum PartnerRequestStatus { pending, accepted, rejected, cancelled, expired }

class PartnerRequest {
  final String id;
  final String senderId;
  final String senderName;
  final String? senderPhoto;
  final String recipientId;
  final String destination;
  final double destinationLat;
  final double destinationLng;
  final PartnerRequestStatus status;
  final DateTime createdAt;

  PartnerRequest({
    required this.id,
    required this.senderId,
    required this.senderName,
    this.senderPhoto,
    required this.recipientId,
    required this.destination,
    required this.destinationLat,
    required this.destinationLng,
    required this.status,
    required this.createdAt,
  });

  factory PartnerRequest.fromFirestore(DocumentSnapshot doc) {
    final data = doc.data() as Map<String, dynamic>;
    return PartnerRequest(
      id: doc.id,
      senderId: data['senderId'] ?? '',
      senderName: data['senderName'] ?? '',
      senderPhoto: data['senderPhoto'],
      recipientId: data['recipientId'] ?? '',
      destination: data['destination'] ?? '',
      destinationLat: (data['destinationLat'] ?? 0.0).toDouble(),
      destinationLng: (data['destinationLng'] ?? 0.0).toDouble(),
      status: PartnerRequestStatus.values.firstWhere(
        (e) => e.name == data['status'],
        orElse: () => PartnerRequestStatus.pending,
      ),
      createdAt: (data['createdAt'] as Timestamp?)?.toDate() ?? DateTime.now(),
    );
  }
}
