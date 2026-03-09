import 'dart:io';

import 'package:flutter/services.dart';
import 'package:flutter_edge_detection/flutter_edge_detection.dart';
import 'package:path_provider/path_provider.dart';

class DocumentScanService {
  const DocumentScanService();

  Future<String?> scanAndNormalizeDocument() async {
    final baseDirectory = await getApplicationSupportDirectory();
    final outputDirectory = Directory('${baseDirectory.path}/normalized-scans');

    if (!await outputDirectory.exists()) {
      await outputDirectory.create(recursive: true);
    }

    final timestamp = DateTime.now().microsecondsSinceEpoch;
    final outputPath = '${outputDirectory.path}/normalized-$timestamp.jpg';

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
        final outputFile = File(outputPath);
        if (await outputFile.exists()) {
          await outputFile.delete();
        }

        return null;
      }

      return outputPath;
    } on PlatformException {
      rethrow;
    }
  }
}
