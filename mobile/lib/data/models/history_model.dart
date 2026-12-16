import 'package:cloud_firestore/cloud_firestore.dart';

class WalkHistoryItem {
  final String id;
  final String partnerName;
  final String? partnerPhoto;
  final String destination;
  final DateTime date;
  final double distanceKm;
  final int durationMinutes;
  final double userRating;
  final String? userReview;
  final bool safetyAlertTriggered;
  final String status; // 'completed', 'cancelled'

  WalkHistoryItem({
    required this.id,
    required this.partnerName,
    this.partnerPhoto,
    required this.destination,
    required this.date,
    required this.distanceKm,
    required this.durationMinutes,
    required this.userRating,
    this.userReview,
    this.safetyAlertTriggered = false,
    required this.status,
  });

  factory WalkHistoryItem.fromFirestore(DocumentSnapshot doc) {
    final data = doc.data() as Map<String, dynamic>;
    return WalkHistoryItem(
      id: doc.id,
      partnerName: data['partnerName'] ?? 'Walking Partner',
      partnerPhoto: data['partnerPhoto'],
      destination: data['destination'] ?? 'Destination',
      date: (data['date'] as Timestamp?)?.toDate() ?? DateTime.now(),
      distanceKm: (data['distanceKm'] ?? 1.5).toDouble(),
      durationMinutes: data['durationMinutes'] ?? 18,
      userRating: (data['userRating'] ?? 5.0).toDouble(),
      userReview: data['userReview'],
      safetyAlertTriggered: data['safetyAlertTriggered'] ?? false,
      status: data['status'] ?? 'completed',
    );
  }
}
