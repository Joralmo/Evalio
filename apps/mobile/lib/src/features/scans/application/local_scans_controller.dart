import 'package:flutter/foundation.dart';
import 'dart:developer' as developer;

import '../data/local_scans_repository.dart';
import '../domain/captured_scan_draft.dart';
import '../domain/local_scan_record.dart';

class LocalScansController extends ChangeNotifier {
  LocalScansController({required this.repository});

  final LocalScansRepository repository;

  List<LocalScanRecord> _scans = const <LocalScanRecord>[];
  bool _isLoading = false;
  bool _isSaving = false;
  String? _errorMessage;

  List<LocalScanRecord> get scans => _scans;
  bool get isLoading => _isLoading;
  bool get isSaving => _isSaving;
  String? get errorMessage => _errorMessage;

  Future<void> loadScans() async {
    _isLoading = true;
    _errorMessage = null;
    notifyListeners();

    try {
      _scans = await repository.loadScans();
    } catch (_) {
      _errorMessage = 'No fue posible cargar las capturas guardadas.';
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<void> saveCapturedScan(CapturedScanDraft draft) async {
    _isSaving = true;
    _errorMessage = null;
    notifyListeners();

    try {
      final savedScan = await repository.saveCapturedScan(draft);
      _scans = <LocalScanRecord>[savedScan, ..._scans];
    } catch (error) {
      developer.log(
        'Error guardando captura local: $error',
        name: 'Evalio.LocalScans',
      );
      _errorMessage = 'No fue posible guardar la captura: $error';
      rethrow;
    } finally {
      _isSaving = false;
      notifyListeners();
    }
  }

  Future<void> retryScan(String scanId) async {
    _errorMessage = null;
    notifyListeners();

    try {
      _scans = await repository.retryScan(scanId);
    } catch (_) {
      _errorMessage = 'No fue posible volver a intentar este envío.';
    } finally {
      notifyListeners();
    }
  }

  Future<void> markUploadAttempt(String scanId) async {
    _scans = await repository.markUploadAttempt(scanId);
    notifyListeners();
  }

  Future<void> markRemoteStatus(
    String scanId, {
    required String remoteScanId,
    required LocalScanStatus remoteStatus,
  }) async {
    _scans = await repository.markRemoteStatus(
      scanId,
      remoteScanId: remoteScanId,
      remoteStatus: remoteStatus,
    );
    notifyListeners();
  }

  Future<void> markFailed(String scanId, {required String errorMessage}) async {
    _scans = await repository.markFailed(scanId, errorMessage: errorMessage);
    notifyListeners();
  }

  LocalScanRecord? findById(String scanId) {
    for (final scan in _scans) {
      if (scan.id == scanId) {
        return scan;
      }
    }

    return null;
  }
}
