import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/src/app/evalio_app.dart';
import 'package:mobile/src/core/config/app_config.dart';

void main() {
  testWidgets('renders Evalio login scaffold', (WidgetTester tester) async {
    SharedPreferences.setMockInitialValues(const <String, Object>{});

    await tester.pumpWidget(
      const EvalioApp(
        config: AppConfig(
          environment: 'test',
          apiBaseUrl: 'http://127.0.0.1:3001/api',
          omrServiceBaseUrl: 'http://127.0.0.1:8000',
          forceRawOmrAnalysis: false,
          source: 'test',
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Evalio'), findsOneWidget);
    expect(find.text('Entrar a Evalio'), findsOneWidget);
    expect(find.text('Correo electrónico'), findsOneWidget);
  });
}
