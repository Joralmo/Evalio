# Resumen tecnico de la POC: Simulacro ICFES + lector OMR hibrido

Fecha de corte: 13 de marzo de 2026

## 1. Que estamos intentando construir

Evalio ya soportaba hojas OMR estandar de 20, 30 y 50 preguntas. La POC actual busca extender el producto para soportar un tipo de examen mucho mas grande y estructurado, llamado `Simulacro ICFES`, con estas caracteristicas:

- el examen se organiza por sesiones
- cada sesion se divide en materias o secciones
- cada materia puede tener distinta cantidad de preguntas
- cada materia puede tener distinto conjunto de opciones
- no todas las preguntas son `A-D`
- hay bloques que llegan hasta `A-H`
- la hoja debe poder imprimirse, escanearse desde la app y procesarse en el servicio Python

Adicionalmente, empezamos una segunda linea de trabajo: evolucionar el lector OMR clasico a un pipeline hibrido con modelos ligeros de ML por tarea, sin romper el sistema actual.

En otras palabras, hoy se estan atacando dos problemas a la vez:

1. Soportar una nueva familia de hojas de respuesta tipo ICFES.
2. Mejorar la robustez del lector para todas las plantillas usando un enfoque clasico + ML.

## 2. Estado actual del alcance

Hoy la POC ya tiene implementado:

- soporte backend para `STANDARD` y `SIMULACRO_ICFES`
- persistencia de `type`, `templateType` y `sessionConfig`
- soporte de opciones `A-H`
- formulario web para crear/editar simulacros
- carga de clave por sesion y por materia
- dos plantillas PDF de simulacro
- flujo movil para revisar simulacros por sesion y materia
- script reproducible para generar casos demo
- servicio Python multi-plantilla
- pipeline OMR hibrido con modelos ligeros
- entrenamiento, benchmark y evaluacion sintetica

Todavia no esta resuelto del todo:

- lectura fisica totalmente confiable del barcode en las capturas reales mas dificiles
- deteccion de preguntas con multiples marcas o casos dudosos
- cierre de la brecha entre benchmark sintetico y captura real con celular

## 3. Modelo de dominio del simulacro

La extension de dominio se hizo en Prisma y backend.

Snippet real de `schema.prisma`:

```prisma
enum ExamType {
  STANDARD
  SIMULACRO_ICFES
}

enum ExamTemplateType {
  STANDARD_V1
  SIMULACRO_ICFES_V1
  SIMULACRO_ICFES_V2_VERTICAL
}

enum AnswerOption {
  A
  B
  C
  D
  E
  F
  G
  H
}
```

El simulacro no se modela como una lista plana de preguntas. Se normaliza como:

```txt
examen
  -> sesiones
    -> secciones o materias
      -> rango de preguntas
      -> optionLabels por seccion
```

Snippet real del normalizador:

```ts
export interface ExamSectionConfigInput {
  subjectCode: string;
  name: string;
  questionCount: number;
  optionLabels: AnswerOption[];
}

export interface ExamSessionConfigInput {
  sessions: ExamSessionConfigSessionInput[];
}
```

Y para recuperar opciones validas por pregunta:

```ts
export function getAllowedOptionsForQuestion(exam, questionNumber): AnswerOption[] {
  if (exam.type === ExamType.STANDARD) {
    return getAllowedOptions(exam.optionsCount);
  }

  for (const session of exam.sessionConfig.sessions) {
    for (const section of session.sections) {
      if (questionNumber >= section.questionStart && questionNumber <= section.questionEnd) {
        return [...section.optionLabels];
      }
    }
  }
}
```

Esto permite cosas como:

- Matematicas `A-D`
- Sociales `A-D`
- Lectura Critica `A-D`
- Ingles `A-H`
- otras materias mas cortas como `A-C`

## 4. Plantillas de hoja implementadas

Actualmente existen tres familias:

- `STANDARD_V1`
  hojas actuales de 20, 30 y 50 preguntas
- `SIMULACRO_ICFES_V1`
  formato por bloques, separado visualmente por sesion y materia
- `SIMULACRO_ICFES_V2_VERTICAL`
  formato vertical tipo ICFES, una sola pagina, sin imprimir nombres de materia

### 4.1. `SIMULACRO_ICFES_V1`

Caracteristicas:

- una hoja A4 por estudiante
- 4 puntos de alineacion
- barcode por hoja
- bloques por sesion y por materia
- render explicito de materias
- apta para depuracion por claridad visual

### 4.2. `SIMULACRO_ICFES_V2_VERTICAL`

Caracteristicas:

- una hoja A4 por estudiante
- 4 puntos de alineacion
- barcode por hoja
- solo imprime `Primera sesion` y `Segunda sesion`
- no imprime materias
- busca parecerse visualmente a una hoja tipo ICFES
- soporta bloques `A-C`, `A-D` y `A-H`
- tiene un validador de cabida en una sola pagina

En backend, si el simulacro no cabe con geometria segura en `V2`, se rechaza y se sugiere usar `Formato por bloques`.

## 5. Score y desglose tipo ICFES

No se esta intentando reproducir el score oficial del ICFES, porque eso requiere calibracion estadistica real por item.

Lo que si se implemento es un desglose compatible en estructura:

- score operativo total
- score por sesion
- score por materia
- puntaje global estimado con ponderacion tipo ICFES

Snippet real:

```ts
const ICFES_COMPONENT_WEIGHTS = new Map<string, number>([
  ['LECTURA_CRITICA', 3],
  ['MATEMATICAS', 3],
  ['CIENCIAS_NATURALES', 3],
  ['SOCIALES_CIUDADANAS', 3],
  ['INGLES', 1],
]);
```

Y se reporta como formula estimada:

```txt
PG = ((3*LC + 3*MA + 3*CN + 3*SC + IN) / 13) * 5
```

Eso se construye en:

- `apps/back/src/exams/exam-answer-key-breakdown.ts`

## 6. Flujo de producto ya implementado

### Web

La web ya permite:

- crear examen estandar o simulacro
- elegir plantilla del simulacro:
  - `Formato vertical tipo ICFES`
  - `Formato por bloques`
- definir sesiones
- definir materias por sesion
- definir `optionLabels` por seccion
- registrar la clave agrupada por sesion y materia

### Mobile

La app movil ya soporta:

- seleccionar el examen
- abrir la camara guiada
- enviar `templateType` y `sessionConfig` al lector
- revisar respuestas agrupadas por sesion y materia
- editar respuestas manualmente
- guardar el resultado

Para `SIMULACRO_ICFES_V2_VERTICAL` se redujo la carga visual del overlay:

- usa puntos pequenos en vez de aros grandes
- muestra una sola marca por pregunta

### Backend demo / fixtures

Existe un flujo reproducible para generar casos demo de simulacro:

```bash
pnpm --dir apps/back run simulacro:test-case -- --tag demo-icfes-v2 --user-email tu@correo.com --template-type SIMULACRO_ICFES_V2_VERTICAL
```

Genera:

- `filled-answer-sheets.pdf`
- `blank-answer-sheets.pdf`
- `expected-results.csv`
- `answer-key.json`
- `session-config.json`
- `manifest.json`

## 7. Servicio Python OMR

El servicio vive en:

- `apps/omr-vision-service`

El endpoint principal es:

```python
@app.post("/api/omr/analyze")
async def analyze_omr(
    image: UploadFile = File(...),
    examId: str = Form(...),
    totalQuestions: int = Form(...),
    optionsCount: int = Form(...),
    templateType: str = Form(default="STANDARD_V1"),
    isNormalized: str = Form(default="false"),
    sessionConfig: Optional[str] = Form(default=None),
    answerKey: Optional[str] = Form(default=None),
    examSheets: Optional[str] = Form(default=None),
)
```

El servicio acepta:

- `templateType`
- `sessionConfig`
- `answerKey`
- `examSheets`
- `isNormalized`

Eso permite que el lector no sea "ciego": conoce la geometria y la estructura logica del examen.

## 8. Pipeline actual del lector

### 8.1. Modo clasico

El modo clasico usa:

- geometria por plantilla
- deteccion de los 4 puntos de referencia
- rectificacion / normalizacion
- ROI del barcode
- medicion de burbujas por estadistica local
- resolucion por pregunta segun `optionLabels`

### 8.2. Modo hibrido

Se implemento un modo adicional:

- `classic`
- `hybrid_ml`
- `auto`

Snippet real:

```python
def resolve_detector_mode(configured_mode: str, *, registry: LoadedModelRegistry) -> str:
    normalized = str(configured_mode or "auto").strip().lower()
    if normalized == "classic":
        return "classic"
    if normalized == "hybrid_ml":
        return "hybrid_ml"
    if registry.bubble_model or registry.barcode_model or registry.marker_model:
        return "hybrid_ml"
    return "classic"
```

La idea no fue reemplazar todo con ML, sino agregar ML por tarea:

- `marker model`: apoyo para detectar los 4 puntos
- `barcode model`: localiza mejor la ventana del barcode
- `bubble model`: clasifica cada burbuja como `filled`, `empty` o `uncertain`

El pipeline mantiene fallback por etapa. Si una etapa ML no mejora o no tiene suficiente confianza, cae al comportamiento clasico.

## 9. Modelos de ML implementados

No se usaron redes profundas todavia. La primera iteracion usa modelos gaussianos livianos por features.

### 9.1. Bubble model

Tipo:

```json
{
  "modelType": "bubble_fill_classifier",
  "version": "bubble-fill-gaussian/v1"
}
```

Features:

```python
BUBBLE_FEATURE_NAMES = [
    "score",
    "core_dark_ratio",
    "inner_dark_ratio",
    "center_darkness",
    "ring_dark_ratio",
    "halo_dark_ratio",
    "raw_inner_darkness",
    "template_is_standard",
    "template_is_simulacro_v1",
    "template_is_simulacro_v2",
]
```

Clases:

- `empty`
- `filled`
- `uncertain`

Tamano del entrenamiento actual:

- `355840` muestras
- `67696` `filled`
- `285296` `empty`
- `2848` `uncertain`

### 9.2. Barcode localizer

Tipo:

```json
{
  "modelType": "barcode_window_classifier",
  "version": "barcode-window-gaussian/v1"
}
```

Features:

- `dark_ratio`
- `column_mean`
- `column_std`
- `transition_density`
- `peak_ratio`
- `run_count_norm`
- `aspect_ratio`
- flags por plantilla

Clases:

- `barcode`
- `non_barcode`

Tamano del entrenamiento actual:

- `5440` muestras
- `320` positivas
- `5120` negativas

### 9.3. Marker detector

Tipo:

```json
{
  "modelType": "marker_patch_classifier",
  "version": "marker-patch-gaussian/v1"
}
```

Features:

- `dark_ratio`
- `largest_area_ratio`
- `fill_ratio`
- `aspect_ratio`
- `centroid_offset_x`
- `centroid_offset_y`
- flags por plantilla

Clases:

- `marker`
- `non_marker`

Tamano del entrenamiento actual:

- `6400` muestras
- `1280` positivas
- `5120` negativas

### 9.4. Registro de modelos activos

Archivo real:

```json
{
  "version": 1,
  "active": {
    "bubble": {
      "path": "bubble-model.json",
      "version": "bubble-fill-gaussian/v1",
      "kind": "bubble_fill_classifier"
    },
    "barcode": {
      "path": "barcode-model.json",
      "version": "barcode-window-gaussian/v1",
      "kind": "barcode_window_classifier"
    },
    "marker": {
      "path": "marker-model.json",
      "version": "marker-patch-gaussian/v1",
      "kind": "marker_patch_classifier"
    }
  }
}
```

## 10. Dataset sintetico y entrenamiento

Se extendio el generador sintetico para exportar informacion util para entrenamiento:

- puntos esperados
- region esperada del barcode
- conteo / referencia de burbujas

El manifest sintetico se usa como unica fuente para:

- entrenamiento
- benchmark
- evaluacion sintetica

Scripts relevantes:

- `scripts/generate_synthetic_omr.py`
- `scripts/export_training_corpus.py`
- `scripts/train_bubble_model.py`
- `scripts/train_barcode_localizer.py`
- `scripts/train_marker_model.py`
- `scripts/benchmark_omr_pipeline.py`
- `scripts/evaluate_synthetic_omr.py`
- `scripts/evaluate_real_omr.py`

### Comandos usados para `SIMULACRO_ICFES_V2_VERTICAL`

Generacion:

```bash
python3 scripts/generate_synthetic_omr.py \
  --output-dir /Volumes/JoralmoProSSD500/Documents/Proyectos/Evalio/apps/omr-vision-service/data/synthetic-simulacro-v2 \
  --count 80 \
  --seed 42 \
  --template-type SIMULACRO_ICFES_V2_VERTICAL \
  --total-questions 223 \
  --options-count 8 \
  --session-config-file /Volumes/JoralmoProSSD500/Documents/Proyectos/Evalio/apps/back/generated/simulacro-icfes-test-cases/demo-icfes-v2/session-config.json \
  --augmented-variants 3 \
  --blank-probability 0.03 \
  --multiple-probability 0.02
```

Entrenamiento:

```bash
python3 scripts/train_bubble_model.py \
  --manifest /Volumes/JoralmoProSSD500/Documents/Proyectos/Evalio/apps/omr-vision-service/data/synthetic-simulacro-v2/manifest.json \
  --images all \
  --output ./models/bubble-model.json \
  --registry ./models/model_registry.json

python3 scripts/train_barcode_localizer.py \
  --manifest /Volumes/JoralmoProSSD500/Documents/Proyectos/Evalio/apps/omr-vision-service/data/synthetic-simulacro-v2/manifest.json \
  --images all \
  --output ./models/barcode-model.json \
  --registry ./models/model_registry.json

python3 scripts/train_marker_model.py \
  --manifest /Volumes/JoralmoProSSD500/Documents/Proyectos/Evalio/apps/omr-vision-service/data/synthetic-simulacro-v2/manifest.json \
  --images all \
  --output ./models/marker-model.json \
  --registry ./models/model_registry.json
```

Benchmark:

```bash
python3 scripts/benchmark_omr_pipeline.py \
  --manifest /Volumes/JoralmoProSSD500/Documents/Proyectos/Evalio/apps/omr-vision-service/data/synthetic-simulacro-v2/manifest.json \
  --images all \
  --registry ./models/model_registry.json \
  --output-report ./data/synthetic-simulacro-v2/benchmark_report.json
```

Evaluacion clasica e hibrida:

```bash
python3 scripts/evaluate_synthetic_omr.py \
  --manifest /Volumes/JoralmoProSSD500/Documents/Proyectos/Evalio/apps/omr-vision-service/data/synthetic-simulacro-v2/manifest.json \
  --images all \
  --detector-mode classic \
  --registry ./models/model_registry.json \
  --output-report ./data/synthetic-simulacro-v2/evaluation_report_classic.json

python3 scripts/evaluate_synthetic_omr.py \
  --manifest /Volumes/JoralmoProSSD500/Documents/Proyectos/Evalio/apps/omr-vision-service/data/synthetic-simulacro-v2/manifest.json \
  --images all \
  --detector-mode hybrid_ml \
  --registry ./models/model_registry.json \
  --output-report ./data/synthetic-simulacro-v2/evaluation_report_hybrid.json
```

## 11. Benchmark actual de referencia

Dataset:

- `SIMULACRO_ICFES_V2_VERTICAL`
- `80` muestras base
- `3` variantes aumentadas por muestra
- total evaluado: `320` imagenes

Resultado actual:

| Metrica | classic | hybrid_ml |
|---|---:|---:|
| recognizedRate | 1.0000 | 1.0000 |
| exactQuestionAccuracy | 0.9817 | 0.9817 |
| filledQuestionAccuracy | 1.0000 | 1.0000 |
| blankRecall | 1.0000 | 1.0000 |
| reviewRecall | 0.0836 | 0.0836 |
| averageDetected | 215.63 | 215.63 |
| averageBlank | 7.00 | 7.00 |
| averageReview | 0.37 | 0.37 |
| outOfBoundsMarks | 0 | 0 |

Lectura tecnica del benchmark:

- el barcode sintetico ya esta alineado y sano
- la lectura de respuestas simples esta muy bien
- las opciones `A-H` se estan resolviendo correctamente en sintetico
- el sistema sigue siendo debil en preguntas con multiples marcas
- el modo `hybrid_ml` todavia no mejora al clasico en este dataset

## 12. Que problemas siguen abiertos

### 12.1. Preguntas con multiples marcas

Este es el principal cuello de botella actual.

Los fallos dominantes del benchmark son de este tipo:

```json
{
  "expectedState": "multiple",
  "expectedOptions": ["B", "D"],
  "actualState": "filled",
  "actualOption": "D"
}
```

Es decir:

- el sistema ve una marca fuerte
- no logra promover suficientemente el estado `multiple`
- termina colapsando varias marcas en una sola respuesta

Esto explica el `reviewRecall = 0.0836`.

### 12.2. Brecha entre sintetico y captura real

En sintetico, el barcode y la geometria se ven mucho mejor que en capturas reales.

En real se han observado problemas como:

- barcode no reconocido o reconocido con baja confianza
- deformacion visual cuando una imagen ya venia normalizada y se la volvia a deformar
- corrimiento de overlays sobre la imagen de preview
- lecturas peores en papel real que en sintetico

Parte de eso ya se corrigio:

- uso de la imagen normalizada del servicio para el overlay
- mejor gestion del caso `isNormalized`
- ajuste del ROI del barcode
- cambio del token del barcode para que sea mas distintivo

Pero la lectura fisica del barcode aun necesita mas validacion real.

### 12.3. Hibrido aun sin mejora medible

Hoy existe la infraestructura del pipeline hibrido, pero no hay mejora visible frente a `classic` en el benchmark sintetico actual. Eso puede significar varias cosas:

- los modelos actuales aun no agregan separacion suficiente
- el dataset no enfatiza lo bastante los casos dificiles
- los thresholds de fallback son todavia conservadores
- la mayor fuente de error real no esta en bubble/barcode localization sino en normalizacion y fotografia fisica

## 13. Hipotesis actuales de mejora

Las lineas de mejora mas prometedoras ahora mismo son:

1. Entrenar con mas ejemplos `multiple` y `uncertain`.
2. Construir un corpus real etiquetado, no depender solo del sintetico.
3. Medir por separado:
   - hojas limpias
   - hojas con sombra
   - barcode dificil
   - ingles `A-H`
   - capturas inclinadas
4. Ajustar el decision logic de una pregunta para que el estado `multiple` no pierda tan facil frente a la mejor burbuja individual.
5. Si los modelos gaussianos se quedan cortos, mover bubble / marker / barcode localizer a modelos mas expresivos.

## 14. Preguntas concretas para pedir opinion externa

Si este documento se va a compartir con alguien externo, estas son buenas preguntas de revison:

1. Para deteccion de burbujas llenas vs multiples, conviene seguir con un clasificador por burbuja y logica por pregunta, o pasar a un modelo por pregunta completa?
2. Para barcode en capturas reales, es mejor seguir con `localizacion ML + decode clasico`, o conviene pasar a otro esquema de identificacion menos sensible?
3. Para los 4 puntos de alineacion, conviene mantener el detector clasico como primario, o priorizar un detector aprendido?
4. La plantilla `SIMULACRO_ICFES_V2_VERTICAL` deberia seguir siendo una sola hoja A4, o vale la pena relajar esa restriccion para mejorar legibilidad y precision?
5. El enfoque de modelos gaussianos por features es suficiente como fase intermedia, o ya deberia migrarse a CNN ligera o un detector mas moderno?
6. Como estructurarian un benchmark real minimo que realmente decida si `hybrid_ml` debe reemplazar a `classic`?

## 15. Archivos clave del proyecto

Backend:

- `apps/back/prisma/schema.prisma`
- `apps/back/src/exams/exam-configuration.ts`
- `apps/back/src/exams/exam-answer-key-breakdown.ts`
- `apps/back/src/exams/exam-sheets-pdf.builder.ts`
- `apps/back/src/exams/simulacro-icfes-vertical-layout.ts`
- `apps/back/scripts/generate-simulacro-icfes-test-case.ts`

Python:

- `apps/omr-vision-service/app/main.py`
- `apps/omr-vision-service/app/omr/analyzer.py`
- `apps/omr-vision-service/app/omr/template.py`
- `apps/omr-vision-service/app/omr/code39.py`
- `apps/omr-vision-service/app/ml/gaussian_model.py`
- `apps/omr-vision-service/app/ml/bubble_model.py`
- `apps/omr-vision-service/app/ml/barcode_model.py`
- `apps/omr-vision-service/app/ml/marker_model.py`
- `apps/omr-vision-service/app/ml/registry.py`
- `apps/omr-vision-service/scripts/generate_synthetic_omr.py`
- `apps/omr-vision-service/scripts/train_bubble_model.py`
- `apps/omr-vision-service/scripts/train_barcode_localizer.py`
- `apps/omr-vision-service/scripts/train_marker_model.py`
- `apps/omr-vision-service/scripts/benchmark_omr_pipeline.py`
- `apps/omr-vision-service/scripts/evaluate_synthetic_omr.py`
- `apps/omr-vision-service/scripts/evaluate_real_omr.py`

Front / mobile:

- `apps/front/features/exams/components/exam-form.tsx`
- `apps/front/features/exams/components/answer-key-page-shell.tsx`
- `apps/mobile/lib/src/features/exams/domain/exam_models.dart`
- `apps/mobile/lib/src/features/scans/data/omr_analysis_repository.dart`
- `apps/mobile/lib/src/features/scans/presentation/scan_capture_screen.dart`

## 16. Resumen ejecutivo

La POC ya logro algo importante:

- el simulacro ICFES existe de punta a punta dentro del producto
- ya hay soporte de negocio, UI, PDF, app movil y lector Python
- ya existe una plantilla vertical tipo ICFES
- ya existe infraestructura de entrenamiento, benchmark y evaluacion

Pero el proyecto aun esta en una fase de afinacion fuerte del lector:

- el rendimiento sintetico es bueno para respuestas simples
- el barcode sintetico ya funciona bien
- el mayor problema actual son los casos `multiple`
- el modo hibrido aun no supera al clasico
- la siguiente gran inversion deberia ser corpus real etiquetado y mejora dirigida a preguntas dudosas / multiples

Si un tercero va a opinar sin ver todo el repo, la conclusion honesta es esta:

`La arquitectura ya esta montada y es defendible. El reto ya no es de producto ni de modelado de datos; el reto actual es de computer vision aplicada y calibracion sobre datos reales.`
