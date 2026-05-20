import 'dart:io';

import 'package:dio/io.dart';
import 'package:flutter/services.dart';

import '../flavors/flavor.dart';

/// Dart-level TLS certificate pinning for the WeatherlyX API.
///
/// How it works
/// ------------
/// In [Flavor.prod] we load a bundled PEM file (our API CA certificate) into a
/// fresh [SecurityContext] that trusts **only** that CA and nothing from the OS
/// certificate store. Any server that can't prove it was signed by that CA is
/// rejected before the first byte of data is sent.
///
/// In [Flavor.dev] we fall back to the default [IOHttpClientAdapter] (OS trust
/// store + no certificate check override) so that local and staging environments
/// with self-signed or LetsEncrypt certs continue to work.
///
/// Rotation procedure
/// ------------------
/// 1. Obtain the new CA certificate in PEM format.
/// 2. Replace `assets/certs/api_ca.pem` in this repository.
/// 3. Update the SHA-256 SPKI pins in
///    `android/app/src/main/res/xml/network_security_config.xml`
///    — add the new pin alongside the old one (parallel pins) so users on
///    the old build still connect, then remove the old pin in the *next*
///    release after the CA has rotated.
/// 4. Release both platform builds (iOS + Android) before the old CA expires.
///
/// Android companion
/// -----------------
/// The Dart adapter covers connections made via Dio (all WeatherlyX API calls).
/// Native SDKs (Firebase, MapLibre, etc.) bypass the Dart HTTP stack and are
/// covered by `android/app/src/main/res/xml/network_security_config.xml`.
/// See `tools/android_network_security_config.xml.template` for the template.
abstract final class CertPinning {
  static const _assetPath = 'assets/certs/api_ca.pem';

  static IOHttpClientAdapter? _adapter;

  /// Call once in [main] / [bootstrap] before [runApp].
  ///
  /// In [Flavor.dev] this is a no-op (adapter remains null, default is used).
  /// In [Flavor.prod] the PEM is loaded from Flutter assets and a pinning
  /// adapter is constructed and cached for the lifetime of the process.
  static Future<void> initialize() async {
    if (FlavorScope.isDev) return; // skip in dev — local certs won't match

    final ByteData pem;
    try {
      pem = await rootBundle.load(_assetPath);
    } catch (e) {
      // If the cert asset is missing (e.g. CI build without secrets) we fail
      // loudly rather than silently falling back to the OS store.
      throw StateError(
        'CertPinning: failed to load $_assetPath — '
        'ensure the CA cert is bundled in the release build assets. '
        'Original error: $e',
      );
    }

    final ctx = SecurityContext(withTrustedRoots: false)
      ..setTrustedCertificatesBytes(pem.buffer.asUint8List());

    _adapter = IOHttpClientAdapter(
      createHttpClient: () {
        // `badCertificateCallback` returning false means "reject this cert" —
        // i.e. we never override the SecurityContext's verdict.
        return HttpClient(context: ctx)
          ..badCertificateCallback = (cert, host, port) => false;
      },
    );
  }

  /// The pinning adapter, or null in dev (caller uses Dio's default).
  static IOHttpClientAdapter? get adapter => _adapter;
}
