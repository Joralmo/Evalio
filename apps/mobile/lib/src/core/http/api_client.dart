import 'dart:async';
import 'dart:convert';
import 'dart:developer' as developer;
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:http_parser/http_parser.dart';

import '../config/app_config.dart';

class ApiClient {
  ApiClient({required this.config, http.Client? client})
    : _client = client ?? http.Client();

  final AppConfig config;
  final http.Client _client;

  Future<Map<String, dynamic>> getJson(String path, {String? token}) async {
    final uri = _buildUri(path);
    _logRequestStart(method: 'GET', uri: uri, token: token);
    try {
      final response = await _client
          .get(uri, headers: _buildHeaders(token: token))
          .timeout(const Duration(seconds: 20));

      return _decodeJsonResponse(response);
    } on TimeoutException catch (error, stackTrace) {
      _logTransportError(
        method: 'GET',
        uri: uri,
        error: error,
        stackTrace: stackTrace,
      );
      throw ApiClientException(
        'La solicitud tardó demasiado. Verifica la conexión con el servidor.',
        statusCode: 0,
        payload: {'uri': uri.toString(), 'type': 'timeout'},
      );
    } on SocketException catch (error, stackTrace) {
      _logTransportError(
        method: 'GET',
        uri: uri,
        error: error,
        stackTrace: stackTrace,
      );
      throw ApiClientException(
        'No fue posible conectarse con el servidor.',
        statusCode: 0,
        payload: {
          'uri': uri.toString(),
          'type': 'socket',
          'message': error.message,
          'address': error.address?.address,
          'port': error.port,
        },
      );
    } catch (error, stackTrace) {
      _logTransportError(
        method: 'GET',
        uri: uri,
        error: error,
        stackTrace: stackTrace,
      );
      rethrow;
    }
  }

  Future<Map<String, dynamic>> postJson(
    String path, {
    required Map<String, dynamic> body,
    String? token,
  }) async {
    final uri = _buildUri(path);
    _logRequestStart(
      method: 'POST',
      uri: uri,
      token: token,
      bodyKeys: body.keys.toList(),
    );
    try {
      final response = await _client
          .post(
            uri,
            headers: _buildHeaders(token: token),
            body: jsonEncode(body),
          )
          .timeout(const Duration(seconds: 20));

      return _decodeJsonResponse(response);
    } on TimeoutException catch (error, stackTrace) {
      _logTransportError(
        method: 'POST',
        uri: uri,
        error: error,
        stackTrace: stackTrace,
      );
      throw ApiClientException(
        'La solicitud tardó demasiado. Verifica la conexión con el servidor.',
        statusCode: 0,
        payload: {'uri': uri.toString(), 'type': 'timeout'},
      );
    } on SocketException catch (error, stackTrace) {
      _logTransportError(
        method: 'POST',
        uri: uri,
        error: error,
        stackTrace: stackTrace,
      );
      throw ApiClientException(
        'No fue posible conectarse con el servidor.',
        statusCode: 0,
        payload: {
          'uri': uri.toString(),
          'type': 'socket',
          'message': error.message,
          'address': error.address?.address,
          'port': error.port,
        },
      );
    } catch (error, stackTrace) {
      _logTransportError(
        method: 'POST',
        uri: uri,
        error: error,
        stackTrace: stackTrace,
      );
      rethrow;
    }
  }

  Future<Map<String, dynamic>> postMultipart(
    String path, {
    required Map<String, String> fields,
    required File file,
    required String fileField,
    String? token,
  }) async {
    final uri = _buildUri(path);
    _logRequestStart(
      method: 'MULTIPART POST',
      uri: uri,
      token: token,
      extra: 'file=${file.path}',
    );
    final request = http.MultipartRequest('POST', uri);
    request.headers.addAll(
      _buildHeaders(token: token, includeJsonContentType: false),
    );
    request.fields.addAll(fields);
    request.files.add(
      await http.MultipartFile.fromPath(
        fileField,
        file.path,
        contentType: _resolveMediaType(file.path),
      ),
    );

    try {
      final streamedResponse = await request.send().timeout(
        const Duration(seconds: 30),
      );
      final response = await http.Response.fromStream(streamedResponse);

      return _decodeJsonResponse(response);
    } on TimeoutException catch (error, stackTrace) {
      _logTransportError(
        method: 'MULTIPART POST',
        uri: uri,
        error: error,
        stackTrace: stackTrace,
      );
      throw ApiClientException(
        'La subida tardó demasiado. Verifica la conexión con el servidor.',
        statusCode: 0,
        payload: {'uri': uri.toString(), 'type': 'timeout'},
      );
    } on SocketException catch (error, stackTrace) {
      _logTransportError(
        method: 'MULTIPART POST',
        uri: uri,
        error: error,
        stackTrace: stackTrace,
      );
      throw ApiClientException(
        'No fue posible conectarse con el servidor.',
        statusCode: 0,
        payload: {
          'uri': uri.toString(),
          'type': 'socket',
          'message': error.message,
          'address': error.address?.address,
          'port': error.port,
        },
      );
    } catch (error, stackTrace) {
      _logTransportError(
        method: 'MULTIPART POST',
        uri: uri,
        error: error,
        stackTrace: stackTrace,
      );
      rethrow;
    }
  }

  void dispose() {
    _client.close();
  }

  Uri _buildUri(String path) {
    if (path.startsWith('http://') || path.startsWith('https://')) {
      return Uri.parse(path);
    }

    final normalizedPath = path.startsWith('/') ? path : '/$path';
    return Uri.parse('${config.apiBaseUrl}$normalizedPath');
  }

  Map<String, String> _buildHeaders({
    String? token,
    bool includeJsonContentType = true,
  }) {
    return <String, String>{
      'Accept': 'application/json',
      if (includeJsonContentType) 'Content-Type': 'application/json',
      if (token != null && token.isNotEmpty) 'Authorization': 'Bearer $token',
    };
  }

  Map<String, dynamic> _decodeJsonResponse(http.Response response) {
    final payload = _decodePayload(response.body);

    final responseSummary =
        'Respuesta HTTP ${response.statusCode} para ${response.request?.url} '
        'payload=${_summarizePayloadForLog(payload)}';
    developer.log(responseSummary, name: 'Evalio.ApiClient');
    debugPrint('[Evalio.ApiClient] $responseSummary');

    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiClientException(
        _resolveErrorMessage(payload, response.statusCode),
        statusCode: response.statusCode,
        payload: payload,
      );
    }

    if (payload is Map<String, dynamic>) {
      return payload;
    }

    throw ApiClientException(
      'La respuesta recibida no tiene el formato esperado.',
      statusCode: response.statusCode,
      payload: payload,
    );
  }

  dynamic _decodePayload(String body) {
    if (body.trim().isEmpty) {
      return null;
    }

    try {
      return jsonDecode(body);
    } catch (_) {
      return body;
    }
  }

  MediaType _resolveMediaType(String path) {
    final normalizedPath = path.toLowerCase();

    if (normalizedPath.endsWith('.png')) {
      return MediaType('image', 'png');
    }

    if (normalizedPath.endsWith('.heic')) {
      return MediaType('image', 'heic');
    }

    if (normalizedPath.endsWith('.heif')) {
      return MediaType('image', 'heif');
    }

    return MediaType('image', 'jpeg');
  }

  String _resolveErrorMessage(dynamic payload, int statusCode) {
    if (payload is Map<String, dynamic>) {
      final message = payload['message'];

      if (message is String && message.isNotEmpty) {
        return message;
      }

      if (message is List) {
        return message.join('\n');
      }
    }

    if (statusCode == 401 || statusCode == 403) {
      return 'Tu sesión venció. Entra de nuevo para continuar.';
    }

    return 'No fue posible completar la solicitud.';
  }

  void _logRequestStart({
    required String method,
    required Uri uri,
    String? token,
    List<String>? bodyKeys,
    String? extra,
  }) {
    final buffer = StringBuffer()
      ..write('$method $uri')
      ..write(' token=${token != null && token.isNotEmpty ? "yes" : "no"}');
    if (bodyKeys != null && bodyKeys.isNotEmpty) {
      buffer.write(' bodyKeys=${bodyKeys.join(",")}');
    }
    if (extra != null && extra.isNotEmpty) {
      buffer.write(' $extra');
    }
    final message = buffer.toString();
    developer.log(message, name: 'Evalio.ApiClient');
    debugPrint('[Evalio.ApiClient] $message');
  }

  void _logTransportError({
    required String method,
    required Uri uri,
    required Object error,
    required StackTrace stackTrace,
  }) {
    final message = '$method $uri failed with ${error.runtimeType}: $error';
    developer.log(
      message,
      name: 'Evalio.ApiClient',
      error: error,
      stackTrace: stackTrace,
      level: 1000,
    );
    debugPrint('[Evalio.ApiClient] $message');
    debugPrint('[Evalio.ApiClient] stackTrace=$stackTrace');
  }

  String _summarizePayloadForLog(dynamic payload) {
    if (payload == null) {
      return 'null';
    }
    if (payload is Map<String, dynamic>) {
      final sanitized = payload.map((key, value) {
        final normalizedKey = key.toLowerCase();
        if (normalizedKey.contains('token') ||
            normalizedKey.contains('password')) {
          return MapEntry<String, dynamic>(key, '***');
        }
        if (value is String && value.length > 180) {
          return MapEntry<String, dynamic>(
            key,
            '${value.substring(0, 180)}...',
          );
        }
        return MapEntry<String, dynamic>(key, value);
      });
      return sanitized.toString();
    }
    if (payload is List) {
      return 'List(len=${payload.length})';
    }
    final text = payload.toString();
    if (text.length <= 180) {
      return text;
    }
    return '${text.substring(0, 180)}...';
  }
}

class ApiClientException implements Exception {
  ApiClientException(this.message, {required this.statusCode, this.payload});

  final String message;
  final int statusCode;
  final dynamic payload;

  @override
  String toString() => 'ApiClientException($statusCode): $message';
}
