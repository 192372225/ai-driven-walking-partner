import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/theme/app_theme.dart';
import '../../shared/widgets/user_avatar.dart';

class WalkingSessionScreen extends ConsumerStatefulWidget {
  final String sessionId;
  const WalkingSessionScreen({super.key, required this.sessionId});

  @override
  ConsumerState<WalkingSessionScreen> createState() => _WalkingSessionScreenState();
}

class _WalkingSessionScreenState extends ConsumerState<WalkingSessionScreen> {
  int _elapsedSeconds = 340; // ~5 mins 40 secs
  Timer? _timer;
  bool _routeDeviationAlert = false;
  double _partnerDistanceMeters = 18.0;

  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (mounted) {
        setState(() {
          _elapsedSeconds++;
        });
      }
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  String _formatDuration(int totalSeconds) {
    final minutes = (totalSeconds ~/ 60).toString().padLeft(2, '0');
    final seconds = (totalSeconds % 60).toString().padLeft(2, '0');
    return '$minutes:$seconds';
  }

  void _showRatingModal() {
    double selectedRating = 5.0;
    final feedbackController = TextEditingController();

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (context) {
        return StatefulBuilder(
          builder: (context, setModalState) {
            return Padding(
              padding: EdgeInsets.only(
                left: 20,
                right: 20,
                top: 20,
                bottom: MediaQuery.of(context).viewInsets.bottom + 20,
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text('Walk Completed Safely!', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 20)),
                  const SizedBox(height: 8),
                  Text('Rate your experience with Ananya Sharma to enhance community safety signals.',
                      style: TextStyle(color: Colors.grey[600], fontSize: 13)),
                  const SizedBox(height: 16),
                  Center(
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: List.generate(5, (index) {
                        return IconButton(
                          iconSize: 36,
                          icon: Icon(
                            index < selectedRating ? Icons.star_rounded : Icons.star_outline_rounded,
                            color: Colors.amber,
                          ),
                          onPressed: () {
                            setModalState(() => selectedRating = (index + 1).toDouble());
                          },
                        );
                      }),
                    ),
                  ),
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 8,
                    children: [
                      Chip(label: const Text('Punctual'), backgroundColor: AppTheme.primaryTeal.withOpacity(0.1)),
                      Chip(label: const Text('Polite & Respectful'), backgroundColor: AppTheme.primaryTeal.withOpacity(0.1)),
                      Chip(label: const Text('Stuck to Safe Path'), backgroundColor: AppTheme.primaryTeal.withOpacity(0.1)),
                    ],
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: feedbackController,
                    decoration: InputDecoration(
                      hintText: 'Optional comments or safety observations...',
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                    ),
                    maxLines: 2,
                  ),
                  const SizedBox(height: 20),
                  SizedBox(
                    width: double.infinity,
                    child: ElevatedButton(
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppTheme.primaryTeal,
                        padding: const EdgeInsets.symmetric(vertical: 14),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                      ),
                      onPressed: () {
                        Navigator.pop(context); // Close sheet
                        context.go('/dashboard'); // Return to dashboard
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(
                            content: Text('Feedback saved! Thank you for keeping the community safe.'),
                            backgroundColor: Colors.green,
                          ),
                        );
                      },
                      child: const Text('Submit Rating & End Trip', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
                    ),
                  ),
                ],
              ),
            );
          },
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Active Walking Session'),
        automaticallyImplyLeading: false,
        actions: [
          IconButton(
            icon: const Icon(Icons.share_location_rounded, color: AppTheme.primaryTeal),
            tooltip: 'Share Live Trip Link',
            onPressed: () {
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(
                  content: Text('Trip tracking link copied & sent to 2 trusted emergency contacts!'),
                  backgroundColor: AppTheme.primaryTeal,
                ),
              );
            },
          ),
        ],
      ),
      body: Stack(
        children: [
          // Background Map Visual Simulation
          Container(
            color: isDark ? const Color(0xFF0F172A) : const Color(0xFFF1F5F9),
            child: Center(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Container(
                    width: 260,
                    height: 260,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      border: Border.all(color: AppTheme.primaryTeal.withOpacity(0.2), width: 2),
                    ),
                    child: Center(
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              UserAvatar(name: 'You', radius: 24),
                              const SizedBox(width: 24),
                              UserAvatar(name: 'Ananya S.', radius: 24),
                            ],
                          ),
                          const SizedBox(height: 12),
                          Text(
                            '${_partnerDistanceMeters.toInt()}m apart',
                            style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16, color: AppTheme.primaryTeal),
                          ),
                          const Text('Walking Together (Sync OK)', style: TextStyle(color: Colors.grey, fontSize: 12)),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),

          // Route Deviation Warning banner if triggered
          if (_routeDeviationAlert)
            Positioned(
              top: 10,
              left: 16,
              right: 16,
              child: Card(
                color: Colors.orange.shade800,
                child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: Row(
                    children: [
                      const Icon(Icons.warning_amber_rounded, color: Colors.white),
                      const SizedBox(width: 8),
                      const Expanded(
                        child: Text(
                          'Route Deviation Alert: 120m away from planned corridor.',
                          style: TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.bold),
                        ),
                      ),
                      IconButton(
                        icon: const Icon(Icons.close, color: Colors.white, size: 16),
                        onPressed: () => setState(() => _routeDeviationAlert = false),
                      ),
                    ],
                  ),
                ),
              ),
            ),

          // Top Info Card
          Positioned(
            top: 20,
            left: 16,
            right: 16,
            child: Card(
              elevation: 4,
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
              child: Padding(
                padding: const EdgeInsets.all(16.0),
                child: Column(
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Row(
                          children: [
                            Container(
                              width: 10,
                              height: 10,
                              decoration: const BoxDecoration(color: Colors.green, shape: BoxShape.circle),
                            ),
                            const SizedBox(width: 8),
                            const Text('SESSION IN PROGRESS', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 12, color: Colors.green)),
                          ],
                        ),
                        Text(
                          _formatDuration(_elapsedSeconds),
                          style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 18, color: AppTheme.primaryTeal),
                        ),
                      ],
                    ),
                    const Divider(height: 20),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: const [
                            Text('Destination', style: TextStyle(fontSize: 11, color: Colors.grey)),
                            Text('Tech Park Gate 3', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14)),
                          ],
                        ),
                        Column(
                          crossAxisAlignment: CrossAxisAlignment.end,
                          children: const [
                            Text('Remaining', style: TextStyle(fontSize: 11, color: Colors.grey)),
                            Text('0.8 km • ~10 min', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 14)),
                          ],
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ),

          // Bottom Control Panel
          Positioned(
            left: 16,
            right: 16,
            bottom: 24,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Row(
                  children: [
                    // Chat Shortcut
                    Expanded(
                      child: ElevatedButton.icon(
                        style: ElevatedButton.styleFrom(
                          backgroundColor: Theme.of(context).cardColor,
                          foregroundColor: Theme.of(context).textTheme.bodyLarge?.color,
                          padding: const EdgeInsets.symmetric(vertical: 14),
                          elevation: 3,
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                        ),
                        icon: const Icon(Icons.chat_bubble_outline_rounded, color: AppTheme.primaryTeal),
                        label: const Text('Partner Chat', style: TextStyle(fontWeight: FontWeight.bold)),
                        onPressed: () => context.push('/chat/${widget.sessionId}'),
                      ),
                    ),
                    const SizedBox(width: 12),

                    // Trigger Deviation test
                    IconButton(
                      style: IconButton.styleFrom(
                        backgroundColor: Colors.orange.withOpacity(0.2),
                        padding: const EdgeInsets.all(12),
                      ),
                      icon: const Icon(Icons.alt_route, color: Colors.orange),
                      tooltip: 'Simulate Deviation',
                      onPressed: () {
                        setState(() => _routeDeviationAlert = !_routeDeviationAlert);
                      },
                    ),
                    const SizedBox(width: 12),

                    // Emergency SOS Shortcut
                    ElevatedButton(
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppTheme.errorRed,
                        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                      ),
                      onPressed: () => context.push('/sos'),
                      child: const Text('SOS', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
                    ),
                  ],
                ),
                const SizedBox(height: 12),

                // End Session & Rate Button
                SizedBox(
                  width: double.infinity,
                  height: 50,
                  child: OutlinedButton.icon(
                    style: OutlinedButton.styleFrom(
                      foregroundColor: Colors.redAccent,
                      side: const BorderSide(color: Colors.redAccent),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                    ),
                    icon: const Icon(Icons.flag_rounded),
                    label: const Text('Complete / End Walking Session', style: TextStyle(fontWeight: FontWeight.bold)),
                    onPressed: _showRatingModal,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
