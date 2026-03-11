import 'package:flutter/material.dart';

import '../../../core/http/api_client.dart';
import '../../auth/application/auth_controller.dart';
import '../../auth/domain/auth_models.dart';
import '../../exams/domain/exam_models.dart';
import '../../exams/data/exams_repository.dart';
import '../../exams/presentation/exams_screen.dart';
import '../../scans/application/local_scans_controller.dart';
import '../../scans/data/local_scans_repository.dart';
import '../../scans/data/scans_upload_repository.dart';
import '../../scans/domain/captured_scan_draft.dart';
import '../../scans/domain/local_scan_record.dart';
import '../../scans/presentation/scan_capture_screen.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({
    required this.authController,
    required this.apiClient,
    super.key,
  });

  final AuthController authController;
  final ApiClient apiClient;

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  MobileExam? _selectedExam;
  late final LocalScansController _localScansController;
  late final ScansUploadRepository _scansUploadRepository;
  late final ExamsRepository _examsRepository;

  @override
  void initState() {
    super.initState();
    _localScansController = LocalScansController(
      repository: const LocalScansRepository(),
    );
    _examsRepository = ExamsRepository(apiClient: widget.apiClient);
    _scansUploadRepository = ScansUploadRepository(apiClient: widget.apiClient);
    _localScansController.loadScans();
  }

  @override
  void dispose() {
    _localScansController.dispose();
    super.dispose();
  }

  Future<void> _openExams() async {
    final session = widget.authController.session;
    if (session == null) {
      return;
    }

    final selectedExam = await Navigator.of(context).push<MobileExam>(
      MaterialPageRoute<MobileExam>(
        builder: (context) => ExamsScreen(
          apiClient: widget.apiClient,
          session: session,
          initialSelection: _selectedExam,
        ),
      ),
    );

    if (!mounted || selectedExam == null) {
      return;
    }

    setState(() {
      _selectedExam = selectedExam;
    });
  }

  Future<void> _openScanCapture() async {
    final selectedExam = _selectedExam;
    final session = widget.authController.session;
    if (selectedExam == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Selecciona un examen antes de abrir el escáner.'),
        ),
      );
      return;
    }

    if (session == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Tu sesión no está lista. Entra de nuevo para continuar.'),
        ),
      );
      return;
    }

    MobileExamAnswerKey? answerKey;
    List<MobileExamSheet> examSheets = const <MobileExamSheet>[];
    try {
      answerKey = await _examsRepository.getAnswerKey(
        session.token,
        selectedExam.id,
      );
    } catch (_) {
      answerKey = null;
    }

    try {
      examSheets = await _examsRepository.listSheets(
        session.token,
        selectedExam.id,
      );
    } catch (_) {
      examSheets = const <MobileExamSheet>[];
    }

    final capturedScan = await Navigator.of(context).push<CapturedScanDraft>(
      MaterialPageRoute<CapturedScanDraft>(
        builder: (context) => ScanCaptureScreen(
          exam: selectedExam,
          answerKey: answerKey,
          examSheets: examSheets,
          apiClient: widget.apiClient,
          authToken: session.token,
        ),
      ),
    );

    if (!mounted || capturedScan == null) {
      return;
    }

    try {
      await _localScansController.saveCapturedScan(capturedScan);
      final savedScan = _localScansController.scans.isNotEmpty
          ? _localScansController.scans.first
          : null;

      if (!mounted) {
        return;
      }

      if (savedScan == null) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('La imagen quedó guardada en este dispositivo.'),
          ),
        );
        return;
      }

      final localOmrResult = savedScan.localOmrResult;
      final feedbackMessage = localOmrResult == null
          ? 'La captura quedó guardada en este dispositivo.'
          : _buildLocalOmrFeedback(localOmrResult);

      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(feedbackMessage)),
      );
    } catch (_) {
      if (!mounted) {
        return;
      }

      final detailedError =
          _localScansController.errorMessage ??
          'No fue posible guardar la captura localmente.';
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(detailedError)),
      );
    }
  }

  String _buildLocalOmrFeedback(LocalOmrResult result) {
    final identifiedStudent = result.recognizedStudentName;

    if (result.failureMessage != null && result.failureMessage!.isNotEmpty) {
      return 'La captura quedó guardada. El análisis OMR falló: ${result.failureMessage!}';
    }

    if (result.score != null && result.maxScore != null) {
      final formattedScore = result.score!.toStringAsFixed(
        result.score! % 1 == 0 ? 0 : 1,
      );
      final formattedMax = result.maxScore!.toStringAsFixed(
        result.maxScore! % 1 == 0 ? 0 : 1,
      );
      final identitySuffix = identifiedStudent == null
          ? ''
          : ' Hoja reconocida: $identifiedStudent.';
      return 'Lectura OMR lista: $formattedScore/$formattedMax, ${result.detectedCount} respuestas detectadas y ${result.blankCount} en blanco.$identitySuffix';
    }

    if (identifiedStudent != null) {
      return 'La captura quedó guardada. El servicio OMR detectó ${result.detectedCount} respuestas y reconoció la hoja de $identifiedStudent.';
    }

    return 'La captura quedó guardada. El servicio OMR detectó ${result.detectedCount} respuestas y ${result.blankCount} en blanco.';
  }

  Future<void> _retryLocalScan(String scanId) async {
    await _localScansController.retryScan(scanId);
    await _syncLocalScan(scanId, showFeedback: true);
  }

  Future<void> _syncLocalScan(
    String scanId, {
    bool showFeedback = false,
  }) async {
    final session = widget.authController.session;
    final scan = _localScansController.findById(scanId);

    if (session == null || scan == null) {
      return;
    }

    try {
      await _localScansController.markUploadAttempt(scanId);
      var receipt = await _scansUploadRepository.uploadScan(
        scan,
        token: session.token,
      );
      if (scan.localOmrResult != null &&
          scan.localOmrResult!.recognizedExamSheetId != null &&
          scan.localOmrResult!.recognizedExamSheetId!.isNotEmpty) {
        receipt = await _scansUploadRepository.submitAutomaticReview(
          receipt.id,
          scan: scan,
          token: session.token,
        );
      }
      await _localScansController.markRemoteStatus(
        scanId,
        remoteScanId: receipt.id,
        remoteStatus: receipt.status,
      );

      if (!mounted || !showFeedback) {
        return;
      }

      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            receipt.status == LocalScanStatus.graded ||
                    receipt.status == LocalScanStatus.reviewed
                ? 'La captura se envió y quedó calificada.'
                : 'La captura se envió correctamente.',
          ),
        ),
      );
    } catch (error) {
      final message = error.toString().replaceFirst(
        RegExp(r'^ApiClientException\(\d+\):\s*'),
        '',
      );
      await _localScansController.markFailed(scanId, errorMessage: message);

      if (!mounted || !showFeedback) {
        return;
      }

      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(message)));
    }
  }

  @override
  Widget build(BuildContext context) {
    final session = widget.authController.session;
    final user = session?.user;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Evalio'),
        actions: [
          IconButton(
            onPressed: widget.authController.isBusy
                ? null
                : () {
                    widget.authController.logout();
                  },
            icon: const Icon(Icons.logout),
            tooltip: 'Cerrar sesión',
          ),
        ],
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            _WelcomeCard(
              user: user,
            ),
            const SizedBox(height: 16),
            _ScanExamCard(selectedExam: _selectedExam, onOpenExams: _openExams),
            const SizedBox(height: 16),
            _CaptureCard(
              selectedExam: _selectedExam,
              isSaving: _localScansController.isSaving,
              onOpenCamera: _openScanCapture,
            ),
            const SizedBox(height: 16),
            AnimatedBuilder(
              animation: _localScansController,
              builder: (context, _) {
                return _LocalScansCard(
                  scans: _localScansController.scans,
                  isLoading: _localScansController.isLoading,
                  errorMessage: _localScansController.errorMessage,
                  onRetry: _retryLocalScan,
                );
              },
            ),
            const SizedBox(height: 16),
            const _FeatureSection(),
          ],
        ),
      ),
    );
  }
}

class _ScanExamCard extends StatelessWidget {
  const _ScanExamCard({required this.selectedExam, required this.onOpenExams});

  final MobileExam? selectedExam;
  final VoidCallback onOpenExams;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Examen para captura',
              style: theme.textTheme.titleMedium?.copyWith(
                fontWeight: FontWeight.w700,
                color: const Color(0xFF0F172A),
              ),
            ),
            const SizedBox(height: 10),
            Text(
              selectedExam == null
                  ? 'Todavía no has seleccionado un examen. Elige uno antes de continuar.'
                  : '${selectedExam!.title}\n${selectedExam!.course.name} (${selectedExam!.course.code})\n${selectedExam!.totalQuestions} preguntas · ${selectedExam!.statusLabel}',
              style: theme.textTheme.bodyMedium?.copyWith(
                color: const Color(0xFF475569),
                height: 1.45,
              ),
            ),
            const SizedBox(height: 18),
            FilledButton.icon(
              onPressed: onOpenExams,
              style: FilledButton.styleFrom(
                backgroundColor: const Color(0xFF0B6E4F),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(18),
                ),
                padding: const EdgeInsets.symmetric(
                  horizontal: 18,
                  vertical: 14,
                ),
              ),
              icon: const Icon(Icons.assignment_outlined),
              label: Text(
                selectedExam == null ? 'Elegir examen' : 'Cambiar examen',
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _CaptureCard extends StatelessWidget {
  const _CaptureCard({
    required this.selectedExam,
    required this.isSaving,
    required this.onOpenCamera,
  });

  final MobileExam? selectedExam;
  final bool isSaving;
  final VoidCallback onOpenCamera;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Escaneo guiado',
              style: theme.textTheme.titleMedium?.copyWith(
                fontWeight: FontWeight.w700,
                color: const Color(0xFF0F172A),
              ),
            ),
            const SizedBox(height: 10),
            Text(
              selectedExam == null
                  ? 'El escáner asistido estará disponible cuando ya tengas un examen seleccionado.'
                  : 'Abre el escáner asistido para detectar bordes, corregir la hoja y leer respuestas con mejor precisión en este dispositivo. El envío al servidor queda manual.',
              style: theme.textTheme.bodyMedium?.copyWith(
                color: const Color(0xFF475569),
                height: 1.45,
              ),
            ),
            if (isSaving) ...[
              const SizedBox(height: 14),
              Text(
                'Guardando captura en la cola local...',
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: const Color(0xFF0B6E4F),
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
            const SizedBox(height: 18),
            FilledButton.icon(
              onPressed: onOpenCamera,
              style: FilledButton.styleFrom(
                backgroundColor: const Color(0xFF0B6E4F),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(18),
                ),
                padding: const EdgeInsets.symmetric(
                  horizontal: 18,
                  vertical: 14,
                ),
              ),
              icon: const Icon(Icons.document_scanner_outlined),
              label: const Text('Abrir escáner'),
            ),
          ],
        ),
      ),
    );
  }
}

class _LocalScansCard extends StatelessWidget {
  const _LocalScansCard({
    required this.scans,
    required this.isLoading,
    required this.errorMessage,
    required this.onRetry,
  });

  final List<LocalScanRecord> scans;
  final bool isLoading;
  final String? errorMessage;
  final Future<void> Function(String scanId) onRetry;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Capturas guardadas',
              style: theme.textTheme.titleMedium?.copyWith(
                fontWeight: FontWeight.w700,
                color: const Color(0xFF0F172A),
              ),
            ),
            const SizedBox(height: 10),
            Text(
              'Aquí se guardan las capturas leídas en este dispositivo. Puedes enviarlas al servidor solo cuando lo decidas.',
              style: theme.textTheme.bodyMedium?.copyWith(
                color: const Color(0xFF475569),
                height: 1.45,
              ),
            ),
            if (errorMessage != null) ...[
              const SizedBox(height: 14),
              Text(
                errorMessage!,
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: const Color(0xFFB91C1C),
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
            const SizedBox(height: 16),
            if (isLoading)
              const Center(child: CircularProgressIndicator())
            else if (scans.isEmpty)
              Text(
                'Todavía no hay capturas guardadas en este dispositivo.',
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: const Color(0xFF64748B),
                ),
              )
            else
              ...scans
                  .take(5)
                  .map(
                    (scan) => Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: _LocalScanItem(
                        scan: scan,
                        onRetry: () => onRetry(scan.id),
                      ),
                    ),
                  ),
          ],
        ),
      ),
    );
  }
}

class _LocalScanItem extends StatelessWidget {
  const _LocalScanItem({required this.scan, required this.onRetry});

  final LocalScanRecord scan;
  final Future<void> Function() onRetry;

  Color get _statusColor {
    switch (scan.status) {
      case LocalScanStatus.uploaded:
        return const Color(0xFF1D4ED8);
      case LocalScanStatus.processing:
        return const Color(0xFF0284C7);
      case LocalScanStatus.needsReview:
        return const Color(0xFFD97706);
      case LocalScanStatus.reviewed:
        return const Color(0xFF7C3AED);
      case LocalScanStatus.graded:
        return const Color(0xFF0B6E4F);
      case LocalScanStatus.failed:
        return const Color(0xFFB91C1C);
      case LocalScanStatus.pending:
        return const Color(0xFF92400E);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final capturedAt = DateTime.tryParse(scan.createdAt);

    return DecoratedBox(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: const Color(0xFFE2E8F0)),
      ),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    scan.examTitle,
                    style: theme.textTheme.titleSmall?.copyWith(
                      fontWeight: FontWeight.w700,
                      color: const Color(0xFF0F172A),
                    ),
                  ),
                ),
                _Pill(
                  label: scan.status.label,
                  backgroundColor: _statusColor.withValues(alpha: 0.14),
                  textColor: _statusColor,
                ),
              ],
            ),
            const SizedBox(height: 8),
            Text(
              'Archivo: ${scan.fileName}\nCapturado: ${_formatCapturedAt(capturedAt)}\nIntentos: ${scan.attemptCount}',
              style: theme.textTheme.bodyMedium?.copyWith(
                color: const Color(0xFF475569),
                height: 1.45,
              ),
            ),
            if (scan.lastError != null) ...[
              const SizedBox(height: 8),
              Text(
                scan.lastError!,
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: const Color(0xFFB91C1C),
                ),
              ),
            ],
            if (scan.localOmrResult != null) ...[
              const SizedBox(height: 10),
              _LocalOmrSummary(scan: scan),
            ],
            if (scan.status == LocalScanStatus.failed ||
                scan.status == LocalScanStatus.pending) ...[
              const SizedBox(height: 12),
              Align(
                alignment: Alignment.centerLeft,
                child: TextButton.icon(
                  onPressed: onRetry,
                  icon: const Icon(Icons.refresh),
                  label: Text(
                    scan.status == LocalScanStatus.pending
                        ? 'Enviar al servidor'
                        : 'Reintentar',
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }

  String _formatCapturedAt(DateTime? capturedAt) {
    if (capturedAt == null) {
      return 'Sin fecha';
    }

    final month = capturedAt.month.toString().padLeft(2, '0');
    final day = capturedAt.day.toString().padLeft(2, '0');
    final hour = capturedAt.hour.toString().padLeft(2, '0');
    final minute = capturedAt.minute.toString().padLeft(2, '0');
    return '$day/$month ${capturedAt.year} $hour:$minute';
  }
}

class _LocalOmrSummary extends StatelessWidget {
  const _LocalOmrSummary({required this.scan});

  final LocalScanRecord scan;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final result = scan.localOmrResult!;
    final detectedAnswers = result.answers.where((answer) => answer.isFilled);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          result.score != null && result.maxScore != null
              ? 'Calificación preliminar: ${_formatScore(result.score!)} / ${_formatScore(result.maxScore!)}'
              : 'Lectura preliminar del servicio OMR',
          style: theme.textTheme.bodyMedium?.copyWith(
            color: const Color(0xFF0F172A),
            fontWeight: FontWeight.w700,
          ),
        ),
        const SizedBox(height: 4),
        Text(
          'Detectadas: ${result.detectedCount} · En blanco: ${result.blankCount} · Dudosas: ${result.ambiguousCount + result.multipleCount}',
          style: theme.textTheme.bodySmall?.copyWith(
            color: const Color(0xFF475569),
          ),
        ),
        const SizedBox(height: 4),
        Text(
          result.recognizedStudentName != null &&
                  result.recognizedStudentName!.trim().isNotEmpty
              ? 'Hoja asignable a: ${result.recognizedStudentName} (${result.recognizedStudentCode ?? 'sin código'})'
              : (result.recognizedSheetCode != null
                    ? 'Código leído sin coincidencia: ${result.recognizedSheetCode}'
                    : 'El servicio OMR todavía no identificó la hoja del estudiante.'),
          style: theme.textTheme.bodySmall?.copyWith(
            color: result.recognizedExamSheetId != null
                ? const Color(0xFF0B6E4F)
                : const Color(0xFFB45309),
            fontWeight: FontWeight.w600,
          ),
        ),
        if (result.correctCount != null && result.incorrectCount != null) ...[
          const SizedBox(height: 4),
          Text(
            result.isReliableForGrading
                ? 'Correctas: ${result.correctCount} · Incorrectas: ${result.incorrectCount}'
                : 'Correctas detectadas: ${result.correctCount} · Incorrectas detectadas: ${result.incorrectCount}',
            style: theme.textTheme.bodySmall?.copyWith(
              color: const Color(0xFF475569),
            ),
          ),
        ],
        if (result.failureMessage != null && result.failureMessage!.isNotEmpty) ...[
          const SizedBox(height: 6),
          Text(
            result.failureMessage!,
            style: theme.textTheme.bodySmall?.copyWith(
              color: const Color(0xFFB91C1C),
            ),
          ),
        ],
        if (result.reviewReasons.isNotEmpty) ...[
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: result.reviewReasons
                .map(
                  (reason) => _Pill(
                    label: _mapReviewReason(reason),
                    backgroundColor: const Color(0xFFFFF7ED),
                    textColor: const Color(0xFFB45309),
                  ),
                )
                .toList(),
          ),
        ],
        if (detectedAnswers.isNotEmpty) ...[
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: detectedAnswers
                .map(
                  (answer) => _Pill(
                    label:
                        '${answer.questionNumber}:${answer.selectedOption ?? "-"}',
                    backgroundColor: answer.isCorrect == true
                        ? const Color(0xFFE8F7EF)
                        : (answer.isCorrect == false
                              ? const Color(0xFFFFEAEA)
                              : const Color(0xFFE2E8F0)),
                    textColor: answer.isCorrect == true
                        ? const Color(0xFF0B6E4F)
                        : (answer.isCorrect == false
                              ? const Color(0xFFB91C1C)
                              : const Color(0xFF334155)),
                  ),
                )
                .toList(),
          ),
        ],
      ],
    );
  }

  String _formatScore(double value) {
    return value % 1 == 0 ? value.toStringAsFixed(0) : value.toStringAsFixed(1);
  }

  String _mapReviewReason(String reason) {
    switch (reason) {
      case 'documentNotDetected':
        return 'Documento no detectado';
      case 'weakDocumentConfidence':
        return 'Confianza baja del documento';
      case 'weakAlignmentConfidence':
        return 'Alineación baja';
      case 'weakIdentityConfidence':
        return 'Identidad no confiable';
      case 'weakBubbleConfidence':
        return 'Lectura débil';
      case 'ambiguousBubble':
        return 'Marcas ambiguas';
      case 'multipleBubbleMarks':
        return 'Múltiples marcas';
      case 'missingAnswers':
        return 'Sin respuestas';
      case 'processorUnavailable':
        return 'Lector no disponible';
      default:
        return reason;
    }
  }
}

class _WelcomeCard extends StatelessWidget {
  const _WelcomeCard({required this.user});

  final AuthUser? user;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Sesión activa',
              style: theme.textTheme.labelLarge?.copyWith(
                color: const Color(0xFF0B6E4F),
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 12),
            Text(
              user?.fullName ?? 'Usuario',
              style: theme.textTheme.headlineSmall?.copyWith(
                fontWeight: FontWeight.w700,
                color: const Color(0xFF0F172A),
              ),
            ),
            const SizedBox(height: 6),
            Text(
              user?.email ?? '',
              style: theme.textTheme.bodyMedium?.copyWith(
                color: const Color(0xFF475569),
              ),
            ),
            const SizedBox(height: 16),
            Wrap(
              spacing: 10,
              runSpacing: 10,
              children: [
                _Pill(label: user?.organization.name ?? 'Sin organizacion'),
                _Pill(label: user?.role ?? 'Sin rol'),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _FeatureSection extends StatelessWidget {
  const _FeatureSection();

  static const _items = <_HomeFeatureItem>[
    _HomeFeatureItem(
      title: 'Ingreso seguro',
      description: 'Accede a tu cuenta y continúa con tus evaluaciones.',
      icon: Icons.lock_outline,
    ),
    _HomeFeatureItem(
      title: 'Captura guiada',
      description: 'Usa el escáner asistido para corregir y leer hojas de respuesta.',
      icon: Icons.document_scanner_outlined,
    ),
    _HomeFeatureItem(
      title: 'Envío de capturas',
      description: 'Guarda y envía tus capturas para su revisión.',
      icon: Icons.document_scanner_outlined,
    ),
  ];

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Qué puedes hacer',
          style: theme.textTheme.titleLarge?.copyWith(
            fontWeight: FontWeight.w700,
            color: const Color(0xFF0F172A),
          ),
        ),
        const SizedBox(height: 12),
        ..._items.map(
          (item) => Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: Card(
              child: ListTile(
                contentPadding: const EdgeInsets.symmetric(
                  horizontal: 20,
                  vertical: 8,
                ),
                leading: CircleAvatar(
                  backgroundColor: const Color(0xFFE0F2EC),
                  foregroundColor: const Color(0xFF0B6E4F),
                  child: Icon(item.icon),
                ),
                title: Text(
                  item.title,
                  style: theme.textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w700,
                  ),
                ),
                subtitle: Padding(
                  padding: const EdgeInsets.only(top: 6),
                  child: Text(
                    item.description,
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: const Color(0xFF475569),
                      height: 1.45,
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ],
    );
  }
}

class _Pill extends StatelessWidget {
  const _Pill({
    required this.label,
    this.backgroundColor = const Color(0xFFE0F2EC),
    this.textColor = const Color(0xFF0B6E4F),
  });

  final String label;
  final Color backgroundColor;
  final Color textColor;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: backgroundColor,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        label,
        style: Theme.of(context).textTheme.labelMedium?.copyWith(
          color: textColor,
          fontWeight: FontWeight.w700,
        ),
      ),
    );
  }
}

class _HomeFeatureItem {
  const _HomeFeatureItem({
    required this.title,
    required this.description,
    required this.icon,
  });

  final String title;
  final String description;
  final IconData icon;
}
