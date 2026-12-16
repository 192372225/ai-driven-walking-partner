import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/theme/app_theme.dart';

class EditProfileScreen extends ConsumerStatefulWidget {
  const EditProfileScreen({super.key});

  @override
  ConsumerState<EditProfileScreen> createState() => _EditProfileScreenState();
}

class _EditProfileScreenState extends ConsumerState<EditProfileScreen> {
  final TextEditingController _nameController = TextEditingController(text: 'Manikanta');
  String _walkingSpeed = 'Moderate (4.8 km/h)';
  String _preferredLanguage = 'English';
  bool _preferWellLit = true;
  bool _avoidIsolatedStretches = true;
  bool _discoverable = true;
  String _accessibilityNotes = 'None';

  @override
  void dispose() {
    _nameController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Edit Walking Profile'),
        actions: [
          TextButton(
            onPressed: () {
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(
                  content: Text('Profile preferences updated successfully!'),
                  backgroundColor: AppTheme.primaryTeal,
                ),
              );
              Navigator.pop(context);
            },
            child: const Text('Save', style: TextStyle(color: AppTheme.primaryTeal, fontWeight: FontWeight.bold, fontSize: 16)),
          ),
        ],
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Avatar editor
            Center(
              child: Stack(
                children: [
                  CircleAvatar(
                    radius: 46,
                    backgroundColor: AppTheme.primaryTeal.withOpacity(0.15),
                    child: Text(
                      _nameController.text.isNotEmpty ? _nameController.text[0].toUpperCase() : 'U',
                      style: const TextStyle(fontSize: 36, fontWeight: FontWeight.bold, color: AppTheme.primaryTeal),
                    ),
                  ),
                  Positioned(
                    bottom: 0,
                    right: 0,
                    child: CircleAvatar(
                      radius: 16,
                      backgroundColor: AppTheme.primaryTeal,
                      child: IconButton(
                        padding: EdgeInsets.zero,
                        icon: const Icon(Icons.camera_alt, color: Colors.white, size: 16),
                        onPressed: () {
                          ScaffoldMessenger.of(context).showSnackBar(
                            const SnackBar(content: Text('Select photo from gallery')),
                          );
                        },
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 24),

            // Display Name
            TextField(
              controller: _nameController,
              decoration: const InputDecoration(
                labelText: 'Display Name',
                prefixIcon: Icon(Icons.person_outline),
                border: OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: 20),

            // Walking Speed
            Text('Preferred Walking Speed', style: Theme.of(context).textTheme.titleSmall?.copyWith(fontWeight: FontWeight.bold)),
            const SizedBox(height: 8),
            DropdownButtonFormField<String>(
              value: _walkingSpeed,
              decoration: const InputDecoration(border: OutlineInputBorder(), prefixIcon: Icon(Icons.speed)),
              items: const [
                DropdownMenuItem(value: 'Leisurely (3.5 km/h)', child: Text('Leisurely (~3.5 km/h)')),
                DropdownMenuItem(value: 'Moderate (4.8 km/h)', child: Text('Moderate (~4.8 km/h)')),
                DropdownMenuItem(value: 'Brisk / Fast (6.0 km/h)', child: Text('Brisk / Fast (~6.0 km/h)')),
              ],
              onChanged: (val) {
                if (val != null) setState(() => _walkingSpeed = val);
              },
            ),
            const SizedBox(height: 20),

            // Safety Route Preferences
            Text('Route Safety Preferences', style: Theme.of(context).textTheme.titleSmall?.copyWith(fontWeight: FontWeight.bold)),
            const SizedBox(height: 8),
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text('Prioritize Well-Lit Corridors'),
              subtitle: const Text('Routes through lit streets and commercial corridors'),
              value: _preferWellLit,
              activeColor: AppTheme.primaryTeal,
              onChanged: (val) => setState(() => _preferWellLit = val),
            ),
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text('Avoid Isolated Stretches'),
              subtitle: const Text('Exclude unmonitored alleys or unpopulated walkways'),
              value: _avoidIsolatedStretches,
              activeColor: AppTheme.primaryTeal,
              onChanged: (val) => setState(() => _avoidIsolatedStretches = val),
            ),
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text('Discoverable for Partner Matching'),
              subtitle: const Text('Allow nearby verified users to propose walking syncs'),
              value: _discoverable,
              activeColor: AppTheme.primaryTeal,
              onChanged: (val) => setState(() => _discoverable = val),
            ),
            const SizedBox(height: 16),

            // Preferred Language
            Text('Language', style: Theme.of(context).textTheme.titleSmall?.copyWith(fontWeight: FontWeight.bold)),
            const SizedBox(height: 8),
            DropdownButtonFormField<String>(
              value: _preferredLanguage,
              decoration: const InputDecoration(border: OutlineInputBorder(), prefixIcon: Icon(Icons.language)),
              items: const [
                DropdownMenuItem(value: 'English', child: Text('English')),
                DropdownMenuItem(value: 'Hindi', child: Text('हिंदी (Hindi)')),
                DropdownMenuItem(value: 'Kannada', child: Text('ಕನ್ನಡ (Kannada)')),
                DropdownMenuItem(value: 'Telugu', child: Text('తెలుగు (Telugu)')),
                DropdownMenuItem(value: 'Tamil', child: Text('தமிழ் (Tamil)')),
              ],
              onChanged: (val) {
                if (val != null) setState(() => _preferredLanguage = val);
              },
            ),
            const SizedBox(height: 24),

            // Account deletion banner
            Center(
              child: TextButton.icon(
                icon: const Icon(Icons.delete_forever, color: Colors.red),
                label: const Text('Delete Account & All Personal Data', style: TextStyle(color: Colors.red)),
                onPressed: () {
                  showDialog(
                    context: context,
                    builder: (context) => AlertDialog(
                      title: const Text('Delete SafeWalk Account?'),
                      content: const Text(
                        'This will permanently remove your profile, verified badges, rating records, and emergency contact configurations. This action cannot be reversed.',
                      ),
                      actions: [
                        TextButton(onPressed: () => Navigator.pop(context), child: const Text('Cancel')),
                        ElevatedButton(
                          style: ElevatedButton.styleFrom(backgroundColor: Colors.red),
                          onPressed: () {
                            Navigator.pop(context);
                            Navigator.pop(context);
                            ScaffoldMessenger.of(context).showSnackBar(
                              const SnackBar(content: Text('Account deleted.')),
                            );
                          },
                          child: const Text('Confirm Delete', style: TextStyle(color: Colors.white)),
                        ),
                      ],
                    ),
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }
}
