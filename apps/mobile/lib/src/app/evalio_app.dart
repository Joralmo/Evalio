import 'dart:async';

import 'package:flutter/material.dart';

import '../core/config/app_config.dart';
import '../core/http/api_client.dart';
import '../core/storage/token_storage.dart';
import '../features/auth/application/auth_controller.dart';
import '../features/auth/data/auth_repository.dart';
import '../features/auth/presentation/login_screen.dart';
import '../features/home/presentation/home_screen.dart';
import 'theme/app_theme.dart';

class EvalioApp extends StatefulWidget {
  const EvalioApp({super.key});

  @override
  State<EvalioApp> createState() => _EvalioAppState();
}

class _EvalioAppState extends State<EvalioApp> {
  late final AppConfig _config;
  late final ApiClient _apiClient;
  late final TokenStorage _tokenStorage;
  late final AuthRepository _authRepository;
  late final AuthController _authController;

  @override
  void initState() {
    super.initState();
    _config = AppConfig.fromEnvironment();
    _apiClient = ApiClient(config: _config);
    _tokenStorage = const TokenStorage();
    _authRepository = AuthRepository(
      apiClient: _apiClient,
      tokenStorage: _tokenStorage,
    );
    _authController = AuthController(repository: _authRepository);
    unawaited(_authController.restoreSession());
  }

  @override
  void dispose() {
    _authController.dispose();
    _apiClient.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Evalio',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light(),
      home: AnimatedBuilder(
        animation: _authController,
        builder: (context, _) {
          if (_authController.status == AuthStatus.checking &&
              _authController.session == null) {
            return AppBootScreen(config: _config);
          }

          if (_authController.session != null) {
            return HomeScreen(
              authController: _authController,
              config: _config,
              apiClient: _apiClient,
            );
          }

          return LoginScreen(authController: _authController, config: _config);
        },
      ),
    );
  }
}

class AppBootScreen extends StatelessWidget {
  const AppBootScreen({required this.config, super.key});

  final AppConfig config;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF4F1E8),
      body: SafeArea(
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Container(
                  width: 80,
                  height: 80,
                  decoration: BoxDecoration(
                    color: const Color(0xFF0B6E4F),
                    borderRadius: BorderRadius.circular(24),
                  ),
                  child: const Icon(
                    Icons.document_scanner_outlined,
                    size: 38,
                    color: Colors.white,
                  ),
                ),
                const SizedBox(height: 24),
                Text(
                  'Evalio Mobile',
                  style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                    fontWeight: FontWeight.w700,
                    color: const Color(0xFF0F172A),
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  'Preparando tu acceso y la configuración inicial.',
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                    color: const Color(0xFF475569),
                  ),
                ),
                const SizedBox(height: 24),
                const CircularProgressIndicator(),
                const SizedBox(height: 20),
                Text(
                  '${config.environmentLabel} / ${config.apiBaseUrl}',
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: const Color(0xFF64748B),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
