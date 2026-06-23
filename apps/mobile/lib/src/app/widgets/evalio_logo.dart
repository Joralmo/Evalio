import 'package:flutter/material.dart';

class EvalioLogo extends StatelessWidget {
  const EvalioLogo({
    this.size = 48,
    this.radius,
    super.key,
  });

  final double size;
  final double? radius;

  @override
  Widget build(BuildContext context) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(radius ?? size * 0.24),
      child: Image.asset(
        'assets/branding/evalio-app-icon-1024.png',
        width: size,
        height: size,
        fit: BoxFit.cover,
      ),
    );
  }
}
