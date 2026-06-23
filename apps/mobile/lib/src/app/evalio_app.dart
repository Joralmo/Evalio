import 'dart:async';

import 'package:flutter/material.dart';

import '../core/config/app_config.dart';
import '../core/http/api_client.dart';
import '../core/storage/token_storage.dart';
import '../features/auth/application/auth_controller.dart';
import '../features/auth/data/auth_repository.dart';
import '../features/auth/presentation/login_screen.dart';
import '../features/home/presentation/home_screen.dart';
import 'theme/theme_controller.dart';
import 'theme/brand_palette.dart';
import 'theme/app_theme.dart';
import 'widgets/evalio_logo.dart';

class EvalioApp extends StatefulWidget {
  const EvalioApp({required this.config, super.key});

  final AppConfig config;

  @override
  State<EvalioApp> createState() => _EvalioAppState();
}

class _EvalioAppState extends State<EvalioApp> {
  late final AppConfig _config;
  late final ApiClient _apiClient;
  late final TokenStorage _tokenStorage;
  late final AuthRepository _authRepository;
  late final AuthController _authController;
  late final ThemeController _themeController;

  @override
  void initState() {
    super.initState();
    _config = widget.config;
    _apiClient = ApiClient(config: _config);
    _tokenStorage = const TokenStorage();
    _authRepository = AuthRepository(
      apiClient: _apiClient,
      tokenStorage: _tokenStorage,
    );
    _authController = AuthController(repository: _authRepository);
    _themeController = ThemeController();
    unawaited(_authController.restoreSession());
    unawaited(_themeController.restore());
  }

  @override
  void dispose() {
    _authController.dispose();
    _themeController.dispose();
    _apiClient.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Evalio',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light(),
      darkTheme: AppTheme.dark(),
      themeMode: _themeController.themeMode,
      home: AnimatedBuilder(
        animation: Listenable.merge([_authController, _themeController]),
        builder: (context, _) {
          if (_authController.status == AuthStatus.checking &&
              _authController.session == null) {
            return const AppBootScreen();
          }

          if (_authController.session != null) {
            return HomeScreen(
              authController: _authController,
              apiClient: _apiClient,
              themeController: _themeController,
            );
          }

          return LoginScreen(
            authController: _authController,
            themeController: _themeController,
          );
        },
      ),
    );
  }
}

class AppBootScreen extends StatelessWidget {
  const AppBootScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final palette = BrandPalette.of(context);

    return Scaffold(
      backgroundColor: palette.backgroundTop,
      body: Container(
        decoration: BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [
              palette.backgroundTop,
              palette.backgroundMiddle,
              palette.backgroundBottom,
            ],
          ),
        ),
        child: SafeArea(
          child: Center(
            child: Container(
              margin: const EdgeInsets.all(24),
              padding: const EdgeInsets.all(28),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(30),
                gradient: LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: [palette.heroStart, palette.heroEnd],
                ),
                border: Border.all(
                  color: palette.primary.withValues(alpha: 0.18),
                ),
                boxShadow: [
                  BoxShadow(
                    color: palette.cardShadow,
                    blurRadius: 30,
                    offset: const Offset(0, 18),
                  ),
                ],
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const EvalioLogo(size: 80),
                  const SizedBox(height: 24),
                  Text(
                    'Evalio',
                    style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                      fontWeight: FontWeight.w800,
                      color: palette.textPrimary,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    'Preparando tu acceso.',
                    textAlign: TextAlign.center,
                    style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                      color: palette.textSecondary,
                    ),
                  ),
                  const SizedBox(height: 24),
                  CircularProgressIndicator(
                    color: palette.primary,
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
