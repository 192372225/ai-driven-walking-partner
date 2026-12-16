import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/theme/app_theme.dart';
import '../../shared/widgets/user_avatar.dart';

class HistoryScreen extends ConsumerStatefulWidget {
  const HistoryScreen({super.key});

  @override
  ConsumerState<HistoryScreen> createState() => _HistoryScreenState();
}

class _HistoryScreenState extends ConsumerState<HistoryScreen> {
  final List<Map<String, dynamic>> _walks = [
    {
      'id': 'w1',
      'partner': 'Ananya Sharma',
      'date': 'Yesterday, 6:45 PM',
      'origin': 'Metro Station Gate 2',
      'destination': 'Tech Park Gate 3',
      'distance': '1.8 km',
      'duration': '22 mins',
      'rating': 5.0,
      'status': 'completed',
      'safetyStatus': 'Verified Safe • No Incidents',
    },
    {
      'id': 'w2',
      'partner': 'Vikram Mehta',
      'date': 'Oct 10, 8:15 PM',
      'origin': 'City Library',
      'destination': 'Central Bus Terminal',
      'distance': '1.2 km',
      'duration': '15 mins',
      'rating': 4.8,
      'status': 'completed',
      'safetyStatus': 'Safe Corridor • Well-lit route',
    },
    {
      'id': 'w3',
      'partner': 'Priya S.',
      'date': 'Oct 08, 9:30 PM',
      'origin': 'North Campus Square',
      'destination': 'Metro Blue Line',
      'distance': '2.1 km',
      'duration': '26 mins',
      'rating': 5.0,
      'status': 'completed',
      'safetyStatus': 'Trusted Contact walk',
    },
  ];

  void _showPrivacyOptions() {
    showModalBottomSheet(
      context: context,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (context) {
        return Padding(
          padding: const EdgeInsets.all(24.0),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Location History & Privacy', style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.bold)),
              const SizedBox(height: 8),
              const Text(
                'In accordance with personal privacy guidelines and data protection laws, continuous GPS telemetry is purged 7 days after walk completion by default.',
                style: TextStyle(color: Colors.grey, fontSize: 13),
              ),
              const SizedBox(height: 20),
              ListTile(
                leading: const Icon(Icons.file_download_outlined, color: AppTheme.primaryTeal),
                title: const Text('Export Walk Records (JSON / CSV)'),
                onTap: () {
                  Navigator.pop(context);
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(content: Text('Export generated and saved to device storage.')),
                  );
                },
              ),
              ListTile(
                leading: const Icon(Icons.delete_sweep_outlined, color: Colors.orange),
                title: const Text('Purge All Past GPS Traces Immediately'),
                onTap: () {
                  Navigator.pop(context);
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(content: Text('All GPS traces purged from database.')),
                  );
                },
              ),
              ListTile(
                leading: const Icon(Icons.person_remove_outlined, color: Colors.red),
                title: const Text('Request Complete Account & Data Deletion', style: TextStyle(color: Colors.red)),
                onTap: () {
                  Navigator.pop(context);
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(content: Text('Account deletion request queued (30-day grace period).')),
                  );
                },
              ),
            ],
          ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Walking History'),
        actions: [
          IconButton(
            icon: const Icon(Icons.security_outlined, color: AppTheme.primaryTeal),
            tooltip: 'Data Retention & Privacy',
            onPressed: _showPrivacyOptions,
          ),
        ],
      ),
      body: ListView.builder(
        padding: const EdgeInsets.all(16),
        itemCount: _walks.length,
        itemBuilder: (context, index) {
          final walk = _walks[index];
          return Card(
            margin: const EdgeInsets.only(bottom: 14),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
            child: Padding(
              padding: const EdgeInsets.all(16.0),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Row(
                        children: [
                          UserAvatar(name: walk['partner'], radius: 20),
                          const SizedBox(width: 10),
                          Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(walk['partner'], style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15)),
                              Text(walk['date'], style: TextStyle(color: Colors.grey[600], fontSize: 11)),
                            ],
                          ),
                        ],
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                        decoration: BoxDecoration(
                          color: Colors.green.withOpacity(0.12),
                          borderRadius: BorderRadius.circular(8),
                        ),
                        child: Row(
                          children: [
                            const Icon(Icons.star, color: Colors.amber, size: 14),
                            const SizedBox(width: 4),
                            Text('${walk['rating']}', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 12, color: Colors.green)),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const Divider(height: 20),
                  Row(
                    children: [
                      const Icon(Icons.route, color: AppTheme.primaryTeal, size: 16),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text(
                          '${walk['origin']} ➔ ${walk['destination']}',
                          style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Text('${walk['distance']} • ${walk['duration']}', style: TextStyle(color: Colors.grey[600], fontSize: 12)),
                      const Spacer(),
                      Text(walk['safetyStatus'], style: const TextStyle(color: Colors.teal, fontSize: 11, fontWeight: FontWeight.bold)),
                    ],
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}
