import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../../core/theme/app_theme.dart';

class SafetyCenterScreen extends ConsumerWidget {
  const SafetyCenterScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Safety Center'),
        backgroundColor: AppTheme.emergencyRed,
        foregroundColor: Colors.white,
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Emergency numbers (India)
            _buildSection(
              context,
              'Emergency Services',
              Icons.local_police_rounded,
              AppTheme.emergencyRed,
              [
                _EmergencyContact('Emergency (India)', '112', Icons.emergency_rounded),
                _EmergencyContact('Police', '100', Icons.local_police_rounded),
                _EmergencyContact('Ambulance', '108', Icons.local_hospital_rounded),
                _EmergencyContact('Fire', '101', Icons.fireplace_rounded),
                _EmergencyContact('Women Helpline', '1091', Icons.woman_rounded),
              ],
            ),
            const SizedBox(height: 20),
            _buildSection(
              context,
              'Safety Features',
              Icons.shield_rounded,
              AppTheme.primaryTeal,
              [],
              customChild: Column(
                children: [
                  _SafetyFeatureTile(
                    icon: Icons.warning_rounded,
                    title: 'SOS Alert',
                    subtitle: 'Send emergency alert to trusted contacts',
                    color: AppTheme.emergencyRed,
                    onTap: () => Navigator.pushNamed(context, '/sos'),
                  ),
                  _SafetyFeatureTile(
                    icon: Icons.contact_phone_rounded,
                    title: 'Trusted Contacts',
                    subtitle: 'Manage emergency contact list',
                    color: AppTheme.primaryTeal,
                    onTap: () {},
                  ),
                  _SafetyFeatureTile(
                    icon: Icons.route_rounded,
                    title: 'Route Deviation Alerts',
                    subtitle: 'Get notified when off route',
                    color: AppTheme.warningAmber,
                    onTap: () {},
                  ),
                  _SafetyFeatureTile(
                    icon: Icons.share_location_rounded,
                    title: 'Share Live Trip',
                    subtitle: 'Share your trip with trusted contacts',
                    color: AppTheme.accentBlue,
                    onTap: () {},
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildSection(
    BuildContext context,
    String title,
    IconData icon,
    Color color,
    List<_EmergencyContact> contacts, {
    Widget? customChild,
  }) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Icon(icon, color: color, size: 20),
            const SizedBox(width: 8),
            Text(
              title,
              style: const TextStyle(
                fontSize: 17,
                fontWeight: FontWeight.w700,
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),
        if (customChild != null) customChild,
        ...contacts.map((c) => _buildEmergencyTile(context, c)),
      ],
    );
  }

  Widget _buildEmergencyTile(
      BuildContext context, _EmergencyContact contact) {
    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      child: ListTile(
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(12),
          side: BorderSide(color: Theme.of(context).colorScheme.outline),
        ),
        leading: Container(
          width: 40,
          height: 40,
          decoration: BoxDecoration(
            color: AppTheme.emergencyRed.withOpacity(0.1),
            borderRadius: BorderRadius.circular(10),
          ),
          child: Icon(contact.icon, color: AppTheme.emergencyRed, size: 20),
        ),
        title: Text(contact.name,
            style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 14)),
        subtitle: Text(contact.number,
            style: const TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.w700,
                color: AppTheme.emergencyRed)),
        trailing: IconButton(
          icon: const Icon(Icons.phone_rounded, color: AppTheme.successGreen),
          onPressed: () => launchUrl(Uri.parse('tel:${contact.number}')),
        ),
      ),
    );
  }
}

class _EmergencyContact {
  final String name;
  final String number;
  final IconData icon;
  const _EmergencyContact(this.name, this.number, this.icon);
}

class _SafetyFeatureTile extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  final Color color;
  final VoidCallback onTap;

  const _SafetyFeatureTile({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.color,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      child: ListTile(
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(12),
          side: BorderSide(color: Theme.of(context).colorScheme.outline),
        ),
        leading: Container(
          width: 40,
          height: 40,
          decoration: BoxDecoration(
            color: color.withOpacity(0.1),
            borderRadius: BorderRadius.circular(10),
          ),
          child: Icon(icon, color: color, size: 20),
        ),
        title: Text(title,
            style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 14)),
        subtitle: Text(subtitle, style: const TextStyle(fontSize: 12)),
        trailing: const Icon(Icons.arrow_forward_ios_rounded, size: 14),
        onTap: onTap,
      ),
    );
  }
}
