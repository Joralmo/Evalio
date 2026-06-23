import 'dart:developer' as developer;

import '../../../core/http/api_client.dart';
import '../../../core/storage/token_storage.dart';
import '../domain/auth_models.dart';

class AuthRepository {
  const AuthRepository({required this.apiClient, required this.tokenStorage});

  final ApiClient apiClient;
  final TokenStorage tokenStorage;

  Future<AuthSession> login({
    required String email,
    required String password,
  }) async {
    final normalizedEmail = email.trim().toLowerCase();
    developer.log(
      'Intentando iniciar sesion con $normalizedEmail',
      name: 'Evalio.Auth',
    );
    try {
      final payload = await apiClient.postJson(
        '/auth/login',
        body: <String, dynamic>{'email': normalizedEmail, 'password': password},
      );

      developer.log(
        'Respuesta de /auth/login recibida. keys=${payload.keys.join(",")}',
        name: 'Evalio.Auth',
      );

      final token = payload['accessToken'] as String?;
      final userPayload = payload['user'];

      if (token == null ||
          token.isEmpty ||
          userPayload is! Map<String, dynamic>) {
        throw ApiClientException(
          'La respuesta de ingreso no es válida.',
          statusCode: 500,
          payload: payload,
        );
      }

      final user = await getCurrentUser(token);
      final session = AuthSession(token: token, user: user);

      await tokenStorage.writeToken(session.token);
      developer.log('Sesion iniciada correctamente.', name: 'Evalio.Auth');
      return session;
    } on ApiClientException catch (error, stackTrace) {
      developer.log(
        'Error controlado durante login. status=${error.statusCode} payload=${error.payload}',
        name: 'Evalio.Auth',
        error: error,
        stackTrace: stackTrace,
        level: 1000,
      );
      rethrow;
    } catch (error, stackTrace) {
      developer.log(
        'Error inesperado durante login para $normalizedEmail',
        name: 'Evalio.Auth',
        error: error,
        stackTrace: stackTrace,
        level: 1000,
      );
      rethrow;
    }
  }

  Future<AuthUser> getCurrentUser(String token) async {
    developer.log('Consultando /auth/me', name: 'Evalio.Auth');
    final payload = await apiClient.getJson('/auth/me', token: token);

    return AuthUser.fromJson(payload);
  }

  Future<String?> readStoredToken() {
    return tokenStorage.readToken();
  }

  Future<void> clearStoredSession() {
    return tokenStorage.clearToken();
  }
}
