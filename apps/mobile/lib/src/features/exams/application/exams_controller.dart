import 'package:flutter/foundation.dart';

import '../../../core/http/api_client.dart';
import '../data/exams_repository.dart';
import '../domain/exam_models.dart';

enum ExamsStatus { initial, loading, loaded, error }

class ExamsController extends ChangeNotifier {
  ExamsController({
    required this.repository,
    required this.token,
    MobileExam? initialSelection,
  }) : _selectedExam = initialSelection;

  final ExamsRepository repository;
  final String token;

  ExamsStatus _status = ExamsStatus.initial;
  List<MobileExam> _exams = const <MobileExam>[];
  MobileExam? _selectedExam;
  String? _errorMessage;
  bool _isRefreshing = false;

  ExamsStatus get status => _status;
  List<MobileExam> get exams => _exams;
  MobileExam? get selectedExam => _selectedExam;
  String? get errorMessage => _errorMessage;
  bool get isRefreshing => _isRefreshing;

  Future<void> loadExams({bool refresh = false}) async {
    if (refresh) {
      _isRefreshing = true;
    } else {
      _status = ExamsStatus.loading;
    }

    _errorMessage = null;
    notifyListeners();

    try {
      final exams = await repository.listExams(token);
      _exams = exams;
      _selectedExam = _syncSelectedExam(exams, _selectedExam);
      _status = ExamsStatus.loaded;
    } on ApiClientException catch (error) {
      _errorMessage = error.message;
      _status = ExamsStatus.error;
    } catch (_) {
      _errorMessage = 'No fue posible cargar los exámenes disponibles.';
      _status = ExamsStatus.error;
    } finally {
      _isRefreshing = false;
      notifyListeners();
    }
  }

  void selectExam(MobileExam exam) {
    _selectedExam = exam;
    notifyListeners();
  }

  MobileExam? _syncSelectedExam(
    List<MobileExam> exams,
    MobileExam? selectedExam,
  ) {
    if (selectedExam == null) {
      return null;
    }

    for (final exam in exams) {
      if (exam.id == selectedExam.id) {
        return exam;
      }
    }

    return null;
  }
}
