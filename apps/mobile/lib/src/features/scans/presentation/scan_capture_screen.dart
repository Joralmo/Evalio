import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../core/http/api_client.dart';
import '../../exams/domain/exam_models.dart';
import '../data/document_scan_service.dart';
import '../data/omr_analysis_repository.dart';
import '../domain/captured_scan_draft.dart';
import '../domain/local_scan_record.dart';

class _ScanPreviewState {
  const _ScanPreviewState({
    required this.imagePath,
    required this.capturedAt,
    required this.captureMethod,
    required this.isNormalized,
    this.localOmrResult,
  });

  final String imagePath;
  final DateTime capturedAt;
  final CapturedScanMethod captureMethod;
  final bool isNormalized;
  final LocalOmrResult? localOmrResult;

  _ScanPreviewState copyWith({
    String? imagePath,
    DateTime? capturedAt,
    CapturedScanMethod? captureMethod,
    bool? isNormalized,
    LocalOmrResult? localOmrResult,
    bool clearLocalOmrResult = false,
  }) {
    return _ScanPreviewState(
      imagePath: imagePath ?? this.imagePath,
      capturedAt: capturedAt ?? this.capturedAt,
      captureMethod: captureMethod ?? this.captureMethod,
      isNormalized: isNormalized ?? this.isNormalized,
      localOmrResult: clearLocalOmrResult
          ? null
          : (localOmrResult ?? this.localOmrResult),
    );
  }
}

class ScanCaptureScreen extends StatefulWidget {
  const ScanCaptureScreen({
    required this.exam,
    required this.examSheets,
    required this.apiClient,
    required this.authToken,
    this.answerKey,
    super.key,
  });

  final MobileExam exam;
  final List<MobileExamSheet> examSheets;
  final ApiClient apiClient;
  final String authToken;
  final MobileExamAnswerKey? answerKey;

  @override
  State<ScanCaptureScreen> createState() => _ScanCaptureScreenState();
}

class _ScanCaptureScreenState extends State<ScanCaptureScreen> {
  static const _normalizedFailureMessage =
      'No fue posible escanear y corregir la hoja automáticamente.';

  final DocumentScanService _documentScanService = const DocumentScanService();
  late final OmrAnalysisRepository _omrAnalysisRepository;
  _ScanPreviewState? _preview;
  bool _isLaunchingAssistedScanner = false;
  bool _isExternalScannerActive = false;
  bool _isAnalyzingPreview = false;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    _omrAnalysisRepository = OmrAnalysisRepository(apiClient: widget.apiClient);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) {
        return;
      }

      unawaited(_launchAssistedScanner());
    });
  }

  @override
  void dispose() {
    super.dispose();
  }

  Future<void> _discardCapture() async {
    final preview = _preview;

    setState(() {
      _preview = null;
      _errorMessage = null;
    });

    if (preview == null) {
      return;
    }

    final file = File(preview.imagePath);
    if (await file.exists()) {
      await file.delete();
    }

    if (mounted) {
      await _launchAssistedScanner();
    }
  }

  void _confirmCapture() {
    final preview = _preview;
    if (preview == null || _isAnalyzingPreview) {
      return;
    }

    Navigator.of(context).pop(
      CapturedScanDraft(
        examId: widget.exam.id,
        examTitle: widget.exam.title,
        imagePath: preview.imagePath,
        capturedAt: preview.capturedAt,
        captureMethod: preview.captureMethod,
        isNormalized: preview.isNormalized,
        localOmrResult: preview.localOmrResult,
      ),
    );
  }

  Future<void> _launchAssistedScanner() async {
    if (_isLaunchingAssistedScanner) {
      return;
    }

    setState(() {
      _isLaunchingAssistedScanner = true;
      _isExternalScannerActive = true;
      _errorMessage = null;
    });

    try {
      final normalizedImagePath =
          await _documentScanService.scanAndNormalizeDocument();

      if (!mounted) {
        return;
      }

      if (normalizedImagePath == null) {
        setState(() {
          _isLaunchingAssistedScanner = false;
          _isExternalScannerActive = false;
        });
        return;
      }

      setState(() {
        _isLaunchingAssistedScanner = false;
        _isExternalScannerActive = false;
      });
      await _setPreviewState(
        imagePath: normalizedImagePath,
        captureMethod: CapturedScanMethod.assistedDocumentScanner,
        isNormalized: true,
      );
    } on PlatformException catch (error) {
      if (!mounted) {
        return;
      }

      setState(() {
        _isLaunchingAssistedScanner = false;
        _isExternalScannerActive = false;
        _errorMessage = error.message ?? _normalizedFailureMessage;
      });
    } catch (_) {
      if (!mounted) {
        return;
      }

      setState(() {
        _isLaunchingAssistedScanner = false;
        _isExternalScannerActive = false;
        _errorMessage = _normalizedFailureMessage;
      });
    }
  }

  Future<void> _setPreviewState({
    required String imagePath,
    required CapturedScanMethod captureMethod,
    required bool isNormalized,
  }) async {
    final capturedAt = DateTime.now();
    final basePreview = _ScanPreviewState(
      imagePath: imagePath,
      capturedAt: capturedAt,
      captureMethod: captureMethod,
      isNormalized: isNormalized,
    );

    setState(() {
      _preview = basePreview;
      _isAnalyzingPreview = true;
      _errorMessage = null;
    });

    try {
      final localOmrResult = await _omrAnalysisRepository.analyzeScan(
        token: widget.authToken,
        exam: widget.exam,
        imagePath: imagePath,
        answerKey: widget.answerKey,
        examSheets: widget.examSheets,
      );

      if (!mounted || _preview?.imagePath != imagePath) {
        return;
      }

      setState(() {
        _preview = basePreview.copyWith(localOmrResult: localOmrResult);
        _isAnalyzingPreview = false;
      });
    } catch (error) {
      if (!mounted || _preview?.imagePath != imagePath) {
        return;
      }

      setState(() {
        _preview = basePreview.copyWith(
          localOmrResult: _buildFailedOmrResult(error),
        );
        _isAnalyzingPreview = false;
      });
    }
  }

  LocalOmrResult _buildFailedOmrResult(Object error) {
    final message = error is ApiClientException
        ? error.message
        : 'No fue posible analizar la hoja con el servicio OMR.';

    return LocalOmrResult(
      totalQuestions: widget.exam.totalQuestions,
      processingVersion: 'omr-vision-service/failed',
      processedAt: DateTime.now().toIso8601String(),
      detectedCount: 0,
      blankCount: widget.exam.totalQuestions,
      ambiguousCount: 0,
      multipleCount: 0,
      requiresManualReview: true,
      isReliableForGrading: false,
      reviewReasons: <String>[
        'El servicio de lectura OMR no respondió correctamente.',
      ],
      answers: List<LocalOmrAnswer>.generate(
        widget.exam.totalQuestions,
        (index) => LocalOmrAnswer(
          questionNumber: index + 1,
          state: 'blank',
          confidence: 0,
        ),
      ),
      overlayMarks: const <LocalOmrOverlayMark>[],
      identityConfidence: 0,
      score: 0,
      maxScore: widget.answerKey?.answers.fold<double>(
            0,
            (total, entry) => total + entry.scoreWeight,
          ) ??
          widget.exam.totalQuestions.toDouble(),
      correctCount: 0,
      incorrectCount: 0,
      failureMessage: message,
    );
  }

  void _openExpandedPreview() {
    final preview = _preview;
    if (preview == null) {
      return;
    }

    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (context) => _ExpandedScanPreviewScreen(
          imagePath: preview.imagePath,
          exam: widget.exam,
          captureMethod: preview.captureMethod,
          isNormalized: preview.isNormalized,
          localOmrResult: preview.localOmrResult,
          answerKey: widget.answerKey,
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final preview = _preview;

    return Scaffold(
      backgroundColor: const Color(0xFF020617),
      appBar: AppBar(
        title: Text(preview == null ? 'Escanear hoja' : 'Resultado del escaneo'),
        backgroundColor: const Color(0xFF020617),
        foregroundColor: Colors.white,
        actions: [
          IconButton(
            onPressed: preview != null
                ? _openExpandedPreview
                : (_isLaunchingAssistedScanner ? null : _launchAssistedScanner),
            tooltip: preview != null ? 'Expandir hoja' : 'Escáner asistido',
            icon: preview != null
                ? const Icon(Icons.open_in_full_rounded)
                : _isLaunchingAssistedScanner
                ? const SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      color: Colors.white,
                    ),
                  )
                : const Icon(Icons.document_scanner_outlined),
          ),
        ],
      ),
      body: Container(
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [
              Color(0xFF020617),
              Color(0xFF07111E),
              Color(0xFF07161C),
            ],
          ),
        ),
        child: SafeArea(
          child: preview != null
              ? _CapturedPreview(
                  imagePath: preview.imagePath,
                  captureMethod: preview.captureMethod,
                  isNormalized: preview.isNormalized,
                  isAnalyzing: _isAnalyzingPreview,
                  localOmrResult: preview.localOmrResult,
                  answerKey: widget.answerKey,
                  exam: widget.exam,
                  onConfirm: _confirmCapture,
                  onRepeat: _discardCapture,
                  onExpandPreview: _openExpandedPreview,
                )
              : _buildAssistedScannerBody(),
        ),
      ),
    );
  }

  Widget _buildAssistedScannerBody() {
    if (_isLaunchingAssistedScanner || _isExternalScannerActive) {
      return const _AssistedScannerLoadingState();
    }

    if (_errorMessage != null) {
      return _CameraErrorState(
        message: _errorMessage!,
        onRetry: _launchAssistedScanner,
      );
    }

    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 96,
              height: 96,
              decoration: BoxDecoration(
                color: const Color(0xFF0B6E4F).withValues(alpha: 0.18),
                borderRadius: BorderRadius.circular(28),
              ),
              child: const Icon(
                Icons.document_scanner_outlined,
                color: Colors.white,
                size: 46,
              ),
            ),
            const SizedBox(height: 20),
            Text(
              'Escáner asistido',
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                color: Colors.white,
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 10),
            Text(
              'Usa la captura guiada para detectar bordes, corregir la hoja y mejorar la lectura OMR.',
              textAlign: TextAlign.center,
              style: Theme.of(
                context,
              ).textTheme.bodyLarge?.copyWith(color: Colors.white70, height: 1.45),
            ),
            const SizedBox(height: 24),
            SizedBox(
              width: double.infinity,
              child: FilledButton.icon(
                onPressed: _launchAssistedScanner,
                style: FilledButton.styleFrom(
                  backgroundColor: const Color(0xFF0B6E4F),
                  padding: const EdgeInsets.symmetric(vertical: 16),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(18),
                  ),
                ),
                icon: const Icon(Icons.document_scanner_outlined),
                label: const Text('Abrir escáner asistido'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _CapturedPreview extends StatelessWidget {
  const _CapturedPreview({
    required this.imagePath,
    required this.captureMethod,
    required this.isNormalized,
    required this.isAnalyzing,
    required this.localOmrResult,
    required this.answerKey,
    required this.exam,
    required this.onConfirm,
    required this.onRepeat,
    required this.onExpandPreview,
  });

  final String imagePath;
  final CapturedScanMethod captureMethod;
  final bool isNormalized;
  final bool isAnalyzing;
  final LocalOmrResult? localOmrResult;
  final MobileExamAnswerKey? answerKey;
  final MobileExam exam;
  final VoidCallback onConfirm;
  final Future<void> Function() onRepeat;
  final VoidCallback onExpandPreview;

  @override
  Widget build(BuildContext context) {
    final previewSummary = isNormalized
        ? 'Imagen normalizada y ajustada.'
        : 'Imagen pendiente de corrección automática.';
    final canShowOverlay = _canShowOverlay(localOmrResult, exam);

    return Column(
      children: [
        Expanded(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(20, 20, 20, 16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                _ScoreOverviewCard(
                  result: localOmrResult,
                  exam: exam,
                  isAnalyzing: isAnalyzing,
                ),
                const SizedBox(height: 16),
                _IdentityOverviewCard(result: localOmrResult, exam: exam),
                const SizedBox(height: 16),
                _ReadingStatusCard(
                  result: localOmrResult,
                  isAnalyzing: isAnalyzing,
                ),
                const SizedBox(height: 24),
                _SectionHeader(
                  title: 'Vista previa',
                  actionLabel: 'Expandir',
                  onAction: onExpandPreview,
                ),
                const SizedBox(height: 12),
                _PreviewSheetCard(
                  imagePath: imagePath,
                  localOmrResult: localOmrResult,
                  answerKey: answerKey,
                  exam: exam,
                  previewSummary:
                      'Examen: ${exam.title}\nOrigen: ${captureMethod.label}\n$previewSummary',
                  showOverlay: canShowOverlay,
                  onTap: onExpandPreview,
                ),
                const SizedBox(height: 24),
                const _SectionHeader(title: 'Respuestas detectadas'),
                const SizedBox(height: 12),
                _DetectedAnswersSection(
                  result: localOmrResult,
                  answerKey: answerKey,
                  exam: exam,
                  showOverlayLegend: canShowOverlay,
                ),
              ],
            ),
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
          child: Row(
            children: [
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: () => onRepeat(),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: Colors.white,
                    side: const BorderSide(color: Color(0xFF3B82F6)),
                    backgroundColor: const Color(0xFF020617).withValues(
                      alpha: 0.42,
                    ),
                    padding: const EdgeInsets.symmetric(vertical: 18),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(22),
                    ),
                  ),
                  icon: const Icon(Icons.refresh_rounded),
                  label: const Text('Reintentar'),
                ),
              ),
              const SizedBox(width: 16),
              Expanded(
                child: FilledButton.icon(
                  onPressed: isAnalyzing ? null : onConfirm,
                  style: FilledButton.styleFrom(
                    backgroundColor: const Color(0xFF4C8BF7),
                    padding: const EdgeInsets.symmetric(vertical: 18),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(22),
                    ),
                  ),
                  icon: const Icon(Icons.check_circle_outline_rounded),
                  label: const Text('Confirmar y guardar'),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _ExpandedScanPreviewScreen extends StatelessWidget {
  const _ExpandedScanPreviewScreen({
    required this.imagePath,
    required this.exam,
    required this.captureMethod,
    required this.isNormalized,
    required this.localOmrResult,
    required this.answerKey,
  });

  final String imagePath;
  final MobileExam exam;
  final CapturedScanMethod captureMethod;
  final bool isNormalized;
  final LocalOmrResult? localOmrResult;
  final MobileExamAnswerKey? answerKey;

  @override
  Widget build(BuildContext context) {
    final canShowOverlay = _canShowOverlay(localOmrResult, exam);

    return Scaffold(
      backgroundColor: const Color(0xFF020617),
      appBar: AppBar(
        title: const Text('Hoja completa'),
        backgroundColor: const Color(0xFF020617),
        foregroundColor: Colors.white,
      ),
      body: Container(
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [
              Color(0xFF020617),
              Color(0xFF07111E),
              Color(0xFF07161C),
            ],
          ),
        ),
        child: SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 20),
            child: Column(
              children: [
                Expanded(
                  flex: 11,
                  child: _ResultSurface(
                    accentColor: const Color(0xFF4C8BF7),
                    padding: const EdgeInsets.fromLTRB(16, 16, 16, 14),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Hoja ampliada',
                          style: Theme.of(context).textTheme.titleLarge?.copyWith(
                            color: Colors.white,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          canShowOverlay
                              ? 'Pellizca para acercar y revisar la hoja completa con marcas.'
                              : 'La hoja se muestra completa. Las marcas aparecerán cuando haya detecciones.',
                          style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                            color: Colors.white70,
                            height: 1.35,
                          ),
                        ),
                        const SizedBox(height: 6),
                        Text(
                          '${captureMethod.label} · ${isNormalized ? 'Imagen corregida' : 'Imagen pendiente de corrección'}',
                          style: Theme.of(context).textTheme.bodySmall?.copyWith(
                            color: const Color(0xFF94A3B8),
                          ),
                        ),
                        const SizedBox(height: 14),
                        Expanded(
                          child: ClipRRect(
                            borderRadius: BorderRadius.circular(22),
                            child: Container(
                              color: const Color(0xFF020617),
                              child: InteractiveViewer(
                                minScale: 1,
                                maxScale: 4,
                                child: Padding(
                                  padding: const EdgeInsets.all(10),
                                  child: _PreviewImageWithOverlay(
                                    imagePath: imagePath,
                                    showOverlay: canShowOverlay,
                                    localOmrResult: localOmrResult,
                                    answerKey: answerKey,
                                    exam: exam,
                                  ),
                                ),
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 16),
                Expanded(
                  flex: 8,
                  child: _ResultSurface(
                    accentColor: const Color(0xFF0EA5E9),
                    padding: const EdgeInsets.fromLTRB(16, 16, 16, 16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const _SectionHeader(title: 'Respuestas detectadas'),
                        const SizedBox(height: 12),
                        Expanded(
                          child: SingleChildScrollView(
                            child: _DetectedAnswersSection(
                              result: localOmrResult,
                              answerKey: answerKey,
                              exam: exam,
                              showOverlayLegend: canShowOverlay,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _ResultSurface extends StatelessWidget {
  const _ResultSurface({
    required this.child,
    this.padding = const EdgeInsets.all(18),
    this.accentColor = const Color(0xFF4C8BF7),
  });

  final Widget child;
  final EdgeInsets padding;
  final Color accentColor;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(28),
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [
            const Color(0xFF0F172A).withValues(alpha: 0.94),
            const Color(0xFF121E31).withValues(alpha: 0.94),
          ],
        ),
        border: Border.all(color: accentColor.withValues(alpha: 0.28)),
        boxShadow: [
          BoxShadow(
            color: accentColor.withValues(alpha: 0.12),
            blurRadius: 30,
            offset: const Offset(0, 16),
          ),
        ],
      ),
      child: Padding(padding: padding, child: child),
    );
  }
}

class _SectionHeader extends StatelessWidget {
  const _SectionHeader({
    required this.title,
    this.actionLabel,
    this.onAction,
  });

  final String title;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: Text(
            title.toUpperCase(),
            style: Theme.of(context).textTheme.titleMedium?.copyWith(
              color: const Color(0xFFBFDBFE),
              letterSpacing: 1.8,
              fontWeight: FontWeight.w700,
            ),
          ),
        ),
        if (actionLabel != null && onAction != null)
          TextButton(
            onPressed: onAction,
            child: Text(
              actionLabel!,
              style: const TextStyle(
                color: Color(0xFF60A5FA),
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
      ],
    );
  }
}

class _ScoreOverviewCard extends StatelessWidget {
  const _ScoreOverviewCard({
    required this.result,
    required this.exam,
    required this.isAnalyzing,
  });

  final LocalOmrResult? result;
  final MobileExam exam;
  final bool isAnalyzing;

  @override
  Widget build(BuildContext context) {
    final hasScore = result?.score != null && result?.maxScore != null;
    final displayValue = isAnalyzing
        ? '--'
        : (hasScore
              ? _formatScore(result!.score!)
              : '${result?.detectedCount ?? 0}');
    final displayTotal = isAnalyzing
        ? '--'
        : (hasScore
              ? _formatScore(result!.maxScore!)
              : '${result?.totalQuestions ?? exam.totalQuestions}');
    final double? progress = isAnalyzing
        ? null
        : (hasScore
              ? (result!.maxScore! <= 0
                    ? 0.0
                    : result!.score! / result!.maxScore!)
              : ((result?.totalQuestions ?? exam.totalQuestions) <= 0
                    ? 0.0
                    : (result?.detectedCount ?? 0) /
                        (result?.totalQuestions ?? exam.totalQuestions)));

    return _ResultSurface(
      accentColor: const Color(0xFF4C8BF7),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  isAnalyzing
                      ? 'ANALIZANDO LA HOJA'
                      : (hasScore
                            ? (result!.isReliableForGrading
                                  ? 'CALIFICACIÓN TOTAL'
                                  : 'PUNTAJE PARCIAL')
                            : 'LECTURA PRELIMINAR'),
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                    color: const Color(0xFF60A5FA),
                    letterSpacing: 1.2,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 14),
                RichText(
                  text: TextSpan(
                    children: [
                      TextSpan(
                        text: displayValue,
                        style: Theme.of(context).textTheme.displaySmall?.copyWith(
                          color: Colors.white,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      TextSpan(
                        text: ' / $displayTotal',
                        style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                          color: const Color(0xFF94A3B8),
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 10),
                Text(
                  isAnalyzing
                      ? 'Leyendo respuestas, buscando la hoja y preparando la vista previa.'
                      : (hasScore
                            ? (result?.isReliableForGrading ?? false
                                  ? '${result?.correctCount ?? 0} correctas · ${result?.incorrectCount ?? 0} incorrectas'
                                  : '${result?.correctCount ?? 0} correctas detectadas · ${result?.incorrectCount ?? 0} incorrectas detectadas')
                            : '${result?.detectedCount ?? 0} respuestas detectadas por el servicio OMR'),
                  style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                    color: Colors.white70,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 18),
          _ProgressRing(progress: progress),
        ],
      ),
    );
  }
}

class _IdentityOverviewCard extends StatelessWidget {
  const _IdentityOverviewCard({
    required this.result,
    required this.exam,
  });

  final LocalOmrResult? result;
  final MobileExam exam;

  @override
  Widget build(BuildContext context) {
    final hasRecognizedStudent =
        result?.recognizedStudentName != null &&
        result!.recognizedStudentName!.trim().isNotEmpty;

    return _ResultSurface(
      accentColor: hasRecognizedStudent
          ? const Color(0xFF4C8BF7)
          : const Color(0xFFF59E0B),
      child: Row(
        children: [
          Container(
            width: 74,
            height: 74,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: const Color(0xFF1E3A5F).withValues(alpha: 0.52),
              border: Border.all(
                color: (hasRecognizedStudent
                        ? const Color(0xFF60A5FA)
                        : const Color(0xFFF59E0B))
                    .withValues(alpha: 0.55),
              ),
            ),
            child: Icon(
              hasRecognizedStudent
                  ? Icons.person_rounded
                  : Icons.qr_code_scanner_rounded,
              size: 36,
              color: hasRecognizedStudent
                  ? const Color(0xFF60A5FA)
                  : const Color(0xFFFBBF24),
            ),
          ),
          const SizedBox(width: 16),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  hasRecognizedStudent
                      ? result!.recognizedStudentName!
                      : (result?.recognizedSheetCode != null
                            ? 'Hoja sin coincidencia'
                            : 'Hoja pendiente de identificar'),
                  style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                    color: Colors.white,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  hasRecognizedStudent
                      ? 'ID: ${result!.recognizedStudentCode ?? 'sin código'} • ${exam.title}'
                      : (result?.recognizedSheetCode != null
                            ? 'Código leído: ${result!.recognizedSheetCode}'
                            : 'Mantén visible el barcode para asignar la nota al estudiante.'),
                  style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                    color: const Color(0xFF94A3B8),
                    height: 1.35,
                  ),
                ),
                if ((result?.identityConfidence ?? 0) > 0) ...[
                  const SizedBox(height: 10),
                  Text(
                    'Confianza de identificación: ${((result!.identityConfidence).clamp(0, 1) * 100).round()}%',
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: const Color(0xFFBFDBFE),
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _ReadingStatusCard extends StatelessWidget {
  const _ReadingStatusCard({
    required this.result,
    required this.isAnalyzing,
  });

  final LocalOmrResult? result;
  final bool isAnalyzing;

  @override
  Widget build(BuildContext context) {
    late final IconData icon;
    late final Color accentColor;
    late final String title;
    late final String body;

    if (isAnalyzing) {
      icon = Icons.pending_actions_rounded;
      accentColor = const Color(0xFF4C8BF7);
      title = 'Procesando con el servicio OMR';
      body =
          'Estamos detectando respuestas, leyendo la hoja y preparando la vista preliminar.';
    } else if (result?.failureMessage != null) {
      icon = Icons.error_outline_rounded;
      accentColor = const Color(0xFFEF4444);
      title = 'No se pudo completar la lectura';
      body = result!.failureMessage!;
    } else if (result == null) {
      icon = Icons.info_outline_rounded;
      accentColor = const Color(0xFF4C8BF7);
      title = 'Vista previa lista';
      body = 'La hoja está lista para confirmarse o volver a escanearse.';
    } else if (!result!.isReliableForGrading || result!.requiresManualReview) {
      icon = Icons.warning_amber_rounded;
      accentColor = const Color(0xFFF59E0B);
      title = 'Lectura parcial detectada';
      body =
          'Verifica las respuestas marcadas o vuelve a capturar para mayor precisión.';
    } else {
      icon = Icons.verified_rounded;
      accentColor = const Color(0xFF22C55E);
      title = 'Lectura preliminar consistente';
      body =
          'El servicio OMR detectó suficientes respuestas para darte una vista preliminar confiable.';
    }

    return _ResultSurface(
      accentColor: accentColor,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 34, color: accentColor),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: Theme.of(context).textTheme.titleLarge?.copyWith(
                    color: accentColor,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  body,
                  style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                    color: Colors.white70,
                    height: 1.4,
                  ),
                ),
                if (result != null &&
                    result!.reviewReasons.isNotEmpty &&
                    (!result!.isReliableForGrading ||
                        result!.failureMessage != null)) ...[
                  const SizedBox(height: 10),
                  Text(
                    result!.reviewReasons.take(2).join(' · '),
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: const Color(0xFFFCD34D),
                    ),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _PreviewSheetCard extends StatelessWidget {
  const _PreviewSheetCard({
    required this.imagePath,
    required this.localOmrResult,
    required this.answerKey,
    required this.exam,
    required this.previewSummary,
    required this.showOverlay,
    required this.onTap,
  });

  final String imagePath;
  final LocalOmrResult? localOmrResult;
  final MobileExamAnswerKey? answerKey;
  final MobileExam exam;
  final String previewSummary;
  final bool showOverlay;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(28),
        child: _ResultSurface(
          accentColor: const Color(0xFF0EA5E9),
          padding: const EdgeInsets.fromLTRB(14, 14, 14, 14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: double.infinity,
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(24),
                  gradient: const LinearGradient(
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                    colors: [
                      Color(0xFF13263E),
                      Color(0xFF0B1525),
                    ],
                  ),
                ),
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    SizedBox(
                      height: 340,
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(18),
                        child: _PreviewImageWithOverlay(
                          imagePath: imagePath,
                          showOverlay: showOverlay,
                          localOmrResult: localOmrResult,
                          answerKey: answerKey,
                          exam: exam,
                        ),
                      ),
                    ),
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        const Icon(
                          Icons.visibility_outlined,
                          color: Colors.white,
                          size: 18,
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            showOverlay
                                ? 'Ver hoja completa con marcas y respuestas detectadas'
                                : 'Ver hoja completa y continuar con la revisión',
                            style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                              color: Colors.white,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 12),
              Text(
                previewSummary,
                style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                  color: const Color(0xFF94A3B8),
                  height: 1.5,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _DetectedAnswersSection extends StatelessWidget {
  const _DetectedAnswersSection({
    required this.result,
    required this.answerKey,
    required this.exam,
    required this.showOverlayLegend,
  });

  final LocalOmrResult? result;
  final MobileExamAnswerKey? answerKey;
  final MobileExam exam;
  final bool showOverlayLegend;

  @override
  Widget build(BuildContext context) {
    if (result == null) {
      return _ResultSurface(
        accentColor: const Color(0xFF334155),
        child: Text(
          'Todavía no hay respuestas detectadas para mostrar.',
          style: Theme.of(context).textTheme.bodyMedium?.copyWith(
            color: Colors.white70,
          ),
        ),
      );
    }

    final orderedAnswers = _buildOrderedAnswers(result!, exam.totalQuestions);

    return _ResultSurface(
      accentColor: const Color(0xFF1D4ED8),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            spacing: 10,
            runSpacing: 10,
            children: [
              if (answerKey == null)
                const _LegendPill(
                  label: 'Sin respuestas correctas cargadas',
                  color: Color(0xFF38BDF8),
                ),
              _LegendPill(
                label: 'Detectadas ${result!.detectedCount}',
                color: const Color(0xFF0EA5E9),
              ),
              _LegendPill(
                label: 'En blanco ${result!.blankCount}',
                color: const Color(0xFF64748B),
              ),
              _LegendPill(
                label: 'Dudosas ${result!.ambiguousCount + result!.multipleCount}',
                color: const Color(0xFFF59E0B),
              ),
            ],
          ),
          if (showOverlayLegend) ...[
            const SizedBox(height: 14),
            Wrap(
              spacing: 10,
              runSpacing: 10,
              children: const [
                _LegendPill(label: 'Verde: correcta', color: Color(0xFF22C55E)),
                _LegendPill(label: 'Rojo: incorrecta', color: Color(0xFFEF4444)),
                _LegendPill(label: 'Amarillo: dudosa', color: Color(0xFFF59E0B)),
                _LegendPill(label: 'Azul: detectada', color: Color(0xFF38BDF8)),
              ],
            ),
          ],
          const SizedBox(height: 16),
          GridView.builder(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            itemCount: orderedAnswers.length,
            gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
              crossAxisCount: MediaQuery.sizeOf(context).width >= 460 ? 4 : 3,
              mainAxisSpacing: 12,
              crossAxisSpacing: 12,
              childAspectRatio: MediaQuery.sizeOf(context).width >= 460
                  ? 0.86
                  : 0.72,
            ),
            itemBuilder: (context, index) {
              final answer = orderedAnswers[index];
              return _AnswerTile(
                answer: answer,
                style: _answerStyle(answer),
              );
            },
          ),
        ],
      ),
    );
  }
}

class _AnswerTile extends StatelessWidget {
  const _AnswerTile({
    required this.answer,
    required this.style,
  });

  final LocalOmrAnswer answer;
  final _AnswerStyle style;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: style.color.withValues(alpha: 0.34)),
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [
            style.color.withValues(alpha: 0.12),
            const Color(0xFF0F172A).withValues(alpha: 0.88),
          ],
        ),
      ),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(12, 12, 12, 10),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.spaceEvenly,
          children: [
            Text(
              answer.questionNumber.toString().padLeft(2, '0'),
              style: Theme.of(context).textTheme.titleMedium?.copyWith(
                color: const Color(0xFF94A3B8),
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 10),
            Container(
              width: 46,
              height: 46,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: style.color,
              ),
              alignment: Alignment.center,
              child: Text(
                answer.selectedOption ?? '-',
                style: Theme.of(context).textTheme.titleLarge?.copyWith(
                  color: Colors.white,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ),
            const SizedBox(height: 10),
            Text(
              style.label,
              textAlign: TextAlign.center,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                color: Colors.white,
                fontWeight: FontWeight.w600,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ProgressRing extends StatelessWidget {
  const _ProgressRing({required this.progress});

  final double? progress;

  @override
  Widget build(BuildContext context) {
    final safeProgress = (progress ?? 0).clamp(0.0, 1.0).toDouble();

    return SizedBox(
      width: 108,
      height: 108,
      child: Stack(
        alignment: Alignment.center,
        children: [
          SizedBox.expand(
            child: CircularProgressIndicator(
              value: progress == null ? null : safeProgress,
              strokeWidth: 10,
              backgroundColor: const Color(0xFF23324A),
              valueColor: const AlwaysStoppedAnimation<Color>(
                Color(0xFF60A5FA),
              ),
            ),
          ),
          Text(
            progress == null ? '...' : '${(safeProgress * 100).round()}%',
            style: Theme.of(context).textTheme.titleLarge?.copyWith(
              color: Colors.white,
              fontWeight: FontWeight.w700,
            ),
          ),
        ],
      ),
    );
  }
}

class _PreviewImageWithOverlay extends StatelessWidget {
  const _PreviewImageWithOverlay({
    required this.imagePath,
    required this.showOverlay,
    required this.localOmrResult,
    required this.answerKey,
    required this.exam,
  });

  final String imagePath;
  final bool showOverlay;
  final LocalOmrResult? localOmrResult;
  final MobileExamAnswerKey? answerKey;
  final MobileExam exam;

  @override
  Widget build(BuildContext context) {
    const imageAspectRatio = 595 / 842;

    return LayoutBuilder(
      builder: (context, constraints) {
        final viewportAspectRatio = constraints.maxWidth / constraints.maxHeight;

        late final double renderWidth;
        late final double renderHeight;

        if (viewportAspectRatio > imageAspectRatio) {
          renderHeight = constraints.maxHeight;
          renderWidth = renderHeight * imageAspectRatio;
        } else {
          renderWidth = constraints.maxWidth;
          renderHeight = renderWidth / imageAspectRatio;
        }

        return Center(
          child: SizedBox(
            width: renderWidth,
            height: renderHeight,
            child: Stack(
              fit: StackFit.expand,
              children: [
                Image.file(File(imagePath), fit: BoxFit.fill),
                if (showOverlay && localOmrResult != null)
                  CustomPaint(
                    painter: _OmrPreviewPainter(result: localOmrResult!),
                  ),
              ],
            ),
          ),
        );
      },
    );
  }
}

class _LegendPill extends StatelessWidget {
  const _LegendPill({required this.label, required this.color});

  final String label;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.18),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: color.withValues(alpha: 0.4)),
      ),
      child: Text(
        label,
        style: Theme.of(context).textTheme.titleSmall?.copyWith(
          color: Colors.white,
          fontWeight: FontWeight.w700,
        ),
      ),
    );
  }
}

class _AnswerStyle {
  const _AnswerStyle({
    required this.color,
    required this.label,
  });

  final Color color;
  final String label;
}

bool _canShowOverlay(LocalOmrResult? result, MobileExam exam) {
  return result != null && result.overlayMarks.isNotEmpty;
}

List<LocalOmrAnswer> _buildOrderedAnswers(
  LocalOmrResult result,
  int totalQuestions,
) {
  final answersByQuestion = <int, LocalOmrAnswer>{
    for (final answer in result.answers) answer.questionNumber: answer,
  };

  return List<LocalOmrAnswer>.generate(totalQuestions, (index) {
    final questionNumber = index + 1;
    return answersByQuestion[questionNumber] ??
        LocalOmrAnswer(
          questionNumber: questionNumber,
          state: 'blank',
          confidence: 0,
        );
  });
}

_AnswerStyle _answerStyle(LocalOmrAnswer answer) {
  if (answer.state == 'filled') {
    if (answer.isCorrect == true) {
      return const _AnswerStyle(
        color: Color(0xFF22C55E),
        label: 'Correcta',
      );
    }
    if (answer.isCorrect == false) {
      return const _AnswerStyle(
        color: Color(0xFFEF4444),
        label: 'Incorrecta',
      );
    }
    return const _AnswerStyle(
      color: Color(0xFF38BDF8),
      label: 'Detectada',
    );
  }

  if (answer.state == 'ambiguous' || answer.state == 'multiple') {
    return const _AnswerStyle(
      color: Color(0xFFF59E0B),
      label: 'Dudosa',
    );
  }

  return const _AnswerStyle(
    color: Color(0xFF64748B),
    label: 'En blanco',
  );
}

String _formatScore(double value) {
  return value % 1 == 0 ? value.toStringAsFixed(0) : value.toStringAsFixed(1);
}

class _OmrPreviewPainter extends CustomPainter {
  _OmrPreviewPainter({required this.result});

  final LocalOmrResult result;

  @override
  void paint(Canvas canvas, Size size) {
    for (final mark in result.overlayMarks) {
      _paintBubbleRing(
        canvas,
        center: Offset(mark.x * size.width, mark.y * size.height),
        radius: (mark.radius * size.width).clamp(6, 40).toDouble(),
        color: _overlayColor(mark.kind),
        width: mark.kind == 'expected_correct' ? 2.2 : 3.2,
      );
    }
  }

  void _paintBubbleRing(
    Canvas canvas, {
    required Offset center,
    required double radius,
    required Color color,
    required double width,
  }) {
    final fillPaint = Paint()
      ..style = PaintingStyle.fill
      ..color = color.withValues(alpha: 0.12);
    final strokePaint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = width
      ..color = color;

    canvas.drawCircle(center, radius * 1.08, fillPaint);
    canvas.drawCircle(center, radius * 1.08, strokePaint);
  }

  @override
  bool shouldRepaint(covariant _OmrPreviewPainter oldDelegate) {
    return oldDelegate.result != result;
  }
}

Color _overlayColor(String kind) {
  switch (kind) {
    case 'correct':
    case 'expected_correct':
      return const Color(0xFF22C55E);
    case 'incorrect':
      return const Color(0xFFEF4444);
    case 'ambiguous':
      return const Color(0xFFF59E0B);
    case 'detected':
    default:
      return const Color(0xFF38BDF8);
  }
}

class _CameraErrorState extends StatelessWidget {
  const _CameraErrorState({required this.message, required this.onRetry});

  final String message;
  final Future<void> Function() onRetry;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(
              Icons.document_scanner_outlined,
              size: 48,
              color: Colors.white,
            ),
            const SizedBox(height: 16),
            Text(
              message,
              textAlign: TextAlign.center,
              style: Theme.of(
                context,
              ).textTheme.bodyLarge?.copyWith(color: Colors.white70),
            ),
            const SizedBox(height: 20),
            FilledButton(
              onPressed: onRetry,
              style: FilledButton.styleFrom(
                backgroundColor: const Color(0xFF0B6E4F),
              ),
              child: const Text('Reintentar'),
            ),
          ],
        ),
      ),
    );
  }
}

class _AssistedScannerLoadingState extends StatelessWidget {
  const _AssistedScannerLoadingState();

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 88,
              height: 88,
              decoration: BoxDecoration(
                color: const Color(0xFF0B6E4F).withValues(alpha: 0.16),
                borderRadius: BorderRadius.circular(24),
              ),
              child: const Icon(
                Icons.document_scanner_outlined,
                size: 42,
                color: Colors.white,
              ),
            ),
            const SizedBox(height: 20),
            const CircularProgressIndicator(color: Colors.white),
            const SizedBox(height: 20),
            Text(
              'Abriendo escáner asistido...',
              textAlign: TextAlign.center,
              style: Theme.of(
                context,
              ).textTheme.titleMedium?.copyWith(color: Colors.white),
            ),
            const SizedBox(height: 8),
            Text(
              'Espera mientras se prepara la captura guiada.',
              textAlign: TextAlign.center,
              style: Theme.of(
                context,
              ).textTheme.bodyMedium?.copyWith(color: Colors.white70),
            ),
          ],
        ),
      ),
    );
  }
}
