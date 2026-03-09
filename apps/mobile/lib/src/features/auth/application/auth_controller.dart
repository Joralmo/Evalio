import 'package:flutter/foundation.dart';

import '../../../core/http/api_client.dart';
import '../data/auth_repository.dart';
import '../domain/auth_models.dart';

enum AuthStatus { checking, authenticated, unauthenticated }

class AuthController extends ChangeNotifier {
  AuthController({required this.repository});

  final AuthRepository repository;

  AuthStatus _status = AuthStatus.checking;
  AuthSession? _session;
  String? _errorMessage;
  bool _isBusy = false;

  AuthStatus get status => _status;
  AuthSession? get session => _session;
  String? get errorMessage => _errorMessage;
  bool get isBusy => _isBusy;

  Future<void> restoreSession() async {
    _status = AuthStatus.checking;
    _errorMessage = null;
    notifyListeners();

    final storedToken = await repository.readStoredToken();

    if (storedToken == null || storedToken.isEmpty) {
      _status = AuthStatus.unauthenticated;
      notifyListeners();
      return;
    }

    try {
      final user = await repository.getCurrentUser(storedToken);
      _session = AuthSession(token: storedToken, user: user);
      _status = AuthStatus.authenticated;
    } catch (_) {
      await repository.clearStoredSession();
      _session = null;
      _status = AuthStatus.unauthenticated;
    }

    notifyListeners();
  }

  Future<bool> login({required String email, required String password}) async {
    _isBusy = true;
    _errorMessage = null;
    notifyListeners();

    try {
      _session = await repository.login(email: email, password: password);
      _status = AuthStatus.authenticated;
      return true;
    } on ApiClientException catch (error) {
      _errorMessage = error.message;
      _status = AuthStatus.unauthenticated;
      return false;
    } catch (_) {
      _errorMessage = 'No fue posible iniciar sesión en este momento.';
      _status = AuthStatus.unauthenticated;
      return false;
    } finally {
      _isBusy = false;
      notifyListeners();
    }
  }

  Future<void> logout() async {
    _isBusy = true;
    _errorMessage = null;
    notifyListeners();

    await repository.clearStoredSession();
    _session = null;
    _status = AuthStatus.unauthenticated;
    _isBusy = false;
    notifyListeners();
  }

  void clearError() {
    if (_errorMessage == null) {
      return;
    }

    _errorMessage = null;
    notifyListeners();
  }
}
