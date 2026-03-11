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
    developer.log(
      'Intentando iniciar sesion con ${email.trim().toLowerCase()}',
      name: 'Evalio.Auth',
    );
    final payload = await apiClient.postJson(
      '/auth/login',
      body: <String, dynamic>{
        'email': email.trim().toLowerCase(),
        'password': password,
      },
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
  }

  Future<AuthUser> getCurrentUser(String token) async {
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
