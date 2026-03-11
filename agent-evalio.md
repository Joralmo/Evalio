# agent.md — Evalio
## Contexto técnico y operativo para agentes de código (Codex)

> Este archivo define el contexto del proyecto **Evalio** para asistentes de código, agentes autónomos, Codex o cualquier herramienta que vaya a generar, refactorizar o extender código dentro del repositorio.
>
> Objetivo: evitar prompts ambiguos, decisiones inconsistentes, sobreingeniería innecesaria y desviaciones del alcance real del producto.

---

## 1. Identidad del proyecto

**Nombre:** Evalio  
**Tipo de producto:** plataforma OMR para calificación de exámenes de selección múltiple  
**Stack principal:** Next.js + NestJS + Flutter + Prisma + PostgreSQL  
**Arquitectura del repositorio:** monorepo  
**Objetivo de despliegue backend/web:** Railway  
**Objetivo mobile:** Android primero, iOS después si aplica

---

## 2. Qué es Evalio

Evalio es una plataforma para crear exámenes de selección múltiple, generar hojas de respuesta imprimibles, escanear dichas hojas desde una app móvil y publicar automáticamente la calificación en un dashboard web.

### Flujo funcional principal
1. El profesor crea un examen desde el panel web.
2. Define número de preguntas y respuestas correctas.
3. El sistema genera hojas OMR imprimibles por estudiante.
4. El estudiante responde físicamente en la hoja.
5. El profesor escanea cada hoja desde la app móvil.
6. El sistema identifica la hoja, interpreta respuestas y calcula la nota.
7. El backend persiste el resultado.
8. El panel web muestra notas, estados y revisiones.

---

## 3. Verdad técnica crítica del proyecto

Este producto **no es un CRUD con cámara**.

El núcleo de valor está en:

- robustez del formato OMR
- calidad del pipeline de escaneo
- trazabilidad del resultado
- revisión manual cuando el reconocimiento es ambiguo
- sincronización confiable entre móvil y backend

### Regla clave
No tomar decisiones que optimicen solo UI o velocidad de desarrollo sacrificando la confiabilidad del motor OMR.

### Principio rector
Cuando haya conflicto entre:
- diseño bonito
- y lectura robusta

siempre gana la lectura robusta.

### Regla operativa de procesamiento
- La app mobile debe conocer de primera mano las respuestas correctas del examen activo antes de intentar calificar.
- La app mobile debe intentar primero la lectura OMR local y una calificación preliminar en el dispositivo.
- Solo si la lectura local, la verificación o la calificación no alcanzan un nivel suficiente de confianza, se debe delegar el procesamiento al backend.
- El backend sigue siendo la fuente de verdad para el estado persistido, la nota final confirmada y la trazabilidad.
- No asumir envío automático al backend por defecto: primero lectura local, después decisión de sincronización.

---

## 4. Alcance del MVP

El MVP debe enfocarse en resolver bien un solo flujo:

### Web
- autenticación
- cursos
- estudiantes
- exámenes
- answer key
- generación de hojas
- dashboard de resultados
- revisión manual básica

### Backend
- auth
- CRUDs base
- generación de hojas
- persistencia de escaneos
- cálculo de notas
- control de duplicados
- realtime para dashboard

### Mobile
- login
- descarga de exámenes activos
- descarga de answer keys del examen activo
- escaneo de hoja
- detección de documento
- corrección de perspectiva
- lectura local de respuestas
- verificación/calificación preliminar en dispositivo
- lectura de identificadores
- envío online/offline solo despues de la verificación local o por decision del usuario
- estado local de sincronización

### Fuera del MVP
No implementar todavía:
- varios formatos de hoja
- preguntas abiertas
- analítica avanzada
- multi-tenant complejo con permisos finos
- IA generativa para preguntas
- LMS completo
- portal de estudiante
- soporte institucional avanzado
- iOS como prioridad inicial si Android no está maduro
- reconocimiento dependiente de OCR manuscrito

---

## 5. Restricciones funcionales del MVP

Para evitar sabotear el proyecto, el MVP se limita a:

- exámenes de selección múltiple
- una sola respuesta correcta por pregunta
- plantillas fijas y controladas
- cantidad de preguntas predefinida: 20, 30 o 50
- opciones por pregunta: 4 o 5
- identificación principal por código estructurado, no por nombre escrito a mano
- revisión manual para casos ambiguos
- un primer layout OMR estable antes de intentar variantes

---

## 6. Decisiones arquitectónicas obligatorias

## 6.1 Monorepo
El proyecto se organiza como monorepo con apps separadas.

Estructura objetivo:

```txt
Evalio/
  apps/
    front/
      railway.json
    back/
      railway.json
    mobile/
  package.json
  README.md
  agent.md
```

### Regla
No introducir múltiples repositorios mientras no exista una razón operativa fuerte.

---

## 6.2 Frontend web
**Framework:** Next.js  
**Lenguaje:** TypeScript  
**Objetivo:** dashboard del profesor y administración académica

### Responsabilidades
- login
- gestión académica
- creación de exámenes
- definición de answer keys
- generación y descarga de hojas
- resultados
- revisión manual
- filtros y exportaciones

### Preferencias técnicas
- App Router
- TypeScript estricto
- ESLint
- Prettier
- Tailwind CSS
- componentes reutilizables
- React Query o SWR para consumo de API
- no lógica de negocio crítica duplicada si ya existe en backend

---

## 6.3 Backend
**Framework:** NestJS  
**Lenguaje:** TypeScript  
**ORM:** Prisma  
**DB:** PostgreSQL

### Responsabilidades
- autenticación
- autorización
- CRUDs académicos
- generación de hojas
- lifecycle de escaneos
- cálculo de puntajes
- auditoría
- revisión manual
- tiempo real
- almacenamiento y referencias a evidencias

### Preferencias técnicas
- módulos por dominio
- DTOs explícitos
- validación con class-validator o zod en límites claros
- servicios delgados pero no anémicos
- controladores sin lógica pesada
- capa de dominio entendible
- Prisma centralizado
- migraciones versionadas
- variables de entorno tipadas

---

## 6.4 Mobile
**Framework:** Flutter  
**Lenguaje:** Dart  
**Objetivo:** captura y lectura de hojas OMR

### Responsabilidades
- autenticación
- descarga de contexto mínimo
- captura desde cámara
- guía visual de escaneo
- prevalidación
- procesamiento local inicial o semilocal
- lectura local prioritaria usando la answer key del examen
- calificación preliminar en dispositivo antes de sincronizar
- cola offline
- sincronización posterior
- visualización de resultado provisional

### Regla crítica
La app móvil debe pensarse para condiciones reales de aula:
- conexión inestable
- baja luz
- fotos apresuradas
- dispositivos de gama media
- sesiones largas de escaneo

---

## 6.5 Persistencia
**Base de datos oficial:** PostgreSQL  
**ORM oficial:** Prisma

No introducir otro ORM.  
No introducir MongoDB.  
No duplicar modelos entre herramientas sin motivo real.

---

## 6.6 Almacenamiento de archivos
El sistema debe poder almacenar:
- PDFs de hojas generadas
- imágenes originales de escaneo
- imágenes corregidas
- posibles archivos de exportación

### Opción recomendada
S3 compatible:
- Cloudflare R2
- AWS S3
- Supabase Storage

### Regla
No almacenar binarios pesados directamente en PostgreSQL.

---

## 7. Arquitectura por dominios

Dominios mínimos del backend:

- Auth
- Users
- Organizations
- Courses
- Students
- Exams
- ExamAnswerKeys
- ExamSheets
- Scans
- ScanAnswers
- Grades
- Reviews
- FileStorage
- Realtime

### Regla
Cada módulo debe tener límites claros.
No mezclar lógica de escaneo con lógica académica general.

---

## 8. Consideraciones no negociables sobre OMR

## 8.1 El reconocimiento debe ser tolerante a errores
Casos a contemplar:
- hoja inclinada
- mala iluminación
- sombras
- desenfoque leve
- impresión con ligeras variaciones
- doble marca
- respuesta en blanco
- marca incompleta
- hoja recortada parcialmente
- duplicados de escaneo

## 8.2 El nombre manuscrito no es identificador confiable
Nunca basar el flujo crítico en OCR de texto escrito a mano.

La identificación principal debe ser por:
- `sheetId`
- `studentId`
- `examId`
- código impreso
- burbujas codificadas
- QR opcional

## 8.3 Debe existir confidence score
Toda lectura debe poder marcar:
- `high`
- `medium`
- `low`

o equivalente numérico.

### Casos de baja confianza
- múltiples marcas
- burbuja tenue
- hoja mal recortada
- documento no alineado correctamente
- identificador incompleto

## 8.4 Debe existir revisión manual
Nunca asumir lectura perfecta al 100%.

El sistema debe permitir:
- revisar imagen
- corregir respuesta
- recalcular nota
- auditar quién corrigió
- dejar trazabilidad del cambio

## 8.5 Guardar evidencia siempre
Persistir como mínimo:
- imagen original
- imagen corregida
- respuestas detectadas
- score
- usuario que escaneó
- fecha/hora
- dispositivo si aplica
- estado del procesamiento

---

## 9. Prioridades reales del proyecto

Orden correcto de importancia:

1. diseño estable de la hoja OMR
2. validación del motor de lectura
3. modelo de datos correcto
4. persistencia y trazabilidad
5. flujo de escaneo y sincronización
6. dashboard web
7. refinamiento UI

### Regla
No priorizar cosmética antes que confiabilidad.

---

## 10. Reglas para prompts futuros al agente

Cuando el usuario pida cambios o implementación, el agente debe:

1. respetar la arquitectura monorepo
2. no mover carpetas arbitrariamente
3. no introducir dependencias grandes sin justificar
4. no inventar módulos fuera del dominio
5. no romper el contrato entre front, back y mobile
6. no agregar abstracciones “enterprise” vacías
7. mantener naming consistente
8. producir código ejecutable, no pseudo-código salvo que se pida
9. explicar supuestos importantes cuando falte contexto
10. priorizar MVP funcional sobre arquitectura ornamental

### Si hay ambigüedad
El agente debe:
- asumir una solución simple y razonable
- dejar comentarios `TODO` solo cuando de verdad falte definición
- no congelarse pidiendo 20 aclaraciones innecesarias

---

## 11. Qué NO debe hacer el agente

- no cambiar el stack principal
- no migrar a Turborepo/Nx sin que se solicite
- no añadir microservicios
- no partir el backend en múltiples servicios
- no introducir GraphQL si no fue pedido
- no meter Docker obligatorio si no aporta al momento actual
- no crear sistemas de permisos complejos sin caso real
- no sobreoptimizar para multi-tenant extremo en el MVP
- no depender de OCR manuscrito
- no asumir que las imágenes de escaneo son perfectas
- no duplicar lógica crítica de calificación entre front y back
- no implementar lógica de scoring escondida solo en mobile
- no acoplar el front a estructuras internas de Prisma
- no inventar diseños visuales innecesarios cuando el prompt sea backend
- no reemplazar Railway por otra plataforma salvo instrucción explícita

---

## 12. Convenciones de calidad

## 12.1 Código
- TypeScript estricto en front y back
- Dart limpio y modular en mobile
- nombres de variables claros
- evitar funciones gigantes
- errores manejados explícitamente
- logs útiles pero no ruidosos
- sin comentarios obvios o basura

## 12.2 Commits mentales / entregables
Cuando el agente proponga una implementación, debe preferir entregables coherentes como:
- scaffold completo
- módulo funcional
- endpoint con DTO + servicio + controller + schema
- pantalla completa con estado y consumo real
- comando reproducible

No entregar fragmentos inconexos cuando se pidió una solución usable.

## 12.3 Seguridad básica
- JWT o estrategia simple y segura de auth
- passwords hasheadas
- validación de payloads
- rate limit si corresponde
- CORS controlado
- secretos por variables de entorno
- no exponer rutas internas ni storage sin validación

---

## 13. Modelo de datos base esperado

Entidades principales esperadas:
- User
- Organization
- Course
- Student
- Exam
- ExamAnswerKey
- ExamSheet
- Scan
- ScanAnswer
- Grade
- ReviewAction

### Regla
Si se agregan tablas, deben justificar una necesidad concreta del dominio.

---

## 14. API style guide

### Backend style
- REST primero
- rutas claras por recurso
- DTOs explícitos
- respuestas previsibles
- códigos HTTP correctos
- errores consistentes

### Ejemplos esperados
- `POST /auth/login`
- `GET /students`
- `POST /students`
- `POST /exams`
- `POST /exams/:id/answer-key`
- `POST /exams/:id/generate-sheets`
- `POST /scans`
- `POST /scans/:id/review`
- `GET /exams/:id/grades`

### Regla
No mezclar estilos arbitrariamente dentro de la API.

---

## 15. Realtime

El dashboard debe reflejar nuevos escaneos y cambios de revisión en tiempo real.

### Tecnología sugerida
- WebSockets con NestJS

### Casos de uso
- nuevo escaneo procesado
- nota actualizada
- caso enviado a revisión
- revisión finalizada

---

## 16. Offline-first razonable para mobile

La app mobile debe soportar:
- guardar cola de escaneos
- ver estado pendiente/sincronizado/error
- reintento manual y automático
- evitar perder escaneos por caída de red

### Regla
No asumir conectividad continua.

---

## 17. Generación de PDFs / hojas OMR

La generación de hojas es una capacidad central del backend.

### Requisitos mínimos
- layout fijo
- marcas fiduciales
- identificadores únicos
- consistencia geométrica
- impresión clara
- soporte carta o A4 según configuración

### Regla crítica
No modificar layout OMR sin evaluar impacto en lectura.

---

## 18. Railway deployment target

Este repositorio debe quedar listo para despliegue por app en Railway.

## 18.1 Estructura requerida
```txt
Evalio/
  apps/
    front/
      railway.json
    back/
      railway.json
    mobile/
  package.json
```

## 18.2 Filosofía
- `front` se despliega como servicio web independiente
- `back` se despliega como servicio web independiente
- `mobile` no se despliega a Railway, solo vive en monorepo
- la raíz contiene scripts para orquestar desarrollo y build

## 18.3 Reglas
- cada app debe poder ejecutarse de forma independiente
- las variables de entorno deben estar claramente documentadas
- no asumir rutas relativas frágiles
- evitar scripts mágicos no documentados

---

## 19. package.json raíz esperado

El `package.json` raíz debe servir como orquestador del monorepo.

Debe incluir scripts como mínimo para:

- instalar dependencias
- correr front en local
- correr back en local
- correr front+back en paralelo
- lint
- format
- test si existe
- comandos Prisma
- build de front
- build de back

### Nota importante
Flutter no se ejecuta desde npm realmente, pero sí pueden exponerse comandos helper tipo:
- `mobile:get`
- `mobile:run`
- `mobile:apk`
- `mobile:aab`

Estos scripts pueden invocar `flutter` desde la carpeta `apps/mobile`.

---

## 20. Scripts esperados en raíz

Ejemplo conceptual de scripts esperados:

```json
{
  "scripts": {
    "dev:front": "npm --prefix apps/front run dev",
    "dev:back": "npm --prefix apps/back run start:dev",
    "dev": "concurrently \"npm run dev:front\" \"npm run dev:back\"",
    "build:front": "npm --prefix apps/front run build",
    "build:back": "npm --prefix apps/back run build",
    "lint:front": "npm --prefix apps/front run lint",
    "lint:back": "npm --prefix apps/back run lint",
    "prisma:generate": "npm --prefix apps/back run prisma:generate",
    "prisma:migrate": "npm --prefix apps/back run prisma:migrate",
    "mobile:get": "cd apps/mobile && flutter pub get",
    "mobile:run": "cd apps/mobile && flutter run",
    "mobile:apk": "cd apps/mobile && flutter build apk",
    "mobile:aab": "cd apps/mobile && flutter build appbundle"
  }
}
```

### Regla
El agente puede ajustar scripts, pero debe mantener esta intención operativa.

---

## 21. railway.json esperado por app

Cada app desplegable debe incluir su propio `railway.json`.

## 21.1 apps/front/railway.json
Debe orientar a Railway para:
- instalar dependencias
- build de Next.js
- iniciar el servidor del front

## 21.2 apps/back/railway.json
Debe orientar a Railway para:
- instalar dependencias
- generar cliente Prisma
- build de NestJS
- correr migraciones si el flujo adoptado lo contempla
- iniciar servidor backend

### Regla
No mezclar despliegue del front y back en un solo servicio mientras el objetivo sea independencia operativa.

---

## 22. Variables de entorno esperadas

## 22.1 Front
Ejemplos:
- `NEXT_PUBLIC_API_URL`
- `NEXT_PUBLIC_APP_NAME`

## 22.2 Back
Ejemplos:
- `PORT`
- `DATABASE_URL`
- `JWT_SECRET`
- `CORS_ORIGIN`
- `STORAGE_PROVIDER`
- `S3_ENDPOINT`
- `S3_REGION`
- `S3_BUCKET`
- `S3_ACCESS_KEY_ID`
- `S3_SECRET_ACCESS_KEY`

## 22.3 Mobile
Ejemplos:
- `API_BASE_URL`
- flags por entorno si aplica

### Regla
Nunca hardcodear URLs productivas en código fuente.

---

## 23. Orden correcto para iniciar el proyecto

El agente debe priorizar este arranque:

### Etapa 1
- scaffold monorepo
- `apps/front`
- `apps/back`
- `apps/mobile`
- `package.json` raíz
- `railway.json` por app
- `.gitignore`
- `.editorconfig`
- `README.md`
- `agent.md`

### Etapa 2
- backend NestJS con Prisma y PostgreSQL
- schema inicial
- auth base
- módulos académicos base

### Etapa 3
- front Next.js con auth y dashboard mínimo
- students, courses, exams
- carga de answer key

### Etapa 4
- generación de hojas OMR desde backend

### Etapa 5
- app Flutter con login y escaneo base

### Etapa 6
- sincronización
- revisión manual
- realtime
- hardening

---

## 24. Reglas de implementación para prompts futuros

Cuando se le pida al agente "haz X", debe evaluar primero si X afecta:

- modelo de datos
- contratos API
- flujo mobile
- despliegue Railway
- generación OMR
- trazabilidad
- revisión manual

Si afecta alguno, el agente debe:
- preservar compatibilidad o
- explicar claramente la ruptura propuesta

### Si genera código
Debe entregarlo:
- completo
- con rutas correctas
- con nombres de archivo correctos
- con imports válidos
- sin placeholders absurdos salvo que sean inevitables

### Si crea estructura
Debe respetar:
- `apps/front`
- `apps/back`
- `apps/mobile`

---

## 25. Principios de diseño del dominio

- una hoja corresponde a un examen y a un estudiante
- un escaneo corresponde a una hoja
- una hoja puede escanearse más de una vez, pero debe controlarse duplicado
- la calificación final debe ser trazable al escaneo que la produjo
- toda corrección manual debe quedar auditada
- la nota mostrada al usuario debe derivarse del backend como fuente de verdad

---

## 26. Fuente de verdad

### Backend = fuente de verdad para:
- scoring final
- estado de revisión
- datos académicos
- persistencia oficial
- exportaciones

### Mobile = fuente temporal para:
- captura
- prevalidación
- cola offline
- preview local

### Front = interfaz de gestión y visualización
No debe ser fuente de verdad del negocio.

---

## 27. Testing strategy mínima esperada

## Backend
- tests unitarios en servicios críticos si aporta
- tests de integración para endpoints sensibles
- validación de scoring
- validación de duplicados
- validación de transitions de estado

## Front
- tests selectivos en lógica crítica de formularios o tablas si el costo es razonable

## Mobile
- tests donde aporten en parsing, sincronización o validación local

### Regla
No bloquear el MVP por obsesión de cobertura, pero tampoco dejar lo crítico sin pruebas.

---

## 28. Definición de éxito técnico del MVP

El MVP se considera técnicamente aceptable si logra:

- crear exámenes
- registrar estudiantes
- generar hojas por estudiante
- escanear hojas
- identificar examen/estudiante
- calcular nota
- persistir resultado
- mostrar resultados en dashboard
- permitir revisión manual
- tolerar conexión intermitente en mobile

---

## 29. Prompting guide para Codex / agente

Cuando el usuario pida trabajo, usar prompts con esta forma:

### Ejemplo de prompt bueno
> Crea el scaffold inicial del monorepo Evalio con apps/front en Next.js, apps/back en NestJS con Prisma, apps/mobile en Flutter, package.json raíz con scripts para local y build, y railway.json para front y back. No uses Turborepo ni Nx. Deja todo listo para Railway.

### Otro ejemplo
> Implementa en apps/back los módulos Course y Student con Prisma, DTOs, controllers, services y validación. Mantén estructura modular NestJS y prepara endpoints REST consistentes.

### Otro ejemplo
> En apps/front crea dashboard mínimo autenticado para listar cursos y estudiantes consumiendo la API del backend. Usa TypeScript, App Router y Tailwind.

### Regla
Prompts deben especificar:
- carpeta afectada
- stack
- restricciones
- si se espera código completo
- si debe respetar Railway
- si debe respetar la estructura monorepo

---

## 30. Resumen ejecutivo para el agente

Evalio es un monorepo con:
- `apps/front` = Next.js
- `apps/back` = NestJS + Prisma + PostgreSQL
- `apps/mobile` = Flutter

Se despliega en Railway con front y back por separado.  
El producto resuelve creación de exámenes, hojas OMR, escaneo móvil y publicación de notas.  
La prioridad máxima es la confiabilidad del flujo OMR, no la cosmética.  
Toda implementación debe respetar el MVP, la trazabilidad y la posibilidad de revisión manual.

---

## 31. Mandamientos finales

1. No sobreingenierizar.
2. No romper el monorepo.
3. No improvisar el dominio.
4. No confiar en OCR manuscrito.
5. No esconder lógica crítica fuera del backend.
6. No sacrificar trazabilidad.
7. No priorizar UI sobre lectura robusta.
8. No inventar complejidad que aún no se necesita.
9. Entregar código runnable siempre que sea posible.
10. Mantener a Evalio listo para iterar y publicar en Railway.
11. No correr en cara iteración los build de web, backend o mobile sin necesidad, si hay algún error luego yo te comunico, esto para ahorrar tokens y tiempo de ejecución.