# Evalio Mobile

Base Flutter para Android primero dentro del monorepo de Evalio.

## Estructura

```txt
lib/
  main.dart
  src/
    app/
      evalio_app.dart
      theme/
    core/
      config/
      http/
      storage/
    features/
      auth/
        application/
        data/
        domain/
        presentation/
      home/
        presentation/
```

## Entornos

La app usa `--dart-define-from-file` con archivos `.env` simples:

- `.env.local`
- `.env.prod`

Valores esperados:

- `APP_ENV`
- `API_BASE_URL`

## Ejecutar en Android local

Para emulador Android, el backend local de la maquina host se expone normalmente como `10.0.2.2`.

```bash
cd apps/mobile
flutter pub get
flutter run --dart-define-from-file=.env.local
```

Tambien puedes usar los scripts del monorepo desde la raiz:

```bash
MOBILE_ENV=local pnpm run mobile:run
MOBILE_ENV=local pnpm run mobile:apk
MOBILE_ENV=prod pnpm run mobile:aab
```

## Validar

```bash
cd apps/mobile
flutter analyze
flutter test
```

## Estado actual

- login con JWT
- persistencia simple del token
- cliente HTTP base
- restauracion de sesion via `/auth/me`
- pantalla home inicial
- listado y seleccion de examenes disponibles para escaneo

Siguiente paso natural: examenes activos, cola offline y flujo de escaneo OMR.
