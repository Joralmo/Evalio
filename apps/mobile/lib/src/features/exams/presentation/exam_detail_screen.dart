import 'dart:async';

import 'package:flutter/material.dart';

import '../../../app/theme/brand_palette.dart';
import '../../../app/theme/theme_controller.dart';
import '../../../app/widgets/evalio_logo.dart';
import '../../../core/http/api_client.dart';
import '../../auth/domain/auth_models.dart';
import '../../scans/application/local_scans_controller.dart';
import '../../scans/data/scans_upload_repository.dart';
import '../../scans/domain/captured_scan_draft.dart';
import '../../scans/domain/local_scan_record.dart';
import '../../scans/presentation/scan_capture_screen.dart';
import '../data/exams_repository.dart';
import '../domain/exam_models.dart';
import 'scan_submission_success_screen.dart';

class ExamDetailScreen extends StatefulWidget {
  const ExamDetailScreen({
    required this.exam,
    required this.session,
    required this.apiClient,
    required this.localScansController,
    required this.themeController,
    super.key,
  });

  final MobileExam exam;
  final AuthSession session;
  final ApiClient apiClient;
  final LocalScansController localScansController;
  final ThemeController themeController;

  @override
  State<ExamDetailScreen> createState() => _ExamDetailScreenState();
}

class _ExamDetailScreenState extends State<ExamDetailScreen> {
  late final ExamsRepository _examsRepository;
  late final ScansUploadRepository _scansUploadRepository;

  MobileExamAnswerKey? _answerKey;
  List<MobileExamSheet> _examSheets = const <MobileExamSheet>[];
  bool _isLoadingExamContext = true;
  bool _isOpeningCamera = false;
  String? _examContextError;
  String? _syncingScanId;

  @override
  void initState() {
    super.initState();
    _examsRepository = ExamsRepository(apiClient: widget.apiClient);
    _scansUploadRepository = ScansUploadRepository(apiClient: widget.apiClient);
    unawaited(_loadExamContext());
  }

  Future<void> _loadExamContext({bool refresh = false}) async {
    if (!mounted) {
      return;
    }

    setState(() {
      _isLoadingExamContext = true;
      if (refresh) {
        _examContextError = null;
      }
    });

    try {
      final answerKeyFuture = _examsRepository.getAnswerKey(
        widget.session.token,
        widget.exam.id,
      );
      final sheetsFuture = _examsRepository.listSheets(
        widget.session.token,
        widget.exam.id,
      );

      final answerKey = await answerKeyFuture;
      final examSheets = await sheetsFuture;

      if (!mounted) {
        return;
      }

      setState(() {
        _answerKey = answerKey;
        _examSheets = examSheets;
        _examContextError = null;
        _isLoadingExamContext = false;
      });
    } on ApiClientException catch (error) {
      if (!mounted) {
        return;
      }

      setState(() {
        final friendlyMessage = cleanUserFacingText(error.message);
        _examContextError = friendlyMessage.isEmpty
            ? 'No pudimos preparar esta evaluación. Intenta actualizar de nuevo.'
            : friendlyMessage;
        _isLoadingExamContext = false;
      });
    } catch (_) {
      if (!mounted) {
        return;
      }

      setState(() {
        _examContextError =
            'No pudimos preparar esta evaluación. Intenta actualizar de nuevo.';
        _isLoadingExamContext = false;
      });
    }
  }

  Future<void> _openCamera({bool forceRefresh = false}) async {
    if (_isOpeningCamera) {
      return;
    }

    if (_isLoadingExamContext || forceRefresh) {
      await _loadExamContext(refresh: true);
    }

    if (!mounted) {
      return;
    }

    setState(() {
      _isOpeningCamera = true;
    });

    try {
      final capturedScan = await Navigator.of(context).push<CapturedScanDraft>(
        MaterialPageRoute<CapturedScanDraft>(
          builder: (context) => ScanCaptureScreen(
            exam: widget.exam,
            answerKey: _answerKey,
            examSheets: _examSheets,
            apiClient: widget.apiClient,
            authToken: widget.session.token,
          ),
        ),
      );

      if (!mounted || capturedScan == null) {
        return;
      }

      await widget.localScansController.saveCapturedScan(capturedScan);

      if (!mounted) {
        return;
      }

      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('La foto quedó guardada en este teléfono.'),
        ),
      );
    } catch (_) {
      if (!mounted) {
        return;
      }

      final message =
          widget.localScansController.errorMessage ??
          'No pudimos guardar esta foto.';
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(message)));
    } finally {
      if (mounted) {
        setState(() {
          _isOpeningCamera = false;
        });
      }
    }
  }

  Future<void> _sendScan(LocalScanRecord scan) async {
    if (_syncingScanId != null) {
      return;
    }

    setState(() {
      _syncingScanId = scan.id;
    });

    try {
      await widget.localScansController.markUploadAttempt(scan.id);
      final currentScan = widget.localScansController.findById(scan.id) ?? scan;
      var receipt = await _scansUploadRepository.uploadScan(
        currentScan,
        token: widget.session.token,
      );
      final reviewSource =
          widget.localScansController.findById(scan.id) ?? currentScan;
      final localOmrResult = reviewSource.localOmrResult;
      final recognizedSheetId = localOmrResult?.recognizedExamSheetId?.trim();
      final canSubmitAutomaticReview =
          recognizedSheetId != null &&
          recognizedSheetId.isNotEmpty &&
          localOmrResult != null &&
          localOmrResult.failureMessage == null &&
          localOmrResult.isReliableForGrading &&
          !localOmrResult.requiresManualReview;
      if (canSubmitAutomaticReview) {
        receipt = await _scansUploadRepository.submitAutomaticReview(
          receipt.id,
          scan: reviewSource,
          token: widget.session.token,
        );
      }

      await widget.localScansController.markRemoteStatus(
        scan.id,
        remoteScanId: receipt.id,
        remoteStatus: receipt.status,
      );
      _syncKnownSheetStatus(
        examSheetId: recognizedSheetId,
        remoteStatus: receipt.status,
      );
      await _loadExamContext(refresh: true);

      if (!mounted) {
        return;
      }

      final syncedScan =
          widget.localScansController.findById(scan.id) ?? reviewSource;
      final nextAction =
          await Navigator.of(context).push<ScanSubmissionSuccessAction>(
            MaterialPageRoute<ScanSubmissionSuccessAction>(
              builder: (context) => ScanSubmissionSuccessScreen(
                exam: widget.exam,
                scan: syncedScan,
              ),
            ),
          ) ??
          ScanSubmissionSuccessAction.backToExam;

      if (!mounted) {
        return;
      }

      if (nextAction == ScanSubmissionSuccessAction.scanAnother) {
        await _openCamera(forceRefresh: true);
      }
    } catch (error) {
      final message = _friendlyUploadError(error);
      await widget.localScansController.markFailed(
        scan.id,
        errorMessage: message,
      );

      if (!mounted) {
        return;
      }

      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(message)));
    } finally {
      if (mounted) {
        setState(() {
          _syncingScanId = null;
        });
      }
    }
  }

  String _friendlyUploadError(Object error) {
    if (error is ApiClientException) {
      final friendlyMessage = cleanUserFacingText(error.message);
      if (friendlyMessage.isNotEmpty) {
        return friendlyMessage;
      }
    }

    return 'No pudimos guardar esta hoja en Evalio. Intenta de nuevo.';
  }

  void _syncKnownSheetStatus({
    required String? examSheetId,
    required LocalScanStatus remoteStatus,
  }) {
    final normalizedSheetId = examSheetId?.trim();
    if (normalizedSheetId == null || normalizedSheetId.isEmpty) {
      return;
    }

    final sheetStatus = switch (remoteStatus) {
      LocalScanStatus.uploaded => 'UPLOADED',
      LocalScanStatus.processing => 'UPLOADED',
      LocalScanStatus.needsReview => 'NEEDS_REVIEW',
      LocalScanStatus.reviewed => 'REVIEWED',
      LocalScanStatus.graded => 'GRADED',
      LocalScanStatus.pending => null,
      LocalScanStatus.failed => null,
    };

    if (sheetStatus == null) {
      return;
    }

    final now = DateTime.now().toUtc().toIso8601String();
    setState(() {
      _examSheets = _examSheets
          .map(
            (sheet) => sheet.id == normalizedSheetId
                ? sheet.copyWith(status: sheetStatus, updatedAt: now)
                : sheet,
          )
          .toList(growable: false);
    });
  }

  List<LocalScanRecord> _examScans(List<LocalScanRecord> scans) {
    return scans.where((scan) => scan.examId == widget.exam.id).toList()
      ..sort((left, right) => right.createdAt.compareTo(left.createdAt));
  }

  @override
  Widget build(BuildContext context) {
    final palette = BrandPalette.of(context);
    return AnimatedBuilder(
      animation: widget.localScansController,
      builder: (context, _) {
        final examScans = _examScans(widget.localScansController.scans);

        return Scaffold(
          backgroundColor: palette.backgroundTop,
          appBar: AppBar(
            backgroundColor: palette.backgroundTop,
            foregroundColor: palette.textPrimary,
            title: Row(
              children: [
                const EvalioLogo(size: 28, radius: 8),
                const SizedBox(width: 10),
                Expanded(child: Text(widget.exam.displayTitle)),
              ],
            ),
            actions: [
              IconButton(
                onPressed: _isLoadingExamContext
                    ? null
                    : () => _loadExamContext(refresh: true),
                tooltip: 'Actualizar',
                icon: _isLoadingExamContext
                    ? SizedBox(
                        width: 18,
                        height: 18,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: palette.textPrimary,
                        ),
                      )
                    : const Icon(Icons.refresh_rounded),
              ),
              IconButton(
                onPressed: widget.themeController.toggle,
                tooltip: palette.isDark
                    ? 'Pasar a modo claro'
                    : 'Pasar a modo oscuro',
                icon: Icon(
                  palette.isDark
                      ? Icons.light_mode_rounded
                      : Icons.dark_mode_rounded,
                ),
              ),
            ],
          ),
          body: Container(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [
                  palette.backgroundTop,
                  palette.backgroundMiddle,
                  palette.backgroundBottom,
                ],
              ),
            ),
            child: SafeArea(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 12, 20, 28),
                children: [
                  _ExamHeaderCard(
                    exam: widget.exam,
                    savedCount: examScans.length,
                    readyCount: examScans
                        .where((scan) => _canSendScan(scan))
                        .length,
                    onOpenCamera: _openCamera,
                    isOpeningCamera: _isOpeningCamera,
                  ),
                  if (_examContextError != null) ...[
                    const SizedBox(height: 16),
                    _ContextAlertCard(
                      message: _examContextError!,
                      onRetry: () => _loadExamContext(refresh: true),
                    ),
                  ],
                  const SizedBox(height: 24),
                  _SectionTitle(
                    title: 'Capturas guardadas',
                    trailing: Text(
                      examScans.isEmpty
                          ? 'Sin capturas'
                          : '${examScans.length} guardadas',
                      style: Theme.of(context).textTheme.labelLarge?.copyWith(
                        color: palette.primary,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  if (examScans.isEmpty)
                    const _EmptySavedSheetsCard()
                  else
                    ...examScans.map(
                      (scan) => Padding(
                        padding: const EdgeInsets.only(bottom: 14),
                        child: _SavedSheetCard(
                          scan: scan,
                          isSending: _syncingScanId == scan.id,
                          onSend: _canSendScan(scan)
                              ? () => _sendScan(scan)
                              : null,
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }
}

bool _canSendScan(LocalScanRecord scan) {
  return scan.status == LocalScanStatus.pending ||
      scan.status == LocalScanStatus.failed;
}

class _ExamHeaderCard extends StatelessWidget {
  const _ExamHeaderCard({
    required this.exam,
    required this.savedCount,
    required this.readyCount,
    required this.onOpenCamera,
    required this.isOpeningCamera,
  });

  final MobileExam exam;
  final int savedCount;
  final int readyCount;
  final Future<void> Function() onOpenCamera;
  final bool isOpeningCamera;

  @override
  Widget build(BuildContext context) {
    final palette = BrandPalette.of(context);
    return Container(
      padding: const EdgeInsets.all(22),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(30),
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [palette.heroStart, palette.heroEnd],
        ),
        border: Border.all(color: palette.primary.withValues(alpha: 0.2)),
        boxShadow: [
          BoxShadow(
            color: palette.cardShadow,
            blurRadius: 30,
            offset: const Offset(0, 18),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _Badge(
                      label: exam.statusLabel,
                      color: palette.success,
                    ),
                    const SizedBox(height: 16),
                    Text(
                      exam.displayTitle,
                      style: Theme.of(context).textTheme.headlineMedium
                          ?.copyWith(
                            color: palette.textPrimary,
                            fontWeight: FontWeight.w800,
                          ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      exam.subtitle,
                      style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                        color: palette.textSecondary,
                        height: 1.45,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 18),
          Wrap(
            spacing: 10,
            runSpacing: 10,
            children: [
              _InfoChip(
                icon: Icons.assignment_turned_in_outlined,
                label: '$savedCount guardadas',
              ),
              _InfoChip(
                icon: Icons.schedule_rounded,
                label: '$readyCount por guardar',
              ),
              _InfoChip(
                icon: Icons.help_outline_rounded,
                label: '${exam.totalQuestions} preguntas',
              ),
            ],
          ),
          const SizedBox(height: 22),
          FilledButton.icon(
            onPressed: isOpeningCamera ? null : () => onOpenCamera(),
            style: FilledButton.styleFrom(
              minimumSize: const Size.fromHeight(58),
              backgroundColor: palette.primary,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(22),
              ),
            ),
            icon: isOpeningCamera
                ? SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      color: palette.textPrimary,
                    ),
                  )
                : const Icon(Icons.document_scanner_outlined),
            label: Text(
              isOpeningCamera ? 'Abriendo cámara...' : 'Abrir cámara guiada',
            ),
          ),
        ],
      ),
    );
  }
}

class _ContextAlertCard extends StatelessWidget {
  const _ContextAlertCard({required this.message, required this.onRetry});

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final palette = BrandPalette.of(context);
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(24),
        color: palette.warningSurface,
        border: Border.all(color: palette.warning.withValues(alpha: 0.3)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Necesitamos volver a preparar esta evaluación',
            style: Theme.of(context).textTheme.titleMedium?.copyWith(
              color: palette.warning,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            message,
            style: Theme.of(context).textTheme.bodyMedium?.copyWith(
              color: palette.warningText,
              height: 1.45,
            ),
          ),
          const SizedBox(height: 12),
          TextButton.icon(
            onPressed: onRetry,
            icon: const Icon(Icons.refresh_rounded),
            label: const Text('Intentar de nuevo'),
          ),
        ],
      ),
    );
  }
}

class _EmptySavedSheetsCard extends StatelessWidget {
  const _EmptySavedSheetsCard();

  @override
  Widget build(BuildContext context) {
    final palette = BrandPalette.of(context);
    return Container(
      padding: const EdgeInsets.all(22),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(26),
        color: palette.card,
        border: Border.all(color: palette.border),
      ),
      child: Text(
        'Todavía no has guardado capturas en esta evaluación. Usa la cámara guiada para empezar.',
        style: Theme.of(context).textTheme.bodyLarge?.copyWith(
          color: palette.textSecondary,
          height: 1.5,
        ),
      ),
    );
  }
}

class _SavedSheetCard extends StatelessWidget {
  const _SavedSheetCard({
    required this.scan,
    required this.isSending,
    this.onSend,
  });

  final LocalScanRecord scan;
  final bool isSending;
  final Future<void> Function()? onSend;

  @override
  Widget build(BuildContext context) {
    final palette = BrandPalette.of(context);
    final result = scan.localOmrResult;
    final capturedAt = DateTime.tryParse(scan.createdAt);
    final studentName = result?.recognizedStudentName?.trim();
    final title = (studentName == null || studentName.isEmpty)
        ? 'Nombre pendiente de confirmar'
        : studentName;
    final canSend = onSend != null;

    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(26),
        color: palette.card,
        border: Border.all(
          color: _statusColor(scan.status).withValues(alpha: 0.28),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  title,
                  style: Theme.of(context).textTheme.titleLarge?.copyWith(
                    color: palette.textPrimary,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              const SizedBox(width: 12),
              _Badge(
                label: scan.status.label,
                color: _statusColor(scan.status),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Text(
            _savedSheetSummary(scan),
            style: Theme.of(context).textTheme.bodyMedium?.copyWith(
              color: palette.textSecondary,
              height: 1.45,
            ),
          ),
          if (capturedAt != null) ...[
            const SizedBox(height: 10),
            Text(
              'Tomada el ${_formatDateTime(capturedAt)}',
              style: Theme.of(
                context,
              ).textTheme.bodySmall?.copyWith(color: palette.textMuted),
            ),
          ],
          if (result?.hasManualOverrides ?? false) ...[
            const SizedBox(height: 10),
            const _MiniNote(
              label: 'Tiene correcciones hechas desde el teléfono',
            ),
          ],
          if ((scan.lastError ?? '').trim().isNotEmpty) ...[
            const SizedBox(height: 10),
            Text(
              scan.lastError!,
              style: Theme.of(
                context,
              ).textTheme.bodySmall?.copyWith(color: palette.dangerText),
            ),
          ],
          const SizedBox(height: 16),
          if (canSend)
            FilledButton.icon(
              onPressed: isSending ? null : () => onSend!(),
              style: FilledButton.styleFrom(
                minimumSize: const Size.fromHeight(52),
                backgroundColor: palette.primary,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(18),
                ),
              ),
              icon: isSending
                  ? SizedBox(
                      width: 16,
                      height: 16,
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        color: palette.textPrimary,
                      ),
                    )
                  : const Icon(Icons.cloud_upload_outlined),
              label: Text(
                isSending
                    ? 'Guardando...'
                    : scan.status == LocalScanStatus.failed
                    ? 'Intentar de nuevo'
                    : 'Guardar en Evalio',
              ),
            )
          else
            Container(
              width: double.infinity,
              padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 16),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(18),
                color: palette.cardMuted,
                border: Border.all(
                  color: _statusColor(scan.status).withValues(alpha: 0.24),
                ),
              ),
              child: Text(
                _secondaryStatusMessage(scan),
                style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                  color: palette.textPrimary,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _SectionTitle extends StatelessWidget {
  const _SectionTitle({required this.title, this.trailing});

  final String title;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    final palette = BrandPalette.of(context);
    final trailingWidgets = trailing == null
        ? const <Widget>[]
        : <Widget>[trailing!];

    return Row(
      children: [
        Expanded(
          child: Text(
            title.toUpperCase(),
            style: Theme.of(context).textTheme.titleMedium?.copyWith(
              color: palette.primarySoftText,
              letterSpacing: 1.4,
              fontWeight: FontWeight.w800,
            ),
          ),
        ),
        ...trailingWidgets,
      ],
    );
  }
}

class _Badge extends StatelessWidget {
  const _Badge({required this.label, required this.color});

  final String label;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.16),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        label,
        style: Theme.of(context).textTheme.labelLarge?.copyWith(
          color: color,
          fontWeight: FontWeight.w800,
        ),
      ),
    );
  }
}

class _InfoChip extends StatelessWidget {
  const _InfoChip({required this.icon, required this.label});

  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) {
    final palette = BrandPalette.of(context);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(999),
        color: palette.chipSurface,
        border: Border.all(color: palette.chipBorder),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 16, color: palette.primary),
          const SizedBox(width: 8),
          Text(
            label,
            style: Theme.of(context).textTheme.bodySmall?.copyWith(
              color: palette.isDark ? const Color(0xFFE2E8F0) : palette.textSecondary,
              fontWeight: FontWeight.w700,
            ),
          ),
        ],
      ),
    );
  }
}

class _MiniNote extends StatelessWidget {
  const _MiniNote({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    final palette = BrandPalette.of(context);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(
        color: palette.primary.withValues(alpha: palette.isDark ? 0.18 : 0.12),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        label,
        style: Theme.of(context).textTheme.labelSmall?.copyWith(
          color: palette.primarySoftText,
          fontWeight: FontWeight.w700,
        ),
      ),
    );
  }
}

Color _statusColor(LocalScanStatus status) {
  switch (status) {
    case LocalScanStatus.pending:
      return const Color(0xFFF59E0B);
    case LocalScanStatus.uploaded:
      return const Color(0xFF60A5FA);
    case LocalScanStatus.processing:
      return const Color(0xFF38BDF8);
    case LocalScanStatus.needsReview:
      return const Color(0xFFF97316);
    case LocalScanStatus.reviewed:
      return const Color(0xFFA78BFA);
    case LocalScanStatus.graded:
      return const Color(0xFF1BBE88);
    case LocalScanStatus.failed:
      return const Color(0xFFEF4444);
  }
}

String _savedSheetSummary(LocalScanRecord scan) {
  final result = scan.localOmrResult;
  if (result == null) {
    return 'Esta hoja quedó lista para guardarse cuando quieras.';
  }

  if (result.score != null && result.maxScore != null) {
    return 'Resultado: ${_formatScore(result.score!)} / ${_formatScore(result.maxScore!)} · ${result.correctCount ?? 0} correctas';
  }

  return '${result.detectedCount} respuestas encontradas · ${result.blankCount} en blanco';
}

String _secondaryStatusMessage(LocalScanRecord scan) {
  switch (scan.status) {
    case LocalScanStatus.uploaded:
      return 'Ya quedó guardada en Evalio.';
    case LocalScanStatus.processing:
      return 'Estamos revisando esta hoja.';
    case LocalScanStatus.needsReview:
      return 'Esta hoja necesita una revisión adicional.';
    case LocalScanStatus.reviewed:
      return 'La hoja ya quedó lista.';
    case LocalScanStatus.graded:
      return 'La calificación ya está lista.';
    case LocalScanStatus.failed:
      return 'No pudimos guardarla todavía.';
    case LocalScanStatus.pending:
      return 'Lista para guardar.';
  }
}

String _formatDateTime(DateTime value) {
  final day = value.day.toString().padLeft(2, '0');
  final month = value.month.toString().padLeft(2, '0');
  final hour = value.hour.toString().padLeft(2, '0');
  final minute = value.minute.toString().padLeft(2, '0');
  return '$day/$month/${value.year} $hour:$minute';
}

String _formatScore(double value) {
  return value % 1 == 0 ? value.toStringAsFixed(0) : value.toStringAsFixed(1);
}
