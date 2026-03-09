import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/src/app/evalio_app.dart';

void main() {
  testWidgets('renders Evalio login scaffold', (WidgetTester tester) async {
    SharedPreferences.setMockInitialValues(const <String, Object>{});

    await tester.pumpWidget(const EvalioApp());
    await tester.pumpAndSettle();

    expect(find.text('Evalio Mobile'), findsOneWidget);
    expect(find.text('Entrar a Evalio'), findsOneWidget);
    expect(find.text('Correo electronico'), findsOneWidget);
  });
}
