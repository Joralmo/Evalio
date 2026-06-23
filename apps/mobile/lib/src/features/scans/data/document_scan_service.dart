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
      'Iniciando camara guiada. outputPath=$outputPath',
      name: 'Evalio.DocumentScan',
    );

    try {
      final wasSuccessful = await FlutterEdgeDetection.detectEdge(
        outputPath,
        canUseGallery: false,
        androidScanTitle: 'Tomar foto',
        androidCropTitle: 'Ajustar hoja',
        androidCropBlackWhiteTitle: 'Mejorar imagen',
        androidCropReset: 'Reiniciar',
      );

      if (!wasSuccessful) {
        developer.log(
          'Cámara guiada cancelada o sin resultado útil.',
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
        throw const FileSystemException('No se genero la imagen esperada.');
      }

      final fileSize = await outputFile.length();
      if (fileSize <= 0) {
        throw const FileSystemException('La imagen generada quedo vacia.');
      }

      developer.log(
        'Cámara guiada finalizada. fileSize=$fileSize path=$outputPath',
        name: 'Evalio.DocumentScan',
      );
      return outputPath;
    } on PlatformException catch (error) {
      developer.log(
        'Error nativo en camara guiada: ${error.code} ${error.message}',
        name: 'Evalio.DocumentScan',
      );
      rethrow;
    } on FileSystemException catch (error) {
      developer.log(
        'Error de archivo en camara guiada: $error',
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
            'Activa el permiso de cámara en la configuración del dispositivo para tomar fotos.',
      );
    }

    throw PlatformException(
      code: 'camera_permission_denied',
      message: 'Debes permitir el acceso a la cámara para continuar.',
    );
  }
}
