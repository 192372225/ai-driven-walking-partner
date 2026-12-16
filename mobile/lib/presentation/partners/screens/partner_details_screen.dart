import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/theme/app_theme.dart';
import '../../shared/widgets/user_avatar.dart';

class PartnerDetailsScreen extends ConsumerStatefulWidget {
  final String partnerId;
  const PartnerDetailsScreen({super.key, required this.partnerId});

  @override
  ConsumerState<PartnerDetailsScreen> createState() => _PartnerDetailsScreenState();
}

class _PartnerDetailsScreenState extends ConsumerState<PartnerDetailsScreen> {
  bool _isRequestSent = false;
  String _selectedMeetingPoint = 'Metro Gate 2 (Well-lit & CCTV)';

  @override
  Widget build(BuildContext context) {
    // In production, load partner data by widget.partnerId from Firestore or state
    final partnerName = 'Ananya Sharma';
    final matchScore = 92;
    final rating = 4.9;
    final completedWalks = 34;
    final speed = 'Moderate (4.8 km/h)';
    final routeOverlap = '88%';
    final extraDistance = '+120 meters';
    final estWait = '3 minutes';

    return Scaffold(
      appBar: AppBar(
        title: const Text('Partner Compatibility'),
        actions: [
          IconButton(
            icon: const Icon(Icons.shield_outlined),
            tooltip: 'Safety Guidelines',
            onPressed: () {
              showDialog(
                context: context,
                builder: (context) => AlertDialog(
                  title: const Text('Safe Walking Guidelines'),
                  content: const Text(
                    '1. Always meet in open, well-lit public designated points.\n'
                    '2. Verify profile details in person.\n'
                    '3. Keep SOS and route tracking enabled during the entire walk.\n'
                    '4. Live location is shared only while session is active.',
                  ),
                  actions: [
                    TextButton(onPressed: () => Navigator.pop(context), child: const Text('Understood')),
                  ],
                ),
              );
            },
          ),
        ],
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(20.0),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Top Profile Card
            Center(
              child: Column(
                children: [
                  Stack(
                    children: [
                      UserAvatar(
                        name: partnerName,
                        radius: 44,
                      ),
                      Positioned(
                        right: 0,
                        bottom: 0,
                        child: Container(
                          padding: const EdgeInsets.all(4),
                          decoration: const BoxDecoration(
                            color: Colors.blue,
                            shape: BoxShape.circle,
                          ),
                          child: const Icon(Icons.verified, color: Colors.white, size: 20),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Text(
                        partnerName,
                        style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.bold),
                      ),
                      const SizedBox(width: 6),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                        decoration: BoxDecoration(
                          color: Colors.green.withOpacity(0.15),
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: const Text(
                          'Verified ID',
                          style: TextStyle(color: Colors.green, fontSize: 11, fontWeight: FontWeight.bold),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Text(
                    '★ $rating rating • $completedWalks completed safe walks',
                    style: TextStyle(color: Colors.grey[600], fontSize: 14),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 24),

            // AI Match Score Card
            Container(
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  colors: [AppTheme.primaryTeal.withOpacity(0.12), Colors.cyan.withOpacity(0.06)],
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                ),
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: AppTheme.primaryTeal.withOpacity(0.3)),
              ),
              child: Column(
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text('AI Match Compatibility', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
                          Text(
                            'High safety and route alignment',
                            style: TextStyle(color: Colors.grey[600], fontSize: 12),
                          ),
                        ],
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                        decoration: BoxDecoration(
                          color: AppTheme.primaryTeal,
                          borderRadius: BorderRadius.circular(20),
                        ),
                        child: Text(
                          '$matchScore%',
                          style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 18),
                        ),
                      ),
                    ],
                  ),
                  const Divider(height: 24),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceAround,
                    children: [
                      _buildScoreFactor('Route Overlap', routeOverlap, Icons.alt_route_rounded),
                      _buildScoreFactor('Walking Pace', 'Matched', Icons.directions_walk_rounded),
                      _buildScoreFactor('Extra Distance', extraDistance, Icons.straighten_rounded),
                      _buildScoreFactor('Wait Time', estWait, Icons.access_time_rounded),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(height: 24),

            // Explainable AI Match Details
            Text(
              'Why Antigravity Recommended This Partner',
              style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 12),
            _buildExplanationItem(
              Icons.check_circle_outline,
              'Both heading towards Tech Park Phase 2 with 88% common path along well-lit main corridors.',
            ),
            _buildExplanationItem(
              Icons.speed_outlined,
              'Walking speeds are identical ($speed), ensuring natural walking sync without delay.',
            ),
            _buildExplanationItem(
              Icons.shield_outlined,
              'Verified government ID badge, 34 completed partner walks with 100% positive safety ratings.',
            ),
            const SizedBox(height: 24),

            // Meeting Point Selector
            Text(
              'Recommended Safe Meeting Point',
              style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 8),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                border: Border.all(color: Colors.grey.withOpacity(0.3)),
                borderRadius: BorderRadius.circular(12),
              ),
              child: Row(
                children: [
                  const Icon(Icons.location_on, color: Colors.redAccent),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(_selectedMeetingPoint, style: const TextStyle(fontWeight: FontWeight.w600)),
                        const Text('Designated public zone with security presence', style: TextStyle(fontSize: 12, color: Colors.grey)),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 32),

            // Action Button
            SizedBox(
              width: double.infinity,
              height: 52,
              child: ElevatedButton.icon(
                style: ElevatedButton.styleFrom(
                  backgroundColor: _isRequestSent ? Colors.grey : AppTheme.primaryTeal,
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                ),
                icon: Icon(_isRequestSent ? Icons.check : Icons.send_rounded, color: Colors.white),
                label: Text(
                  _isRequestSent ? 'Walking Request Sent (Awaiting Confirmation)' : 'Send Walking Partner Request',
                  style: const TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.bold),
                ),
                onPressed: _isRequestSent
                    ? null
                    : () {
                        setState(() => _isRequestSent = true);
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(
                            content: Text('Request sent! You will be notified when they accept.'),
                            backgroundColor: AppTheme.primaryTeal,
                          ),
                        );
                        // Redirect to walking session simulation after 1.5 seconds
                        Future.delayed(const Duration(seconds: 2), () {
                          if (mounted) {
                            context.push('/session/active_session_123');
                          }
                        });
                      },
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildScoreFactor(String label, String value, IconData icon) {
    return Column(
      children: [
        Icon(icon, color: AppTheme.primaryTeal, size: 22),
        const SizedBox(height: 4),
        Text(value, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
        Text(label, style: const TextStyle(fontSize: 10, color: Colors.grey)),
      ],
    );
  }

  Widget _buildExplanationItem(IconData icon, String text) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 10.0),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, color: Colors.green, size: 18),
          const SizedBox(width: 10),
          Expanded(child: Text(text, style: const TextStyle(fontSize: 13, height: 1.3))),
        ],
      ),
    );
  }
}
