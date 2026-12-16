import 'package:cloud_firestore/cloud_firestore.dart';

enum SessionStatus {
  pendingConfirmation,
  confirmed,
  active,
  completed,
  cancelled,
  emergencyActive,
}

class WalkingSession {
  final String id;
  final String user1Id;
  final String user1Name;
  final String? user1Photo;
  final String user2Id;
  final String user2Name;
  final String? user2Photo;
  final String destinationName;
  final double destinationLat;
  final double destinationLng;
  final String meetingPointName;
  final double meetingPointLat;
  final double meetingPointLng;
  final SessionStatus status;
  final DateTime startTime;
  final DateTime? endTime;
  final double distanceKm;
  final int durationMinutes;
  final bool sosTriggered;

  WalkingSession({
    required this.id,
    required this.user1Id,
    required this.user1Name,
    this.user1Photo,
    required this.user2Id,
    required this.user2Name,
    this.user2Photo,
    required this.destinationName,
    required this.destinationLat,
    required this.destinationLng,
    required this.meetingPointName,
    required this.meetingPointLat,
    required this.meetingPointLng,
    required this.status,
    required this.startTime,
    this.endTime,
    this.distanceKm = 1.8,
    this.durationMinutes = 22,
    this.sosTriggered = false,
  });

  factory WalkingSession.fromFirestore(DocumentSnapshot doc) {
    final data = doc.data() as Map<String, dynamic>;
    return WalkingSession(
      id: doc.id,
      user1Id: data['user1Id'] ?? '',
      user1Name: data['user1Name'] ?? '',
      user1Photo: data['user1Photo'],
      user2Id: data['user2Id'] ?? '',
      user2Name: data['user2Name'] ?? '',
      user2Photo: data['user2Photo'],
      destinationName: data['destinationName'] ?? '',
      destinationLat: (data['destinationLat'] ?? 0.0).toDouble(),
      destinationLng: (data['destinationLng'] ?? 0.0).toDouble(),
      meetingPointName: data['meetingPointName'] ?? 'Designated Safe Point',
      meetingPointLat: (data['meetingPointLat'] ?? 0.0).toDouble(),
      meetingPointLng: (data['meetingPointLng'] ?? 0.0).toDouble(),
      status: SessionStatus.values.firstWhere(
        (e) => e.name == data['status'],
        orElse: () => SessionStatus.active,
      ),
      startTime: (data['startTime'] as Timestamp?)?.toDate() ?? DateTime.now(),
      endTime: (data['endTime'] as Timestamp?)?.toDate(),
      distanceKm: (data['distanceKm'] ?? 1.8).toDouble(),
      durationMinutes: data['durationMinutes'] ?? 22,
      sosTriggered: data['sosTriggered'] ?? false,
    );
  }
}
