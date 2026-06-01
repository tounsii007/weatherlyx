import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/security/app_check_service.dart';
import '../core/security/cert_pinning.dart';
import 'models/weather.dart';

/// Thin Dio-based client for the WeatherlyX backend. The repository sits on top
/// of this and adds offline fallback / cache reads.
///
/// In production builds, Dio uses [CertPinning.adapter] — a custom
/// [IOHttpClientAdapter] that pins TLS connections to the API CA certificate
/// bundled at `assets/certs/api_ca.pem`. In dev builds the default OS trust
/// store is used so local / staging servers with self-signed certs work.
class WeatherlyApi {
  WeatherlyApi(this.baseUrl, {String? locale, AppCheckService? appCheck})
      : _appCheck = appCheck,
        _dio = Dio(BaseOptions(
          baseUrl: '$baseUrl/v1',
          connectTimeout: const Duration(seconds: 4),
          receiveTimeout: const Duration(seconds: 8),
          headers: {
            'accept-language': locale ?? 'en',
            'accept': 'application/json',
            'x-client': 'weatherlyx-mobile/0.1',
          },
        ),) {
    // Apply cert pinning adapter if available (prod only; null → default adapter).
    final pinning = CertPinning.adapter;
    if (pinning != null) _dio.httpClientAdapter = pinning;

    _dio.interceptors.add(_AppCheckInterceptor(_appCheck));
    // Pass the parent Dio so the retry path inherits the pinned adapter — a
    // fresh Dio() would bypass cert pinning entirely.
    _dio.interceptors.add(_RetryInterceptor(_dio));
  }

  final String baseUrl;
  final Dio _dio;
  final AppCheckService? _appCheck;

  Future<WeatherResponse> getWeather({
    int? placeId,
    double? lat,
    double? lon,
    String tempUnit = 'c',
    String windUnit = 'kmh',
  }) async {
    final params = <String, dynamic>{
      'units.temperature': tempUnit,
      'units.wind': windUnit,
      if (placeId != null) 'placeId': placeId,
      if (lat != null) 'lat': lat,
      if (lon != null) 'lon': lon,
    };
    final res = await _dio.get<Map<String, dynamic>>('weather', queryParameters: params);
    return WeatherResponse.fromJson(res.data!);
  }

  Future<List<PlaceSuggestion>> searchPlaces(
    String q, {
    String lang = 'en',
    int limit = 10,
  }) async {
    final res = await _dio.get<List<dynamic>>('places/search', queryParameters: {
      'q': q, 'lang': lang, 'limit': limit,
    },);
    return res.data!
        .cast<Map<String, dynamic>>()
        .map(PlaceSuggestion.fromJson)
        .toList(growable: false);
  }

  Future<PlaceSuggestion?> nearbyPlace(double lat, double lon) async {
    final res = await _dio.get<Map<String, dynamic>?>(
      'places/nearby',
      queryParameters: {'lat': lat, 'lon': lon},
    );
    final data = res.data;
    if (data == null || data.isEmpty) return null;
    return PlaceSuggestion.fromJson(data);
  }

  Future<({String text, int ageSeconds})> aiSummary({
    required int placeId,
    required String locale,
    String audience = 'general',
  }) async {
    final res = await _dio.post<Map<String, dynamic>>('ai/summary', data: {
      'placeId': placeId, 'locale': locale, 'audience': audience,
    },);
    return (
      text: (res.data!['text'] ?? '') as String,
      ageSeconds: (res.data!['ageSeconds'] as num? ?? 0).toInt(),
    );
  }

  Future<bool> ping() async {
    try {
      final r = await _dio.get<Map<String, dynamic>>('health');
      return r.statusCode == 200;
    } catch (_) {
      return false;
    }
  }

  Future<void> registerPushSubscription({
    required String token,
    required String platform,
    int? placeId,
    List<String> types = const ['severe'],
    int? quietFrom,
    int? quietTo,
  }) async {
    await _dio.post<void>('me/push/subscribe', data: {
      'token': token,
      'platform': platform,
      if (placeId != null) 'placeId': placeId,
      'types': types,
      // Only send a complete quiet-hours window; the backend rejects a half-set
      // one and treats both-missing as "no quiet hours".
      if (quietFrom != null && quietTo != null) 'quietFrom': quietFrom,
      if (quietFrom != null && quietTo != null) 'quietTo': quietTo,
    },);
  }
}

class _AppCheckInterceptor extends Interceptor {
  _AppCheckInterceptor(this._appCheck);
  final AppCheckService? _appCheck;

  @override
  Future<void> onRequest(RequestOptions options, RequestInterceptorHandler handler) async {
    final token = await _appCheck?.getToken();
    if (token != null) {
      options.headers['x-firebase-appcheck'] = token;
    }
    handler.next(options);
  }
}

class _RetryInterceptor extends Interceptor {
  _RetryInterceptor(this._dio);

  /// Reference to the parent Dio so the retry inherits its configured
  /// httpClientAdapter (in particular, the pinning adapter in prod builds).
  /// A `Dio()` constructed fresh here would bypass certificate pinning.
  final Dio _dio;

  static const _maxRetries = 1;

  @override
  Future<void> onError(DioException err, ErrorInterceptorHandler handler) async {
    final extra = err.requestOptions.extra;
    final attempt = (extra['_retry'] as int?) ?? 0;
    final isIdempotent = err.requestOptions.method == 'GET';
    final isTransient = err.type == DioExceptionType.connectionTimeout ||
        err.type == DioExceptionType.receiveTimeout ||
        (err.response?.statusCode != null &&
            err.response!.statusCode! >= 500 &&
            err.response!.statusCode! < 600);

    if (isIdempotent && isTransient && attempt < _maxRetries) {
      err.requestOptions.extra = {...extra, '_retry': attempt + 1};
      try {
        final response = await _dio.fetch<dynamic>(err.requestOptions);
        return handler.resolve(response);
      } catch (_) {/* fall through */}
    }
    handler.next(err);
  }
}

final apiProvider = Provider<WeatherlyApi>((ref) {
  const fromEnv = String.fromEnvironment(
    'WEATHERLY_API_URL',
    defaultValue: 'http://10.0.2.2:4000',
  );
  return WeatherlyApi(fromEnv, appCheck: ref.read(appCheckProvider));
});
