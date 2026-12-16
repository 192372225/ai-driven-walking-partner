import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/theme/app_theme.dart';
import '../../shared/widgets/user_avatar.dart';

class FriendsScreen extends ConsumerStatefulWidget {
  const FriendsScreen({super.key});

  @override
  ConsumerState<FriendsScreen> createState() => _FriendsScreenState();
}

class _FriendsScreenState extends ConsumerState<FriendsScreen> with SingleTickerProviderStateMixin {
  late TabController _tabController;

  final List<Map<String, dynamic>> _friendsList = [
    {
      'id': 'u1',
      'name': 'Priya Sharma',
      'phone': '+91 98765 43210',
      'isOnline': true,
      'isEmergencyContact': true,
      'sharingDuration': '1 hour (42m remaining)',
      'isSharingWithMe': true,
    },
    {
      'id': 'u2',
      'name': 'Rahul Verma',
      'phone': '+91 91234 56789',
      'isOnline': false,
      'isEmergencyContact': true,
      'sharingDuration': 'None',
      'isSharingWithMe': false,
    },
    {
      'id': 'u3',
      'name': 'Sneha Patel',
      'phone': '+91 99887 76655',
      'isOnline': true,
      'isEmergencyContact': false,
      'sharingDuration': 'None',
      'isSharingWithMe': false,
    },
  ];

  final List<Map<String, dynamic>> _pendingRequests = [
    {
      'id': 'r1',
      'name': 'Vikram Mehta',
      'mutualFriends': 2,
      'timestamp': '10 mins ago',
    },
  ];

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 2, vsync: this);
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  void _showLocationSharingOptions(Map<String, dynamic> friend) {
    showModalBottomSheet(
      context: context,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (context) {
        return Padding(
          padding: const EdgeInsets.all(20.0),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Share Live Location with ${friend['name']}',
                style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 18),
              ),
              const SizedBox(height: 6),
              const Text(
                'Your exact GPS coordinates will be encrypted and shared only for the duration selected.',
                style: TextStyle(color: Colors.grey, fontSize: 12),
              ),
              const SizedBox(height: 16),
              ListTile(
                leading: const Icon(Icons.timer_outlined, color: AppTheme.primaryTeal),
                title: const Text('For 15 Minutes'),
                onTap: () {
                  Navigator.pop(context);
                  _updateSharing(friend, '15 Minutes');
                },
              ),
              ListTile(
                leading: const Icon(Icons.hourglass_top_rounded, color: AppTheme.primaryTeal),
                title: const Text('For 1 Hour'),
                onTap: () {
                  Navigator.pop(context);
                  _updateSharing(friend, '1 Hour');
                },
              ),
              ListTile(
                leading: const Icon(Icons.directions_walk_rounded, color: AppTheme.primaryTeal),
                title: const Text('Until End of Next Walking Trip'),
                onTap: () {
                  Navigator.pop(context);
                  _updateSharing(friend, 'End of Trip');
                },
              ),
              if (friend['sharingDuration'] != 'None')
                ListTile(
                  leading: const Icon(Icons.location_off_rounded, color: Colors.red),
                  title: const Text('Revoke Location Sharing Immediately', style: TextStyle(color: Colors.red)),
                  onTap: () {
                    Navigator.pop(context);
                    _updateSharing(friend, 'None');
                  },
                ),
            ],
          ),
        );
      },
    );
  }

  void _updateSharing(Map<String, dynamic> friend, String duration) {
    setState(() {
      friend['sharingDuration'] = duration;
    });
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(duration == 'None'
            ? 'Location sharing revoked for ${friend['name']}.'
            : 'Sharing location with ${friend['name']} for $duration.'),
        backgroundColor: AppTheme.primaryTeal,
      ),
    );
  }

  void _showAddFriendDialog() {
    final phoneController = TextEditingController();
    showDialog(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Add Safe Contact / Friend'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text(
              'Enter phone number or SafeWalk ID to connect. Users must explicitly accept your request before any details are shared.',
              style: TextStyle(fontSize: 12, color: Colors.grey),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: phoneController,
              keyboardType: TextInputType.phone,
              decoration: const InputDecoration(
                labelText: 'Phone or User ID',
                prefixIcon: Icon(Icons.person_add_alt_1),
                border: OutlineInputBorder(),
              ),
            ),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context), child: const Text('Cancel')),
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: AppTheme.primaryTeal),
            onPressed: () {
              Navigator.pop(context);
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(
                  content: Text('Friend request sent!'),
                  backgroundColor: AppTheme.primaryTeal,
                ),
              );
            },
            child: const Text('Send Request', style: TextStyle(color: Colors.white)),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Friends & Safety Contacts'),
        bottom: TabBar(
          controller: _tabController,
          indicatorColor: AppTheme.primaryTeal,
          labelColor: AppTheme.primaryTeal,
          tabs: [
            Tab(text: 'Friends (${_friendsList.length})'),
            Tab(text: 'Requests (${_pendingRequests.length})'),
          ],
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.person_add_rounded, color: AppTheme.primaryTeal),
            tooltip: 'Add Friend',
            onPressed: _showAddFriendDialog,
          ),
        ],
      ),
      body: TabBarView(
        controller: _tabController,
        children: [
          // Tab 1: Friends List
          ListView.builder(
            padding: const EdgeInsets.all(16),
            itemCount: _friendsList.length,
            itemBuilder: (context, index) {
              final friend = _friendsList[index];
              return Card(
                margin: const EdgeInsets.only(bottom: 12),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                child: Padding(
                  padding: const EdgeInsets.all(14.0),
                  child: Column(
                    children: [
                      Row(
                        children: [
                          UserAvatar(name: friend['name'], radius: 24),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    Text(
                                      friend['name'],
                                      style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
                                    ),
                                    if (friend['isEmergencyContact']) ...[
                                      const SizedBox(width: 6),
                                      Container(
                                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                                        decoration: BoxDecoration(
                                          color: Colors.red.withOpacity(0.12),
                                          borderRadius: BorderRadius.circular(8),
                                        ),
                                        child: const Text(
                                          'SOS Contact',
                                          style: TextStyle(color: Colors.red, fontSize: 10, fontWeight: FontWeight.bold),
                                        ),
                                      ),
                                    ],
                                  ],
                                ),
                                const SizedBox(height: 2),
                                Row(
                                  children: [
                                    Container(
                                      width: 8,
                                      height: 8,
                                      decoration: BoxDecoration(
                                        color: friend['isOnline'] ? Colors.green : Colors.grey,
                                        shape: BoxShape.circle,
                                      ),
                                    ),
                                    const SizedBox(width: 6),
                                    Text(
                                      friend['isOnline'] ? 'Active online' : 'Offline',
                                      style: TextStyle(color: Colors.grey[600], fontSize: 12),
                                    ),
                                    const SizedBox(width: 8),
                                    Text('• ${friend['phone']}', style: TextStyle(color: Colors.grey[600], fontSize: 12)),
                                  ],
                                ),
                              ],
                            ),
                          ),
                          PopupMenuButton<String>(
                            onSelected: (value) {
                              if (value == 'emergency') {
                                setState(() {
                                  friend['isEmergencyContact'] = !friend['isEmergencyContact'];
                                });
                              } else if (value == 'block') {
                                setState(() {
                                  _friendsList.removeAt(index);
                                });
                                ScaffoldMessenger.of(context).showSnackBar(
                                  const SnackBar(content: Text('Contact blocked & removed.')),
                                );
                              }
                            },
                            itemBuilder: (context) => [
                              PopupMenuItem(
                                value: 'emergency',
                                child: Text(friend['isEmergencyContact'] ? 'Remove from SOS List' : 'Set as SOS Contact'),
                              ),
                              const PopupMenuItem(
                                value: 'block',
                                child: Text('Block User', style: TextStyle(color: Colors.red)),
                              ),
                            ],
                          ),
                        ],
                      ),
                      const Divider(height: 20),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Row(
                            children: [
                              Icon(
                                friend['sharingDuration'] != 'None' ? Icons.location_on : Icons.location_off_outlined,
                                color: friend['sharingDuration'] != 'None' ? Colors.green : Colors.grey,
                                size: 16,
                              ),
                              const SizedBox(width: 4),
                              Text(
                                'Sharing: ${friend['sharingDuration']}',
                                style: TextStyle(
                                  fontSize: 12,
                                  color: friend['sharingDuration'] != 'None' ? Colors.green : Colors.grey,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ],
                          ),
                          TextButton.icon(
                            style: TextButton.styleFrom(padding: EdgeInsets.zero),
                            icon: const Icon(Icons.share_location, size: 16, color: AppTheme.primaryTeal),
                            label: const Text('Manage Sharing', style: TextStyle(fontSize: 12, color: AppTheme.primaryTeal)),
                            onPressed: () => _showLocationSharingOptions(friend),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              );
            },
          ),

          // Tab 2: Pending Requests
          _pendingRequests.isEmpty
              ? const Center(child: Text('No pending requests'))
              : ListView.builder(
                  padding: const EdgeInsets.all(16),
                  itemCount: _pendingRequests.length,
                  itemBuilder: (context, index) {
                    final req = _pendingRequests[index];
                    return Card(
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                      child: Padding(
                        padding: const EdgeInsets.all(16),
                        child: Row(
                          children: [
                            UserAvatar(name: req['name'], radius: 22),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(req['name'], style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 15)),
                                  Text('${req['mutualFriends']} mutual connections • ${req['timestamp']}',
                                      style: TextStyle(color: Colors.grey[600], fontSize: 12)),
                                ],
                              ),
                            ),
                            IconButton(
                              icon: const Icon(Icons.check_circle, color: Colors.green),
                              onPressed: () {
                                setState(() {
                                  _friendsList.add({
                                    'id': req['id'],
                                    'name': req['name'],
                                    'phone': '+91 97777 88888',
                                    'isOnline': true,
                                    'isEmergencyContact': false,
                                    'sharingDuration': 'None',
                                    'isSharingWithMe': false,
                                  });
                                  _pendingRequests.removeAt(index);
                                });
                              },
                            ),
                            IconButton(
                              icon: const Icon(Icons.cancel, color: Colors.red),
                              onPressed: () {
                                setState(() => _pendingRequests.removeAt(index));
                              },
                            ),
                          ],
                        ),
                      ),
                    );
                  },
                ),
        ],
      ),
    );
  }
}
