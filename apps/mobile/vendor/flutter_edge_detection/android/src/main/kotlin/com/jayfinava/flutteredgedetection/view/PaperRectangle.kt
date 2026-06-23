package com.jayfinava.flutteredgedetection.view

import android.content.Context
import android.graphics.*
import android.util.AttributeSet
import android.util.Log
import android.view.MotionEvent
import android.view.View
import com.jayfinava.flutteredgedetection.processor.Corners
import com.jayfinava.flutteredgedetection.processor.TAG
import org.opencv.core.Point
import org.opencv.core.Size
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.max

class PaperRectangle : View {
    constructor(context: Context) : super(context)
    constructor(context: Context, attributes: AttributeSet) : super(context, attributes)
    constructor(context: Context, attributes: AttributeSet, defTheme: Int) : super(
        context,
        attributes,
        defTheme
    )

    private val rectPaint = Paint()
    private val circlePaint = Paint()
    private var ratioX: Double = 1.0
    private var ratioY: Double = 1.0
    private var tl: Point = Point()
    private var tr: Point = Point()
    private var br: Point = Point()
    private var bl: Point = Point()
    private val path: Path = Path()
    private var point2Move = Point()
    private var cropMode = false
    private var latestDownX = 0.0F
    private var latestDownY = 0.0F
    private var previewBitmap: Bitmap? = null
    private var isDraggingCorner = false
    private val magnifierFramePaint = Paint()
    private val magnifierCrosshairPaint = Paint()
    private val magnifierShadowPaint = Paint()
    private val guideLinePaint = Paint()
    private val guideReadyPaint = Paint()
    private val guideWarnPaint = Paint()
    private val guideBadgeFillPaint = Paint()
    private val guideBadgeStrokePaint = Paint()
    private val guideTextPaint = Paint()
    private val guideCenterPaint = Paint()
    private var hasDetectedCorners = false

    init {
        rectPaint.color = Color.argb(128, 255, 255, 255)
        rectPaint.isAntiAlias = true
        rectPaint.isDither = true
        rectPaint.strokeWidth = 6F
        rectPaint.style = Paint.Style.FILL_AND_STROKE
        rectPaint.strokeJoin = Paint.Join.ROUND    // set the join to round you want
        rectPaint.strokeCap = Paint.Cap.ROUND      // set the paint cap to round too
        rectPaint.pathEffect = CornerPathEffect(10f)

        circlePaint.color = Color.WHITE
        circlePaint.isDither = true
        circlePaint.isAntiAlias = true
        circlePaint.strokeWidth = 4F
        circlePaint.style = Paint.Style.STROKE

        magnifierFramePaint.color = Color.WHITE
        magnifierFramePaint.isAntiAlias = true
        magnifierFramePaint.strokeWidth = 5F
        magnifierFramePaint.style = Paint.Style.STROKE

        magnifierCrosshairPaint.color = Color.argb(220, 76, 139, 247)
        magnifierCrosshairPaint.isAntiAlias = true
        magnifierCrosshairPaint.strokeWidth = 3F
        magnifierCrosshairPaint.style = Paint.Style.STROKE

        magnifierShadowPaint.color = Color.argb(220, 7, 14, 28)
        magnifierShadowPaint.isAntiAlias = true
        magnifierShadowPaint.style = Paint.Style.FILL

        guideLinePaint.color = Color.argb(165, 191, 219, 254)
        guideLinePaint.isAntiAlias = true
        guideLinePaint.strokeWidth = 4F
        guideLinePaint.style = Paint.Style.STROKE
        guideLinePaint.strokeCap = Paint.Cap.ROUND

        guideReadyPaint.color = Color.argb(230, 34, 197, 94)
        guideReadyPaint.isAntiAlias = true
        guideReadyPaint.strokeWidth = 5F
        guideReadyPaint.style = Paint.Style.STROKE
        guideReadyPaint.strokeCap = Paint.Cap.ROUND

        guideWarnPaint.color = Color.argb(220, 245, 158, 11)
        guideWarnPaint.isAntiAlias = true
        guideWarnPaint.strokeWidth = 5F
        guideWarnPaint.style = Paint.Style.STROKE
        guideWarnPaint.strokeCap = Paint.Cap.ROUND

        guideBadgeFillPaint.isAntiAlias = true
        guideBadgeFillPaint.style = Paint.Style.FILL

        guideBadgeStrokePaint.isAntiAlias = true
        guideBadgeStrokePaint.style = Paint.Style.STROKE
        guideBadgeStrokePaint.strokeWidth = 3F

        guideTextPaint.isAntiAlias = true
        guideTextPaint.color = Color.WHITE
        guideTextPaint.textAlign = Paint.Align.CENTER
        guideTextPaint.typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)

        guideCenterPaint.color = Color.argb(240, 96, 165, 250)
        guideCenterPaint.isAntiAlias = true
        guideCenterPaint.style = Paint.Style.FILL
    }

    fun setPreviewBitmap(bitmap: Bitmap) {
        previewBitmap = bitmap
        invalidate()
    }

    fun onCornersDetected(corners: Corners) {
        hasDetectedCorners = true

        ratioX = corners.size.width.div(measuredWidth)
        ratioY = corners.size.height.div(measuredHeight)

        for (i in 0..3) {
            for (j in i + 1..3) {
                if (corners.corners[i]?.equals(corners.corners[j]) == true) {
                    hasDetectedCorners = false
                    path.reset()
                    path.close()
                    invalidate()
                    return
                }
            }
        }

        tl = corners.corners[0] ?: Point()
        tr = corners.corners[1] ?: Point()
        br = corners.corners[2] ?: Point()
        bl = corners.corners[3] ?: Point()

        Log.i(TAG, "POINTS tl ------>  $tl corners")
        Log.i(TAG, "POINTS tr ------>  $tr corners")
        Log.i(TAG, "POINTS br ------>  $br corners")
        Log.i(TAG, "POINTS bl ------>  $bl corners")

        tl = imagePointToViewPoint(tl)
        tr = imagePointToViewPoint(tr)
        br = imagePointToViewPoint(br)
        bl = imagePointToViewPoint(bl)
        path.reset()
        path.moveTo(tl.x.toFloat(), tl.y.toFloat())
        path.lineTo(tr.x.toFloat(), tr.y.toFloat())
        path.lineTo(br.x.toFloat(), br.y.toFloat())
        path.lineTo(bl.x.toFloat(), bl.y.toFloat())
        path.close()
        invalidate()
    }

    fun onCornersNotDetected() {
        hasDetectedCorners = false
        path.reset()
        invalidate()
    }

    fun onCorners2Crop(corners: Corners?, size: Size?, paperWidth: Int, paperHeight: Int) {
        if (size == null) {
            return
        }

        cropMode = true
        ratioX = if (paperWidth > 0) size.width.div(paperWidth) else 1.0
        ratioY = if (paperHeight > 0) size.height.div(paperHeight) else 1.0
        tl = imagePointToViewPoint(corners?.corners?.get(0) ?: Point(size.width * 0.1, size.height * 0.1))
        tr = imagePointToViewPoint(corners?.corners?.get(1) ?: Point(size.width * 0.9, size.height * 0.1))
        br = imagePointToViewPoint(corners?.corners?.get(2) ?: Point(size.width * 0.9, size.height * 0.9))
        bl = imagePointToViewPoint(corners?.corners?.get(3) ?: Point(size.width * 0.1, size.height * 0.9))
        movePoints()
    }

    fun getCorners2Crop(): List<Point> {
        val imagePoints = listOf(tl, tr, br, bl)
            .map(::viewPointToImagePoint)
            .map(::clampImagePoint)
        val sortedPoints = sortImagePoints(imagePoints)

        Log.i(TAG, "CROP image points tl=${sortedPoints[0]} tr=${sortedPoints[1]} br=${sortedPoints[2]} bl=${sortedPoints[3]}")
        return sortedPoints
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)

        if (!cropMode) {
            drawAlignmentGuides(canvas)
        }

        rectPaint.color = Color.WHITE
        rectPaint.strokeWidth = 6F
        rectPaint.style = Paint.Style.STROKE
        canvas.drawPath(path, rectPaint)

        rectPaint.color = Color.argb(128, 255, 255, 255)
        rectPaint.strokeWidth = 0F
        rectPaint.style = Paint.Style.FILL
        canvas.drawPath(path, rectPaint)

        if (cropMode) {
            canvas.drawCircle(tl.x.toFloat(), tl.y.toFloat(), 20F, circlePaint)
            canvas.drawCircle(tr.x.toFloat(), tr.y.toFloat(), 20F, circlePaint)
            canvas.drawCircle(bl.x.toFloat(), bl.y.toFloat(), 20F, circlePaint)
            canvas.drawCircle(br.x.toFloat(), br.y.toFloat(), 20F, circlePaint)
            drawMagnifier(canvas)
        }
    }

    override fun onTouchEvent(event: MotionEvent?): Boolean {

        if (!cropMode) {
            return false
        }
        when (event?.action) {
            MotionEvent.ACTION_DOWN -> {
                latestDownX = event.x
                latestDownY = event.y
                calculatePoint2Move(event.x, event.y)
                isDraggingCorner = true
                invalidate()
            }
            MotionEvent.ACTION_MOVE -> {
                point2Move.x = (event.x - latestDownX) + point2Move.x
                point2Move.y = (event.y - latestDownY) + point2Move.y
                clampViewPoint(point2Move)
                movePoints()
                latestDownY = event.y
                latestDownX = event.x
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                isDraggingCorner = false
                invalidate()
            }
        }
        return true
    }

    private fun calculatePoint2Move(downX: Float, downY: Float) {
        val points = listOf(tl, tr, br, bl)
        point2Move = points.minByOrNull {
            val dx = it.x - downX
            val dy = it.y - downY
            (dx * dx) + (dy * dy)
        }
            ?: tl
    }

    private fun movePoints() {
        path.reset()
        path.moveTo(tl.x.toFloat(), tl.y.toFloat())
        path.lineTo(tr.x.toFloat(), tr.y.toFloat())
        path.lineTo(br.x.toFloat(), br.y.toFloat())
        path.lineTo(bl.x.toFloat(), bl.y.toFloat())
        path.close()
        invalidate()
    }

    private fun drawMagnifier(canvas: Canvas) {
        val bitmap = previewBitmap ?: return
        if (!isDraggingCorner || measuredWidth <= 0 || measuredHeight <= 0) {
            return
        }

        val density = resources.displayMetrics.density
        val size = 132F * density
        val marginTop = 96F * density
        val left = ((measuredWidth - size) / 2F).coerceAtLeast(16F * density)
        val top = marginTop.coerceAtMost(measuredHeight - size - (24F * density))
        val dstRect = RectF(left, top, left + size, top + size)

        val bitmapScaleX = bitmap.width.toFloat() / measuredWidth.toFloat()
        val bitmapScaleY = bitmap.height.toFloat() / measuredHeight.toFloat()
        val focusX = point2Move.x.toFloat().coerceIn(0F, measuredWidth.toFloat())
        val focusY = point2Move.y.toFloat().coerceIn(0F, measuredHeight.toFloat())
        val mappedX = focusX * bitmapScaleX
        val mappedY = focusY * bitmapScaleY

        val srcHalfWidth = (26F * density * bitmapScaleX).toInt().coerceAtLeast(18)
        val srcHalfHeight = (26F * density * bitmapScaleY).toInt().coerceAtLeast(18)
        val srcRect = Rect(
            (mappedX - srcHalfWidth).toInt().coerceAtLeast(0),
            (mappedY - srcHalfHeight).toInt().coerceAtLeast(0),
            (mappedX + srcHalfWidth).toInt().coerceAtMost(bitmap.width),
            (mappedY + srcHalfHeight).toInt().coerceAtMost(bitmap.height)
        )

        canvas.drawRoundRect(dstRect, 20F * density, 20F * density, magnifierShadowPaint)
        canvas.drawBitmap(bitmap, srcRect, dstRect, null)
        canvas.drawRoundRect(dstRect, 20F * density, 20F * density, magnifierFramePaint)

        val centerX = dstRect.centerX()
        val centerY = dstRect.centerY()
        canvas.drawLine(dstRect.left, centerY, dstRect.right, centerY, magnifierCrosshairPaint)
        canvas.drawLine(centerX, dstRect.top, centerX, dstRect.bottom, magnifierCrosshairPaint)
        canvas.drawCircle(centerX, centerY, 8F * density, magnifierCrosshairPaint)
    }

    private fun drawAlignmentGuides(canvas: Canvas) {
        if (measuredWidth <= 0 || measuredHeight <= 0) {
            return
        }

        val density = resources.displayMetrics.density
        val centerX = measuredWidth / 2F
        val centerY = measuredHeight / 2F
        val horizontalReady = hasDetectedCorners && isHorizontallyAligned() && isCenteredVertically()
        val verticalReady = hasDetectedCorners && isVerticallyAligned() && isCenteredHorizontally()
        val overallReady = horizontalReady && verticalReady

        val horizontalPaint = when {
            horizontalReady -> guideReadyPaint
            hasDetectedCorners -> guideWarnPaint
            else -> guideLinePaint
        }
        val verticalPaint = when {
            verticalReady -> guideReadyPaint
            hasDetectedCorners -> guideWarnPaint
            else -> guideLinePaint
        }

        val horizontalHalf = 92F * density
        val verticalHalf = 132F * density
        val arrowSize = 12F * density

        drawArrowLine(
            canvas = canvas,
            startX = centerX - horizontalHalf,
            startY = centerY,
            endX = centerX + horizontalHalf,
            endY = centerY,
            paint = horizontalPaint,
            arrowSize = arrowSize
        )
        drawArrowLine(
            canvas = canvas,
            startX = centerX,
            startY = centerY - verticalHalf,
            endX = centerX,
            endY = centerY + verticalHalf,
            paint = verticalPaint,
            arrowSize = arrowSize
        )

        canvas.drawCircle(centerX, centerY, 7F * density, guideCenterPaint)

        if (hasDetectedCorners) {
            val documentCenterX = documentCenterX()
            val documentCenterY = documentCenterY()
            val centerPaint = if (overallReady) guideReadyPaint else guideWarnPaint
            canvas.drawCircle(documentCenterX, documentCenterY, 10F * density, centerPaint)
        }

        drawGuideBadge(
            canvas = canvas,
            centerX = centerX - (74F * density),
            top = 30F * density,
            label = "Horizontal",
            isReady = horizontalReady,
            density = density
        )
        drawGuideBadge(
            canvas = canvas,
            centerX = centerX + (74F * density),
            top = 30F * density,
            label = "Vertical",
            isReady = verticalReady,
            density = density
        )
        drawStatusBadge(
            canvas = canvas,
            centerX = centerX,
            top = 72F * density,
            label = currentGuidanceLabel(),
            isReady = overallReady,
            density = density
        )
    }

    private fun drawArrowLine(
        canvas: Canvas,
        startX: Float,
        startY: Float,
        endX: Float,
        endY: Float,
        paint: Paint,
        arrowSize: Float
    ) {
        canvas.drawLine(startX, startY, endX, endY, paint)

        if (startY == endY) {
            canvas.drawLine(startX, startY, startX + arrowSize, startY - arrowSize, paint)
            canvas.drawLine(startX, startY, startX + arrowSize, startY + arrowSize, paint)
            canvas.drawLine(endX, endY, endX - arrowSize, endY - arrowSize, paint)
            canvas.drawLine(endX, endY, endX - arrowSize, endY + arrowSize, paint)
            return
        }

        canvas.drawLine(startX, startY, startX - arrowSize, startY + arrowSize, paint)
        canvas.drawLine(startX, startY, startX + arrowSize, startY + arrowSize, paint)
        canvas.drawLine(endX, endY, endX - arrowSize, endY - arrowSize, paint)
        canvas.drawLine(endX, endY, endX + arrowSize, endY - arrowSize, paint)
    }

    private fun drawGuideBadge(
        canvas: Canvas,
        centerX: Float,
        top: Float,
        label: String,
        isReady: Boolean,
        density: Float
    ) {
        val badgeWidth = 112F * density
        val badgeHeight = 34F * density
        val rect = RectF(
            centerX - badgeWidth / 2F,
            top,
            centerX + badgeWidth / 2F,
            top + badgeHeight
        )

        guideBadgeFillPaint.color = if (isReady) {
            Color.argb(190, 20, 83, 45)
        } else {
            Color.argb(170, 15, 23, 42)
        }
        guideBadgeStrokePaint.color = if (isReady) {
            Color.argb(235, 34, 197, 94)
        } else {
            Color.argb(185, 191, 219, 254)
        }
        guideTextPaint.textSize = 13F * density

        canvas.drawRoundRect(rect, 18F * density, 18F * density, guideBadgeFillPaint)
        canvas.drawRoundRect(rect, 18F * density, 18F * density, guideBadgeStrokePaint)
        canvas.drawText(label, rect.centerX(), rect.centerY() + (4F * density), guideTextPaint)
    }

    private fun drawStatusBadge(
        canvas: Canvas,
        centerX: Float,
        top: Float,
        label: String,
        isReady: Boolean,
        density: Float
    ) {
        val badgeWidth = 220F * density
        val badgeHeight = 38F * density
        val rect = RectF(
            centerX - badgeWidth / 2F,
            top,
            centerX + badgeWidth / 2F,
            top + badgeHeight
        )

        guideBadgeFillPaint.color = if (isReady) {
            Color.argb(210, 20, 83, 45)
        } else {
            Color.argb(190, 7, 14, 28)
        }
        guideBadgeStrokePaint.color = if (isReady) {
            Color.argb(235, 34, 197, 94)
        } else {
            Color.argb(220, 245, 158, 11)
        }
        guideTextPaint.textSize = 14F * density

        canvas.drawRoundRect(rect, 20F * density, 20F * density, guideBadgeFillPaint)
        canvas.drawRoundRect(rect, 20F * density, 20F * density, guideBadgeStrokePaint)
        canvas.drawText(label, rect.centerX(), rect.centerY() + (5F * density), guideTextPaint)
    }

    private fun currentGuidanceLabel(): String {
        if (!hasDetectedCorners) {
            return "Busca la hoja"
        }

        if (!isCenteredHorizontally() || !isCenteredVertically()) {
            return "Centra la hoja"
        }

        if (!isHorizontallyAligned() || !isVerticallyAligned()) {
            return "Endereza la hoja"
        }

        return "Hoja alineada"
    }

    private fun isCenteredHorizontally(): Boolean {
        return abs(documentCenterX() - (measuredWidth / 2F)) <= measuredWidth * 0.07F
    }

    private fun isCenteredVertically(): Boolean {
        return abs(documentCenterY() - (measuredHeight / 2F)) <= measuredHeight * 0.08F
    }

    private fun isHorizontallyAligned(): Boolean {
        val topDeviation = abs(normalizeHorizontalAngle(angleBetween(tl, tr)))
        val bottomDeviation = abs(normalizeHorizontalAngle(angleBetween(bl, br)))
        return max(topDeviation, bottomDeviation) <= 4.5
    }

    private fun isVerticallyAligned(): Boolean {
        val leftDeviation = verticalDeviation(angleBetween(tl, bl))
        val rightDeviation = verticalDeviation(angleBetween(tr, br))
        return max(leftDeviation, rightDeviation) <= 6.0
    }

    private fun angleBetween(from: Point, to: Point): Double {
        return Math.toDegrees(atan2(to.y - from.y, to.x - from.x))
    }

    private fun normalizeHorizontalAngle(angle: Double): Double {
        var normalized = angle
        while (normalized > 90.0) {
            normalized -= 180.0
        }
        while (normalized < -90.0) {
            normalized += 180.0
        }
        return normalized
    }

    private fun verticalDeviation(angle: Double): Double {
        return abs(abs(normalizeHorizontalAngle(angle)) - 90.0)
    }

    private fun documentCenterX(): Float {
        return ((tl.x + tr.x + br.x + bl.x) / 4.0).toFloat()
    }

    private fun documentCenterY(): Float {
        return ((tl.y + tr.y + br.y + bl.y) / 4.0).toFloat()
    }


    private fun imagePointToViewPoint(point: Point): Point {
        return Point(point.x.div(ratioX), point.y.div(ratioY))
    }

    private fun viewPointToImagePoint(point: Point): Point {
        return Point(point.x.times(ratioX), point.y.times(ratioY))
    }

    private fun clampViewPoint(point: Point) {
        point.x = point.x.coerceIn(0.0, measuredWidth.toDouble())
        point.y = point.y.coerceIn(0.0, measuredHeight.toDouble())
    }

    private fun clampImagePoint(point: Point): Point {
        val maxX = measuredWidth.toDouble().times(ratioX)
        val maxY = measuredHeight.toDouble().times(ratioY)
        return Point(
            point.x.coerceIn(0.0, maxX),
            point.y.coerceIn(0.0, maxY)
        )
    }

    private fun sortImagePoints(points: List<Point>): List<Point> {
        if (points.size != 4) {
            return points
        }

        val topLeft = points.minByOrNull { it.x + it.y } ?: points[0]
        val topRight = points.minByOrNull { it.y - it.x } ?: points[1]
        val bottomRight = points.maxByOrNull { it.x + it.y } ?: points[2]
        val bottomLeft = points.maxByOrNull { it.y - it.x } ?: points[3]

        return listOf(topLeft, topRight, bottomRight, bottomLeft)
    }
}
