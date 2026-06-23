import 'package:flutter/material.dart';

import '../../../app/theme/brand_palette.dart';
import '../../../app/widgets/evalio_logo.dart';
import '../../scans/domain/local_scan_record.dart';
import '../domain/exam_models.dart';

enum ScanSubmissionSuccessAction { scanAnother, backToExam }

class ScanSubmissionSuccessScreen extends StatelessWidget {
  const ScanSubmissionSuccessScreen({
    required this.exam,
    required this.scan,
    super.key,
  });

  final MobileExam exam;
  final LocalScanRecord scan;

  @override
  Widget build(BuildContext context) {
    final studentName = _resolvedStudentName(scan);
    final capturedAt = DateTime.tryParse(scan.updatedAt);
    final palette = BrandPalette.of(context);

    return Scaffold(
      backgroundColor: palette.backgroundTop,
      appBar: AppBar(
        backgroundColor: palette.backgroundTop,
        foregroundColor: palette.textPrimary,
        title: Row(
          children: [
            const EvalioLogo(size: 28, radius: 8),
            const SizedBox(width: 10),
            const Text('Listo'),
          ],
        ),
      ),
      body: Container(
        decoration: BoxDecoration(
          gradient: RadialGradient(
            center: Alignment.topCenter,
            radius: 1.25,
            colors: [
              palette.heroStart,
              palette.backgroundMiddle,
              palette.backgroundTop,
            ],
          ),
        ),
        child: SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(24, 20, 24, 28),
            child: Column(
              children: [
                const SizedBox(height: 18),
                Container(
                  width: 172,
                  height: 172,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: palette.success,
                    boxShadow: [
                      BoxShadow(
                        color: palette.success.withValues(alpha: 0.34),
                        blurRadius: 34,
                        spreadRadius: 10,
                      ),
                    ],
                  ),
                  child: Center(
                    child: Icon(
                      Icons.check_rounded,
                      size: 88,
                      color: palette.isDark ? Colors.white : palette.card,
                    ),
                  ),
                ),
                const SizedBox(height: 28),
                Text(
                  'Todo quedó guardado',
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.headlineMedium?.copyWith(
                    color: palette.textPrimary,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 10),
                Text(
                  studentName == null
                      ? 'La hoja ya quedó guardada en Evalio y puedes seguir con la siguiente.'
                      : 'Los resultados de $studentName ya quedaron guardados en Evalio.',
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                    color: palette.textSecondary,
                    height: 1.45,
                  ),
                ),
                const SizedBox(height: 28),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(18),
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(28),
                    color: palette.cardMuted,
                    border: Border.all(
                      color: palette.primary.withValues(alpha: 0.24),
                    ),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        exam.displayTitle,
                        style: Theme.of(context).textTheme.titleLarge?.copyWith(
                          color: palette.textPrimary,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        studentName ?? 'Nombre pendiente de confirmar',
                        style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                          color: palette.primarySoftText,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      const SizedBox(height: 10),
                      Text(
                        _resultSummary(scan),
                        style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                          color: palette.textSecondary,
                          height: 1.45,
                        ),
                      ),
                      if (capturedAt != null) ...[
                        const SizedBox(height: 10),
                        Text(
                          'Guardado el ${_formatDateTime(capturedAt)}',
                          style: Theme.of(context).textTheme.bodySmall
                              ?.copyWith(color: palette.textMuted),
                        ),
                      ],
                    ],
                  ),
                ),
                const Spacer(),
                FilledButton.icon(
                  onPressed: () => Navigator.of(
                    context,
                  ).pop(ScanSubmissionSuccessAction.scanAnother),
                  style: FilledButton.styleFrom(
                    minimumSize: const Size.fromHeight(58),
                    backgroundColor: palette.primary,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(22),
                    ),
                  ),
                  icon: const Icon(Icons.document_scanner_outlined),
                  label: const Text('Leer otra hoja'),
                ),
                const SizedBox(height: 14),
                OutlinedButton.icon(
                  onPressed: () => Navigator.of(
                    context,
                  ).pop(ScanSubmissionSuccessAction.backToExam),
                  style: OutlinedButton.styleFrom(
                    minimumSize: const Size.fromHeight(58),
                    foregroundColor: palette.textPrimary,
                    side: BorderSide(color: palette.borderStrong),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(22),
                    ),
                  ),
                  icon: const Icon(Icons.assignment_outlined),
                  label: const Text('Volver a la evaluación'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

String? _resolvedStudentName(LocalScanRecord scan) {
  final name = scan.localOmrResult?.recognizedStudentName?.trim();
  if (name == null || name.isEmpty) {
    return null;
  }

  return name;
}

String _resultSummary(LocalScanRecord scan) {
  final result = scan.localOmrResult;
  if (result == null) {
    return 'La hoja quedó lista para continuar.';
  }

  if (result.score != null && result.maxScore != null) {
    return 'Resultado: ${_formatScore(result.score!)} / ${_formatScore(result.maxScore!)} · ${result.correctCount ?? 0} correctas';
  }

  return '${result.detectedCount} respuestas encontradas · ${result.blankCount} en blanco';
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
