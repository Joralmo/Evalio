import 'dart:async';
import 'dart:io';

import 'package:camera/camera.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../exams/domain/exam_models.dart';
import '../data/document_scan_service.dart';
import '../domain/captured_scan_draft.dart';

class _ScanPreviewState {
  const _ScanPreviewState({
    required this.imagePath,
    required this.capturedAt,
    required this.captureMethod,
    required this.isNormalized,
  });

  final String imagePath;
  final DateTime capturedAt;
  final CapturedScanMethod captureMethod;
  final bool isNormalized;
}

class ScanCaptureScreen extends StatefulWidget {
  const ScanCaptureScreen({required this.exam, super.key});

  final MobileExam exam;

  @override
  State<ScanCaptureScreen> createState() => _ScanCaptureScreenState();
}

class _ScanCaptureScreenState extends State<ScanCaptureScreen>
    with WidgetsBindingObserver {
  static const _normalizedFailureMessage =
      'No fue posible escanear y corregir la hoja automáticamente.';

  final DocumentScanService _documentScanService = const DocumentScanService();
  CameraController? _cameraController;
  List<CameraDescription> _availableCameras = const <CameraDescription>[];
  _ScanPreviewState? _preview;
  bool _isInitializing = true;
  bool _isCapturing = false;
  bool _isLaunchingAssistedScanner = false;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    unawaited(_initializeCamera());
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    final cameraController = _cameraController;
    _cameraController = null;
    unawaited(cameraController?.dispose() ?? Future<void>.value());
    super.dispose();
  }

  @override
  Future<void> didChangeAppLifecycleState(AppLifecycleState state) async {
    final controller = _cameraController;
    if (controller == null || !controller.value.isInitialized) {
      return;
    }

    if (state == AppLifecycleState.inactive) {
      await controller.dispose();
      _cameraController = null;
      return;
    }

    if (state == AppLifecycleState.resumed && _preview == null) {
      await _initializeCamera();
    }
  }

  Future<void> _initializeCamera() async {
    setState(() {
      _isInitializing = true;
      _errorMessage = null;
    });

    try {
      _availableCameras = await availableCameras();

      if (_availableCameras.isEmpty) {
        throw CameraException(
          'NoCameraAvailable',
          'No se encontró una cámara disponible en este dispositivo.',
        );
      }

      final selectedCamera = _availableCameras.firstWhere(
        (camera) => camera.lensDirection == CameraLensDirection.back,
        orElse: () => _availableCameras.first,
      );

      final controller = CameraController(
        selectedCamera,
        ResolutionPreset.high,
        enableAudio: false,
        imageFormatGroup: ImageFormatGroup.jpeg,
      );

      await controller.initialize();
      await controller.lockCaptureOrientation(DeviceOrientation.portraitUp);

      if (!mounted) {
        await controller.dispose();
        return;
      }

      final previousController = _cameraController;
      _cameraController = controller;
      await previousController?.dispose();

      setState(() {
        _isInitializing = false;
        _errorMessage = null;
      });
    } on CameraException catch (error) {
      if (!mounted) {
        return;
      }

      setState(() {
        _isInitializing = false;
        _errorMessage = _mapCameraError(error);
      });
    } catch (_) {
      if (!mounted) {
        return;
      }

      setState(() {
        _isInitializing = false;
        _errorMessage = 'No fue posible iniciar la cámara en este momento.';
      });
    }
  }

  Future<void> _captureImage() async {
    final controller = _cameraController;
    if (controller == null || !controller.value.isInitialized || _isCapturing) {
      return;
    }

    setState(() {
      _isCapturing = true;
      _errorMessage = null;
    });

    try {
      final file = await controller.takePicture();

      if (!mounted) {
        return;
      }

      setState(() {
        _preview = _ScanPreviewState(
          imagePath: file.path,
          capturedAt: DateTime.now(),
          captureMethod: CapturedScanMethod.manualCamera,
          isNormalized: false,
        );
      });
    } on CameraException catch (error) {
      if (!mounted) {
        return;
      }

      setState(() {
        _errorMessage = _mapCameraError(error);
      });
    } catch (_) {
      if (!mounted) {
        return;
      }

      setState(() {
        _errorMessage = 'No fue posible capturar la imagen.';
      });
    } finally {
      if (mounted) {
        setState(() {
          _isCapturing = false;
        });
      }
    }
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
      await _initializeCamera();
    }
  }

  void _confirmCapture() {
    final preview = _preview;
    if (preview == null) {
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
      ),
    );
  }

  Future<void> _launchAssistedScanner() async {
    if (_isLaunchingAssistedScanner || _isCapturing) {
      return;
    }

    setState(() {
      _isLaunchingAssistedScanner = true;
      _errorMessage = null;
    });

    final previousController = _cameraController;
    _cameraController = null;
    await previousController?.dispose();

    try {
      final normalizedImagePath =
          await _documentScanService.scanAndNormalizeDocument();

      if (!mounted) {
        return;
      }

      if (normalizedImagePath == null) {
        setState(() {
          _isLaunchingAssistedScanner = false;
        });
        await _initializeCamera();
        return;
      }

      setState(() {
        _preview = _ScanPreviewState(
          imagePath: normalizedImagePath,
          capturedAt: DateTime.now(),
          captureMethod: CapturedScanMethod.assistedDocumentScanner,
          isNormalized: true,
        );
        _isLaunchingAssistedScanner = false;
        _isInitializing = false;
      });
    } on PlatformException catch (error) {
      if (!mounted) {
        return;
      }

      setState(() {
        _isLaunchingAssistedScanner = false;
        _errorMessage = error.message ?? _normalizedFailureMessage;
      });
      await _initializeCamera();
    } catch (_) {
      if (!mounted) {
        return;
      }

      setState(() {
        _isLaunchingAssistedScanner = false;
        _errorMessage = _normalizedFailureMessage;
      });
      await _initializeCamera();
    }
  }

  String _mapCameraError(CameraException error) {
    switch (error.code) {
      case 'CameraAccessDenied':
      case 'CameraAccessDeniedWithoutPrompt':
        return 'Debes conceder permiso de cámara para capturar hojas.';
      case 'CameraAccessRestricted':
        return 'La cámara está restringida en este dispositivo.';
      case 'AudioAccessDenied':
        return 'El dispositivo bloqueó los permisos necesarios de la cámara.';
      case 'NoCameraAvailable':
        return error.description ??
            'No se encontró una cámara disponible en este dispositivo.';
      default:
        return error.description ??
            'No fue posible usar la cámara en este momento.';
    }
  }

  @override
  Widget build(BuildContext context) {
    final preview = _preview;

    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(
        title: const Text('Escanear hoja'),
        backgroundColor: Colors.black,
        foregroundColor: Colors.white,
        actions: [
          IconButton(
            onPressed: _isInitializing || _isLaunchingAssistedScanner
                ? null
                : _launchAssistedScanner,
            tooltip: 'Escáner asistido',
            icon: _isLaunchingAssistedScanner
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
      body: SafeArea(
        child: preview != null
            ? _CapturedPreview(
                imagePath: preview.imagePath,
                captureMethod: preview.captureMethod,
                isNormalized: preview.isNormalized,
                exam: widget.exam,
                onConfirm: _confirmCapture,
                onRepeat: _discardCapture,
              )
            : _buildCameraBody(),
      ),
    );
  }

  Widget _buildCameraBody() {
    if (_isInitializing) {
      return const Center(
        child: CircularProgressIndicator(color: Colors.white),
      );
    }

    if (_errorMessage != null) {
      return _CameraErrorState(
        message: _errorMessage!,
        onRetry: _initializeCamera,
      );
    }

    final controller = _cameraController;
    if (controller == null || !controller.value.isInitialized) {
      return _CameraErrorState(
        message: 'La cámara no está disponible.',
        onRetry: _initializeCamera,
      );
    }

    return Stack(
      children: [
        Positioned.fill(
          child: FittedBox(
            fit: BoxFit.cover,
            child: SizedBox(
              width: controller.value.previewSize?.height ?? 1,
              height: controller.value.previewSize?.width ?? 1,
              child: CameraPreview(controller),
            ),
          ),
        ),
        Positioned.fill(
          child: IgnorePointer(
            child: CustomPaint(painter: _SheetGuidePainter()),
          ),
        ),
        Positioned(
          top: 20,
          left: 20,
          right: 20,
          child: _TopHintCard(exam: widget.exam),
        ),
        if (_errorMessage != null)
          Positioned(
            left: 20,
            right: 20,
            bottom: 132,
            child: _InlineErrorBanner(message: _errorMessage!),
          ),
        Positioned(
          left: 24,
          right: 24,
          bottom: 24,
          child: Column(
            children: [
              SizedBox(
                width: double.infinity,
                child: OutlinedButton.icon(
                  onPressed: _isLaunchingAssistedScanner
                      ? null
                      : _launchAssistedScanner,
                  style: OutlinedButton.styleFrom(
                    foregroundColor: Colors.white,
                    side: const BorderSide(color: Colors.white54),
                    padding: const EdgeInsets.symmetric(vertical: 16),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(18),
                    ),
                  ),
                  icon: _isLaunchingAssistedScanner
                      ? const SizedBox(
                          width: 18,
                          height: 18,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: Colors.white,
                          ),
                        )
                      : const Icon(Icons.document_scanner_outlined),
                  label: Text(
                    _isLaunchingAssistedScanner
                        ? 'Abriendo escáner...'
                        : 'Escáner asistido',
                  ),
                ),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: _initializeCamera,
                      style: OutlinedButton.styleFrom(
                        foregroundColor: Colors.white,
                        side: const BorderSide(color: Colors.white54),
                        padding: const EdgeInsets.symmetric(vertical: 16),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(18),
                        ),
                      ),
                      icon: const Icon(Icons.refresh),
                      label: const Text('Reiniciar'),
                    ),
                  ),
                  const SizedBox(width: 16),
                  Expanded(
                    child: FilledButton.icon(
                      onPressed: _isCapturing || _isLaunchingAssistedScanner
                          ? null
                          : _captureImage,
                      style: FilledButton.styleFrom(
                        backgroundColor: const Color(0xFF0B6E4F),
                        padding: const EdgeInsets.symmetric(vertical: 16),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(18),
                        ),
                      ),
                      icon: _isCapturing
                          ? const SizedBox(
                              width: 18,
                              height: 18,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: Colors.white,
                              ),
                            )
                          : const Icon(Icons.camera_alt_outlined),
                      label: Text(_isCapturing ? 'Capturando...' : 'Capturar'),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Text(
                'Usa el escáner asistido para detectar bordes y ajustar manualmente si hace falta.',
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                  color: Colors.white70,
                  height: 1.4,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _TopHintCard extends StatelessWidget {
  const _TopHintCard({required this.exam});

  final MobileExam exam;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        color: Colors.black.withValues(alpha: 0.6),
        borderRadius: BorderRadius.circular(18),
      ),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              exam.title,
              style: Theme.of(context).textTheme.titleMedium?.copyWith(
                color: Colors.white,
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 6),
            Text(
              'Alinea la hoja dentro del marco y procura que las cuatro esquinas queden visibles.',
              style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                color: Colors.white70,
                height: 1.4,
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
    required this.exam,
    required this.onConfirm,
    required this.onRepeat,
  });

  final String imagePath;
  final CapturedScanMethod captureMethod;
  final bool isNormalized;
  final MobileExam exam;
  final VoidCallback onConfirm;
  final Future<void> Function() onRepeat;

  @override
  Widget build(BuildContext context) {
    final previewSummary = isNormalized
        ? 'Imagen normalizada y ajustada.'
        : 'Imagen pendiente de corrección automática.';

    return Stack(
      children: [
        Positioned.fill(
          child: Image.file(File(imagePath), fit: BoxFit.contain),
        ),
        Positioned(
          top: 20,
          left: 20,
          right: 20,
          child: DecoratedBox(
            decoration: BoxDecoration(
              color: Colors.black.withValues(alpha: 0.65),
              borderRadius: BorderRadius.circular(18),
            ),
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Vista previa',
                    style: Theme.of(context).textTheme.titleMedium?.copyWith(
                      color: Colors.white,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    'Examen: ${exam.title}\nOrigen: ${captureMethod.label}\n$previewSummary',
                    style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                      color: Colors.white70,
                      height: 1.4,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
        Positioned(
          left: 24,
          right: 24,
          bottom: 24,
          child: Row(
            children: [
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: onRepeat,
                  style: OutlinedButton.styleFrom(
                    foregroundColor: Colors.white,
                    side: const BorderSide(color: Colors.white54),
                    padding: const EdgeInsets.symmetric(vertical: 16),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(18),
                    ),
                  ),
                  icon: const Icon(Icons.refresh),
                  label: const Text('Repetir'),
                ),
              ),
              const SizedBox(width: 16),
              Expanded(
                child: FilledButton.icon(
                  onPressed: onConfirm,
                  style: FilledButton.styleFrom(
                    backgroundColor: const Color(0xFF0B6E4F),
                    padding: const EdgeInsets.symmetric(vertical: 16),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(18),
                    ),
                  ),
                  icon: const Icon(Icons.check_circle_outline),
                  label: const Text('Confirmar'),
                ),
              ),
            ],
          ),
        ),
      ],
    );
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
              Icons.camera_alt_outlined,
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

class _InlineErrorBanner extends StatelessWidget {
  const _InlineErrorBanner({required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        color: const Color(0xFF7F1D1D).withValues(alpha: 0.88),
        borderRadius: BorderRadius.circular(16),
      ),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Text(
          message,
          textAlign: TextAlign.center,
          style: Theme.of(
            context,
          ).textTheme.bodyMedium?.copyWith(color: Colors.white),
        ),
      ),
    );
  }
}

class _SheetGuidePainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final overlayPaint = Paint()..color = Colors.black.withValues(alpha: 0.45);
    final framePaint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.5
      ..color = Colors.white;
    final cornerPaint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 5
      ..strokeCap = StrokeCap.round
      ..color = const Color(0xFF0B6E4F);

    final horizontalMargin = size.width * 0.08;
    final topInset = size.height * 0.16;
    final frameWidth = size.width - (horizontalMargin * 2);
    final frameHeight = size.height * 0.62;
    final frameRect = RRect.fromRectAndRadius(
      Rect.fromLTWH(horizontalMargin, topInset, frameWidth, frameHeight),
      const Radius.circular(28),
    );

    final fullPath = Path()
      ..addRect(Rect.fromLTWH(0, 0, size.width, size.height));
    final cutoutPath = Path()..addRRect(frameRect);
    final overlayPath = Path.combine(
      PathOperation.difference,
      fullPath,
      cutoutPath,
    );

    canvas.drawPath(overlayPath, overlayPaint);
    canvas.drawRRect(frameRect, framePaint);

    const cornerLength = 30.0;
    final rect = frameRect.outerRect;

    canvas.drawLine(
      Offset(rect.left, rect.top + cornerLength),
      Offset(rect.left, rect.top),
      cornerPaint,
    );
    canvas.drawLine(
      Offset(rect.left, rect.top),
      Offset(rect.left + cornerLength, rect.top),
      cornerPaint,
    );

    canvas.drawLine(
      Offset(rect.right - cornerLength, rect.top),
      Offset(rect.right, rect.top),
      cornerPaint,
    );
    canvas.drawLine(
      Offset(rect.right, rect.top),
      Offset(rect.right, rect.top + cornerLength),
      cornerPaint,
    );

    canvas.drawLine(
      Offset(rect.left, rect.bottom - cornerLength),
      Offset(rect.left, rect.bottom),
      cornerPaint,
    );
    canvas.drawLine(
      Offset(rect.left, rect.bottom),
      Offset(rect.left + cornerLength, rect.bottom),
      cornerPaint,
    );

    canvas.drawLine(
      Offset(rect.right - cornerLength, rect.bottom),
      Offset(rect.right, rect.bottom),
      cornerPaint,
    );
    canvas.drawLine(
      Offset(rect.right, rect.bottom - cornerLength),
      Offset(rect.right, rect.bottom),
      cornerPaint,
    );
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
