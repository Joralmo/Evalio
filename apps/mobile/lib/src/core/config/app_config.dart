import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

class AppConfig {
  const AppConfig({
    required this.environment,
    required this.apiBaseUrl,
    required this.omrServiceBaseUrl,
    required this.forceRawOmrAnalysis,
    required this.source,
  });

  static Future<AppConfig> load() async {
    const runtimeEnvironment = String.fromEnvironment(
      'APP_ENV',
      defaultValue: 'development',
    );
    const runtimeApiBaseUrl = String.fromEnvironment(
      'API_BASE_URL',
      defaultValue: 'http://10.0.2.2:3001/api',
    );
    const runtimeOmrServiceBaseUrl = String.fromEnvironment(
      'OMR_SERVICE_BASE_URL',
      defaultValue: '',
    );
    const runtimeForceRawOmrAnalysis = String.fromEnvironment(
      'FORCE_RAW_OMR_ANALYSIS',
      defaultValue: '',
    );
    final fileValues = runtimeEnvironment == 'development'
        ? await _loadEnvAsset('.env.local')
        : const <String, String>{};
    final effectiveEnvironment =
        (fileValues['APP_ENV']?.trim().isNotEmpty ?? false)
        ? fileValues['APP_ENV']!.trim()
        : runtimeEnvironment;
    final effectiveApiBaseUrl = _normalizeBaseUrl(
      (fileValues['API_BASE_URL']?.trim().isNotEmpty ?? false)
          ? fileValues['API_BASE_URL']!
          : runtimeApiBaseUrl,
    );
    final effectiveOmrServiceBaseUrl =
        (fileValues['OMR_SERVICE_BASE_URL']?.trim().isNotEmpty ?? false)
        ? fileValues['OMR_SERVICE_BASE_URL']!
        : runtimeOmrServiceBaseUrl.trim().isNotEmpty
        ? runtimeOmrServiceBaseUrl
        : _deriveOmrServiceBaseUrl(effectiveApiBaseUrl);

    final config = AppConfig(
      environment: effectiveEnvironment,
      apiBaseUrl: effectiveApiBaseUrl,
      omrServiceBaseUrl: _normalizeBaseUrl(effectiveOmrServiceBaseUrl),
      forceRawOmrAnalysis: _resolveBoolSetting(
        fileValue: fileValues['FORCE_RAW_OMR_ANALYSIS'],
        runtimeValue: runtimeForceRawOmrAnalysis,
        defaultValue: false,
      ),
      source: fileValues.isNotEmpty ? '.env.local' : 'String.fromEnvironment',
    );

    debugPrint('[Evalio] Configuracion cargada desde ${config.source}');
    debugPrint('[Evalio] APP_ENV efectivo=${config.environment}');
    debugPrint('[Evalio] API_BASE_URL efectiva=${config.apiBaseUrl}');
    debugPrint(
      '[Evalio] OMR_SERVICE_BASE_URL efectiva=${config.omrServiceBaseUrl}',
    );
    debugPrint(
      '[Evalio] FORCE_RAW_OMR_ANALYSIS efectivo=${config.forceRawOmrAnalysis}',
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
  final bool forceRawOmrAnalysis;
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

    if (parsed.host.startsWith('api.')) {
      return Uri(
        scheme: parsed.scheme,
        host: parsed.host.replaceFirst('api.', 'omr.'),
      ).toString();
    }

    return Uri(scheme: parsed.scheme, host: parsed.host, port: 8000).toString();
  }

  static bool _resolveBoolSetting({
    required String? fileValue,
    required String runtimeValue,
    required bool defaultValue,
  }) {
    final raw = (fileValue?.trim().isNotEmpty ?? false)
        ? fileValue!.trim()
        : runtimeValue.trim();

    if (raw.isEmpty) {
      return defaultValue;
    }

    return const {
      '1',
      'true',
      'yes',
      'on',
      'si',
      'sí',
    }.contains(raw.toLowerCase());
  }
}
