import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

class AppConfig {
  const AppConfig({
    required this.environment,
    required this.apiBaseUrl,
    required this.omrServiceBaseUrl,
    required this.source,
  });

  static Future<AppConfig> load() async {
    final fileValues = await _loadEnvAsset('.env.local');
    const runtimeEnvironment = String.fromEnvironment(
      'APP_ENV',
      defaultValue: 'development',
    );
    const runtimeApiBaseUrl = String.fromEnvironment(
      'API_BASE_URL',
      defaultValue: 'http://10.0.2.2:3001/api',
    );

    final config = AppConfig(
      environment: (fileValues['APP_ENV']?.trim().isNotEmpty ?? false)
          ? fileValues['APP_ENV']!.trim()
          : runtimeEnvironment,
      apiBaseUrl: _normalizeBaseUrl(
        (fileValues['API_BASE_URL']?.trim().isNotEmpty ?? false)
            ? fileValues['API_BASE_URL']!
            : runtimeApiBaseUrl,
      ),
      omrServiceBaseUrl: _normalizeBaseUrl(
        (fileValues['OMR_SERVICE_BASE_URL']?.trim().isNotEmpty ?? false)
            ? fileValues['OMR_SERVICE_BASE_URL']!
            : _deriveOmrServiceBaseUrl(
                _normalizeBaseUrl(
                  (fileValues['API_BASE_URL']?.trim().isNotEmpty ?? false)
                      ? fileValues['API_BASE_URL']!
                      : runtimeApiBaseUrl,
                ),
              ),
      ),
      source: fileValues.isNotEmpty ? '.env.local' : 'String.fromEnvironment',
    );

    debugPrint('[Evalio] Configuracion cargada desde ${config.source}');
    debugPrint('[Evalio] APP_ENV efectivo=${config.environment}');
    debugPrint('[Evalio] API_BASE_URL efectiva=${config.apiBaseUrl}');
    debugPrint(
      '[Evalio] OMR_SERVICE_BASE_URL efectiva=${config.omrServiceBaseUrl}',
    );

    if (fileValues.isEmpty) {
      debugPrint(
        '[Evalio] No se pudo leer .env.local desde assets. '
        'Se usara String.fromEnvironment o el valor por defecto.',
      );
    }

    return config;
  }

  final String environment;
  final String apiBaseUrl;
  final String omrServiceBaseUrl;
  final String source;

  static Future<Map<String, String>> _loadEnvAsset(String assetPath) async {
    try {
      final content = await rootBundle.loadString(assetPath);
      return _parseEnv(content);
    } catch (_) {
      return const <String, String>{};
    }
  }

  static Map<String, String> _parseEnv(String content) {
    final values = <String, String>{};

    for (final rawLine in content.split('\n')) {
      final line = rawLine.trim();

      if (line.isEmpty || line.startsWith('#')) {
        continue;
      }

      final separatorIndex = line.indexOf('=');
      if (separatorIndex <= 0) {
        continue;
      }

      final key = line.substring(0, separatorIndex).trim();
      final value = line.substring(separatorIndex + 1).trim();

      if (key.isEmpty) {
        continue;
      }

      values[key] = value;
    }

    return values;
  }

  static String _normalizeBaseUrl(String value) {
    final trimmed = value.trim();

    if (trimmed.isEmpty) {
      return 'http://10.0.2.2:3001/api';
    }

    return trimmed.endsWith('/')
        ? trimmed.substring(0, trimmed.length - 1)
        : trimmed;
  }

  static String _deriveOmrServiceBaseUrl(String apiBaseUrl) {
    final parsed = Uri.tryParse(apiBaseUrl);
    if (parsed == null || !parsed.hasScheme || parsed.host.isEmpty) {
      return 'http://10.0.2.2:8000';
    }

    return Uri(
      scheme: parsed.scheme,
      host: parsed.host,
      port: 8000,
    ).toString();
  }
}
