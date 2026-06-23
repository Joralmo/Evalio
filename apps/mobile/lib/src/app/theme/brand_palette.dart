import 'package:flutter/material.dart';

@immutable
class BrandPalette {
  const BrandPalette({
    required this.isDark,
    required this.backgroundTop,
    required this.backgroundMiddle,
    required this.backgroundBottom,
    required this.heroStart,
    required this.heroEnd,
    required this.card,
    required this.cardMuted,
    required this.field,
    required this.border,
    required this.borderStrong,
    required this.primary,
    required this.primaryHover,
    required this.primarySoftText,
    required this.textPrimary,
    required this.textSecondary,
    required this.textMuted,
    required this.success,
    required this.warning,
    required this.warningSurface,
    required this.warningText,
    required this.danger,
    required this.dangerSurface,
    required this.dangerText,
    required this.chipSurface,
    required this.chipBorder,
    required this.cardShadow,
  });

  final bool isDark;
  final Color backgroundTop;
  final Color backgroundMiddle;
  final Color backgroundBottom;
  final Color heroStart;
  final Color heroEnd;
  final Color card;
  final Color cardMuted;
  final Color field;
  final Color border;
  final Color borderStrong;
  final Color primary;
  final Color primaryHover;
  final Color primarySoftText;
  final Color textPrimary;
  final Color textSecondary;
  final Color textMuted;
  final Color success;
  final Color warning;
  final Color warningSurface;
  final Color warningText;
  final Color danger;
  final Color dangerSurface;
  final Color dangerText;
  final Color chipSurface;
  final Color chipBorder;
  final Color cardShadow;

  static const dark = BrandPalette(
    isDark: true,
    backgroundTop: Color(0xFF04101D),
    backgroundMiddle: Color(0xFF081525),
    backgroundBottom: Color(0xFF06111C),
    heroStart: Color(0xFF0E223A),
    heroEnd: Color(0xFF132943),
    card: Color(0xFF0D1A2C),
    cardMuted: Color(0xFF10243B),
    field: Color(0xFF102036),
    border: Color(0xFF274363),
    borderStrong: Color(0xFF30517D),
    primary: Color(0xFF4C8BF7),
    primaryHover: Color(0xFF3B78DE),
    primarySoftText: Color(0xFFBFDBFE),
    textPrimary: Colors.white,
    textSecondary: Color(0xFFCBD5E1),
    textMuted: Color(0xFF94A3B8),
    success: Color(0xFF34D399),
    warning: Color(0xFFF59E0B),
    warningSurface: Color(0xFF3A1B16),
    warningText: Color(0xFFFDE68A),
    danger: Color(0xFFF87171),
    dangerSurface: Color(0xFF34191B),
    dangerText: Color(0xFFFECACA),
    chipSurface: Color(0xFF12263D),
    chipBorder: Color(0xFF274363),
    cardShadow: Color(0x1F60A5FA),
  );

  static const light = BrandPalette(
    isDark: false,
    backgroundTop: Color(0xFFF4F8FF),
    backgroundMiddle: Color(0xFFEBF2FF),
    backgroundBottom: Color(0xFFF9FBFF),
    heroStart: Color(0xFFDCE9FF),
    heroEnd: Color(0xFFF4F8FF),
    card: Colors.white,
    cardMuted: Color(0xFFF3F7FF),
    field: Colors.white,
    border: Color(0xFFCBD9EE),
    borderStrong: Color(0xFFAFC4E5),
    primary: Color(0xFF4C8BF7),
    primaryHover: Color(0xFF3B78DE),
    primarySoftText: Color(0xFF1D4ED8),
    textPrimary: Color(0xFF0F172A),
    textSecondary: Color(0xFF334155),
    textMuted: Color(0xFF64748B),
    success: Color(0xFF10B981),
    warning: Color(0xFFD97706),
    warningSurface: Color(0xFFFFF7E6),
    warningText: Color(0xFF9A6700),
    danger: Color(0xFFDC2626),
    dangerSurface: Color(0xFFFFF1F2),
    dangerText: Color(0xFFB91C1C),
    chipSurface: Color(0xFFEDF4FF),
    chipBorder: Color(0xFFC8D8EE),
    cardShadow: Color(0x14325D9B),
  );

  static BrandPalette of(BuildContext context) {
    return Theme.of(context).brightness == Brightness.dark ? dark : light;
  }
}
