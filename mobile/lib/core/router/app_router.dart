import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../presentation/auth/screens/splash_screen.dart';
import '../../presentation/auth/screens/landing_screen.dart';
import '../../presentation/auth/screens/login_screen.dart';
import '../../presentation/auth/screens/register_screen.dart';
import '../../presentation/auth/screens/forgot_password_screen.dart';
import '../../presentation/auth/screens/verify_email_screen.dart';
import '../../presentation/dashboard/screens/dashboard_screen.dart';
import '../../presentation/map/screens/map_screen.dart';
import '../../presentation/partners/screens/find_partner_screen.dart';
import '../../presentation/partners/screens/partner_details_screen.dart';
import '../../presentation/partners/screens/walking_session_screen.dart';
import '../../presentation/friends/screens/friends_screen.dart';
import '../../presentation/safety/screens/safety_center_screen.dart';
import '../../presentation/safety/screens/sos_screen.dart';
import '../../presentation/chat/screens/chat_screen.dart';
import '../../presentation/history/screens/history_screen.dart';
import '../../presentation/profile/screens/profile_screen.dart';
import '../../presentation/profile/screens/edit_profile_screen.dart';
import '../shell/main_shell.dart';
import '../services/auth_service.dart';

final appRouterProvider = Provider<GoRouter>((ref) {
  final authState = ref.watch(authStateProvider);

  return GoRouter(
    initialLocation: '/splash',
    debugLogDiagnostics: true,
    redirect: (context, state) {
      final isLoggedIn = authState.value != null;
      final isAuthRoute = state.matchedLocation.startsWith('/auth') ||
          state.matchedLocation == '/splash' ||
          state.matchedLocation == '/landing';

      if (state.matchedLocation == '/splash') return null;

      if (!isLoggedIn && !isAuthRoute) {
        return '/landing';
      }

      if (isLoggedIn && isAuthRoute) {
        return '/dashboard';
      }

      return null;
    },
    routes: [
      GoRoute(
        path: '/splash',
        builder: (ctx, state) => const SplashScreen(),
      ),
      GoRoute(
        path: '/landing',
        builder: (ctx, state) => const LandingScreen(),
      ),
      GoRoute(
        path: '/auth/login',
        builder: (ctx, state) => const LoginScreen(),
      ),
      GoRoute(
        path: '/auth/register',
        builder: (ctx, state) => const RegisterScreen(),
      ),
      GoRoute(
        path: '/auth/forgot-password',
        builder: (ctx, state) => const ForgotPasswordScreen(),
      ),
      GoRoute(
        path: '/auth/verify-email',
        builder: (ctx, state) => const VerifyEmailScreen(),
      ),
      ShellRoute(
        builder: (ctx, state, child) => MainShell(child: child),
        routes: [
          GoRoute(
            path: '/dashboard',
            builder: (ctx, state) => const DashboardScreen(),
          ),
          GoRoute(
            path: '/map',
            builder: (ctx, state) => const MapScreen(),
          ),
          GoRoute(
            path: '/partners',
            builder: (ctx, state) => const FindPartnerScreen(),
          ),
          GoRoute(
            path: '/partners/:partnerId',
            builder: (ctx, state) => PartnerDetailsScreen(
              partnerId: state.pathParameters['partnerId']!,
            ),
          ),
          GoRoute(
            path: '/session/:sessionId',
            builder: (ctx, state) => WalkingSessionScreen(
              sessionId: state.pathParameters['sessionId']!,
            ),
          ),
          GoRoute(
            path: '/friends',
            builder: (ctx, state) => const FriendsScreen(),
          ),
          GoRoute(
            path: '/safety',
            builder: (ctx, state) => const SafetyCenterScreen(),
          ),
          GoRoute(
            path: '/sos',
            builder: (ctx, state) => const SOSScreen(),
          ),
          GoRoute(
            path: '/chat/:sessionId',
            builder: (ctx, state) => ChatScreen(
              sessionId: state.pathParameters['sessionId']!,
            ),
          ),
          GoRoute(
            path: '/history',
            builder: (ctx, state) => const HistoryScreen(),
          ),
          GoRoute(
            path: '/profile',
            builder: (ctx, state) => const ProfileScreen(),
          ),
          GoRoute(
            path: '/profile/edit',
            builder: (ctx, state) => const EditProfileScreen(),
          ),
        ],
      ),
    ],
    errorBuilder: (context, state) => Scaffold(
      body: Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const Icon(Icons.error_outline, size: 64, color: Colors.red),
            const SizedBox(height: 16),
            Text('Page not found: ${state.uri}'),
            const SizedBox(height: 16),
            ElevatedButton(
              onPressed: () => context.go('/dashboard'),
              child: const Text('Go Home'),
            ),
          ],
        ),
      ),
    ),
  );
});
