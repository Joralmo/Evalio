import 'dart:async';

import 'package:flutter/material.dart';

import '../../../core/http/api_client.dart';
import '../../auth/domain/auth_models.dart';
import '../application/exams_controller.dart';
import '../data/exams_repository.dart';
import '../domain/exam_models.dart';

class ExamsScreen extends StatefulWidget {
  const ExamsScreen({
    required this.apiClient,
    required this.session,
    this.initialSelection,
    super.key,
  });

  final ApiClient apiClient;
  final AuthSession session;
  final MobileExam? initialSelection;

  @override
  State<ExamsScreen> createState() => _ExamsScreenState();
}

class _ExamsScreenState extends State<ExamsScreen> {
  late final ExamsController _controller;

  @override
  void initState() {
    super.initState();
    _controller = ExamsController(
      repository: ExamsRepository(apiClient: widget.apiClient),
      token: widget.session.token,
      initialSelection: widget.initialSelection,
    );
    unawaited(_controller.loadExams());
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  Future<void> _retry() {
    return _controller.loadExams();
  }

  Future<void> _refresh() {
    return _controller.loadExams(refresh: true);
  }

  void _confirmSelection() {
    final selectedExam = _controller.selectedExam;
    if (selectedExam == null) {
      return;
    }

    Navigator.of(context).pop(selectedExam);
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _controller,
      builder: (context, _) {
        final status = _controller.status;

        return Scaffold(
          appBar: AppBar(
            title: const Text('Exámenes para captura'),
            actions: [
              IconButton(
                onPressed: _controller.isRefreshing ? null : _refresh,
                icon: _controller.isRefreshing
                    ? const SizedBox(
                        width: 18,
                        height: 18,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : const Icon(Icons.refresh),
                tooltip: 'Recargar exámenes',
              ),
            ],
          ),
          body: SafeArea(child: _buildBody(status)),
          bottomNavigationBar: status == ExamsStatus.loaded
              ? SafeArea(
                  minimum: const EdgeInsets.fromLTRB(16, 12, 16, 16),
                  child: FilledButton(
                    onPressed: _controller.selectedExam == null
                        ? null
                        : _confirmSelection,
                    style: FilledButton.styleFrom(
                      minimumSize: const Size.fromHeight(52),
                      backgroundColor: const Color(0xFF0B6E4F),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(18),
                      ),
                    ),
                    child: Text(
                      _controller.selectedExam == null
                          ? 'Selecciona un examen'
                          : 'Usar examen seleccionado',
                    ),
                  ),
                )
              : null,
        );
      },
    );
  }

  Widget _buildBody(ExamsStatus status) {
    if (status == ExamsStatus.initial || status == ExamsStatus.loading) {
      return const _LoadingState();
    }

    if (status == ExamsStatus.error) {
      return _ErrorState(
        message:
            _controller.errorMessage ?? 'No fue posible cargar los exámenes.',
        onRetry: _retry,
      );
    }

    return _LoadedState(controller: _controller);
  }
}

class _LoadedState extends StatelessWidget {
  const _LoadedState({required this.controller});

  final ExamsController controller;

  @override
  Widget build(BuildContext context) {
    if (controller.exams.isEmpty) {
      return const _EmptyState();
    }

    return RefreshIndicator(
      onRefresh: () => controller.loadExams(refresh: true),
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(
            'Selecciona el examen que vas a usar para capturar hojas.',
            style: Theme.of(context).textTheme.bodyMedium?.copyWith(
              color: const Color(0xFF475569),
              height: 1.45,
            ),
          ),
          const SizedBox(height: 16),
          ...controller.exams.map(
            (exam) => Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: _ExamCard(
                exam: exam,
                isSelected: controller.selectedExam?.id == exam.id,
                onTap: () => controller.selectExam(exam),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _ExamCard extends StatelessWidget {
  const _ExamCard({
    required this.exam,
    required this.isSelected,
    required this.onTap,
  });

  final MobileExam exam;
  final bool isSelected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final borderColor = isSelected
        ? const Color(0xFF0B6E4F)
        : const Color(0xFFE2E8F0);
    final backgroundColor = isSelected ? const Color(0xFFF0FDF4) : Colors.white;

    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(20),
      child: Ink(
        decoration: BoxDecoration(
          color: backgroundColor,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(color: borderColor, width: isSelected ? 1.5 : 1),
        ),
        child: Padding(
          padding: const EdgeInsets.all(18),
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
                          exam.title,
                          style: Theme.of(context).textTheme.titleMedium
                              ?.copyWith(
                                fontWeight: FontWeight.w700,
                                color: const Color(0xFF0F172A),
                              ),
                        ),
                        const SizedBox(height: 6),
                        Text(
                          '${exam.course.name} (${exam.course.code})',
                          style: Theme.of(context).textTheme.bodyMedium
                              ?.copyWith(color: const Color(0xFF475569)),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 12),
                  _StatusChip(statusLabel: exam.statusLabel),
                ],
              ),
              const SizedBox(height: 16),
              Wrap(
                spacing: 10,
                runSpacing: 10,
                children: [
                  _MetaPill(label: '${exam.totalQuestions} preguntas'),
                  _MetaPill(label: '${exam.optionsCount} opciones'),
                  if (isSelected) const _MetaPill(label: 'Seleccionado'),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _StatusChip extends StatelessWidget {
  const _StatusChip({required this.statusLabel});

  final String statusLabel;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: const Color(0xFFE2E8F0),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        statusLabel,
        style: Theme.of(context).textTheme.labelMedium?.copyWith(
          color: const Color(0xFF334155),
          fontWeight: FontWeight.w700,
        ),
      ),
    );
  }
}

class _MetaPill extends StatelessWidget {
  const _MetaPill({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: const Color(0xFFF8FAFC),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: const Color(0xFFE2E8F0)),
      ),
      child: Text(
        label,
        style: Theme.of(context).textTheme.labelMedium?.copyWith(
          color: const Color(0xFF334155),
          fontWeight: FontWeight.w600,
        ),
      ),
    );
  }
}

class _LoadingState extends StatelessWidget {
  const _LoadingState();

  @override
  Widget build(BuildContext context) {
    return const Center(child: CircularProgressIndicator());
  }
}

class _ErrorState extends StatelessWidget {
  const _ErrorState({required this.message, required this.onRetry});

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
            const Icon(Icons.error_outline, size: 44, color: Color(0xFFB91C1C)),
            const SizedBox(height: 16),
            Text(
              message,
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                color: const Color(0xFF475569),
                height: 1.45,
              ),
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

class _EmptyState extends StatelessWidget {
  const _EmptyState();

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(
              Icons.assignment_outlined,
              size: 44,
              color: Color(0xFF64748B),
            ),
            const SizedBox(height: 16),
            Text(
              'No hay exámenes disponibles en este momento.',
              textAlign: TextAlign.center,
              style: Theme.of(
                context,
              ).textTheme.bodyLarge?.copyWith(color: const Color(0xFF475569)),
            ),
          ],
        ),
      ),
    );
  }
}
