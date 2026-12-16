import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/services/auth_service.dart';
import '../../../core/theme/app_theme.dart';
import '../../shared/widgets/user_avatar.dart';

class ProfileScreen extends ConsumerWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final userAsync = ref.watch(currentUserProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Profile'),
        actions: [
          IconButton(
            icon: const Icon(Icons.edit_outlined),
            onPressed: () => context.go('/profile/edit'),
          ),
        ],
      ),
      body: userAsync.when(
        data: (user) {
          if (user == null) {
            return const Center(child: Text('No profile data'));
          }
          return SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: Column(
              children: [
                UserAvatar(
                  photoUrl: user.photoURL,
                  displayName: user.displayName,
                  radius: 48,
                  showBadge: true,
                  isOnline: user.availabilityStatus == 'online',
                ),
                const SizedBox(height: 16),
                Text(
                  user.displayName,
                  style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 4),
                Text(
                  user.email,
                  style: TextStyle(
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
                ),
                const SizedBox(height: 8),
                if (user.emailVerified)
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                    decoration: BoxDecoration(
                      color: AppTheme.successGreen.withOpacity(0.1),
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(color: AppTheme.successGreen.withOpacity(0.3)),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(Icons.verified_rounded, size: 14, color: AppTheme.successGreen),
                        const SizedBox(width: 4),
                        const Text('Email Verified', style: TextStyle(fontSize: 12, color: AppTheme.successGreen, fontWeight: FontWeight.w600)),
                      ],
                    ),
                  ),
                const SizedBox(height: 24),
                // Stats
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                  children: [
                    _statItem('${user.completedWalks}', 'Walks'),
                    _statItem(user.rating > 0 ? '${user.rating.toStringAsFixed(1)}★' : 'N/A', 'Rating'),
                    _statItem(user.availabilityStatus.toUpperCase(), 'Status'),
                  ],
                ),
                const SizedBox(height: 32),
                const Divider(),
                const SizedBox(height: 16),
                // Settings
                _settingTile(context, Icons.edit_outlined, 'Edit Profile', () => context.go('/profile/edit')),
                _settingTile(context, Icons.shield_outlined, 'Safety Center', () => context.go('/safety')),
                _settingTile(context, Icons.history_rounded, 'Walking History', () => context.go('/history')),
                _settingTile(context, Icons.notifications_outlined, 'Notifications', () {}),
                _settingTile(context, Icons.lock_outline_rounded, 'Privacy Settings', () {}),
                _settingTile(context, Icons.dark_mode_outlined, 'Appearance', () {}),
                _settingTile(context, Icons.help_outline_rounded, 'Help & Support', () {}),
                const SizedBox(height: 16),
                SizedBox(
                  width: double.infinity,
                  child: OutlinedButton(
                    onPressed: () async {
                      await ref.read(authServiceProvider).signOut();
                      if (context.mounted) context.go('/landing');
                    },
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppTheme.emergencyRed,
                      side: const BorderSide(color: AppTheme.emergencyRed),
                    ),
                    child: const Text('Sign Out'),
                  ),
                ),
              ],
            ),
          );
        },
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => Center(child: Text('Error: $e')),
      ),
    );
  }

  Widget _statItem(String value, String label) {
    return Column(
      children: [
        Text(value, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
        const SizedBox(height: 4),
        Text(label, style: const TextStyle(fontSize: 12, color: AppTheme.neutralGray)),
      ],
    );
  }

  Widget _settingTile(BuildContext context, IconData icon, String title, VoidCallback onTap) {
    return ListTile(
      contentPadding: EdgeInsets.zero,
      leading: Icon(icon, size: 22),
      title: Text(title, style: const TextStyle(fontSize: 15)),
      trailing: const Icon(Icons.arrow_forward_ios_rounded, size: 14),
      onTap: onTap,
    );
  }
}
