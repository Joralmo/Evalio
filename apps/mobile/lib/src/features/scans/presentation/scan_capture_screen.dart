import 'dart:async';
import 'dart:io';
import 'dart:math' as math;
import 'dart:ui' as ui;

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
      'No pudimos preparar la imagen para revisarla.';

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

  Future<void> _confirmCapture() async {
    final preview = _preview;
    if (preview == null || _isAnalyzingPreview) {
      return;
    }

    final recognizedSheet = _findRecognizedExamSheet(
      preview.localOmrResult,
      widget.examSheets,
    );

    if (recognizedSheet?.hasFinalResult ?? false) {
      final shouldContinue =
          await showDialog<bool>(
            context: context,
            builder: (context) {
              final studentName = recognizedSheet!.student.fullName.isNotEmpty
                  ? recognizedSheet.student.fullName
                  : 'este estudiante';

              return AlertDialog(
                backgroundColor: const Color(0xFF0F172A),
                title: const Text(
                  'Esta hoja ya aparece guardada',
                  style: TextStyle(color: Colors.white),
                ),
                content: Text(
                  'La hoja de $studentName ya aparece como ${recognizedSheet.statusLabel.toLowerCase()}. '
                  'Si continúas, podrías guardar una copia repetida. '
                  '¿Deseas continuar de todos modos?',
                  style: const TextStyle(
                    color: Color(0xFFCBD5E1),
                    height: 1.45,
                  ),
                ),
                actions: [
                  TextButton(
                    onPressed: () => Navigator.of(context).pop(false),
                    child: const Text('Volver'),
                  ),
                  FilledButton(
                    onPressed: () => Navigator.of(context).pop(true),
                    style: FilledButton.styleFrom(
                      backgroundColor: const Color(0xFFF59E0B),
                    ),
                    child: const Text('Guardar igual'),
                  ),
                ],
              );
            },
          ) ??
          false;

      if (!shouldContinue || !mounted) {
        return;
      }
    }

    Navigator.of(context).pop(
      CapturedScanDraft(
        examId: widget.exam.id,
        examTitle: widget.exam.displayTitle,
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
      final normalizedImagePath = await _documentScanService
          .scanAndNormalizeDocument();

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
        isNormalized: isNormalized,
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
        ? (cleanUserFacingText(error.message).isEmpty
              ? 'No pudimos revisar esta hoja.'
              : cleanUserFacingText(error.message))
        : 'No pudimos revisar esta hoja.';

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
      reviewReasons: <String>['No pudimos completar la revisión automática.'],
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
      maxScore:
          widget.answerKey?.answers.fold<double>(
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
          examSheets: widget.examSheets,
        ),
      ),
    );
  }

  Future<void> _editDetectedAnswer(LocalOmrAnswer answer) async {
    final preview = _preview;
    final result = preview?.localOmrResult;
    if (preview == null || result == null || _isAnalyzingPreview) {
      return;
    }

    final selection = await showModalBottomSheet<_ManualAnswerSelection>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (context) => _ManualAnswerEditorSheet(
        answer: answer,
        exam: widget.exam,
        answerKey: widget.answerKey,
      ),
    );

    if (!mounted || selection == null) {
      return;
    }

    final updatedResult = _buildManuallyEditedResult(
      result: result,
      exam: widget.exam,
      answerKey: widget.answerKey,
      questionNumber: answer.questionNumber,
      selectedOption: selection.selectedOption,
    );

    if (updatedResult == result) {
      return;
    }

    setState(() {
      _preview = preview.copyWith(localOmrResult: updatedResult);
    });

    final statusMessage = selection.selectedOption == null
        ? 'La pregunta ${answer.questionNumber} quedó en blanco.'
        : 'La pregunta ${answer.questionNumber} quedó en ${selection.selectedOption}.';

    ScaffoldMessenger.of(
      context,
    ).showSnackBar(SnackBar(content: Text(statusMessage)));
  }

  @override
  Widget build(BuildContext context) {
    final preview = _preview;

    return Scaffold(
      backgroundColor: const Color(0xFF020617),
      appBar: AppBar(
        title: Text(preview == null ? 'Tomar foto' : 'Revisión de la hoja'),
        backgroundColor: const Color(0xFF020617),
        foregroundColor: Colors.white,
        actions: [
          IconButton(
            onPressed: preview != null
                ? _openExpandedPreview
                : (_isLaunchingAssistedScanner ? null : _launchAssistedScanner),
            tooltip: preview != null ? 'Ver hoja completa' : 'Abrir cámara',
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
            colors: [Color(0xFF020617), Color(0xFF07111E), Color(0xFF07161C)],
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
                  examSheets: widget.examSheets,
                  onConfirm: _confirmCapture,
                  onRepeat: _discardCapture,
                  onExpandPreview: _openExpandedPreview,
                  onEditAnswer: _editDetectedAnswer,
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
              'Cámara guiada',
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                color: Colors.white,
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 10),
            Text(
              'Usa la cámara guiada para acomodar la hoja y obtener una lectura más clara.',
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                color: Colors.white70,
                height: 1.45,
              ),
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
                label: const Text('Abrir cámara guiada'),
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
    required this.examSheets,
    required this.onConfirm,
    required this.onRepeat,
    required this.onExpandPreview,
    required this.onEditAnswer,
  });

  final String imagePath;
  final CapturedScanMethod captureMethod;
  final bool isNormalized;
  final bool isAnalyzing;
  final LocalOmrResult? localOmrResult;
  final MobileExamAnswerKey? answerKey;
  final MobileExam exam;
  final List<MobileExamSheet> examSheets;
  final Future<void> Function() onConfirm;
  final Future<void> Function() onRepeat;
  final VoidCallback onExpandPreview;
  final ValueChanged<LocalOmrAnswer> onEditAnswer;

  @override
  Widget build(BuildContext context) {
    final previewSummary = isNormalized
        ? 'Imagen lista para revisión.'
        : 'Imagen pendiente de ajuste.';
    final canShowOverlay = _canShowOverlay(localOmrResult, exam);
    final simulacroReview = _buildSimulacroReview(
      result: localOmrResult,
      exam: exam,
      answerKey: answerKey,
    );
    final recognizedSheet = _findRecognizedExamSheet(
      localOmrResult,
      examSheets,
    );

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
                if (recognizedSheet?.hasFinalResult ?? false) ...[
                  const SizedBox(height: 16),
                  _DuplicateResultWarningCard(sheet: recognizedSheet!),
                ],
                const SizedBox(height: 16),
                _ReadingStatusCard(
                  result: localOmrResult,
                  isAnalyzing: isAnalyzing,
                ),
                if (simulacroReview != null) ...[
                  const SizedBox(height: 16),
                  _SimulacroBreakdownCard(review: simulacroReview),
                ],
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
                      'Evaluacion: ${exam.displayTitle}\nOrigen: ${captureMethod.label}\n$previewSummary',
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
                  onAnswerTap: onEditAnswer,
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
                    backgroundColor: const Color(
                      0xFF020617,
                    ).withValues(alpha: 0.42),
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
                  onPressed: isAnalyzing ? null : () => onConfirm(),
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
    required this.examSheets,
  });

  final String imagePath;
  final MobileExam exam;
  final CapturedScanMethod captureMethod;
  final bool isNormalized;
  final LocalOmrResult? localOmrResult;
  final MobileExamAnswerKey? answerKey;
  final List<MobileExamSheet> examSheets;

  @override
  Widget build(BuildContext context) {
    final canShowOverlay = _canShowOverlay(localOmrResult, exam);
    final recognizedSheet = _findRecognizedExamSheet(
      localOmrResult,
      examSheets,
    );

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
            colors: [Color(0xFF020617), Color(0xFF07111E), Color(0xFF07161C)],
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
                          style: Theme.of(context).textTheme.titleLarge
                              ?.copyWith(
                                color: Colors.white,
                                fontWeight: FontWeight.w700,
                              ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          canShowOverlay
                              ? 'Pellizca para acercar y revisar la hoja completa con respuestas resaltadas.'
                              : 'La hoja se muestra completa. Las marcas aparecerán cuando haya resultados disponibles.',
                          style: Theme.of(context).textTheme.bodyMedium
                              ?.copyWith(color: Colors.white70, height: 1.35),
                        ),
                        const SizedBox(height: 6),
                        Text(
                          '${captureMethod.label} · ${isNormalized ? 'Imagen ajustada' : 'Imagen pendiente de ajuste'}',
                          style: Theme.of(context).textTheme.bodySmall
                              ?.copyWith(color: const Color(0xFF94A3B8)),
                        ),
                        if (recognizedSheet?.hasFinalResult ?? false) ...[
                          const SizedBox(height: 10),
                          _InlineDuplicateWarning(sheet: recognizedSheet!),
                        ],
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
  const _SectionHeader({required this.title, this.actionLabel, this.onAction});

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
                      ? 'REVISANDO LA HOJA'
                      : (hasScore
                            ? (exam.isSimulacro
                                  ? 'RESULTADO TOTAL'
                                  : (result!.isReliableForGrading
                                        ? 'RESULTADO ACTUAL'
                                        : 'RESULTADO PARCIAL'))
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
                        style: Theme.of(context).textTheme.displaySmall
                            ?.copyWith(
                              color: Colors.white,
                              fontWeight: FontWeight.w800,
                            ),
                      ),
                      TextSpan(
                        text: ' / $displayTotal',
                        style: Theme.of(context).textTheme.headlineSmall
                            ?.copyWith(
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
                      ? 'Estamos revisando las respuestas y preparando la vista previa.'
                      : (hasScore
                            ? (exam.isSimulacro
                                  ? '${result?.correctCount ?? 0} aciertos totales · ${result?.incorrectCount ?? 0} por corregir'
                                  : ((result?.isReliableForGrading ?? false)
                                        ? '${result?.correctCount ?? 0} correctas · ${result?.incorrectCount ?? 0} incorrectas'
                                        : '${result?.correctCount ?? 0} correctas confirmadas · ${result?.incorrectCount ?? 0} por revisar'))
                            : '${result?.detectedCount ?? 0} respuestas encontradas'),
                  style: Theme.of(
                    context,
                  ).textTheme.bodyMedium?.copyWith(color: Colors.white70),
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
  const _IdentityOverviewCard({required this.result, required this.exam});

  final LocalOmrResult? result;
  final MobileExam exam;

  @override
  Widget build(BuildContext context) {
    final recognizedStudentName = result?.recognizedStudentName?.trim();
    final recognizedStudentCode = result?.recognizedStudentCode?.trim();
    final recognizedSheetCode = result?.recognizedSheetCode?.trim();
    final hasRecognizedStudent =
        recognizedStudentName != null && recognizedStudentName.isNotEmpty;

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
                color:
                    (hasRecognizedStudent
                            ? const Color(0xFF60A5FA)
                            : const Color(0xFFF59E0B))
                        .withValues(alpha: 0.55),
              ),
            ),
            child: Icon(
              hasRecognizedStudent
                  ? Icons.person_rounded
                  : Icons.assignment_ind_rounded,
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
                      ? recognizedStudentName
                      : (recognizedSheetCode != null &&
                                recognizedSheetCode.isNotEmpty
                            ? 'Estudiante por confirmar'
                            : 'Estudiante pendiente'),
                  style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                    color: Colors.white,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  hasRecognizedStudent
                      ? ((recognizedStudentCode ?? '').isEmpty
                            ? exam.displayTitle
                            : 'Código del estudiante: $recognizedStudentCode · ${exam.displayTitle}')
                      : ((recognizedSheetCode ?? '').isNotEmpty
                            ? 'Referencia de la hoja: $recognizedSheetCode'
                            : 'Procura que el código de la hoja se vea completo para identificar al estudiante.'),
                  style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                    color: const Color(0xFF94A3B8),
                    height: 1.35,
                  ),
                ),
                if ((result?.identityConfidence ?? 0) > 0) ...[
                  const SizedBox(height: 10),
                  Text(
                    'Coincidencia del estudiante: ${((result!.identityConfidence).clamp(0, 1) * 100).round()}%',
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
  const _ReadingStatusCard({required this.result, required this.isAnalyzing});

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
      title = 'Preparando resultados';
      body = 'Estamos revisando las respuestas y organizando la vista previa.';
    } else if (result?.failureMessage != null) {
      icon = Icons.error_outline_rounded;
      accentColor = const Color(0xFFEF4444);
      title = 'No pudimos revisar esta hoja';
      body = result!.failureMessage!;
    } else if (result == null) {
      icon = Icons.info_outline_rounded;
      accentColor = const Color(0xFF4C8BF7);
      title = 'Vista previa lista';
      body = 'La hoja está lista para confirmarse o volver a fotografiarse.';
    } else if (!result!.isReliableForGrading || result!.requiresManualReview) {
      icon = Icons.warning_amber_rounded;
      accentColor = const Color(0xFFF59E0B);
      title = 'Revisión recomendada';
      body =
          'Revisa las respuestas marcadas o toma otra foto para mejorar la lectura.';
    } else {
      icon = Icons.verified_rounded;
      accentColor = const Color(0xFF22C55E);
      title = 'Lectura clara';
      body =
          'Encontramos suficientes respuestas para mostrarte un resultado confiable.';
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

class _DuplicateResultWarningCard extends StatelessWidget {
  const _DuplicateResultWarningCard({required this.sheet});

  final MobileExamSheet sheet;

  @override
  Widget build(BuildContext context) {
    final studentName = sheet.student.fullName.isNotEmpty
        ? sheet.student.fullName
        : 'este estudiante';

    return _ResultSurface(
      accentColor: const Color(0xFFF97316),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(
            Icons.assignment_late_rounded,
            size: 32,
            color: Color(0xFFF97316),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Esta hoja ya aparece revisada',
                  style: Theme.of(context).textTheme.titleLarge?.copyWith(
                    color: const Color(0xFFF97316),
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  '$studentName ya aparece como ${sheet.statusLabel.toLowerCase()}. '
                  'Si guardas esta foto, podría repetirse el registro.',
                  style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                    color: Colors.white70,
                    height: 1.4,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _InlineDuplicateWarning extends StatelessWidget {
  const _InlineDuplicateWarning({required this.sheet});

  final MobileExamSheet sheet;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: const Color(0xFFF97316).withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: const Color(0xFFF97316).withValues(alpha: 0.4),
        ),
      ),
      child: Text(
        'Atención: esta hoja ya aparece como ${sheet.statusLabel.toLowerCase()}.',
        style: Theme.of(context).textTheme.bodySmall?.copyWith(
          color: const Color(0xFFFED7AA),
          fontWeight: FontWeight.w600,
        ),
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
                    colors: [Color(0xFF13263E), Color(0xFF0B1525)],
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
                                ? 'Ver hoja completa con respuestas resaltadas'
                                : 'Ver hoja completa y seguir revisando',
                            style: Theme.of(context).textTheme.bodyMedium
                                ?.copyWith(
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
              if (localOmrResult?.hasManualOverrides ?? false) ...[
                const SizedBox(height: 10),
                Text(
                  'Tus ajustes manuales ya se reflejan en la lista y en el puntaje. La imagen mantiene la lectura original.',
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: const Color(0xFFBFDBFE),
                    height: 1.4,
                  ),
                ),
              ],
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
    this.onAnswerTap,
  });

  final LocalOmrResult? result;
  final MobileExamAnswerKey? answerKey;
  final MobileExam exam;
  final bool showOverlayLegend;
  final ValueChanged<LocalOmrAnswer>? onAnswerTap;

  @override
  Widget build(BuildContext context) {
    if (result == null) {
      return _ResultSurface(
        accentColor: const Color(0xFF334155),
        child: Text(
          'Aún no hay respuestas para mostrar.',
          style: Theme.of(
            context,
          ).textTheme.bodyMedium?.copyWith(color: Colors.white70),
        ),
      );
    }

    final simulacroReview = _buildSimulacroReview(
      result: result,
      exam: exam,
      answerKey: answerKey,
    );
    if (simulacroReview != null) {
      return _SimulacroDetectedAnswersSection(
        result: result!,
        review: simulacroReview,
        showOverlayLegend: showOverlayLegend,
        onAnswerTap: onAnswerTap,
      );
    }

    final orderedAnswers = _buildOrderedAnswers(result!, exam.totalQuestions);
    final isWide = MediaQuery.sizeOf(context).width >= 460;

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
                  label: 'Sin clave de respuestas',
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
                label:
                    'Dudosas ${result!.ambiguousCount + result!.multipleCount}',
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
                _LegendPill(
                  label: 'Rojo: incorrecta',
                  color: Color(0xFFEF4444),
                ),
                _LegendPill(
                  label: 'Amarillo: dudosa',
                  color: Color(0xFFF59E0B),
                ),
                _LegendPill(label: 'Azul: detectada', color: Color(0xFF38BDF8)),
              ],
            ),
          ],
          if (onAnswerTap != null) ...[
            const SizedBox(height: 14),
            Text(
              result!.hasManualOverrides
                  ? 'Toca una respuesta para volver a ajustarla. La lista ya refleja tus cambios.'
                  : 'Toca una respuesta para corregirla antes de guardar, sin repetir la foto.',
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                color: const Color(0xFFBFDBFE),
                height: 1.4,
              ),
            ),
          ],
          const SizedBox(height: 16),
          GridView.builder(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            itemCount: orderedAnswers.length,
            gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
              crossAxisCount: isWide ? 4 : 3,
              mainAxisSpacing: 12,
              crossAxisSpacing: 12,
              mainAxisExtent: isWide ? 174 : 188,
            ),
            itemBuilder: (context, index) {
              final answer = orderedAnswers[index];
              return _AnswerTile(
                answer: answer,
                style: _answerStyle(answer),
                onTap: onAnswerTap == null ? null : () => onAnswerTap!(answer),
                isManuallyEdited: result!.manuallyEditedQuestions.contains(
                  answer.questionNumber,
                ),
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
    this.onTap,
    this.isManuallyEdited = false,
  });

  final LocalOmrAnswer answer;
  final _AnswerStyle style;
  final VoidCallback? onTap;
  final bool isManuallyEdited;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(22),
        child: DecoratedBox(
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
            padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.start,
              children: [
                Text(
                  answer.questionNumber.toString().padLeft(2, '0'),
                  style: Theme.of(context).textTheme.titleSmall?.copyWith(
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
                const SizedBox(height: 8),
                Expanded(
                  child: Center(
                    child: Text(
                      style.label,
                      textAlign: TextAlign.center,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: Colors.white,
                        fontWeight: FontWeight.w600,
                        height: 1.05,
                      ),
                    ),
                  ),
                ),
                if (isManuallyEdited) ...[
                  const SizedBox(height: 6),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 5,
                    ),
                    decoration: BoxDecoration(
                      color: const Color(0xFF1D4ED8).withValues(alpha: 0.18),
                      borderRadius: BorderRadius.circular(999),
                      border: Border.all(
                        color: const Color(0xFF60A5FA).withValues(alpha: 0.32),
                      ),
                    ),
                    child: Text(
                      'Editada',
                      style: Theme.of(context).textTheme.labelSmall?.copyWith(
                        color: const Color(0xFFBFDBFE),
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ] else if (onTap != null) ...[
                  const SizedBox(height: 6),
                  Text(
                    'Tocar para editar',
                    style: Theme.of(context).textTheme.labelSmall?.copyWith(
                      color: const Color(0xFF94A3B8),
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _SimulacroBreakdownCard extends StatelessWidget {
  const _SimulacroBreakdownCard({required this.review});

  final _SimulacroReview review;

  @override
  Widget build(BuildContext context) {
    return _ResultSurface(
      accentColor: const Color(0xFF22C55E),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Resumen por sesión y materia',
            style: Theme.of(context).textTheme.titleLarge?.copyWith(
              color: Colors.white,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            'Aquí puedes ver el avance total, el resultado por sesión y el comportamiento por materia.',
            style: Theme.of(context).textTheme.bodyMedium?.copyWith(
              color: Colors.white70,
              height: 1.45,
            ),
          ),
          if (review.estimatedGlobal != null) ...[
            const SizedBox(height: 16),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(22),
                gradient: const LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: [Color(0xFF123D2A), Color(0xFF0F2E2B)],
                ),
                border: Border.all(
                  color: const Color(0xFF34D399).withValues(alpha: 0.32),
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Puntaje global estimado',
                    style: Theme.of(context).textTheme.labelLarge?.copyWith(
                      color: const Color(0xFFA7F3D0),
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    '${review.estimatedGlobal!.scoreOnFiveHundred.round()} / 500',
                    style: Theme.of(context).textTheme.headlineMedium?.copyWith(
                      color: Colors.white,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    'Equivale a ${review.estimatedGlobal!.scoreOnHundred.toStringAsFixed(1)} sobre 100.',
                    style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                      color: const Color(0xFFD1FAE5),
                    ),
                  ),
                ],
              ),
            ),
          ] else if (review.missingEstimatedSubjectNames.isNotEmpty) ...[
            const SizedBox(height: 16),
            Text(
              'El puntaje global estimado aparecerá cuando estén disponibles estas materias: ${review.missingEstimatedSubjectNames.join(', ')}.',
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                color: const Color(0xFFFCD34D),
                height: 1.45,
              ),
            ),
          ],
          const SizedBox(height: 16),
          Text(
            'Sesiones',
            style: Theme.of(context).textTheme.titleMedium?.copyWith(
              color: const Color(0xFFBFDBFE),
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 10,
            runSpacing: 10,
            children: review.sessions
                .map(
                  (session) => _SummaryChip(
                    title: session.name,
                    subtitle: session.maxScore > 0
                        ? '${_formatScore(session.score)} / ${_formatScore(session.maxScore)} · ${session.correctCount} correctas${session.uncertainCount > 0 ? ' · ${session.uncertainCount} por revisar' : ''}'
                        : '${session.detectedCount} respuestas encontradas${session.uncertainCount > 0 ? ' · ${session.uncertainCount} por revisar' : ''}',
                  ),
                )
                .toList(),
          ),
          const SizedBox(height: 16),
          Text(
            'Materias',
            style: Theme.of(context).textTheme.titleMedium?.copyWith(
              color: const Color(0xFFBFDBFE),
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 10,
            runSpacing: 10,
            children: review.subjects
                .map(
                  (subject) => _SummaryChip(
                    title: subject.name,
                    subtitle: subject.maxScore > 0
                        ? '${subject.percentLabel} · ${_formatScore(subject.score)} / ${_formatScore(subject.maxScore)}${subject.uncertainCount > 0 ? ' · ${subject.uncertainCount} por revisar' : ''}'
                        : '${subject.detectedCount} respuestas encontradas${subject.uncertainCount > 0 ? ' · ${subject.uncertainCount} por revisar' : ''}',
                  ),
                )
                .toList(),
          ),
        ],
      ),
    );
  }
}

class _SummaryChip extends StatelessWidget {
  const _SummaryChip({required this.title, required this.subtitle});

  final String title;
  final String subtitle;

  @override
  Widget build(BuildContext context) {
    return Container(
      constraints: const BoxConstraints(minWidth: 160, maxWidth: 220),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(18),
        color: const Color(0xFF0B1525).withValues(alpha: 0.72),
        border: Border.all(color: const Color(0xFF334155)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: Theme.of(context).textTheme.titleSmall?.copyWith(
              color: Colors.white,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            subtitle,
            style: Theme.of(context).textTheme.bodySmall?.copyWith(
              color: const Color(0xFF94A3B8),
              height: 1.35,
            ),
          ),
        ],
      ),
    );
  }
}

class _SimulacroDetectedAnswersSection extends StatelessWidget {
  const _SimulacroDetectedAnswersSection({
    required this.result,
    required this.review,
    required this.showOverlayLegend,
    this.onAnswerTap,
  });

  final LocalOmrResult result;
  final _SimulacroReview review;
  final bool showOverlayLegend;
  final ValueChanged<LocalOmrAnswer>? onAnswerTap;

  @override
  Widget build(BuildContext context) {
    return _ResultSurface(
      accentColor: const Color(0xFF1D4ED8),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            spacing: 10,
            runSpacing: 10,
            children: [
              _LegendPill(
                label: 'Encontradas ${result.detectedCount}',
                color: const Color(0xFF0EA5E9),
              ),
              _LegendPill(
                label: 'En blanco ${result.blankCount}',
                color: const Color(0xFF64748B),
              ),
              _LegendPill(
                label:
                    'Por revisar ${result.ambiguousCount + result.multipleCount}',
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
                _LegendPill(
                  label: 'Rojo: incorrecta',
                  color: Color(0xFFEF4444),
                ),
                _LegendPill(
                  label: 'Amarillo: revisar',
                  color: Color(0xFFF59E0B),
                ),
                _LegendPill(
                  label: 'Azul: encontrada',
                  color: Color(0xFF38BDF8),
                ),
              ],
            ),
          ],
          const SizedBox(height: 14),
          Text(
            onAnswerTap == null
                ? 'Las respuestas están ordenadas por sesión y materia para que sea más fácil revisarlas.'
                : 'Toca una respuesta para corregirla. Las preguntas están agrupadas por sesión y materia.',
            style: Theme.of(context).textTheme.bodySmall?.copyWith(
              color: const Color(0xFFBFDBFE),
              height: 1.4,
            ),
          ),
          const SizedBox(height: 18),
          ...review.sessions.map(
            (session) => Padding(
              padding: const EdgeInsets.only(bottom: 16),
              child: _SimulacroSessionReviewCard(
                session: session,
                onAnswerTap: onAnswerTap,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _SimulacroSessionReviewCard extends StatelessWidget {
  const _SimulacroSessionReviewCard({required this.session, this.onAnswerTap});

  final _SimulacroSessionReview session;
  final ValueChanged<LocalOmrAnswer>? onAnswerTap;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(24),
        color: const Color(0xFF0B1525).withValues(alpha: 0.66),
        border: Border.all(
          color: const Color(0xFF1E3A8A).withValues(alpha: 0.3),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            session.name,
            style: Theme.of(context).textTheme.titleLarge?.copyWith(
              color: Colors.white,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            session.maxScore > 0
                ? '${_formatScore(session.score)} / ${_formatScore(session.maxScore)} · ${session.correctCount} correctas · ${session.blankCount} en blanco${session.uncertainCount > 0 ? ' · ${session.uncertainCount} por revisar' : ''}'
                : '${session.detectedCount} respuestas encontradas · ${session.blankCount} en blanco${session.uncertainCount > 0 ? ' · ${session.uncertainCount} por revisar' : ''}',
            style: Theme.of(
              context,
            ).textTheme.bodyMedium?.copyWith(color: const Color(0xFF94A3B8)),
          ),
          const SizedBox(height: 14),
          ...session.sections.map(
            (section) => Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: _SimulacroSectionReviewCard(
                section: section,
                onAnswerTap: onAnswerTap,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _SimulacroSectionReviewCard extends StatelessWidget {
  const _SimulacroSectionReviewCard({required this.section, this.onAnswerTap});

  final _SimulacroSectionReview section;
  final ValueChanged<LocalOmrAnswer>? onAnswerTap;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(20),
        color: const Color(0xFF111C30).withValues(alpha: 0.74),
        border: Border.all(color: const Color(0xFF334155)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            section.name,
            style: Theme.of(context).textTheme.titleMedium?.copyWith(
              color: Colors.white,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            section.maxScore > 0
                ? 'Preguntas ${section.displayQuestionStart}-${section.displayQuestionEnd} · ${_formatScore(section.score)} / ${_formatScore(section.maxScore)}${section.uncertainCount > 0 ? ' · ${section.uncertainCount} por revisar' : ''}'
                : 'Preguntas ${section.displayQuestionStart}-${section.displayQuestionEnd} · ${section.detectedCount} respuestas encontradas${section.uncertainCount > 0 ? ' · ${section.uncertainCount} por revisar' : ''}',
            style: Theme.of(
              context,
            ).textTheme.bodySmall?.copyWith(color: const Color(0xFF94A3B8)),
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: section.answers
                .map(
                  (entry) => _SimulacroAnswerChip(
                    entry: entry,
                    style: _answerStyle(entry.answer),
                    onTap: onAnswerTap == null
                        ? null
                        : () => onAnswerTap!(entry.answer),
                  ),
                )
                .toList(),
          ),
        ],
      ),
    );
  }
}

class _SimulacroAnswerChip extends StatelessWidget {
  const _SimulacroAnswerChip({
    required this.entry,
    required this.style,
    this.onTap,
  });

  final _SimulacroAnswerReview entry;
  final _AnswerStyle style;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(16),
        child: Container(
          width: 56,
          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 8),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: style.color.withValues(alpha: 0.32)),
            color: style.color.withValues(alpha: 0.14),
          ),
          child: Column(
            children: [
              Text(
                entry.displayLabel,
                style: Theme.of(context).textTheme.labelSmall?.copyWith(
                  color: const Color(0xFFCBD5E1),
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                entry.answer.selectedOption ?? '-',
                style: Theme.of(context).textTheme.titleMedium?.copyWith(
                  color: Colors.white,
                  fontWeight: FontWeight.w800,
                ),
              ),
              if (entry.isManuallyEdited) ...[
                const SizedBox(height: 4),
                const Icon(
                  Icons.edit_rounded,
                  size: 12,
                  color: Color(0xFFBFDBFE),
                ),
              ],
            ],
          ),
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

class _PreviewImageWithOverlay extends StatefulWidget {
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
  State<_PreviewImageWithOverlay> createState() =>
      _PreviewImageWithOverlayState();
}

class _PreviewImageWithOverlayState extends State<_PreviewImageWithOverlay> {
  late Future<double> _imageAspectRatioFuture;

  String get _resolvedImagePath {
    final previewPath = widget.localOmrResult?.normalizedPreviewPath;
    if (previewPath != null && previewPath.trim().isNotEmpty) {
      return previewPath;
    }
    return widget.imagePath;
  }

  @override
  void initState() {
    super.initState();
    _imageAspectRatioFuture = _readImageAspectRatio(_resolvedImagePath);
  }

  @override
  void didUpdateWidget(covariant _PreviewImageWithOverlay oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.imagePath != widget.imagePath ||
        oldWidget.localOmrResult?.normalizedPreviewPath !=
            widget.localOmrResult?.normalizedPreviewPath) {
      _imageAspectRatioFuture = _readImageAspectRatio(_resolvedImagePath);
    }
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<double>(
      future: _imageAspectRatioFuture,
      builder: (context, snapshot) {
        final imageAspectRatio = snapshot.data != null && snapshot.data! > 0
            ? snapshot.data!
            : (595 / 842);

        return LayoutBuilder(
          builder: (context, constraints) {
            final viewportAspectRatio =
                constraints.maxWidth / constraints.maxHeight;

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
                    Image.file(
                      File(_resolvedImagePath),
                      fit: BoxFit.fill,
                      errorBuilder: (_, _, _) =>
                          Image.file(File(widget.imagePath), fit: BoxFit.fill),
                    ),
                    if (widget.showOverlay && widget.localOmrResult != null)
                      CustomPaint(
                        painter: _OmrPreviewPainter(
                          result: widget.localOmrResult!,
                          templateType: widget.exam.templateType,
                        ),
                      ),
                  ],
                ),
              ),
            );
          },
        );
      },
    );
  }

  Future<double> _readImageAspectRatio(String imagePath) async {
    final imageFile = File(imagePath);
    if (!await imageFile.exists()) {
      if (imagePath != widget.imagePath) {
        return _readImageAspectRatio(widget.imagePath);
      }
      return 595 / 842;
    }

    final bytes = await imageFile.readAsBytes();
    if (bytes.isEmpty) {
      return 595 / 842;
    }

    final completer = Completer<double>();
    ui.decodeImageFromList(bytes, (image) {
      final height = image.height <= 0 ? 1.0 : image.height.toDouble();
      completer.complete(image.width.toDouble() / height);
    });
    return completer.future;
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
  const _AnswerStyle({required this.color, required this.label});

  final Color color;
  final String label;
}

const _manualEditReviewReason =
    'Se aplicaron correcciones manuales antes de guardar';
const _ambiguousReviewReason =
    'Se detectaron respuestas dudosas que conviene revisar';

class _ManualAnswerSelection {
  const _ManualAnswerSelection({required this.selectedOption});

  final String? selectedOption;
}

class _ManualAnswerEditorSheet extends StatelessWidget {
  const _ManualAnswerEditorSheet({
    required this.answer,
    required this.exam,
    required this.answerKey,
  });

  final LocalOmrAnswer answer;
  final MobileExam exam;
  final MobileExamAnswerKey? answerKey;

  @override
  Widget build(BuildContext context) {
    final questionContext = _resolveQuestionUiContext(
      exam: exam,
      answerKey: answerKey,
      questionNumber: answer.questionNumber,
    );
    final optionLabels = questionContext.optionLabels.isEmpty
        ? _optionLabels(exam.optionsCount)
        : questionContext.optionLabels;
    final correctOption = _correctOptionForQuestion(
      answerKey,
      answer.questionNumber,
    );
    final currentSelection = answer.selectedOption;
    final currentSelectionLabel = currentSelection?.toUpperCase() ?? '-';
    final titleLabel = questionContext.sessionName == null
        ? 'Ajustar pregunta ${questionContext.displayQuestionNumber.toString().padLeft(2, '0')}'
        : '${questionContext.sessionName} · pregunta ${questionContext.displayQuestionNumber.toString().padLeft(2, '0')}';
    final sectionLabel = questionContext.sectionName;

    return SafeArea(
      child: Padding(
        padding: EdgeInsets.fromLTRB(
          16,
          16,
          16,
          16 + MediaQuery.viewInsetsOf(context).bottom,
        ),
        child: DecoratedBox(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(28),
            gradient: const LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [Color(0xFF0F172A), Color(0xFF111C30)],
            ),
            border: Border.all(
              color: const Color(0xFF60A5FA).withValues(alpha: 0.24),
            ),
            boxShadow: const [
              BoxShadow(
                color: Color(0x66020617),
                blurRadius: 24,
                offset: Offset(0, 12),
              ),
            ],
          ),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(18, 18, 18, 18),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  titleLabel,
                  style: Theme.of(context).textTheme.titleLarge?.copyWith(
                    color: Colors.white,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                if (sectionLabel != null && sectionLabel.isNotEmpty) ...[
                  const SizedBox(height: 4),
                  Text(
                    sectionLabel,
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: const Color(0xFF94A3B8),
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ],
                const SizedBox(height: 8),
                Text(
                  currentSelection == null || currentSelection.isEmpty
                      ? 'Ahora está en blanco. Elige una opción para corregirla.'
                      : 'Ahora está en $currentSelectionLabel. Puedes cambiarla o dejarla en blanco.',
                  style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                    color: const Color(0xFFCBD5E1),
                    height: 1.45,
                  ),
                ),
                if (correctOption != null) ...[
                  const SizedBox(height: 10),
                  Text(
                    'Respuesta esperada: $correctOption',
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: const Color(0xFF86EFAC),
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ],
                const SizedBox(height: 18),
                Wrap(
                  spacing: 12,
                  runSpacing: 12,
                  children: optionLabels.map((option) {
                    final isSelected = currentSelection == option;
                    return ChoiceChip(
                      label: Text(option),
                      selected: isSelected,
                      onSelected: (_) {
                        Navigator.of(
                          context,
                        ).pop(_ManualAnswerSelection(selectedOption: option));
                      },
                      labelStyle: TextStyle(
                        color: isSelected
                            ? const Color(0xFF020617)
                            : Colors.white,
                        fontWeight: FontWeight.w700,
                      ),
                      selectedColor: const Color(0xFF60A5FA),
                      backgroundColor: const Color(0xFF1E293B),
                      side: BorderSide(
                        color:
                            (isSelected
                                    ? const Color(0xFFBFDBFE)
                                    : const Color(0xFF334155))
                                .withValues(alpha: 0.7),
                      ),
                    );
                  }).toList(),
                ),
                const SizedBox(height: 18),
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton(
                        onPressed: () {
                          Navigator.of(context).pop(
                            const _ManualAnswerSelection(selectedOption: null),
                          );
                        },
                        style: OutlinedButton.styleFrom(
                          foregroundColor: Colors.white,
                          side: const BorderSide(color: Color(0xFF64748B)),
                          padding: const EdgeInsets.symmetric(vertical: 14),
                        ),
                        child: const Text('Dejar en blanco'),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: TextButton(
                        onPressed: () => Navigator.of(context).pop(),
                        child: const Text('Cancelar'),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

LocalOmrResult _buildManuallyEditedResult({
  required LocalOmrResult result,
  required MobileExam exam,
  required MobileExamAnswerKey? answerKey,
  required int questionNumber,
  required String? selectedOption,
}) {
  final orderedAnswers = _buildOrderedAnswers(result, exam.totalQuestions);
  final answerKeyByQuestion = <int, MobileExamAnswerKeyEntry>{
    for (final entry
        in answerKey?.answers ?? const <MobileExamAnswerKeyEntry>[])
      entry.questionNumber: entry,
  };
  final targetAnswer = orderedAnswers[questionNumber - 1];
  final nextState = selectedOption == null ? 'blank' : 'filled';
  final nextIsCorrect = selectedOption == null
      ? null
      : (answerKeyByQuestion[questionNumber]?.correctOption == selectedOption
            ? true
            : (answerKeyByQuestion.containsKey(questionNumber) ? false : null));

  if (targetAnswer.state == nextState &&
      targetAnswer.selectedOption == selectedOption &&
      targetAnswer.isCorrect == nextIsCorrect) {
    return result;
  }

  final updatedAnswers = orderedAnswers
      .map((answer) {
        final isEditedAnswer = answer.questionNumber == questionNumber;
        final effectiveOption = isEditedAnswer
            ? selectedOption
            : answer.selectedOption;
        final effectiveState = isEditedAnswer ? nextState : answer.state;
        final keyEntry = answerKeyByQuestion[answer.questionNumber];
        final effectiveIsCorrect =
            effectiveState == 'filled' && effectiveOption != null
            ? (keyEntry == null
                  ? null
                  : effectiveOption == keyEntry.correctOption)
            : null;

        return answer.copyWith(
          state: effectiveState,
          confidence: isEditedAnswer ? 1.0 : answer.confidence,
          selectedOption: effectiveOption,
          clearSelectedOption: effectiveOption == null,
          isCorrect: effectiveIsCorrect,
          clearIsCorrect: effectiveIsCorrect == null,
        );
      })
      .toList(growable: false);

  final editedQuestions = <int>{
    ...result.manuallyEditedQuestions,
    questionNumber,
  }.toList()..sort();
  final editedQuestionSet = editedQuestions.toSet();
  final detectedCount = updatedAnswers
      .where(
        (answer) => answer.state == 'filled' && answer.selectedOption != null,
      )
      .length;
  final blankCount = updatedAnswers
      .where(
        (answer) => answer.state == 'blank' || answer.selectedOption == null,
      )
      .length;
  final ambiguousCount = updatedAnswers
      .where((answer) => answer.state == 'ambiguous')
      .length;
  final multipleCount = updatedAnswers
      .where((answer) => answer.state == 'multiple')
      .length;
  final actionableReviewReasons = result.reviewReasons
      .where(
        (reason) =>
            reason != _manualEditReviewReason &&
            (reason != _ambiguousReviewReason ||
                ambiguousCount + multipleCount > 0),
      )
      .toList(growable: true);
  final reviewReasons = <String>[
    ...actionableReviewReasons,
    _manualEditReviewReason,
  ];
  final minimumDetected = math.max(1, (exam.totalQuestions * 0.8).floor());
  final maximumUncertain = math.max(1, (exam.totalQuestions * 0.15).floor());
  final isReliableForGrading =
      result.failureMessage == null &&
      actionableReviewReasons.isEmpty &&
      detectedCount >= minimumDetected &&
      ambiguousCount + multipleCount <= maximumUncertain;

  double? score = result.score;
  double? maxScore = result.maxScore;
  int? correctCount = result.correctCount;
  int? incorrectCount = result.incorrectCount;

  if (answerKey != null && answerKey.answers.isNotEmpty) {
    var recalculatedScore = 0.0;
    var recalculatedCorrectCount = 0;
    var recalculatedIncorrectCount = 0;
    final recalculatedMaxScore = answerKey.answers.fold<double>(
      0,
      (total, entry) => total + entry.scoreWeight,
    );

    for (final answer in updatedAnswers) {
      if (answer.state != 'filled' || answer.selectedOption == null) {
        continue;
      }

      final keyEntry = answerKeyByQuestion[answer.questionNumber];
      if (keyEntry == null) {
        continue;
      }

      if (answer.selectedOption == keyEntry.correctOption) {
        recalculatedCorrectCount += 1;
        recalculatedScore += keyEntry.scoreWeight;
      } else {
        recalculatedIncorrectCount += 1;
      }
    }

    correctCount = recalculatedCorrectCount;
    incorrectCount = recalculatedIncorrectCount;
    score = double.parse(recalculatedScore.toStringAsFixed(2));
    maxScore = double.parse(recalculatedMaxScore.toStringAsFixed(2));
  }

  return result.copyWith(
    processedAt: DateTime.now().toUtc().toIso8601String(),
    detectedCount: detectedCount,
    blankCount: blankCount,
    ambiguousCount: ambiguousCount,
    multipleCount: multipleCount,
    requiresManualReview:
        result.failureMessage != null || actionableReviewReasons.isNotEmpty,
    isReliableForGrading: isReliableForGrading,
    reviewReasons: reviewReasons,
    answers: updatedAnswers,
    overlayMarks: result.overlayMarks
        .where((mark) => !editedQuestionSet.contains(mark.questionNumber))
        .toList(growable: false),
    score: score,
    maxScore: maxScore,
    correctCount: correctCount,
    incorrectCount: incorrectCount,
    manuallyEditedQuestions: editedQuestions,
  );
}

String? _correctOptionForQuestion(
  MobileExamAnswerKey? answerKey,
  int questionNumber,
) {
  for (final entry
      in answerKey?.answers ?? const <MobileExamAnswerKeyEntry>[]) {
    if (entry.questionNumber == questionNumber) {
      return entry.correctOption;
    }
  }

  return null;
}

List<String> _optionLabels(int optionsCount) {
  return const [
    'A',
    'B',
    'C',
    'D',
    'E',
    'F',
    'G',
    'H',
  ].take(optionsCount).toList(growable: false);
}

_QuestionUiContext _resolveQuestionUiContext({
  required MobileExam exam,
  required MobileExamAnswerKey? answerKey,
  required int questionNumber,
}) {
  for (final definition in _buildSimulacroSectionDefinitions(exam, answerKey)) {
    if (!definition.containsQuestion(questionNumber)) {
      continue;
    }

    return _QuestionUiContext(
      questionNumber: questionNumber,
      displayQuestionNumber:
          definition.displayQuestionStart +
          (questionNumber - definition.questionStart),
      sessionNumber: definition.sessionNumber,
      sessionName: definition.sessionName,
      sectionName: definition.name,
      subjectCode: definition.subjectCode,
      optionLabels: definition.optionLabels,
    );
  }

  return _QuestionUiContext(
    questionNumber: questionNumber,
    displayQuestionNumber: questionNumber,
    optionLabels: _optionLabels(exam.optionsCount),
  );
}

List<_SimulacroSectionDefinition> _buildSimulacroSectionDefinitions(
  MobileExam exam,
  MobileExamAnswerKey? answerKey,
) {
  final breakdownSessions = answerKey?.breakdown?.sessions;
  if (breakdownSessions != null && breakdownSessions.isNotEmpty) {
    return breakdownSessions
        .expand(
          (session) => session.sections.map(
            (section) => _SimulacroSectionDefinition(
              sessionNumber: session.sessionNumber,
              sessionName: session.name,
              sectionCode: section.sectionCode,
              subjectCode: section.subjectCode,
              name: section.name,
              questionStart: section.questionStart,
              questionEnd: section.questionEnd,
              displayQuestionStart: section.displayQuestionStart,
              displayQuestionEnd: section.displayQuestionEnd,
              optionLabels: section.optionLabels,
              totalWeight: section.totalWeight,
            ),
          ),
        )
        .toList(growable: false);
  }

  final sessionConfig = exam.parsedSessionConfig;
  if (sessionConfig == null) {
    return const <_SimulacroSectionDefinition>[];
  }

  return sessionConfig.sessions
      .expand(
        (session) => session.sections.map(
          (section) => _SimulacroSectionDefinition(
            sessionNumber: session.sessionNumber,
            sessionName: session.name,
            sectionCode: section.sectionCode,
            subjectCode: section.subjectCode,
            name: section.name,
            questionStart: section.questionStart,
            questionEnd: section.questionEnd,
            displayQuestionStart: section.displayQuestionStart,
            displayQuestionEnd: section.displayQuestionEnd,
            optionLabels: section.optionLabels,
            totalWeight: null,
          ),
        ),
      )
      .toList(growable: false);
}

_SimulacroReview? _buildSimulacroReview({
  required LocalOmrResult? result,
  required MobileExam exam,
  required MobileExamAnswerKey? answerKey,
}) {
  if (result == null || !exam.isSimulacro) {
    return null;
  }

  final definitions = _buildSimulacroSectionDefinitions(exam, answerKey);
  if (definitions.isEmpty) {
    return null;
  }

  final orderedAnswers = _buildOrderedAnswers(result, exam.totalQuestions);
  final answerKeyByQuestion = <int, MobileExamAnswerKeyEntry>{
    for (final entry
        in answerKey?.answers ?? const <MobileExamAnswerKeyEntry>[])
      entry.questionNumber: entry,
  };

  final sessionReviews = <_SimulacroSessionReview>[];
  final subjectBuckets = <String, _MutableSimulacroSubjectReview>{};

  for (final definition in definitions) {
    final sectionAnswers = <_SimulacroAnswerReview>[];
    var sectionDetectedCount = 0;
    var sectionScore = 0.0;
    var sectionMaxScore = 0.0;
    var sectionCorrectCount = 0;
    var sectionIncorrectCount = 0;
    var sectionBlankCount = 0;
    var sectionAmbiguousCount = 0;
    var sectionMultipleCount = 0;

    for (
      var questionNumber = definition.questionStart;
      questionNumber <= definition.questionEnd;
      questionNumber += 1
    ) {
      if (questionNumber <= 0 || questionNumber > orderedAnswers.length) {
        continue;
      }

      final answer = orderedAnswers[questionNumber - 1];
      final keyEntry = answerKeyByQuestion[questionNumber];
      if (keyEntry != null) {
        sectionMaxScore += keyEntry.scoreWeight;
      }

      if (answer.state == 'filled' && answer.selectedOption != null) {
        sectionDetectedCount += 1;
        if (keyEntry != null &&
            answer.selectedOption == keyEntry.correctOption) {
          sectionCorrectCount += 1;
          sectionScore += keyEntry.scoreWeight;
        } else if (keyEntry != null) {
          sectionIncorrectCount += 1;
        }
      } else if (answer.state == 'blank' || answer.selectedOption == null) {
        sectionBlankCount += 1;
      } else if (answer.state == 'ambiguous') {
        sectionAmbiguousCount += 1;
      } else if (answer.state == 'multiple') {
        sectionMultipleCount += 1;
      } else {
        sectionBlankCount += 1;
      }

      sectionAnswers.add(
        _SimulacroAnswerReview(
          answer: answer,
          displayQuestionNumber:
              definition.displayQuestionStart +
              (questionNumber - definition.questionStart),
          optionLabels: definition.optionLabels,
          isManuallyEdited: result.manuallyEditedQuestions.contains(
            answer.questionNumber,
          ),
        ),
      );
    }

    final sectionReview = _SimulacroSectionReview(
      sectionCode: definition.sectionCode,
      subjectCode: definition.subjectCode,
      name: definition.name,
      displayQuestionStart: definition.displayQuestionStart,
      displayQuestionEnd: definition.displayQuestionEnd,
      optionLabels: definition.optionLabels,
      score: double.parse(sectionScore.toStringAsFixed(2)),
      detectedCount: sectionDetectedCount,
      maxScore: double.parse(sectionMaxScore.toStringAsFixed(2)),
      correctCount: sectionCorrectCount,
      incorrectCount: sectionIncorrectCount,
      blankCount: sectionBlankCount,
      ambiguousCount: sectionAmbiguousCount,
      multipleCount: sectionMultipleCount,
      answers: sectionAnswers,
    );

    final sessionIndex = sessionReviews.indexWhere(
      (session) => session.sessionNumber == definition.sessionNumber,
    );
    if (sessionIndex == -1) {
      sessionReviews.add(
        _SimulacroSessionReview(
          sessionNumber: definition.sessionNumber,
          name: definition.sessionName,
          detectedCount: sectionReview.detectedCount,
          score: sectionReview.score,
          maxScore: sectionReview.maxScore,
          correctCount: sectionReview.correctCount,
          incorrectCount: sectionReview.incorrectCount,
          blankCount: sectionReview.blankCount,
          ambiguousCount: sectionReview.ambiguousCount,
          multipleCount: sectionReview.multipleCount,
          sections: <_SimulacroSectionReview>[sectionReview],
        ),
      );
    } else {
      final current = sessionReviews[sessionIndex];
      sessionReviews[sessionIndex] = current.copyWith(
        score: current.score + sectionReview.score,
        detectedCount: current.detectedCount + sectionReview.detectedCount,
        maxScore: current.maxScore + sectionReview.maxScore,
        correctCount: current.correctCount + sectionReview.correctCount,
        incorrectCount: current.incorrectCount + sectionReview.incorrectCount,
        blankCount: current.blankCount + sectionReview.blankCount,
        ambiguousCount: current.ambiguousCount + sectionReview.ambiguousCount,
        multipleCount: current.multipleCount + sectionReview.multipleCount,
        sections: [...current.sections, sectionReview],
      );
    }

    final subjectBucket = subjectBuckets.putIfAbsent(
      definition.subjectCode,
      () => _MutableSimulacroSubjectReview(
        subjectCode: definition.subjectCode,
        name: definition.name,
      ),
    );
    subjectBucket
      ..detectedCount += sectionReview.detectedCount
      ..score += sectionReview.score
      ..maxScore += sectionReview.maxScore
      ..correctCount += sectionReview.correctCount
      ..incorrectCount += sectionReview.incorrectCount
      ..blankCount += sectionReview.blankCount
      ..ambiguousCount += sectionReview.ambiguousCount
      ..multipleCount += sectionReview.multipleCount
      ..sessionNumbers.add(definition.sessionNumber);
  }

  final subjectBlueprints = {
    for (final subject
        in answerKey?.breakdown?.subjects ??
            const <MobileExamAnswerKeySubjectBreakdown>[])
      subject.subjectCode: subject,
  };

  final subjectReviews = subjectBuckets.entries.map((entry) {
    final blueprint = subjectBlueprints[entry.key];
    return _SimulacroSubjectReview(
      subjectCode: entry.value.subjectCode,
      name: blueprint?.name ?? entry.value.name,
      detectedCount: entry.value.detectedCount,
      score: double.parse(entry.value.score.toStringAsFixed(2)),
      maxScore: double.parse(entry.value.maxScore.toStringAsFixed(2)),
      correctCount: entry.value.correctCount,
      incorrectCount: entry.value.incorrectCount,
      blankCount: entry.value.blankCount,
      ambiguousCount: entry.value.ambiguousCount,
      multipleCount: entry.value.multipleCount,
      sessionNumbers: entry.value.sessionNumbers.toList()..sort(),
      icfesComponentWeight: blueprint?.icfesComponentWeight,
      includedInEstimatedGlobal:
          blueprint?.includedInEstimatedGlobal ??
          (blueprint?.icfesComponentWeight != null),
    );
  }).toList()..sort((left, right) => left.name.compareTo(right.name));

  final estimatedGlobal = _buildEstimatedGlobalReview(
    answerKey: answerKey,
    subjects: subjectReviews,
  );

  return _SimulacroReview(
    sessions: sessionReviews
      ..sort(
        (left, right) => left.sessionNumber.compareTo(right.sessionNumber),
      ),
    subjects: subjectReviews,
    estimatedGlobal: estimatedGlobal,
    missingEstimatedSubjectNames: _resolveMissingEstimatedSubjectNames(
      answerKey,
      subjectReviews,
    ),
  );
}

_SimulacroEstimatedGlobalReview? _buildEstimatedGlobalReview({
  required MobileExamAnswerKey? answerKey,
  required List<_SimulacroSubjectReview> subjects,
}) {
  final blueprint = answerKey?.breakdown?.estimatedGlobal;
  if (blueprint == null || !blueprint.ready) {
    return null;
  }

  final subjectsByCode = {
    for (final subject in subjects) subject.subjectCode: subject,
  };
  const weights = <String, double>{
    'LECTURA_CRITICA': 3,
    'MATEMATICAS': 3,
    'CIENCIAS_NATURALES': 3,
    'SOCIALES_CIUDADANAS': 3,
    'INGLES': 1,
  };

  var weightedTotal = 0.0;
  var totalWeight = 0.0;
  for (final entry in weights.entries) {
    final subject = subjectsByCode[entry.key];
    if (subject == null || subject.maxScore <= 0) {
      return null;
    }

    weightedTotal += subject.percentScore * entry.value;
    totalWeight += entry.value;
  }

  if (totalWeight <= 0) {
    return null;
  }

  final scoreOnHundred = weightedTotal / totalWeight;
  return _SimulacroEstimatedGlobalReview(
    scoreOnHundred: double.parse(scoreOnHundred.toStringAsFixed(1)),
    scoreOnFiveHundred: double.parse((scoreOnHundred * 5).toStringAsFixed(1)),
  );
}

List<String> _resolveMissingEstimatedSubjectNames(
  MobileExamAnswerKey? answerKey,
  List<_SimulacroSubjectReview> subjects,
) {
  final blueprint = answerKey?.breakdown?.estimatedGlobal;
  if (blueprint == null || blueprint.missingSubjectCodes.isEmpty) {
    return const <String>[];
  }

  final namesByCode = {
    for (final subject
        in answerKey?.breakdown?.subjects ??
            const <MobileExamAnswerKeySubjectBreakdown>[])
      subject.subjectCode: subject.name,
    for (final subject in subjects) subject.subjectCode: subject.name,
  };

  return blueprint.missingSubjectCodes
      .map((code) => namesByCode[code] ?? _subjectFallbackName(code))
      .toList(growable: false);
}

String _subjectFallbackName(String subjectCode) {
  switch (subjectCode) {
    case 'LECTURA_CRITICA':
      return 'Lectura crítica';
    case 'MATEMATICAS':
      return 'Matemáticas';
    case 'CIENCIAS_NATURALES':
      return 'Ciencias naturales';
    case 'SOCIALES_CIUDADANAS':
      return 'Sociales y ciudadanas';
    case 'INGLES':
      return 'Inglés';
    default:
      return cleanUserFacingText(subjectCode).isEmpty
          ? 'Materia'
          : cleanUserFacingText(subjectCode);
  }
}

class _QuestionUiContext {
  const _QuestionUiContext({
    required this.questionNumber,
    required this.displayQuestionNumber,
    required this.optionLabels,
    this.sessionNumber,
    this.sessionName,
    this.sectionName,
    this.subjectCode,
  });

  final int questionNumber;
  final int displayQuestionNumber;
  final int? sessionNumber;
  final String? sessionName;
  final String? sectionName;
  final String? subjectCode;
  final List<String> optionLabels;
}

class _SimulacroSectionDefinition {
  const _SimulacroSectionDefinition({
    required this.sessionNumber,
    required this.sessionName,
    required this.sectionCode,
    required this.subjectCode,
    required this.name,
    required this.questionStart,
    required this.questionEnd,
    required this.displayQuestionStart,
    required this.displayQuestionEnd,
    required this.optionLabels,
    required this.totalWeight,
  });

  final int sessionNumber;
  final String sessionName;
  final String sectionCode;
  final String subjectCode;
  final String name;
  final int questionStart;
  final int questionEnd;
  final int displayQuestionStart;
  final int displayQuestionEnd;
  final List<String> optionLabels;
  final double? totalWeight;

  bool containsQuestion(int questionNumber) {
    return questionNumber >= questionStart && questionNumber <= questionEnd;
  }
}

class _SimulacroReview {
  const _SimulacroReview({
    required this.sessions,
    required this.subjects,
    required this.estimatedGlobal,
    required this.missingEstimatedSubjectNames,
  });

  final List<_SimulacroSessionReview> sessions;
  final List<_SimulacroSubjectReview> subjects;
  final _SimulacroEstimatedGlobalReview? estimatedGlobal;
  final List<String> missingEstimatedSubjectNames;
}

class _SimulacroSessionReview {
  const _SimulacroSessionReview({
    required this.sessionNumber,
    required this.name,
    required this.detectedCount,
    required this.score,
    required this.maxScore,
    required this.correctCount,
    required this.incorrectCount,
    required this.blankCount,
    required this.ambiguousCount,
    required this.multipleCount,
    required this.sections,
  });

  final int sessionNumber;
  final String name;
  final int detectedCount;
  final double score;
  final double maxScore;
  final int correctCount;
  final int incorrectCount;
  final int blankCount;
  final int ambiguousCount;
  final int multipleCount;
  final List<_SimulacroSectionReview> sections;

  int get uncertainCount => ambiguousCount + multipleCount;

  _SimulacroSessionReview copyWith({
    int? detectedCount,
    double? score,
    double? maxScore,
    int? correctCount,
    int? incorrectCount,
    int? blankCount,
    int? ambiguousCount,
    int? multipleCount,
    List<_SimulacroSectionReview>? sections,
  }) {
    return _SimulacroSessionReview(
      sessionNumber: sessionNumber,
      name: name,
      detectedCount: detectedCount ?? this.detectedCount,
      score: score ?? this.score,
      maxScore: maxScore ?? this.maxScore,
      correctCount: correctCount ?? this.correctCount,
      incorrectCount: incorrectCount ?? this.incorrectCount,
      blankCount: blankCount ?? this.blankCount,
      ambiguousCount: ambiguousCount ?? this.ambiguousCount,
      multipleCount: multipleCount ?? this.multipleCount,
      sections: sections ?? this.sections,
    );
  }
}

class _SimulacroSectionReview {
  const _SimulacroSectionReview({
    required this.sectionCode,
    required this.subjectCode,
    required this.name,
    required this.displayQuestionStart,
    required this.displayQuestionEnd,
    required this.optionLabels,
    required this.detectedCount,
    required this.score,
    required this.maxScore,
    required this.correctCount,
    required this.incorrectCount,
    required this.blankCount,
    required this.ambiguousCount,
    required this.multipleCount,
    required this.answers,
  });

  final String sectionCode;
  final String subjectCode;
  final String name;
  final int displayQuestionStart;
  final int displayQuestionEnd;
  final List<String> optionLabels;
  final int detectedCount;
  final double score;
  final double maxScore;
  final int correctCount;
  final int incorrectCount;
  final int blankCount;
  final int ambiguousCount;
  final int multipleCount;
  final List<_SimulacroAnswerReview> answers;

  int get uncertainCount => ambiguousCount + multipleCount;
}

class _SimulacroAnswerReview {
  const _SimulacroAnswerReview({
    required this.answer,
    required this.displayQuestionNumber,
    required this.optionLabels,
    required this.isManuallyEdited,
  });

  final LocalOmrAnswer answer;
  final int displayQuestionNumber;
  final List<String> optionLabels;
  final bool isManuallyEdited;

  String get displayLabel {
    return displayQuestionNumber.toString().padLeft(
      displayQuestionNumber >= 100 ? 3 : 2,
      '0',
    );
  }
}

class _MutableSimulacroSubjectReview {
  _MutableSimulacroSubjectReview({
    required this.subjectCode,
    required this.name,
  });

  final String subjectCode;
  final String name;
  int detectedCount = 0;
  double score = 0;
  double maxScore = 0;
  int correctCount = 0;
  int incorrectCount = 0;
  int blankCount = 0;
  int ambiguousCount = 0;
  int multipleCount = 0;
  final Set<int> sessionNumbers = <int>{};
}

class _SimulacroSubjectReview {
  const _SimulacroSubjectReview({
    required this.subjectCode,
    required this.name,
    required this.detectedCount,
    required this.score,
    required this.maxScore,
    required this.correctCount,
    required this.incorrectCount,
    required this.blankCount,
    required this.ambiguousCount,
    required this.multipleCount,
    required this.sessionNumbers,
    required this.icfesComponentWeight,
    required this.includedInEstimatedGlobal,
  });

  final String subjectCode;
  final String name;
  final int detectedCount;
  final double score;
  final double maxScore;
  final int correctCount;
  final int incorrectCount;
  final int blankCount;
  final int ambiguousCount;
  final int multipleCount;
  final List<int> sessionNumbers;
  final double? icfesComponentWeight;
  final bool includedInEstimatedGlobal;

  int get uncertainCount => ambiguousCount + multipleCount;

  double get percentScore {
    if (maxScore <= 0) {
      return 0;
    }

    return (score / maxScore) * 100;
  }

  String get percentLabel => '${percentScore.toStringAsFixed(1)}%';
}

class _SimulacroEstimatedGlobalReview {
  const _SimulacroEstimatedGlobalReview({
    required this.scoreOnHundred,
    required this.scoreOnFiveHundred,
  });

  final double scoreOnHundred;
  final double scoreOnFiveHundred;
}

bool _canShowOverlay(LocalOmrResult? result, MobileExam exam) {
  return result != null && result.overlayMarks.isNotEmpty;
}

MobileExamSheet? _findRecognizedExamSheet(
  LocalOmrResult? result,
  List<MobileExamSheet> examSheets,
) {
  final recognizedExamSheetId = result?.recognizedExamSheetId;
  if (recognizedExamSheetId == null || recognizedExamSheetId.isEmpty) {
    return null;
  }

  for (final sheet in examSheets) {
    if (sheet.id == recognizedExamSheetId) {
      return sheet;
    }
  }

  return null;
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
      return const _AnswerStyle(color: Color(0xFF22C55E), label: 'Correcta');
    }
    if (answer.isCorrect == false) {
      return const _AnswerStyle(color: Color(0xFFEF4444), label: 'Incorrecta');
    }
    return const _AnswerStyle(color: Color(0xFF38BDF8), label: 'Detectada');
  }

  if (answer.state == 'ambiguous' || answer.state == 'multiple') {
    return const _AnswerStyle(color: Color(0xFFF59E0B), label: 'Dudosa');
  }

  return const _AnswerStyle(color: Color(0xFF64748B), label: 'En blanco');
}

String _formatScore(double value) {
  return value % 1 == 0 ? value.toStringAsFixed(0) : value.toStringAsFixed(1);
}

class _OmrPreviewPainter extends CustomPainter {
  _OmrPreviewPainter({required this.result, required this.templateType});

  final LocalOmrResult result;
  final String templateType;

  bool get _useCompactPointMarks =>
      templateType == 'SIMULACRO_ICFES_V2_VERTICAL';

  Iterable<LocalOmrOverlayMark> get _resolvedMarks {
    if (!_useCompactPointMarks) {
      return result.overlayMarks;
    }

    final marksByQuestion = <int, LocalOmrOverlayMark>{};
    for (final mark in result.overlayMarks) {
      if (!_isRenderableOverlayMark(mark)) {
        continue;
      }

      if (mark.kind == 'expected_correct') {
        continue;
      }

      final current = marksByQuestion[mark.questionNumber];
      if (current == null ||
          _compactMarkPriority(mark.kind) >
              _compactMarkPriority(current.kind)) {
        marksByQuestion[mark.questionNumber] = mark;
      }
    }

    return marksByQuestion.values;
  }

  @override
  void paint(Canvas canvas, Size size) {
    for (final mark in _resolvedMarks) {
      final center = Offset(mark.x * size.width, mark.y * size.height);
      final radius = (mark.radius * size.width).clamp(6, 40).toDouble();
      final color = _overlayColor(mark.kind);

      if (_useCompactPointMarks) {
        _paintBubblePoint(
          canvas,
          center: center,
          radius: radius,
          color: color,
          isExpectedCorrect: mark.kind == 'expected_correct',
        );
      } else {
        _paintBubbleRing(
          canvas,
          center: center,
          radius: radius,
          color: color,
          width: mark.kind == 'expected_correct' ? 2.2 : 3.2,
        );
      }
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

  void _paintBubblePoint(
    Canvas canvas, {
    required Offset center,
    required double radius,
    required Color color,
    required bool isExpectedCorrect,
  }) {
    final dotRadius = math.max(
      isExpectedCorrect ? 0.7 : 0.85,
      radius * (isExpectedCorrect ? 0.05 : 0.07),
    );
    final fillPaint = Paint()
      ..style = PaintingStyle.fill
      ..color = color;
    final strokePaint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 0.45
      ..color = Colors.white.withValues(alpha: 0.92);

    canvas.drawCircle(center, dotRadius, fillPaint);
    canvas.drawCircle(center, dotRadius, strokePaint);
  }

  @override
  bool shouldRepaint(covariant _OmrPreviewPainter oldDelegate) {
    return oldDelegate.result != result ||
        oldDelegate.templateType != templateType;
  }
}

bool _isRenderableOverlayMark(LocalOmrOverlayMark mark) {
  return mark.x >= 0.0 &&
      mark.x <= 1.0 &&
      mark.y >= 0.0 &&
      mark.y <= 1.0 &&
      mark.radius > 0.0;
}

int _compactMarkPriority(String kind) {
  switch (kind) {
    case 'incorrect':
      return 4;
    case 'ambiguous':
      return 3;
    case 'correct':
      return 2;
    case 'detected':
      return 1;
    default:
      return 0;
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
              'Abriendo cámara guiada...',
              textAlign: TextAlign.center,
              style: Theme.of(
                context,
              ).textTheme.titleMedium?.copyWith(color: Colors.white),
            ),
            const SizedBox(height: 8),
            Text(
              'Espera mientras preparamos la captura.',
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
