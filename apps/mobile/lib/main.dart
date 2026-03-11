import 'package:flutter/widgets.dart';

import 'src/app/evalio_app.dart';
import 'src/core/config/app_config.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final config = await AppConfig.load();
  runApp(EvalioApp(config: config));
}
