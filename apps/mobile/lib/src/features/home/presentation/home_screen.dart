import 'dart:async';

import 'package:flutter/material.dart';

import '../../../app/theme/brand_palette.dart';
import '../../../app/theme/theme_controller.dart';
import '../../../app/widgets/evalio_logo.dart';
import '../../../core/http/api_client.dart';
import '../../auth/application/auth_controller.dart';
import '../../auth/domain/auth_models.dart';
import '../../exams/application/exams_controller.dart';
import '../../exams/data/exams_repository.dart';
import '../../exams/domain/exam_models.dart';
import '../../exams/presentation/exam_detail_screen.dart';
import '../../scans/application/local_scans_controller.dart';
import '../../scans/data/local_scans_repository.dart';
import '../../scans/domain/local_scan_record.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({
    required this.authController,
    required this.apiClient,
    required this.themeController,
    super.key,
  });

  final AuthController authController;
  final ApiClient apiClient;
  final ThemeController themeController;

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  late final LocalScansController _localScansController;
  late final ExamsController _examsController;
  final TextEditingController _searchController = TextEditingController();
  String _searchQuery = '';

  @override
  void initState() {
    super.initState();
    _localScansController = LocalScansController(
      repository: const LocalScansRepository(),
    );
    _examsController = ExamsController(
      repository: ExamsRepository(apiClient: widget.apiClient),
      token: widget.authController.session?.token ?? '',
    );
    _searchController.addListener(_handleSearchChanged);
    _localScansController.loadScans();
    unawaited(_loadExams());
  }

  @override
  void dispose() {
    _searchController
      ..removeListener(_handleSearchChanged)
      ..dispose();
    _localScansController.dispose();
    _examsController.dispose();
    super.dispose();
  }

  Future<void> _loadExams({bool refresh = false}) async {
    final session = widget.authController.session;
    if (session == null) {
      return;
    }

    await _examsController.loadExams(refresh: refresh);
  }

  void _handleSearchChanged() {
    setState(() {
      _searchQuery = _searchController.text.trim().toLowerCase();
    });
  }

  Future<void> _openExamDetail(MobileExam exam) async {
    final session = widget.authController.session;
    if (session == null) {
      return;
    }

    await Navigator.of(context).push<void>(
      MaterialPageRoute<void>(
        builder: (context) => ExamDetailScreen(
          exam: exam,
          session: session,
          apiClient: widget.apiClient,
          localScansController: _localScansController,
          themeController: widget.themeController,
        ),
      ),
    );
  }

  List<MobileExam> _filteredExams(List<MobileExam> exams) {
    if (_searchQuery.isEmpty) {
      return exams;
    }

    return exams.where((exam) {
      final haystack =
          '${exam.displayTitle} ${exam.course.displayName} ${exam.statusLabel}'
              .toLowerCase();
      return haystack.contains(_searchQuery);
    }).toList();
  }

  @override
  Widget build(BuildContext context) {
    final session = widget.authController.session;
    final user = session?.user;
    final palette = BrandPalette.of(context);

    return AnimatedBuilder(
      animation: Listenable.merge([_localScansController, _examsController]),
      builder: (context, _) {
        final exams = _filteredExams(_examsController.exams);

        return Scaffold(
          backgroundColor: palette.backgroundTop,
          appBar: AppBar(
            backgroundColor: palette.backgroundTop,
            foregroundColor: palette.textPrimary,
            title: Row(
              children: [
                const EvalioLogo(size: 30, radius: 9),
                const SizedBox(width: 10),
                const Text('Evalio'),
              ],
            ),
            actions: [
              IconButton(
                onPressed: _examsController.isRefreshing
                    ? null
                    : () => _loadExams(refresh: true),
                tooltip: 'Actualizar',
                icon: _examsController.isRefreshing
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
              IconButton(
                onPressed: widget.authController.isBusy
                    ? null
                    : widget.authController.logout,
                tooltip: 'Salir',
                icon: const Icon(Icons.logout_rounded),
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
              child: RefreshIndicator(
                onRefresh: () => _loadExams(refresh: true),
                child: ListView(
                  padding: const EdgeInsets.fromLTRB(20, 12, 20, 28),
                  children: [
                    _HomeHeader(user: user),
                    const SizedBox(height: 18),
                    _SearchField(controller: _searchController),
                    const SizedBox(height: 24),
                    _SectionTitle(
                      title: 'Tus evaluaciones',
                      trailing: Text(
                        '${_examsController.exams.length} disponibles',
                        style: Theme.of(context).textTheme.labelLarge?.copyWith(
                          color: palette.primary,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                    const SizedBox(height: 14),
                    if (_examsController.status == ExamsStatus.loading &&
                        _examsController.exams.isEmpty)
                      const _LoadingCard()
                    else if (_examsController.status == ExamsStatus.error &&
                        _examsController.exams.isEmpty)
                      _ErrorCard(
                        message:
                            cleanUserFacingText(
                              _examsController.errorMessage ?? '',
                            ).trim().isEmpty
                            ? 'No pudimos cargar tus evaluaciones.'
                            : cleanUserFacingText(
                                _examsController.errorMessage ?? '',
                              ),
                        onRetry: () => _loadExams(refresh: true),
                      )
                    else if (exams.isEmpty)
                      const _EmptySearchCard()
                    else
                      ...exams.map(
                        (exam) => Padding(
                          padding: const EdgeInsets.only(bottom: 14),
                          child: _ExamListCard(
                            exam: exam,
                            scans: _localScansController.scans
                                .where((scan) => scan.examId == exam.id)
                                .toList(),
                            onTap: () => _openExamDetail(exam),
                          ),
                        ),
                      ),
                  ],
                ),
              ),
            ),
          ),
        );
      },
    );
  }
}

class _HomeHeader extends StatelessWidget {
  const _HomeHeader({required this.user});

  final AuthUser? user;

  @override
  Widget build(BuildContext context) {
    final displayName = user?.fullName.trim() ?? '';
    final palette = BrandPalette.of(context);

    return Container(
      padding: const EdgeInsets.all(22),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(32),
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [palette.heroStart, palette.heroEnd],
        ),
        border: Border.all(color: palette.primary.withValues(alpha: 0.2)),
      ),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  displayName.isEmpty ? 'Bienvenido' : 'Hola, $displayName',
                  style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                    color: palette.textPrimary,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  'Elige una evaluación para revisar hojas, guardar resultados y seguir con tu jornada.',
                  style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                    color: palette.textSecondary,
                    height: 1.45,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 14),
          const EvalioLogo(size: 58, radius: 17),
        ],
      ),
    );
  }
}

class _SearchField extends StatelessWidget {
  const _SearchField({required this.controller});

  final TextEditingController controller;

  @override
  Widget build(BuildContext context) {
    final palette = BrandPalette.of(context);

    return TextField(
      controller: controller,
      style: TextStyle(color: palette.textPrimary),
      decoration: InputDecoration(
        hintText: 'Buscar evaluación o curso',
        hintStyle: TextStyle(color: palette.textMuted),
        prefixIcon: Icon(Icons.search_rounded, color: palette.textMuted),
        fillColor: palette.field,
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(22),
          borderSide: BorderSide(color: palette.border),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(22),
          borderSide: BorderSide(color: palette.primary, width: 1.4),
        ),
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

class _ExamListCard extends StatelessWidget {
  const _ExamListCard({
    required this.exam,
    required this.scans,
    required this.onTap,
  });

  final MobileExam exam;
  final List<LocalScanRecord> scans;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final palette = BrandPalette.of(context);
    final completedCount = scans
        .where(
          (scan) =>
              scan.status == LocalScanStatus.reviewed ||
              scan.status == LocalScanStatus.graded,
        )
        .length;
    final pendingCount = scans
        .where(
          (scan) =>
              scan.status == LocalScanStatus.pending ||
              scan.status == LocalScanStatus.failed,
        )
        .length;

    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(28),
        child: Ink(
          padding: const EdgeInsets.all(20),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(28),
            gradient: LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [palette.card, palette.cardMuted],
            ),
            border: Border.all(color: palette.primary.withValues(alpha: 0.16)),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          exam.displayTitle,
                          style: Theme.of(context).textTheme.titleLarge
                              ?.copyWith(
                                color: palette.textPrimary,
                                fontWeight: FontWeight.w800,
                              ),
                        ),
                        const SizedBox(height: 8),
                        Text(
                          exam.subtitle,
                          style: Theme.of(context).textTheme.bodyLarge
                              ?.copyWith(
                                color: palette.textSecondary,
                                height: 1.4,
                              ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 12),
                  _ExamStatusPill(label: exam.statusLabel),
                ],
              ),
              const SizedBox(height: 18),
              Wrap(
                spacing: 10,
                runSpacing: 10,
                children: [
                  _MiniStat(label: '${scans.length} guardadas'),
                  _MiniStat(label: '$pendingCount por guardar'),
                  _MiniStat(label: '$completedCount listas'),
                ],
              ),
              const SizedBox(height: 18),
              Row(
                children: [
                  const Icon(
                    Icons.arrow_forward_rounded,
                    color: Color(0xFF4C8BF7),
                  ),
                  const SizedBox(width: 8),
                  Text(
                    'Abrir evaluación',
                    style: Theme.of(context).textTheme.titleSmall?.copyWith(
                      color: palette.primary,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _MiniStat extends StatelessWidget {
  const _MiniStat({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    final palette = BrandPalette.of(context);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: palette.chipSurface,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: palette.chipBorder),
      ),
      child: Text(
        label,
        style: Theme.of(context).textTheme.bodySmall?.copyWith(
          color: palette.isDark ? const Color(0xFFE2E8F0) : palette.textSecondary,
          fontWeight: FontWeight.w700,
        ),
      ),
    );
  }
}

class _ExamStatusPill extends StatelessWidget {
  const _ExamStatusPill({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    final palette = BrandPalette.of(context);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: palette.success.withValues(alpha: palette.isDark ? 0.16 : 0.12),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        label,
        style: Theme.of(context).textTheme.labelLarge?.copyWith(
          color: palette.success,
          fontWeight: FontWeight.w800,
        ),
      ),
    );
  }
}

class _LoadingCard extends StatelessWidget {
  const _LoadingCard();

  @override
  Widget build(BuildContext context) {
    final palette = BrandPalette.of(context);
    return Container(
      padding: const EdgeInsets.all(24),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(28),
        color: palette.card,
        border: Border.all(color: palette.border),
      ),
      child: Center(
        child: CircularProgressIndicator(color: palette.primary),
      ),
    );
  }
}

class _ErrorCard extends StatelessWidget {
  const _ErrorCard({required this.message, required this.onRetry});

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final palette = BrandPalette.of(context);
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(28),
        color: palette.dangerSurface,
        border: Border.all(color: palette.danger.withValues(alpha: 0.32)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'No pudimos cargar tus evaluaciones',
            style: Theme.of(context).textTheme.titleLarge?.copyWith(
              color: palette.textPrimary,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 10),
          Text(
            message,
            style: Theme.of(context).textTheme.bodyLarge?.copyWith(
              color: palette.dangerText,
              height: 1.45,
            ),
          ),
          const SizedBox(height: 14),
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

class _EmptySearchCard extends StatelessWidget {
  const _EmptySearchCard();

  @override
  Widget build(BuildContext context) {
    final palette = BrandPalette.of(context);
    return Container(
      padding: const EdgeInsets.all(22),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(28),
        color: palette.card,
        border: Border.all(color: palette.border),
      ),
      child: Text(
        'No encontramos evaluaciones con ese nombre. Prueba con otra palabra o limpia la búsqueda.',
        style: Theme.of(context).textTheme.bodyLarge?.copyWith(
          color: palette.textSecondary,
          height: 1.45,
        ),
      ),
    );
  }
}
