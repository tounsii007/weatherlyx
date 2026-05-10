import 'package:openapi_generator_annotations/openapi_generator_annotations.dart';

@Openapi(
  inputSpec: InputSpec(path: '../../openapi.yaml'),
  generatorName: Generator.dio,
  outputDirectory: 'lib/data/generated/openapi',
  alwaysRun: false,
  // dart-dio knobs
  additionalProperties: AdditionalProperties(
    pubName: 'weatherlyx_openapi',
    pubAuthor: 'WeatherlyX',
    pubDescription: 'Generated Dart client for the WeatherlyX API.',
    pubVersion: '0.1.0',
    serializationLibrary: 'json_serializable',
  ),
)
class WeatherlyOpenApiClient {
  // Marker class — `dart run build_runner build` regenerates the typed client
  // into `lib/data/generated/openapi/`. Then `WeatherlyApi` (data/api_client.dart)
  // can be progressively swapped for the generated APIs that already do JSON
  // (de)serialization for free.
}
