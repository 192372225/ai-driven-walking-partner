import 'package:cloud_firestore/cloud_firestore.dart';

class ChatMessage {
  final String id;
  final String sessionId;
  final String senderId;
  final String senderName;
  final String text;
  final bool isEmergencyAlert;
  final DateTime timestamp;

  ChatMessage({
    required this.id,
    required this.sessionId,
    required this.senderId,
    required this.senderName,
    required this.text,
    this.isEmergencyAlert = false,
    required this.timestamp,
  });

  factory ChatMessage.fromFirestore(DocumentSnapshot doc) {
    final data = doc.data() as Map<String, dynamic>;
    return ChatMessage(
      id: doc.id,
      sessionId: data['sessionId'] ?? '',
      senderId: data['senderId'] ?? '',
      senderName: data['senderName'] ?? '',
      text: data['text'] ?? '',
      isEmergencyAlert: data['isEmergencyAlert'] ?? false,
      timestamp: (data['timestamp'] as Timestamp?)?.toDate() ?? DateTime.now(),
    );
  }

  Map<String, dynamic> toFirestore() {
    return {
      'sessionId': sessionId,
      'senderId': senderId,
      'senderName': senderName,
      'text': text,
      'isEmergencyAlert': isEmergencyAlert,
      'timestamp': FieldValue.serverTimestamp(),
    };
  }
}
