import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/messaging/push_service.dart';
import '../core/theme/tokens.dart';
import '../main.dart' show firebaseAvailableProvider;
import 'primitives/surface.dart';

/// PushOptIn — soft-prompt card for severe-weather push notifications.
///
/// Critical UX rule: never auto-trigger the system permission dialog on
/// mount.  Browser + mobile OS guidelines both treat that as a dark pattern.
/// The card explains the value first; the actual prompt only fires after
/// the user taps Enable.
///
/// State machine
/// -------------
///   loading      → nothing rendered (avoids layout pop)
///   notSupported → nothing rendered (Firebase not configured in this build)
///   prompt       → CTA card with Enable button
///   granted      → confirmation row with "manage in Settings" hint
///   denied       → instructions row (programmatic re-prompt is OS-blocked)
class PushOptIn extends ConsumerStatefulWidget {
  const PushOptIn({super.key});

  @override
  ConsumerState<PushOptIn> createState() => _PushOptInState();
}

class _PushOptInState extends ConsumerState<PushOptIn> {
  AuthorizationStatus? _status;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _refresh());
  }

  Future<void> _refresh() async {
    if (!ref.read(firebaseAvailableProvider)) {
      if (mounted) setState(() => _status = AuthorizationStatus.notDetermined);
      return;
    }
    final s = await ref.read(pushServiceProvider).currentStatus();
    if (mounted) setState(() => _status = s);
  }

  Future<void> _enable() async {
    setState(() => _busy = true);
    try {
      final s = await ref.read(pushServiceProvider).requestPermission();
      if (!mounted) return;
      setState(() {
        _status = s;
        _busy = false;
      });
      if (s == AuthorizationStatus.authorized || s == AuthorizationStatus.provisional) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Alerts enabled')),
        );
      }
    } catch (_) {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!ref.watch(firebaseAvailableProvider)) return const SizedBox.shrink();
    if (_status == null) return const SizedBox.shrink();

    final scheme = Theme.of(context).colorScheme;

    switch (_status!) {
      case AuthorizationStatus.authorized:
      case AuthorizationStatus.provisional:
        return const _SubscribedTile(
          message: "You'll get severe weather alerts here.",
        );
      case AuthorizationStatus.denied:
        return const _DeniedTile(
          title: 'Notifications are blocked',
          body:
              'To get severe-weather alerts, enable notifications for WeatherlyX in your device Settings.',
        );
      case AuthorizationStatus.notDetermined:
        return _PromptTile(
          busy: _busy,
          title: 'Get severe-weather alerts',
          body:
              'Receive thunder, snow and wind alerts for your saved places even when the app is closed.',
          enableLabel: 'Enable alerts',
          scheme: scheme,
          onEnable: _enable,
        );
    }
  }
}

class _SubscribedTile extends StatelessWidget {
  const _SubscribedTile({required this.message});
  final String message;

  @override
  Widget build(BuildContext context) {
    return Surface(
      tier: SurfaceTier.t2,
      radius: WxTokens.radiusLg,
      padding: const EdgeInsets.all(14),
      child: Row(
        children: [
          Container(
            width: 36,
            height: 36,
            decoration: const BoxDecoration(
              color: Color(0x3322C55E),
              shape: BoxShape.circle,
            ),
            child: const Icon(
              Icons.notifications_active_outlined,
              color: Color(0xFF22C55E),
              size: 18,
            ),
          ),
          const SizedBox(width: WxTokens.space3),
          Expanded(child: Text(message)),
        ],
      ),
    );
  }
}

class _DeniedTile extends StatelessWidget {
  const _DeniedTile({required this.title, required this.body});
  final String title;
  final String body;

  @override
  Widget build(BuildContext context) {
    return Surface(
      tier: SurfaceTier.t2,
      radius: WxTokens.radiusLg,
      padding: const EdgeInsets.all(14),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 36,
            height: 36,
            decoration: const BoxDecoration(
              color: Color(0x33F59E0B),
              shape: BoxShape.circle,
            ),
            child: const Icon(
              Icons.notifications_off_outlined,
              color: Color(0xFFF59E0B),
              size: 18,
            ),
          ),
          const SizedBox(width: WxTokens.space3),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  title,
                  style: const TextStyle(
                    fontFamily: 'Manrope',
                    fontWeight: FontWeight.w600,
                    fontSize: 14,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  body,
                  style: TextStyle(
                    fontSize: 12.5,
                    color: Theme.of(context)
                        .colorScheme
                        .onSurface
                        .withValues(alpha: 0.7),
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

class _PromptTile extends StatelessWidget {
  const _PromptTile({
    required this.busy,
    required this.title,
    required this.body,
    required this.enableLabel,
    required this.scheme,
    required this.onEnable,
  });

  final bool busy;
  final String title;
  final String body;
  final String enableLabel;
  final ColorScheme scheme;
  final VoidCallback onEnable;

  @override
  Widget build(BuildContext context) {
    return Surface(
      tier: SurfaceTier.t2,
      radius: WxTokens.radiusLg,
      padding: const EdgeInsets.all(16),
      child: Stack(
        children: [
          // Soft halo to draw the eye
          Positioned(
            right: -32,
            top: -32,
            child: Container(
              width: 100,
              height: 100,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: scheme.primary.withValues(alpha: 0.18),
                boxShadow: [
                  BoxShadow(
                    color: scheme.primary.withValues(alpha: 0.3),
                    blurRadius: 40,
                    spreadRadius: 4,
                  ),
                ],
              ),
            ),
          ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    width: 40,
                    height: 40,
                    decoration: BoxDecoration(
                      color: scheme.primary.withValues(alpha: 0.15),
                      shape: BoxShape.circle,
                    ),
                    child: Icon(
                      Icons.notifications_outlined,
                      color: scheme.primary,
                      size: 20,
                    ),
                  ),
                  const SizedBox(width: WxTokens.space3),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          title,
                          style: const TextStyle(
                            fontFamily: 'Manrope',
                            fontWeight: FontWeight.w600,
                            fontSize: 15,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          body,
                          style: TextStyle(
                            fontSize: 12.5,
                            color: scheme.onSurface.withValues(alpha: 0.7),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: WxTokens.space4),
              Align(
                alignment: Alignment.centerRight,
                child: FilledButton(
                  onPressed: busy ? null : onEnable,
                  child: busy
                      ? const SizedBox(
                          width: 16,
                          height: 16,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: Colors.white,
                          ),
                        )
                      : Text(enableLabel),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
