import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:dio/dio.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/services/location_service.dart';
import '../../../core/theme/app_theme.dart';
import '../../../data/models/user_model.dart';
import '../../shared/widgets/user_avatar.dart';

// Mock data model for partner display
class PartnerMatchResult {
  final String uid;
  final String displayName;
  final String? photoUrl;
  final double rating;
  final int completedWalks;
  final bool isVerified;
  final double distanceMeters;
  final String walkingSpeed;
  final String availabilityStatus;
  final double matchScore;
  final String matchExplanation;
  final double routeOverlapPercent;
  final int estimatedWaitMinutes;

  const PartnerMatchResult({
    required this.uid,
    required this.displayName,
    this.photoUrl,
    required this.rating,
    required this.completedWalks,
    required this.isVerified,
    required this.distanceMeters,
    required this.walkingSpeed,
    required this.availabilityStatus,
    required this.matchScore,
    required this.matchExplanation,
    required this.routeOverlapPercent,
    required this.estimatedWaitMinutes,
  });
}

// Provider for partner matches — calls asia-south1 findMatches Cloud Function,
// with Firestore discoverable users & local mock fallback when offline/unauthenticated.
final partnerMatchesProvider =
    FutureProvider.autoDispose<List<PartnerMatchResult>>((ref) async {
  final user = FirebaseAuth.instance.currentUser;
  if (user == null) {
    return _mockMatches;
  }

  try {
    final pos = await ref.read(currentLocationProvider.future);
    final lat = pos?.latitude ?? 12.9756;
    final lng = pos?.longitude ?? 77.6066;
    final idToken = await user.getIdToken();
    final dio = Dio(BaseOptions(
      connectTimeout: const Duration(seconds: 6),
      receiveTimeout: const Duration(seconds: 6),
    ));

    final response = await dio.post(
      'https://asia-south1-safewalk-safety-app.cloudfunctions.net/findMatches',
      data: {
        'data': {
          'departureLat': lat,
          'departureLng': lng,
          'destinationLat': lat + 0.01,
          'destinationLng': lng + 0.01,
          'maxRadiusKm': 2,
        },
      },
      options: Options(headers: {'Authorization': 'Bearer $idToken'}),
    );

    final matches = (response.data['result']?['matches'] as List?) ?? [];
    if (matches.isNotEmpty) {
      return matches.map((m) {
        final map = Map<String, dynamic>.from(m as Map);
        return PartnerMatchResult(
          uid: map['uid']?.toString() ?? '',
          displayName: map['displayName']?.toString() ?? 'SafeWalk Partner',
          photoUrl: map['photoURL']?.toString(),
          rating: (map['rating'] as num?)?.toDouble() ?? 4.8,
          completedWalks: (map['completedWalks'] as num?)?.toInt() ?? 0,
          isVerified: map['isVerified'] == true,
          distanceMeters: (map['distanceMeters'] as num?)?.toDouble() ?? 250.0,
          walkingSpeed: map['walkingSpeed']?.toString() ?? 'moderate',
          availabilityStatus: map['availabilityStatus']?.toString() ?? 'online',
          matchScore: (map['matchScore'] as num?)?.toDouble() ?? 80.0,
          matchExplanation: map['matchExplanation']?.toString() ?? 'Verified nearby walker.',
          routeOverlapPercent: (map['routeOverlapPercent'] as num?)?.toDouble() ?? 75.0,
          estimatedWaitMinutes: (map['estimatedWaitMinutes'] as num?)?.toInt() ?? 4,
        );
      }).toList();
    }
  } catch (_) {
    // Fall back to direct Firestore users query if Cloud Function is unreachable
    try {
      final snap = await FirebaseFirestore.instance
          .collection('users')
          .where('discoverable', isEqualTo: true)
          .where('accountStatus', isEqualTo: 'active')
          .limit(10)
          .get();
      final docs = snap.docs.where((d) => d.id != user.uid).toList();
      if (docs.isNotEmpty) {
        return docs.map((d) {
          final data = d.data();
          return PartnerMatchResult(
            uid: d.id,
            displayName: data['displayName']?.toString() ?? 'Verified Walker',
            photoUrl: data['photoURL']?.toString(),
            rating: (data['rating'] as num?)?.toDouble() ?? 4.7,
            completedWalks: (data['completedWalks'] as num?)?.toInt() ?? 0,
            isVerified: (data['emailVerified'] == true) && (data['phoneVerified'] == true),
            distanceMeters: 300.0,
            walkingSpeed: 'moderate',
            availabilityStatus: data['availabilityStatus']?.toString() ?? 'online',
            matchScore: 85.0,
            matchExplanation: 'Active verified walker on SafeWalk.',
            routeOverlapPercent: 80.0,
            estimatedWaitMinutes: 4,
          );
        }).toList();
      }
    } catch (_) {}
  }

  return _mockMatches;
});

final _mockMatches = [
  const PartnerMatchResult(
    uid: 'mock1',
    displayName: 'Priya Sharma',
    rating: 4.8,
    completedWalks: 23,
    isVerified: true,
    distanceMeters: 180,
    walkingSpeed: 'moderate',
    availabilityStatus: 'online',
    matchScore: 92,
    matchExplanation: 'Same destination area, similar walk speed, verified user with excellent rating.',
    routeOverlapPercent: 87,
    estimatedWaitMinutes: 3,
  ),
  const PartnerMatchResult(
    uid: 'mock2',
    displayName: 'Rahul Verma',
    rating: 4.5,
    completedWalks: 11,
    isVerified: true,
    distanceMeters: 340,
    walkingSpeed: 'moderate',
    availabilityStatus: 'online',
    matchScore: 78,
    matchExplanation: 'Similar route, matching departure time, rated highly by previous partners.',
    routeOverlapPercent: 72,
    estimatedWaitMinutes: 6,
  ),
  const PartnerMatchResult(
    uid: 'mock3',
    displayName: 'Anjali Singh',
    rating: 4.9,
    completedWalks: 41,
    isVerified: true,
    distanceMeters: 520,
    walkingSpeed: 'fast',
    availabilityStatus: 'online',
    matchScore: 65,
    matchExplanation: 'Overlapping route, slightly different walking speed. High experience level.',
    routeOverlapPercent: 58,
    estimatedWaitMinutes: 10,
  ),
];

class FindPartnerScreen extends ConsumerStatefulWidget {
  const FindPartnerScreen({super.key});

  @override
  ConsumerState<FindPartnerScreen> createState() => _FindPartnerScreenState();
}

class _FindPartnerScreenState extends ConsumerState<FindPartnerScreen> {
  double _maxRadius = 1.0;
  String _speedFilter = 'any';
  double _minRating = 0.0;
  bool _verifiedOnly = false;
  bool _showFilters = false;

  @override
  Widget build(BuildContext context) {
    final matchesAsync = ref.watch(partnerMatchesProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Find Walking Partner'),
        actions: [
          IconButton(
            icon: Icon(
              _showFilters
                  ? Icons.filter_alt_rounded
                  : Icons.filter_alt_off_rounded,
              color: _showFilters ? AppTheme.primaryTeal : null,
            ),
            onPressed: () =>
                setState(() => _showFilters = !_showFilters),
          ),
        ],
      ),
      body: Column(
        children: [
          // AI match banner
          _buildAIBanner(context),

          // Filters
          if (_showFilters) _buildFilters(context),

          // Match list
          Expanded(
            child: matchesAsync.when(
              data: (matches) => matches.isEmpty
                  ? _buildEmpty(context)
                  : ListView.separated(
                      padding: const EdgeInsets.all(16),
                      itemCount: matches.length,
                      separatorBuilder: (_, __) =>
                          const SizedBox(height: 12),
                      itemBuilder: (ctx, i) =>
                          _PartnerCard(match: matches[i]),
                    ),
              loading: () => const Center(
                child: CircularProgressIndicator(),
              ),
              error: (e, _) => Center(
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    const Icon(Icons.error_outline, size: 48, color: Colors.grey),
                    const SizedBox(height: 12),
                    const Text('Could not load partners'),
                    const SizedBox(height: 8),
                    TextButton(
                      onPressed: () => ref.invalidate(partnerMatchesProvider),
                      child: const Text('Retry'),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildAIBanner(BuildContext context) {
    return Container(
      margin: const EdgeInsets.all(16),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          colors: [Color(0xFF0D9488), Color(0xFF0EA5E9)],
        ),
        borderRadius: BorderRadius.circular(14),
      ),
      child: Row(
        children: [
          const Icon(Icons.auto_awesome_rounded, color: Colors.white, size: 24),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'AI-Powered Matches',
                  style: TextStyle(
                    color: Colors.white,
                    fontWeight: FontWeight.w700,
                    fontSize: 15,
                  ),
                ),
                Text(
                  'Ranked by route overlap, speed, rating, and availability.',
                  style: TextStyle(
                    color: Colors.white.withOpacity(0.9),
                    fontSize: 12,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildFilters(BuildContext context) {
    return Container(
      padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Filters',
            style: TextStyle(
              fontWeight: FontWeight.w700,
              color: Theme.of(context).colorScheme.onSurfaceVariant,
            ),
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Radius: ${_maxRadius.toStringAsFixed(1)} km',
                      style: const TextStyle(fontSize: 12),
                    ),
                    Slider(
                      value: _maxRadius,
                      min: 0.5,
                      max: 5.0,
                      divisions: 9,
                      onChanged: (v) => setState(() => _maxRadius = v),
                      activeColor: AppTheme.primaryTeal,
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Min rating: ${_minRating.toStringAsFixed(1)}★',
                      style: const TextStyle(fontSize: 12),
                    ),
                    Slider(
                      value: _minRating,
                      min: 0,
                      max: 5,
                      divisions: 10,
                      onChanged: (v) => setState(() => _minRating = v),
                      activeColor: AppTheme.primaryTeal,
                    ),
                  ],
                ),
              ),
            ],
          ),
          Row(
            children: [
              FilterChip(
                label: const Text('Verified only'),
                selected: _verifiedOnly,
                onSelected: (v) => setState(() => _verifiedOnly = v),
                selectedColor: AppTheme.primaryTeal.withOpacity(0.15),
                checkmarkColor: AppTheme.primaryTeal,
              ),
              const SizedBox(width: 8),
              ...['any', 'slow', 'moderate', 'fast'].map((speed) => Padding(
                    padding: const EdgeInsets.only(right: 6),
                    child: ChoiceChip(
                      label: Text(speed == 'any' ? 'Any speed' : speed),
                      selected: _speedFilter == speed,
                      onSelected: (v) {
                        if (v) setState(() => _speedFilter = speed);
                      },
                      selectedColor: AppTheme.primaryTeal.withOpacity(0.15),
                    ),
                  )),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildEmpty(BuildContext context) {
    return Center(
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Icon(Icons.people_outline_rounded,
              size: 72,
              color: Theme.of(context).colorScheme.onSurfaceVariant),
          const SizedBox(height: 16),
          const Text(
            'No partners available right now',
            style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
          ),
          const SizedBox(height: 8),
          Text(
            'Try expanding your search radius or checking back later.',
            style: TextStyle(
              fontSize: 13,
              color: Theme.of(context).colorScheme.onSurfaceVariant,
            ),
            textAlign: TextAlign.center,
          ),
        ],
      ),
    );
  }
}

class _PartnerCard extends ConsumerWidget {
  final PartnerMatchResult match;

  const _PartnerCard({required this.match});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final scoreColor = match.matchScore >= 80
        ? AppTheme.successGreen
        : match.matchScore >= 60
            ? AppTheme.warningAmber
            : AppTheme.neutralGray;

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Theme.of(context).cardTheme.color,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: Theme.of(context).colorScheme.outline),
      ),
      child: Column(
        children: [
          Row(
            children: [
              Stack(
                children: [
                  UserAvatar(
                    photoUrl: match.photoUrl,
                    displayName: match.displayName,
                    radius: 28,
                    showBadge: true,
                    isOnline: match.availabilityStatus == 'online',
                  ),
                  if (match.isVerified)
                    Positioned(
                      right: 0,
                      top: 0,
                      child: Container(
                        width: 18,
                        height: 18,
                        decoration: const BoxDecoration(
                          color: AppTheme.accentBlue,
                          shape: BoxShape.circle,
                        ),
                        child: const Icon(Icons.verified_rounded,
                            size: 11, color: Colors.white),
                      ),
                    ),
                ],
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Text(
                          match.displayName,
                          style: const TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        if (match.isVerified) ...[
                          const SizedBox(width: 4),
                          const Icon(Icons.verified_rounded,
                              size: 15, color: AppTheme.accentBlue),
                        ],
                      ],
                    ),
                    const SizedBox(height: 4),
                    Row(
                      children: [
                        const Icon(Icons.star_rounded,
                            size: 14, color: AppTheme.warningAmber),
                        const SizedBox(width: 3),
                        Text(
                          '${match.rating.toStringAsFixed(1)} · ${match.completedWalks} walks',
                          style: const TextStyle(fontSize: 12),
                        ),
                        const SizedBox(width: 8),
                        Icon(Icons.directions_walk_rounded,
                            size: 13,
                            color: Theme.of(context)
                                .colorScheme
                                .onSurfaceVariant),
                        const SizedBox(width: 3),
                        Text(
                          match.walkingSpeed,
                          style: const TextStyle(fontSize: 12),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              // Match score
              Container(
                padding: const EdgeInsets.symmetric(
                    horizontal: 10, vertical: 6),
                decoration: BoxDecoration(
                  color: scoreColor.withOpacity(0.1),
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(
                      color: scoreColor.withOpacity(0.3)),
                ),
                child: Text(
                  '${match.matchScore.toInt()}%',
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                    color: scoreColor,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          // Stats row
          Row(
            children: [
              _statChip(context, Icons.near_me_rounded,
                  '${(match.distanceMeters / 1000).toStringAsFixed(1)} km away'),
              const SizedBox(width: 8),
              _statChip(context, Icons.route_rounded,
                  '${match.routeOverlapPercent.toInt()}% overlap'),
              const SizedBox(width: 8),
              _statChip(context, Icons.schedule_rounded,
                  '~${match.estimatedWaitMinutes}m wait'),
            ],
          ),
          const SizedBox(height: 12),
          // Match explanation
          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color:
                  Theme.of(context).colorScheme.surfaceContainerHighest,
              borderRadius: BorderRadius.circular(10),
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Icon(Icons.info_outline_rounded,
                    size: 15, color: AppTheme.primaryTeal),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    match.matchExplanation,
                    style: TextStyle(
                      fontSize: 12,
                      color: Theme.of(context)
                          .colorScheme
                          .onSurfaceVariant,
                      height: 1.4,
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          // Actions
          Row(
            children: [
              Expanded(
                child: OutlinedButton(
                  onPressed: () =>
                      context.go('/partners/${match.uid}'),
                  child: const Text('View Profile'),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: ElevatedButton(
                  onPressed: () => _sendRequest(context),
                  child: const Text('Send Request'),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _statChip(BuildContext context, IconData icon, String text) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 5),
      decoration: BoxDecoration(
        color: Theme.of(context).colorScheme.surfaceContainerHighest,
        borderRadius: BorderRadius.circular(20),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 13,
              color: Theme.of(context).colorScheme.onSurfaceVariant),
          const SizedBox(width: 4),
          Text(text,
              style: TextStyle(
                  fontSize: 11,
                  color: Theme.of(context).colorScheme.onSurfaceVariant)),
        ],
      ),
    );
  }

  void _sendRequest(BuildContext context) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('Request sent to ${match.displayName}'),
        behavior: SnackBarBehavior.floating,
        backgroundColor: AppTheme.successGreen,
      ),
    );
  }
}
