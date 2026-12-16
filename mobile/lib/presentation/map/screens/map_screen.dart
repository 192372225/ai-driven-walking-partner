import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/services/location_service.dart';

enum MapFilter { all, emergency, police, hospitals, transit, friends }

class MapScreen extends ConsumerStatefulWidget {
  const MapScreen({super.key});

  @override
  ConsumerState<MapScreen> createState() => _MapScreenState();
}

class _MapScreenState extends ConsumerState<MapScreen> {
  MapFilter _currentFilter = MapFilter.all;
  bool _offlineModeActive = false;
  bool _routeDeviationAlertEnabled = true;
  bool _isNavigating = false;
  String _searchQuery = '';
  final TextEditingController _searchController = TextEditingController();

  // Mock nearby places
  final List<Map<String, dynamic>> _safetyPlaces = [
    {
      'id': 'p1',
      'name': 'Central Police Station',
      'type': 'police',
      'distance': '0.4 km',
      'phone': '112',
      'verified': true,
      'address': 'MG Road, Safety Block',
      'lat': 12.9716,
      'lng': 77.5946,
    },
    {
      'id': 'h1',
      'name': 'City Emergency Hospital',
      'type': 'hospital',
      'distance': '0.8 km',
      'phone': '108',
      'verified': true,
      'address': 'Healthcare Ave, Sector 4',
      'lat': 12.9750,
      'lng': 77.5980,
    },
    {
      'id': 'b1',
      'name': 'Metro Transit Bus Stop',
      'type': 'transit',
      'distance': '0.2 km',
      'phone': '',
      'verified': true,
      'address': 'Line 4 & 7 Junction',
      'lat': 12.9705,
      'lng': 77.5920,
    },
    {
      'id': 'f1',
      'name': 'Priya S. (Friend)',
      'type': 'friend',
      'distance': '0.3 km',
      'phone': '+91 98765 43210',
      'verified': true,
      'address': 'Walking nearby — Shared 1 hr',
      'lat': 12.9720,
      'lng': 77.5930,
    },
  ];

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  void _showOfflineManagerModal() {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (context) {
        return StatefulBuilder(
          builder: (context, setModalState) {
            return Padding(
              padding: const EdgeInsets.all(24.0),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        'Offline Map Manager',
                        style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.bold),
                      ),
                      IconButton(
                        icon: const Icon(Icons.close),
                        onPressed: () => Navigator.pop(context),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Text(
                    'Download safe route tiles and emergency contact caches for offline navigation without cellular data.',
                    style: TextStyle(color: Colors.grey[600], fontSize: 13),
                  ),
                  const SizedBox(height: 16),
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: AppTheme.primaryTeal.withOpacity(0.08),
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: AppTheme.primaryTeal.withOpacity(0.3)),
                    ),
                    child: Row(
                      children: [
                        const Icon(Icons.storage_rounded, color: AppTheme.primaryTeal),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: const [
                              Text('Downloaded Areas (2 of 5 regions)', style: TextStyle(fontWeight: FontWeight.w600)),
                              Text('Storage used: 38.4 MB / 200 MB limit', style: TextStyle(fontSize: 12, color: Colors.grey)),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 16),
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const CircleAvatar(
                      backgroundColor: Colors.teal,
                      child: Icon(Icons.check, color: Colors.white, size: 18),
                    ),
                    title: const Text('Downtown & University Campus'),
                    subtitle: const Text('Downloaded • 24.2 MB • Updated 2 days ago'),
                    trailing: IconButton(
                      icon: const Icon(Icons.delete_outline, color: Colors.red),
                      onPressed: () {
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(content: Text('Removed offline map region')),
                        );
                      },
                    ),
                  ),
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const CircleAvatar(
                      backgroundColor: Colors.teal,
                      child: Icon(Icons.check, color: Colors.white, size: 18),
                    ),
                    title: const Text('South Sector & Metro Corridor'),
                    subtitle: const Text('Downloaded • 14.2 MB • Updated yesterday'),
                    trailing: IconButton(
                      icon: const Icon(Icons.delete_outline, color: Colors.red),
                      onPressed: () {},
                    ),
                  ),
                  const SizedBox(height: 16),
                  SizedBox(
                    width: double.infinity,
                    child: ElevatedButton.icon(
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppTheme.primaryTeal,
                        padding: const EdgeInsets.symmetric(vertical: 14),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                      ),
                      icon: const Icon(Icons.download_rounded, color: Colors.white),
                      label: const Text('Download Current Map Area (18 MB)', style: TextStyle(color: Colors.white)),
                      onPressed: () {
                        Navigator.pop(context);
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(
                            content: Text('Area downloaded successfully for offline safe walking!'),
                            backgroundColor: AppTheme.primaryTeal,
                          ),
                        );
                      },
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
    final locationAsync = ref.watch(currentLocationProvider);
    final isDark = Theme.of(context).brightness == Brightness.dark;

    final filteredPlaces = _safetyPlaces.where((p) {
      if (_currentFilter == MapFilter.all) return true;
      if (_currentFilter == MapFilter.police && p['type'] == 'police') return true;
      if (_currentFilter == MapFilter.hospitals && p['type'] == 'hospital') return true;
      if (_currentFilter == MapFilter.transit && p['type'] == 'transit') return true;
      if (_currentFilter == MapFilter.friends && p['type'] == 'friend') return true;
      if (_currentFilter == MapFilter.emergency && (p['type'] == 'police' || p['type'] == 'hospital')) return true;
      return false;
    }).toList();

    return Scaffold(
      body: Stack(
        children: [
          // Simulated Interactive Map Canvas with Route Polylines and Pins
          Container(
            color: isDark ? const Color(0xFF1E293B) : const Color(0xFFE2E8F0),
            child: CustomPaint(
              painter: MapVisualPainter(isDark: isDark, isNavigating: _isNavigating),
              child: Container(),
            ),
          ),

          // Top Header & Search Bar
          SafeArea(
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16.0, vertical: 8.0),
              child: Column(
                children: [
                  Card(
                    elevation: 4,
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 12.0, vertical: 4.0),
                      child: Row(
                        children: [
                          const Icon(Icons.search_rounded, color: AppTheme.primaryTeal),
                          const SizedBox(width: 8),
                          Expanded(
                            child: TextField(
                              controller: _searchController,
                              decoration: const InputDecoration(
                                hintText: 'Search destination, hospital, police...',
                                border: InputBorder.none,
                                isDense: true,
                              ),
                              onSubmitted: (query) {
                                setState(() {
                                  _searchQuery = query;
                                  _isNavigating = true;
                                });
                              },
                            ),
                          ),
                          if (_searchController.text.isNotEmpty)
                            IconButton(
                              icon: const Icon(Icons.clear, size: 20),
                              onPressed: () {
                                _searchController.clear();
                                setState(() {
                                  _searchQuery = '';
                                  _isNavigating = false;
                                });
                              },
                            ),
                          IconButton(
                            icon: const Icon(Icons.offline_pin_outlined, color: AppTheme.primaryTeal),
                            tooltip: 'Offline Maps',
                            onPressed: _showOfflineManagerModal,
                          ),
                        ],
                      ),
                    ),
                  ),

                  // Category Filter Chips
                  SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    padding: const EdgeInsets.only(top: 8),
                    child: Row(
                      children: [
                        _buildFilterChip('All Safe Places', MapFilter.all, Icons.map_outlined),
                        const SizedBox(width: 8),
                        _buildFilterChip('Police (112)', MapFilter.police, Icons.local_police_outlined),
                        const SizedBox(width: 8),
                        _buildFilterChip('Hospitals (108)', MapFilter.hospitals, Icons.local_hospital_outlined),
                        const SizedBox(width: 8),
                        _buildFilterChip('Bus Stops', MapFilter.transit, Icons.directions_bus_outlined),
                        const SizedBox(width: 8),
                        _buildFilterChip('Active Friends', MapFilter.friends, Icons.people_outline),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),

          // Route navigation active card (if route is selected)
          if (_isNavigating)
            Positioned(
              top: 130,
              left: 16,
              right: 16,
              child: Card(
                elevation: 6,
                color: AppTheme.primaryTeal,
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                child: Padding(
                  padding: const EdgeInsets.all(16.0),
                  child: Row(
                    children: [
                      const CircleAvatar(
                        backgroundColor: Colors.white,
                        child: Icon(Icons.navigation_rounded, color: AppTheme.primaryTeal),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Text(
                              'Safe Walking Route • 1.4 km',
                              style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 16),
                            ),
                            const Text(
                              'Estimated 18 min • Well-lit route with 2 police posts',
                              style: TextStyle(color: Colors.white70, fontSize: 12),
                            ),
                          ],
                        ),
                      ),
                      IconButton(
                        icon: const Icon(Icons.close, color: Colors.white),
                        onPressed: () => setState(() => _isNavigating = false),
                      ),
                    ],
                  ),
                ),
              ),
            ),

          // Bottom Sheet: Nearby Safe Locations List
          DraggableScrollableSheet(
            initialChildSize: 0.32,
            minChildSize: 0.16,
            maxChildSize: 0.65,
            builder: (context, scrollController) {
              return Container(
                decoration: BoxDecoration(
                  color: Theme.of(context).cardColor,
                  borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
                  boxShadow: [
                    BoxShadow(color: Colors.black.withOpacity(0.1), blurRadius: 10, offset: const Offset(0, -3)),
                  ],
                ),
                child: ListView(
                  controller: scrollController,
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                  children: [
                    Center(
                      child: Container(
                        width: 40,
                        height: 5,
                        decoration: BoxDecoration(
                          color: Colors.grey.withOpacity(0.4),
                          borderRadius: BorderRadius.circular(10),
                        ),
                      ),
                    ),
                    const SizedBox(height: 12),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          'Nearby Verified Services',
                          style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.bold),
                        ),
                        Text(
                          '${filteredPlaces.length} points found',
                          style: TextStyle(color: Colors.grey[600], fontSize: 12),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    ...filteredPlaces.map((place) => _buildPlaceItem(place)),
                  ],
                ),
              );
            },
          ),

          // Floating Action Buttons: My Location & Quick SOS
          Positioned(
            right: 16,
            bottom: 270,
            child: Column(
              children: [
                FloatingActionButton.small(
                  heroTag: 'recenter_map',
                  backgroundColor: Theme.of(context).cardColor,
                  onPressed: () {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(content: Text('Centered to current GPS location')),
                    );
                  },
                  child: const Icon(Icons.my_location, color: AppTheme.primaryTeal),
                ),
                const SizedBox(height: 8),
                FloatingActionButton.small(
                  heroTag: 'find_partner_shortcut',
                  backgroundColor: AppTheme.primaryTeal,
                  onPressed: () => context.push('/find-partner'),
                  child: const Icon(Icons.person_search_rounded, color: Colors.white),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildFilterChip(String label, MapFilter filter, IconData icon) {
    final isSelected = _currentFilter == filter;
    return ChoiceChip(
      avatar: Icon(icon, size: 16, color: isSelected ? Colors.white : AppTheme.primaryTeal),
      label: Text(label),
      selected: isSelected,
      selectedColor: AppTheme.primaryTeal,
      labelStyle: TextStyle(
        color: isSelected ? Colors.white : Theme.of(context).textTheme.bodyMedium?.color,
        fontSize: 12,
        fontWeight: isSelected ? FontWeight.bold : FontWeight.normal,
      ),
      onSelected: (val) {
        if (val) setState(() => _currentFilter = filter);
      },
    );
  }

  Widget _buildPlaceItem(Map<String, dynamic> place) {
    IconData icon;
    Color iconColor;
    switch (place['type']) {
      case 'police':
        icon = Icons.local_police_rounded;
        iconColor = Colors.blue;
        break;
      case 'hospital':
        icon = Icons.local_hospital_rounded;
        iconColor = Colors.redAccent;
        break;
      case 'transit':
        icon = Icons.directions_bus_rounded;
        iconColor = Colors.teal;
        break;
      default:
        icon = Icons.person_pin_circle_rounded;
        iconColor = Colors.purple;
    }

    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Theme.of(context).scaffoldBackgroundColor.withOpacity(0.5),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: Colors.grey.withOpacity(0.2)),
      ),
      child: Row(
        children: [
          CircleAvatar(
            backgroundColor: iconColor.withOpacity(0.15),
            child: Icon(icon, color: iconColor, size: 20),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Flexible(
                      child: Text(
                        place['name'],
                        style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 14),
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    if (place['verified'] == true) ...[
                      const SizedBox(width: 4),
                      const Icon(Icons.verified, color: Colors.blue, size: 14),
                    ],
                  ],
                ),
                Text(
                  '${place['address']} • ${place['distance']}',
                  style: TextStyle(color: Colors.grey[600], fontSize: 12),
                ),
              ],
            ),
          ),
          if ((place['phone'] as String).isNotEmpty)
            IconButton(
              icon: const Icon(Icons.phone, color: Colors.green, size: 20),
              onPressed: () {
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(content: Text('Dialing ${place['name']}: ${place['phone']}')),
                );
              },
            ),
          IconButton(
            icon: const Icon(Icons.directions_walk, color: AppTheme.primaryTeal, size: 20),
            onPressed: () {
              setState(() => _isNavigating = true);
            },
          ),
        ],
      ),
    );
  }
}

class MapVisualPainter extends CustomPainter {
  final bool isDark;
  final bool isNavigating;

  MapVisualPainter({required this.isDark, required this.isNavigating});

  @override
  void paint(Canvas canvas, Size size) {
    final gridPaint = Paint()
      ..color = isDark ? Colors.white.withOpacity(0.04) : Colors.black.withOpacity(0.04)
      ..strokeWidth = 1.0;

    // Draw map grid roads
    for (double x = 0; x < size.width; x += 50) {
      canvas.drawLine(Offset(x, 0), Offset(x, size.height), gridPaint);
    }
    for (double y = 0; y < size.height; y += 50) {
      canvas.drawLine(Offset(0, y), Offset(size.width, y), gridPaint);
    }

    // Draw main boulevard
    final roadPaint = Paint()
      ..color = isDark ? const Color(0xFF334155) : const Color(0xFFCBD5E1)
      ..strokeWidth = 16
      ..strokeCap = StrokeCap.round;
    canvas.drawLine(Offset(0, size.height * 0.45), Offset(size.width, size.height * 0.45), roadPaint);
    canvas.drawLine(Offset(size.width * 0.4, 0), Offset(size.width * 0.4, size.height), roadPaint);

    // If navigating, draw safe polyline corridor
    if (isNavigating) {
      final safeGlow = Paint()
        ..color = AppTheme.primaryTeal.withOpacity(0.3)
        ..strokeWidth = 12
        ..strokeCap = StrokeCap.round
        ..style = PaintingStyle.stroke;

      final safePath = Path()
        ..moveTo(size.width * 0.4, size.height * 0.6)
        ..lineTo(size.width * 0.4, size.height * 0.45)
        ..lineTo(size.width * 0.75, size.height * 0.45)
        ..lineTo(size.width * 0.75, size.height * 0.3);

      canvas.drawPath(safePath, safeGlow);

      final routePaint = Paint()
        ..color = AppTheme.primaryTeal
        ..strokeWidth = 5
        ..strokeCap = StrokeCap.round
        ..style = PaintingStyle.stroke;
      canvas.drawPath(safePath, routePaint);

      // Destination pin
      final destPin = Paint()..color = Colors.redAccent;
      canvas.drawCircle(Offset(size.width * 0.75, size.height * 0.3), 8, destPin);
    }

    // Current User Location Indicator with pulsating circle
    final userPaint = Paint()..color = AppTheme.primaryTeal;
    final pulsePaint = Paint()
      ..color = AppTheme.primaryTeal.withOpacity(0.25)
      ..style = PaintingStyle.fill;

    final userOffset = Offset(size.width * 0.4, size.height * 0.6);
    canvas.drawCircle(userOffset, 20, pulsePaint);
    canvas.drawCircle(userOffset, 8, userPaint);
    final innerDot = Paint()..color = Colors.white;
    canvas.drawCircle(userOffset, 3, innerDot);
  }

  @override
  bool shouldRepaint(covariant MapVisualPainter oldDelegate) {
    return oldDelegate.isDark != isDark || oldDelegate.isNavigating != isNavigating;
  }
}
