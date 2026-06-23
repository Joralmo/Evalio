import 'package:flutter/material.dart';

import '../../../app/theme/brand_palette.dart';
import '../../../app/theme/theme_controller.dart';
import '../../../app/widgets/evalio_logo.dart';
import '../application/auth_controller.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({
    required this.authController,
    required this.themeController,
    super.key,
  });

  final AuthController authController;
  final ThemeController themeController;

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final formState = _formKey.currentState;
    if (formState == null || !formState.validate()) {
      return;
    }

    FocusScope.of(context).unfocus();
    await widget.authController.login(
      email: _emailController.text,
      password: _passwordController.text,
    );
  }

  InputDecoration _inputDecoration({
    required String label,
    required String hint,
    required IconData icon,
    required BrandPalette palette,
  }) {
    return InputDecoration(
      labelText: label,
      hintText: hint,
      prefixIcon: Icon(icon, color: palette.textMuted),
      labelStyle: TextStyle(color: palette.textSecondary),
      hintStyle: TextStyle(color: palette.textMuted),
      filled: true,
      fillColor: palette.field,
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(22),
        borderSide: BorderSide(color: palette.border),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(22),
        borderSide: BorderSide(color: palette.primary, width: 1.4),
      ),
      errorBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(22),
        borderSide: BorderSide(color: palette.danger),
      ),
      focusedErrorBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(22),
        borderSide: BorderSide(color: palette.danger, width: 1.4),
      ),
      contentPadding: const EdgeInsets.symmetric(horizontal: 18, vertical: 18),
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final palette = BrandPalette.of(context);

    return Scaffold(
      backgroundColor: palette.backgroundTop,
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
          child: Stack(
            children: [
              Positioned(
                top: 12,
                right: 12,
                child: IconButton(
                  onPressed: widget.themeController.toggle,
                  tooltip: palette.isDark ? 'Pasar a modo claro' : 'Pasar a modo oscuro',
                  icon: Icon(
                    palette.isDark
                        ? Icons.light_mode_rounded
                        : Icons.dark_mode_rounded,
                    color: palette.textPrimary,
                  ),
                ),
              ),
              Center(
                child: SingleChildScrollView(
                  padding: const EdgeInsets.fromLTRB(20, 20, 20, 28),
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 460),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                    Container(
                      padding: const EdgeInsets.all(24),
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(32),
                        gradient: LinearGradient(
                          begin: Alignment.topLeft,
                          end: Alignment.bottomRight,
                          colors: [palette.heroStart, palette.heroEnd],
                        ),
                        border: Border.all(color: palette.primary.withValues(alpha: 0.2)),
                        boxShadow: [
                          BoxShadow(
                            color: palette.cardShadow,
                            blurRadius: 30,
                            offset: const Offset(0, 18),
                          ),
                        ],
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              const EvalioLogo(size: 64),
                              const SizedBox(width: 16),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                        'Evalio',
                                      style: theme.textTheme.headlineMedium
                                          ?.copyWith(
                                            color: palette.textPrimary,
                                            fontWeight: FontWeight.w800,
                                          ),
                                    ),
                                    const SizedBox(height: 6),
                                    Text(
                                          'Accede para revisar evaluaciones, guardar resultados y seguir con tu jornada.',
                                      style: theme.textTheme.bodyLarge
                                          ?.copyWith(
                                            color: palette.textSecondary,
                                            height: 1.45,
                                          ),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 18),
                          const Wrap(
                            spacing: 10,
                            runSpacing: 10,
                            children: [
                              _LoginInfoChip(
                                icon: Icons.assignment_turned_in_outlined,
                                label: 'Revisa hojas',
                              ),
                              _LoginInfoChip(
                                icon: Icons.camera_alt_outlined,
                                label: 'Guarda capturas',
                              ),
                              _LoginInfoChip(
                                icon: Icons.insights_outlined,
                                label: 'Confirma resultados',
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 18),
                    Container(
                      padding: const EdgeInsets.all(24),
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(30),
                        color: palette.card,
                        border: Border.all(color: palette.primary.withValues(alpha: 0.14)),
                      ),
                      child: Form(
                        key: _formKey,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Iniciar sesión',
                              style: theme.textTheme.headlineSmall?.copyWith(
                                color: palette.textPrimary,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                            const SizedBox(height: 8),
                            Text(
                              'Usa tu correo y contraseña para entrar a tu espacio de trabajo.',
                              style: theme.textTheme.bodyLarge?.copyWith(
                                color: palette.textMuted,
                                height: 1.45,
                              ),
                            ),
                            const SizedBox(height: 22),
                            TextFormField(
                              controller: _emailController,
                              keyboardType: TextInputType.emailAddress,
                              textInputAction: TextInputAction.next,
                              autocorrect: false,
                              style: TextStyle(color: palette.textPrimary),
                              decoration: _inputDecoration(
                                label: 'Correo electrónico',
                                hint: 'profesor@colegio.edu',
                                icon: Icons.alternate_email_rounded,
                                palette: palette,
                              ),
                              onChanged: (_) =>
                                  widget.authController.clearError(),
                              validator: (value) {
                                final text = value?.trim() ?? '';
                                if (text.isEmpty) {
                                  return 'Ingresa tu correo.';
                                }
                                if (!text.contains('@') ||
                                    !text.contains('.')) {
                                  return 'Ingresa un correo válido.';
                                }
                                return null;
                              },
                            ),
                            const SizedBox(height: 16),
                            TextFormField(
                              controller: _passwordController,
                              obscureText: true,
                              textInputAction: TextInputAction.done,
                              style: TextStyle(color: palette.textPrimary),
                              decoration: _inputDecoration(
                                label: 'Contraseña',
                                hint: 'Mínimo 8 caracteres',
                                icon: Icons.lock_outline_rounded,
                                palette: palette,
                              ),
                              onChanged: (_) =>
                                  widget.authController.clearError(),
                              onFieldSubmitted: (_) => _submit(),
                              validator: (value) {
                                final text = value ?? '';
                                if (text.isEmpty) {
                                  return 'Ingresa tu contraseña.';
                                }
                                if (text.length < 8) {
                                  return 'La contraseña debe tener al menos 8 caracteres.';
                                }
                                return null;
                              },
                            ),
                            if (widget.authController.errorMessage != null) ...[
                              const SizedBox(height: 16),
                              Container(
                                width: double.infinity,
                                padding: const EdgeInsets.all(16),
                                decoration: BoxDecoration(
                                  color: palette.dangerSurface,
                                  borderRadius: BorderRadius.circular(22),
                                  border: Border.all(
                                    color: palette.danger.withValues(alpha: 0.32),
                                  ),
                                ),
                                child: Text(
                                  widget.authController.errorMessage!,
                                  style: theme.textTheme.bodyMedium?.copyWith(
                                    color: palette.dangerText,
                                    height: 1.4,
                                  ),
                                ),
                              ),
                            ],
                            const SizedBox(height: 22),
                            FilledButton.icon(
                              onPressed: widget.authController.isBusy
                                  ? null
                                  : _submit,
                              style: FilledButton.styleFrom(
                                minimumSize: const Size.fromHeight(58),
                                backgroundColor: palette.primary,
                                disabledBackgroundColor: palette.border,
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(22),
                                ),
                              ),
                              icon: widget.authController.isBusy
                                  ? SizedBox(
                                      width: 18,
                                      height: 18,
                                      child: CircularProgressIndicator(
                                        strokeWidth: 2,
                                        color: palette.textPrimary,
                                      ),
                                    )
                                  : const Icon(Icons.login_rounded),
                              label: Text(
                                widget.authController.isBusy
                                    ? 'Ingresando...'
                                    : 'Entrar a Evalio',
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                      ],
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _LoginInfoChip extends StatelessWidget {
  const _LoginInfoChip({
    required this.icon,
    required this.label,
  });

  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) {
    final palette = BrandPalette.of(context);

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
      decoration: BoxDecoration(
        color: palette.chipSurface,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: palette.chipBorder),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 16, color: palette.primary),
          const SizedBox(width: 8),
          Text(
            label,
            style: Theme.of(context).textTheme.bodySmall?.copyWith(
              color: palette.isDark ? const Color(0xFFE2E8F0) : palette.textSecondary,
              fontWeight: FontWeight.w700,
            ),
          ),
        ],
      ),
    );
  }
}
