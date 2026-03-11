import 'dart:io';
import 'dart:developer' as developer;

import 'package:flutter/services.dart';
import 'package:flutter_edge_detection/flutter_edge_detection.dart';
import 'package:path_provider/path_provider.dart';
import 'package:permission_handler/permission_handler.dart';

class DocumentScanService {
  const DocumentScanService();

  Future<String?> scanAndNormalizeDocument() async {
    await _ensureCameraPermission();

    final baseDirectory = await getApplicationSupportDirectory();
    final outputDirectory = Directory('${baseDirectory.path}/normalized-scans');

    if (!await outputDirectory.exists()) {
      await outputDirectory.create(recursive: true);
    }

    final timestamp = DateTime.now().microsecondsSinceEpoch;
    final outputPath = '${outputDirectory.path}/normalized-$timestamp.jpg';
    developer.log(
      'Iniciando escaner asistido. outputPath=$outputPath',
      name: 'Evalio.DocumentScan',
    );

    try {
      final wasSuccessful = await FlutterEdgeDetection.detectEdge(
        outputPath,
        canUseGallery: false,
        androidScanTitle: 'Escanear hoja',
        androidCropTitle: 'Ajustar bordes',
        androidCropBlackWhiteTitle: 'Normalizar',
        androidCropReset: 'Reiniciar',
      );

      if (!wasSuccessful) {
        developer.log(
          'Escaner asistido cancelado o sin resultado util.',
          name: 'Evalio.DocumentScan',
        );
        final outputFile = File(outputPath);
        if (await outputFile.exists()) {
          await outputFile.delete();
        }

        return null;
      }

      final outputFile = File(outputPath);
      if (!await outputFile.exists()) {
        throw const FileSystemException(
          'El escaner asistido no genero el archivo esperado.',
        );
      }

      final fileSize = await outputFile.length();
      if (fileSize <= 0) {
        throw const FileSystemException(
          'El escaner asistido genero un archivo vacio.',
        );
      }

      developer.log(
        'Escaner asistido finalizado. fileSize=$fileSize path=$outputPath',
        name: 'Evalio.DocumentScan',
      );
      return outputPath;
    } on PlatformException catch (error) {
      developer.log(
        'Error nativo en escaner asistido: ${error.code} ${error.message}',
        name: 'Evalio.DocumentScan',
      );
      rethrow;
    } on FileSystemException catch (error) {
      developer.log(
        'Error de archivo en escaner asistido: $error',
        name: 'Evalio.DocumentScan',
      );
      rethrow;
    }
  }

  Future<void> _ensureCameraPermission() async {
    final status = await Permission.camera.status;
    if (status.isGranted) {
      return;
    }

    final requested = await Permission.camera.request();
    if (requested.isGranted) {
      return;
    }

    if (requested.isPermanentlyDenied || requested.isRestricted) {
      throw PlatformException(
        code: 'camera_permission_permanently_denied',
        message:
            'Activa el permiso de cámara en la configuración del dispositivo para usar el escáner.',
      );
    }

    throw PlatformException(
      code: 'camera_permission_denied',
      message:
          'Debes permitir el acceso a la cámara para abrir el escáner.',
    );
  }
}
