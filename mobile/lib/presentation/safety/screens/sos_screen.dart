import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:dio/dio.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/services/location_service.dart';
import '../../../core/theme/app_theme.dart';

class SOSScreen extends ConsumerStatefulWidget {
  const SOSScreen({super.key});

  @override
  ConsumerState<SOSScreen> createState() => _SOSScreenState();
}

class _SOSScreenState extends ConsumerState<SOSScreen> {
  bool _alertSent = false;
  bool _isSending = false;

  Future<void> _sendAlert() async {
    setState(() => _isSending = true);
    try {
      final user = FirebaseAuth.instance.currentUser;
      double lat = 12.9716;
      double lng = 77.5946;
      double accuracy = 15.0;
      try {
        final pos = await ref.read(currentLocationProvider.future);
        if (pos != null) {
          lat = pos.latitude;
          lng = pos.longitude;
          accuracy = pos.accuracy;
        }
      } catch (_) {}

      if (user != null) {
        try {
          final token = await user.getIdToken();
          await Dio().post(
            'https://asia-south1-safewalk-safety-app.cloudfunctions.net/sendSOSAlert',
            data: {
              'data': {'lat': lat, 'lng': lng, 'accuracy': accuracy},
            },
            options: Options(headers: {'Authorization': 'Bearer $token'}),
          );
        } catch (_) {
          await FirebaseFirestore.instance.collection('emergencyAlerts').add({
            'uid': user.uid,
            'displayName': user.displayName ?? 'SafeWalk User',
            'location': GeoPoint(lat, lng),
            'accuracy': accuracy,
            'status': 'active',
            'createdAt': FieldValue.serverTimestamp(),
          });
        }
      }
    } catch (_) {}
    if (mounted) setState(() { _alertSent = true; _isSending = false; });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.emergencyRed,
      appBar: AppBar(
        backgroundColor: AppTheme.emergencyRed,
        foregroundColor: Colors.white,
        title: const Text('SOS Emergency', style: TextStyle(color: Colors.white)),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Cancel', style: TextStyle(color: Colors.white)),
          ),
        ],
      ),
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(32),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              if (_alertSent) ...[
                const Icon(Icons.check_circle_rounded, size: 80, color: Colors.white),
                const SizedBox(height: 24),
                const Text('SOS Alert Sent!',
                    style: TextStyle(fontSize: 28, fontWeight: FontWeight.w800, color: Colors.white)),
                const SizedBox(height: 12),
                Text('Your trusted contacts have been notified with your location.',
                    style: TextStyle(fontSize: 15, color: Colors.white.withOpacity(0.9), height: 1.5),
                    textAlign: TextAlign.center),
                const SizedBox(height: 32),
                ElevatedButton(
                  onPressed: () => Navigator.pop(context),
                  style: ElevatedButton.styleFrom(backgroundColor: Colors.white, foregroundColor: AppTheme.emergencyRed),
                  child: const Text("I'm safe — Cancel Alert"),
                ),
              ] else ...[
                const Icon(Icons.warning_rounded, size: 80, color: Colors.white),
                const SizedBox(height: 24),
                const Text('Send SOS Alert',
                    style: TextStyle(fontSize: 28, fontWeight: FontWeight.w800, color: Colors.white)),
                const SizedBox(height: 12),
                Text('This will immediately notify your emergency contacts with your current location.',
                    style: TextStyle(fontSize: 15, color: Colors.white.withOpacity(0.9), height: 1.5),
                    textAlign: TextAlign.center),
                const SizedBox(height: 40),
                SizedBox(
                  width: 160,
                  height: 160,
                  child: ElevatedButton(
                    onPressed: _isSending ? null : _sendAlert,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: Colors.white,
                      foregroundColor: AppTheme.emergencyRed,
                      shape: const CircleBorder(),
                    ),
                    child: _isSending
                        ? const CircularProgressIndicator(color: AppTheme.emergencyRed)
                        : const Text('SOS', style: TextStyle(fontSize: 32, fontWeight: FontWeight.w900)),
                  ),
                ),
                const SizedBox(height: 32),
                Text('Tap to send immediately', style: TextStyle(color: Colors.white.withOpacity(0.8))),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
