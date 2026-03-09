import '../domain/omr_models.dart';

const double _pdfPageWidth = 595.28;
const double _pdfPageHeight = 841.89;
const double _pageMargin = 36;
const double _referenceMarkSize = 12;
const double _referenceMarkOffset = 20;
const double _gridTopOffset = 222;
const double _gridBottomMargin = 76;
const double _columnGap = 16;
const double _columnHeaderHeight = 24;
const double _bubbleRadius = 6.4;

class EvalioFixed20Template {
  const EvalioFixed20Template({
    this.canvasWidth = 1190,
    this.canvasHeight = 1684,
  });

  final int canvasWidth;
  final int canvasHeight;

  double get scaleX => canvasWidth / _pdfPageWidth;
  double get scaleY => canvasHeight / _pdfPageHeight;

  List<OmrPoint> get fiducialCenters {
    return <OmrPoint>[
      _toCanvasPoint(
        x: _referenceMarkOffset + _referenceMarkSize / 2,
        yFromBottom: _pdfPageHeight - _referenceMarkOffset - _referenceMarkSize / 2,
      ),
      _toCanvasPoint(
        x: _pdfPageWidth - _referenceMarkOffset - _referenceMarkSize / 2,
        yFromBottom: _pdfPageHeight - _referenceMarkOffset - _referenceMarkSize / 2,
      ),
      _toCanvasPoint(
        x: _referenceMarkOffset + _referenceMarkSize / 2,
        yFromBottom: _referenceMarkOffset + _referenceMarkSize / 2,
      ),
      _toCanvasPoint(
        x: _pdfPageWidth - _referenceMarkOffset - _referenceMarkSize / 2,
        yFromBottom: _referenceMarkOffset + _referenceMarkSize / 2,
      ),
    ];
  }

  double get fiducialSampleSize => _referenceMarkSize * scaleX;

  double get bubbleRadius => _bubbleRadius * scaleX;

  List<EvalioQuestionLayout> buildQuestionLayouts({
    required int optionsCount,
  }) {
    final safeOptionsCount = optionsCount.clamp(4, 5).toInt();
    final columnCount = 2;
    final questionsPerColumn = 10;
    final usableWidth = _pdfPageWidth - _pageMargin * 2;
    final columnWidth =
        (usableWidth - _columnGap * (columnCount - 1)) / columnCount;
    final gridTop = _pdfPageHeight - _gridTopOffset;
    final gridBottom = _gridBottomMargin;
    const rowCount = 10;
    final availableHeight = gridTop - gridBottom - _columnHeaderHeight;
    final rowHeight = (availableHeight / rowCount)
        .clamp(18, 24)
        .floorToDouble();

    final layouts = <EvalioQuestionLayout>[];

    for (var columnIndex = 0; columnIndex < columnCount; columnIndex += 1) {
      final startQuestion = columnIndex * questionsPerColumn + 1;
      final columnX = _pageMargin + columnIndex * (columnWidth + _columnGap);
      final bubbleStartX = columnX + 39;
      final bubbleGap =
          ((columnWidth - 42) / safeOptionsCount).clamp(0, 22).toDouble();

      for (var questionNumber = startQuestion;
          questionNumber < startQuestion + questionsPerColumn;
          questionNumber += 1) {
        final rowIndex = questionNumber - startQuestion;
        final centerY =
            gridTop - _columnHeaderHeight - rowIndex * rowHeight - rowHeight / 2;

        final bubbleRegions = <EvalioBubbleRegion>[];
        final options = OmrOption.values.take(safeOptionsCount).toList();

        for (var optionIndex = 0;
            optionIndex < safeOptionsCount;
            optionIndex += 1) {
          final bubbleCenterX = bubbleStartX + optionIndex * bubbleGap;

          bubbleRegions.add(
            EvalioBubbleRegion(
              option: options[optionIndex],
              center: _toCanvasPoint(
                x: bubbleCenterX,
                yFromBottom: centerY,
              ),
              radius: bubbleRadius,
            ),
          );
        }

        layouts.add(
          EvalioQuestionLayout(
            questionNumber: questionNumber,
            bubbles: bubbleRegions,
          ),
        );
      }
    }

    return layouts;
  }

  OmrPoint _toCanvasPoint({
    required double x,
    required double yFromBottom,
  }) {
    return OmrPoint(
      x: x * scaleX,
      y: (_pdfPageHeight - yFromBottom) * scaleY,
    );
  }
}

class EvalioQuestionLayout {
  const EvalioQuestionLayout({
    required this.questionNumber,
    required this.bubbles,
  });

  final int questionNumber;
  final List<EvalioBubbleRegion> bubbles;
}

class EvalioBubbleRegion {
  const EvalioBubbleRegion({
    required this.option,
    required this.center,
    required this.radius,
  });

  final OmrOption option;
  final OmrPoint center;
  final double radius;
}
