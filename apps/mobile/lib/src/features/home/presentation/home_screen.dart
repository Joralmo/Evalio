import 'package:flutter/material.dart';

import '../../../core/config/app_config.dart';
import '../../../core/http/api_client.dart';
import '../../auth/application/auth_controller.dart';
import '../../auth/domain/auth_models.dart';
import '../../exams/domain/exam_models.dart';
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
    required this.config,
    required this.apiClient,
    super.key,
  });

  final AuthController authController;
  final AppConfig config;
  final ApiClient apiClient;

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  MobileExam? _selectedExam;
  late final LocalScansController _localScansController;
  late final ScansUploadRepository _scansUploadRepository;

  @override
  void initState() {
    super.initState();
    _localScansController = LocalScansController(
      repository: const LocalScansRepository(),
    );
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
    if (selectedExam == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Selecciona un examen antes de abrir la cámara.'),
        ),
      );
      return;
    }

    final capturedScan = await Navigator.of(context).push<CapturedScanDraft>(
      MaterialPageRoute<CapturedScanDraft>(
        builder: (context) => ScanCaptureScreen(exam: selectedExam),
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

      await _syncLocalScan(savedScan.id, showFeedback: true);
    } catch (_) {
      if (!mounted) {
        return;
      }

      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('No fue posible guardar la captura localmente.'),
        ),
      );
    }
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
      final receipt = await _scansUploadRepository.uploadScan(
        scan,
        token: session.token,
      );
      await _localScansController.markRemoteStatus(
        scanId,
        remoteScanId: receipt.id,
        remoteStatus: receipt.status,
      );

      if (!mounted || !showFeedback) {
        return;
      }

      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('La captura se envió correctamente.'),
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
        title: const Text('Evalio Mobile'),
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
              environmentLabel: widget.config.environmentLabel,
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
            const SizedBox(height: 16),
            _ConfigCard(apiBaseUrl: widget.config.apiBaseUrl),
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
              'Captura base',
              style: theme.textTheme.titleMedium?.copyWith(
                fontWeight: FontWeight.w700,
                color: const Color(0xFF0F172A),
              ),
            ),
            const SizedBox(height: 10),
            Text(
              selectedExam == null
                  ? 'La cámara estará disponible cuando ya tengas un examen seleccionado.'
                  : 'Abre la cámara, encuadra la hoja con la guía visual y confirma la foto para dejarla lista para la siguiente revisión.',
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
              icon: const Icon(Icons.camera_alt_outlined),
              label: const Text('Abrir cámara'),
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
              'Aquí se guardan las capturas pendientes por enviar.',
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
                        ? 'Enviar ahora'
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

class _WelcomeCard extends StatelessWidget {
  const _WelcomeCard({required this.user, required this.environmentLabel});

  final AuthUser? user;
  final String environmentLabel;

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
                _Pill(label: environmentLabel),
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
      title: 'Ingreso listo',
      description: 'Acceso seguro para entrar a Evalio.',
      icon: Icons.lock_outline,
    ),
    _HomeFeatureItem(
      title: 'Base móvil',
      description:
          'Configuración preparada para pruebas en emulador o dispositivo.',
      icon: Icons.android,
    ),
    _HomeFeatureItem(
      title: 'Siguiente paso',
      description:
          'Selección de exámenes, captura de hojas y envío de información.',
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
          'Base funcional',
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

class _ConfigCard extends StatelessWidget {
  const _ConfigCard({required this.apiBaseUrl});

  final String apiBaseUrl;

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
              'Conexión',
              style: theme.textTheme.titleMedium?.copyWith(
                fontWeight: FontWeight.w700,
                color: const Color(0xFF0F172A),
              ),
            ),
            const SizedBox(height: 10),
            Text(
              'Dirección de conexión:',
              style: theme.textTheme.bodyMedium?.copyWith(
                color: const Color(0xFF475569),
              ),
            ),
            const SizedBox(height: 8),
            SelectableText(
              apiBaseUrl,
              style: theme.textTheme.bodyMedium?.copyWith(
                fontWeight: FontWeight.w600,
                color: const Color(0xFF0F172A),
              ),
            ),
          ],
        ),
      ),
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
