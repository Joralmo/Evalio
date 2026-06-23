# Evalio

Monorepo de Evalio, una plataforma OMR para crear examenes, generar hojas por estudiante, escanearlas desde mobile y centralizar scoring, revision y resultados en backend.

## Stack

- `apps/front`: Next.js 16 + TypeScript + Tailwind
- `apps/back`: NestJS + Prisma + PostgreSQL
- `apps/mobile`: Flutter
- despliegue web/backend: Railway

## Requisitos

- Node.js 22
- `pnpm`
- Flutter instalado y disponible en `PATH`
- PostgreSQL local o remoto
- Podman opcional para levantar PostgreSQL local con el compose del proyecto

## Estructura

```txt
Evalio/
  apps/
    front/
    back/
    mobile/
  package.json
  README.md
  agent.md
```

## Variables de entorno

### Front

Archivo base: [`apps/front/.env.example`](/Volumes/JoralmoProSSD500/Documents/Proyectos/Evalio/apps/front/.env.example)

Crear:

```bash
cp apps/front/.env.example apps/front/.env.local
```

Variables:

- `NEXT_PUBLIC_API_URL`: URL publica del backend con sufijo `/api`

Ejemplos:

- local: `http://localhost:3001/api`
- Railway: `https://<tu-servicio-back>.up.railway.app/api`

### Back

Archivo base: [`apps/back/.env.example`](/Volumes/JoralmoProSSD500/Documents/Proyectos/Evalio/apps/back/.env.example)

Crear:

```bash
cp apps/back/.env.example apps/back/.env
```

Variables obligatorias:

- `NODE_ENV`
- `PORT`
- `API_PREFIX`
- `CORS_ORIGIN`
- `CORS_CREDENTIALS`
- `STORAGE_PROVIDER`
- `LOCAL_STORAGE_BASE_PATH`
- `JWT_SECRET`
- `JWT_EXPIRES_IN`
- `BCRYPT_SALT_ROUNDS`
- `DATABASE_URL`

Notas:

- `DATABASE_URL` debe apuntar a PostgreSQL local o Railway Postgres.
- `STORAGE_PROVIDER` hoy soporta `local`.
- `LOCAL_STORAGE_BASE_PATH` define donde se guardan uploads de la versión inicial.
- `CORS_ORIGIN` acepta una o varias URLs separadas por coma.

### Mobile

Archivos usados por Flutter:

- `apps/mobile/.env.local` para desarrollo local. No se versiona.
- [`apps/mobile/.env.prod`](/Volumes/JoralmoProSSD500/Documents/Proyectos/Evalio/apps/mobile/.env.prod) para endpoints públicos de producción.

Variables:

- `APP_ENV`
- `API_BASE_URL`
- `OMR_SERVICE_BASE_URL`
- `FORCE_RAW_OMR_ANALYSIS`

Para emulador Android local, usa `http://10.0.2.2:3001/api`.

## Inicio rapido local

### 1. Seleccionar Node 22

```bash
nvm use 22
```

### 2. Instalar dependencias

```bash
pnpm install
pnpm run setup
```

`pnpm install` instala dependencias raiz. `pnpm run setup` instala `apps/front`, `apps/back` y dependencias de Flutter.

### 3. Preparar variables

```bash
cp apps/front/.env.example apps/front/.env.local
cp apps/back/.env.example apps/back/.env
```

### 4. Levantar PostgreSQL local

Con Podman:

```bash
cd apps/back/docker/postgres
podman compose up -d
```

### 5. Aplicar Prisma

```bash
cd /Volumes/JoralmoProSSD500/Documents/Proyectos/Evalio
pnpm run prisma:generate
pnpm run prisma:migrate
```

### 6. Crear usuario de prueba opcional

```bash
EVALIO_SEED_EMAIL=<correo> \
EVALIO_SEED_PASSWORD=<clave-temporal> \
pnpm --dir apps/back run seed:temp-user
```

No guardes credenciales reales en el repositorio. Define `EVALIO_SEED_EMAIL`
y `EVALIO_SEED_PASSWORD` solo en tu shell local o en el gestor de variables del
entorno correspondiente.

### 7. Correr front y back

```bash
pnpm run dev
```

Servicios:

- front: `http://localhost:3000`
- back: `http://localhost:3001/api`

### 8. Correr mobile

```bash
MOBILE_ENV=local pnpm run mobile:run
```

## Scripts utiles

- `pnpm run dev`: front y back al tiempo
- `pnpm run dev:front`
- `pnpm run dev:back`
- `pnpm run build`
- `pnpm run lint`
- `pnpm run prisma:generate`
- `pnpm run prisma:migrate`
- `pnpm run prisma:studio`
- `MOBILE_ENV=local pnpm run mobile:run`
- `MOBILE_ENV=local pnpm run mobile:apk`
- `MOBILE_ENV=prod pnpm run mobile:aab`

## Railway

Evalio despliega `front` y `back` como servicios separados.

### Servicio back

- directorio: `apps/back`
- archivo: [`apps/back/railway.json`](/Volumes/JoralmoProSSD500/Documents/Proyectos/Evalio/apps/back/railway.json)
- variables minimas:
  - `NODE_ENV=production`
  - `PORT` la inyecta Railway
  - `API_PREFIX=api`
  - `CORS_ORIGIN=https://<tu-front>.up.railway.app`
  - `CORS_CREDENTIALS=false`
  - `JWT_SECRET=<secreto-fuerte>`
  - `JWT_EXPIRES_IN=1d`
  - `BCRYPT_SALT_ROUNDS=12`
  - `STORAGE_PROVIDER=local`
  - `LOCAL_STORAGE_BASE_PATH=uploads`
  - `DATABASE_URL=<Railway Postgres URL>`

### Servicio front

- directorio: `apps/front`
- archivo: [`apps/front/railway.json`](/Volumes/JoralmoProSSD500/Documents/Proyectos/Evalio/apps/front/railway.json)
- variables minimas:
  - `NEXT_PUBLIC_API_URL=https://<tu-back>.up.railway.app/api`
  - `PORT` la inyecta Railway

### Base de datos

- crea un servicio PostgreSQL en Railway
- conecta su `DATABASE_URL` al servicio `back`
- ejecuta migraciones antes o durante el primer deploy

## Mobile

La app movil usa `--dart-define-from-file`.

Ejemplos:

```bash
cd apps/mobile
flutter run --dart-define-from-file=.env.local
flutter build apk --dart-define-from-file=.env.local
flutter build appbundle --dart-define-from-file=.env.prod
```

Desde la raiz:

```bash
MOBILE_ENV=local pnpm run mobile:run
MOBILE_ENV=local pnpm run mobile:apk
MOBILE_ENV=prod pnpm run mobile:aab
```

## Notas operativas

- El backend es la fuente de verdad para scoring, estado y auditoria.
- La versión inicial guarda archivos localmente en `apps/back/uploads/`.
- Si Prisma falla al regenerar engines en tu maquina, revisa permisos de cache y conectividad.
- Si Flutter en macOS falla por licencia, corre `sudo xcodebuild -license`.
