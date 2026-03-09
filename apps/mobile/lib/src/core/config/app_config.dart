class AppConfig {
  const AppConfig({required this.environment, required this.apiBaseUrl});

  factory AppConfig.fromEnvironment() {
    return AppConfig(
      environment: String.fromEnvironment(
        'APP_ENV',
        defaultValue: 'development',
      ),
      apiBaseUrl: _normalizeBaseUrl(
        const String.fromEnvironment(
          'API_BASE_URL',
          defaultValue: 'http://10.0.2.2:3001/api',
        ),
      ),
    );
  }

  final String environment;
  final String apiBaseUrl;

  static String _normalizeBaseUrl(String value) {
    final trimmed = value.trim();

    if (trimmed.isEmpty) {
      return 'http://10.0.2.2:3001/api';
    }

    return trimmed.endsWith('/')
        ? trimmed.substring(0, trimmed.length - 1)
        : trimmed;
  }

  String get environmentLabel {
    switch (environment) {
      case 'production':
        return 'Produccion';
      case 'staging':
        return 'Staging';
      default:
        return 'Desarrollo';
    }
  }
}
