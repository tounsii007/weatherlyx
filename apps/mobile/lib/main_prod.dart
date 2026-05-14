import 'core/flavors/flavor.dart';
import 'main.dart' as base;

/// Production entrypoint. Build with:
///   flutter run --flavor prod -t lib/main_prod.dart
Future<void> main() => base.bootstrap(Flavor.prod);
