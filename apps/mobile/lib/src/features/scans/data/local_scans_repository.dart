import 'dart:convert';
import 'dart:developer' as developer;
import 'dart:io';

import 'package:path_provider/path_provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../domain/captured_scan_draft.dart';
import '../domain/local_scan_record.dart';

class LocalScansRepository {
  const LocalScansRepository();

  static const _storageKey = 'evalio_local_scans_queue';

  Future<List<LocalScanRecord>> loadScans() async {
    final preferences = await SharedPreferences.getInstance();
    final rawItems = preferences.getString(_storageKey);

    if (rawItems == null || rawItems.isEmpty) {
      return <LocalScanRecord>[];
    }

    final decoded = jsonDecode(rawItems);
    if (decoded is! List) {
      return <LocalScanRecord>[];
    }

    return decoded
        .whereType<Map<String, dynamic>>()
        .map(LocalScanRecord.fromJson)
        .toList()
      ..sort((left, right) => right.createdAt.compareTo(left.createdAt));
  }

  Future<LocalScanRecord> saveCapturedScan(CapturedScanDraft draft) async {
    final sourceFile = File(draft.imagePath);
    if (!await sourceFile.exists()) {
      throw StateError(
        'La imagen capturada ya no existe en el almacenamiento.',
      );
    }

    final scansDirectory = await _ensureScansDirectory();
    final id = _buildScanId(draft.examId, draft.capturedAt);
    final extension = _resolveExtension(draft.imagePath);
    final fileName = '$id$extension';
    final targetPath = '${scansDirectory.path}/$fileName';
    developer.log(
      'Guardando captura local. source=${draft.imagePath} target=$targetPath',
      name: 'Evalio.LocalScans',
    );
    final copiedFile = await sourceFile.copy(targetPath);

    if (draft.imagePath != targetPath && await sourceFile.exists()) {
      await sourceFile.delete();
    }

    final now = DateTime.now().toIso8601String();
    final record = LocalScanRecord(
      id: id,
      examId: draft.examId,
      examTitle: draft.examTitle,
      imagePath: copiedFile.path,
      fileName: fileName,
      imageSizeBytes: await copiedFile.length(),
      createdAt: draft.capturedAt.toIso8601String(),
      updatedAt: now,
      status: LocalScanStatus.pending,
      attemptCount: 0,
      captureMethod:
          draft.captureMethod == CapturedScanMethod.assistedDocumentScanner
              ? LocalScanCaptureMethod.assistedDocumentScanner
              : LocalScanCaptureMethod.manualCamera,
      isNormalized: draft.isNormalized,
      localOmrResult: draft.localOmrResult,
    );

    final scans = await loadScans();
    scans.insert(0, record);
    await _persistScans(scans);
    developer.log(
      'Captura guardada localmente. id=${record.id} bytes=${record.imageSizeBytes}',
      name: 'Evalio.LocalScans',
    );

    return record;
  }

  Future<List<LocalScanRecord>> retryScan(String scanId) async {
    return _updateScan(
      scanId,
      (scan) => scan.copyWith(
        status: LocalScanStatus.pending,
        updatedAt: DateTime.now().toIso8601String(),
        clearRemoteScanId: true,
        clearSyncedAt: true,
        clearLastError: true,
      ),
    );
  }

  Future<List<LocalScanRecord>> markUploadAttempt(String scanId) async {
    return _updateScan(
      scanId,
      (scan) => scan.copyWith(
        updatedAt: DateTime.now().toIso8601String(),
        attemptCount: scan.attemptCount + 1,
        clearLastError: true,
      ),
    );
  }

  Future<List<LocalScanRecord>> markRemoteStatus(
    String scanId, {
    required String remoteScanId,
    required LocalScanStatus remoteStatus,
  }) async {
    return _updateScan(
      scanId,
      (scan) => scan.copyWith(
        status: remoteStatus,
        updatedAt: DateTime.now().toIso8601String(),
        remoteScanId: remoteScanId,
        syncedAt: DateTime.now().toIso8601String(),
        clearLastError: true,
      ),
    );
  }

  Future<List<LocalScanRecord>> markFailed(
    String scanId, {
    required String errorMessage,
  }) async {
    return _updateScan(
      scanId,
      (scan) => scan.copyWith(
        status: LocalScanStatus.failed,
        updatedAt: DateTime.now().toIso8601String(),
        lastError: errorMessage,
      ),
    );
  }

  Future<List<LocalScanRecord>> _updateScan(
    String scanId,
    LocalScanRecord Function(LocalScanRecord) transform,
  ) async {
    final scans = await loadScans();
    final updatedScans = scans.map((scan) {
      if (scan.id != scanId) {
        return scan;
      }

      return transform(scan);
    }).toList();

    await _persistScans(updatedScans);
    return updatedScans;
  }

  Future<void> _persistScans(List<LocalScanRecord> scans) async {
    final preferences = await SharedPreferences.getInstance();
    final encoded = jsonEncode(scans.map((scan) => scan.toJson()).toList());
    await preferences.setString(_storageKey, encoded);
  }

  Future<Directory> _ensureScansDirectory() async {
    final baseDirectory = await getApplicationDocumentsDirectory();
    final scansDirectory = Directory('${baseDirectory.path}/scans');
    if (!await scansDirectory.exists()) {
      await scansDirectory.create(recursive: true);
    }

    return scansDirectory;
  }

  String _buildScanId(String examId, DateTime capturedAt) {
    final normalizedExamId = examId.replaceAll(RegExp(r'[^a-zA-Z0-9]+'), '-');
    return '${normalizedExamId.toLowerCase()}-${capturedAt.microsecondsSinceEpoch}';
  }

  String _resolveExtension(String path) {
    final dotIndex = path.lastIndexOf('.');
    if (dotIndex == -1) {
      return '.jpg';
    }

    return path.substring(dotIndex);
  }
}
