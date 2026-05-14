import 'core/flavors/flavor.dart';
import 'main.dart' as base;

/// Dev/staging entrypoint. Build with:
///   flutter run --flavor dev -t lib/main_dev.dart
Future<void> main() => base.bootstrap(Flavor.dev);
