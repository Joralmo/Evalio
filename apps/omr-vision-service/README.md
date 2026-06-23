# OMR Vision Service

Servicio FastAPI para leer hojas OMR normalizadas con OpenCV, validar JWT con el mismo `JWT_SECRET` de Nest y devolver:

- respuestas detectadas
- score calculado con la clave enviada por el cliente
- hoja/estudiante reconocido por el barcode impreso
- marcas para el preview del frontend/mobile

## Variables de entorno

```bash
JWT_SECRET=tu_mismo_secreto_de_nest
PORT=8000
CORS_ORIGIN=*
OMR_DETECTOR_MODE=auto
OMR_MODEL_REGISTRY_PATH=./models/model_registry.json
```

## Correr en local

```bash
cd /Volumes/JoralmoProSSD500/Documents/Proyectos/Evalio/apps/omr-vision-service
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

El servicio lee `apps/omr-vision-service/.env` automáticamente. Si además exportas variables en la consola, esas tienen prioridad sobre el archivo.

Si tu entorno usa Python antiguo, verifica primero:

```bash
python --version
```

La configuración actual queda preparada para Python `3.9+` y también intenta mantenerse compatible con `3.8` en la instalación de `numpy`.

## Endpoint principal

`POST /api/omr/analyze`

Multipart fields esperados:

- `image`: imagen normalizada
- `examId`
- `totalQuestions`
- `optionsCount`
- `templateType`: `STANDARD_V1`, `SIMULACRO_ICFES_V1` o `SIMULACRO_ICFES_V2_VERTICAL`
- `sessionConfig`: JSON string con la configuracion normalizada de sesiones y materias. Obligatorio para las plantillas de simulacro
- `answerKey`: JSON string con respuestas correctas
- `examSheets`: JSON string con hojas del examen

Respuesta:

```json
{
  "message": "Lectura OMR completada.",
  "data": {
    "processingVersion": "omr-vision-service/1.2-multi-template",
    "totalQuestions": 20,
    "detectedCount": 18,
    "blankCount": 1,
    "ambiguousCount": 1,
    "multipleCount": 0,
    "requiresManualReview": true,
    "isReliableForGrading": true,
    "reviewReasons": [],
    "answers": [],
    "score": 17,
    "maxScore": 20,
    "correctCount": 17,
    "incorrectCount": 1,
    "identityConfidence": 0.92,
    "recognizedSheetCode": "CMMJ...",
    "recognizedExamSheetId": "cmmj...",
    "recognizedStudentCode": "1221",
    "recognizedStudentName": "Juan Perez",
    "overlayMarks": []
  }
}
```

### Soporte de plantillas

- `STANDARD_V1`: plantilla actual de 20, 30 y 50 preguntas
- `SIMULACRO_ICFES_V1`: hoja por sesiones y materias, con 4 puntos de alineacion y barcode por hoja
- `SIMULACRO_ICFES_V2_VERTICAL`: hoja vertical tipo ICFES en una sola pagina, sin nombres de materia impresos

## Pipeline híbrido con ML

El servicio soporta dos modos internos:

- `classic`: detector actual basado en geometria + OpenCV
- `hybrid_ml`: mezcla el detector actual con modelos ligeros por tarea
- `auto`: usa `hybrid_ml` solo si encuentra modelos activos en `model_registry.json`

En la etapa de burbujas, `hybrid_ml` soporta dos backends:

- `gaussian`: clasificador sobre features manuales
- `micro_cnn`: red convolucional ligera de 3 capas sobre crops `32x32` en escala de grises

Campos opcionales nuevos en la respuesta:

- `detectorMode`
- `modelVersions`
- `stageConfidences`
- `failureStage`

El `model_registry.json` se encuentra por defecto en `apps/omr-vision-service/models/model_registry.json`.

Para simulacros, la `sessionConfig` debe incluir:

- `sessions`
- `sections` por sesion
- `subjectCode`
- `questionStart` / `questionEnd`
- `displayQuestionStart` / `displayQuestionEnd`
- `optionLabels` por seccion, por ejemplo `["A", "B", "C"]`, `["A", "B", "C", "D"]` o hasta `["A", ..., "H"]`

### Supuestos de lectura usados en `SIMULACRO_ICFES_V1`

- reutiliza los mismos 4 puntos negros de alineacion que la plantilla estandar
- reutiliza el reconocimiento de hoja por barcode Code39
- usa una malla deterministica por sesion y materia, igual a la usada por el generador PDF
- aplica un perfil de deteccion mas conservador para burbujas mas densas:
  - offsets de refinamiento mas cortos
  - radios de ajuste mas cercanos al nominal
  - umbral minimo de llenado un poco mas bajo
  - margenes de ambiguedad y rescate ajustados para opciones muy cercanas

En la calibracion sintetica actual, la plantilla de simulacro queda validada con preguntas de `A-C`, `A-D` y `A-H`.

### Supuestos de lectura usados en `SIMULACRO_ICFES_V2_VERTICAL`

- reutiliza los mismos 4 puntos negros de alineacion y la misma region de barcode
- construye la geometria desde el mismo planner usado por el PDF vertical
- fusiona visualmente bloques contiguos con el mismo rango de opciones
- usa un perfil propio de deteccion para burbujas mas grandes y mas cercanas
- mantiene soporte para preguntas con opciones suplementarias `E-H`
- aplica lectura de hoja robusta con sharpen localizado, `adaptiveThreshold` orientado a lineas verticales y consenso multi-muestreo en el ROI del barcode
- intenta decodificar QR en la misma region antes de caer al matcher Code39, para soportar una migracion gradual en la plantilla vertical

## Dataset sintetico para calibracion

Se puede generar una plantilla vacia y un conjunto de hojas sinteticas marcadas aleatoriamente para calibrar el detector OMR por formato de hoja, no por examen.

Comando:

```bash
cd /Volumes/JoralmoProSSD500/Documents/Proyectos/Evalio/apps/omr-vision-service
source .venv/bin/activate
python scripts/generate_synthetic_omr.py --count 150 --augmented-variants 3
```

Opciones utiles:

```bash
python scripts/generate_synthetic_omr.py \
  --output-dir ./data/synthetic-omr-20 \
  --count 200 \
  --seed 42 \
  --total-questions 20 \
  --options-count 4 \
  --augmented-variants 3 \
  --augmentation-profile extreme \
  --blank-probability 0.08 \
  --multiple-probability 0.04
```

Ejemplo para simulacro:

```bash
python scripts/generate_synthetic_omr.py \
  --output-dir ./data/synthetic-simulacro \
  --count 40 \
  --seed 42 \
  --template-type SIMULACRO_ICFES_V2_VERTICAL \
  --total-questions 223 \
  --options-count 8 \
  --session-config-file ./data/session-config-simulacro.json \
  --augmented-variants 2 \
  --augmentation-profile extreme \
  --barcode-format qr \
  --blank-probability 0.03 \
  --multiple-probability 0.02
```

Efectos nuevos soportados en las variantes aumentadas:

- sombras asimetricas duras desde una esquina
- reflejos especulares tipo flash
- smudges de borrador, rayones y suciedad de papel
- cruces y trazos fuera del centro sobre algunas respuestas marcadas
- distorsion optica radial tipo barril
- recompresion JPEG fuerte para simular camara y mensajeria

Flags utiles para calibrar el perfil:

- `--augmentation-profile standard|extreme`
- `--barcode-format code39|qr`
- `--shadow-probability`
- `--glare-probability`
- `--smudge-probability`
- `--mark-artifact-probability`
- `--optical-distortion-probability`
- `--barrel-distortion-max`
- `--jpeg-quality-min`
- `--jpeg-quality-max`

Salida esperada:

- `template/blank_template.png`: hoja vacia base
- `template/template_metadata.json`: geometria de burbujas, barcode y marcadores
- `clean/*.png`: hojas limpias con respuestas sinteticas
- `augmented/*.png`: variantes con sombras, glare, smudges, distorsion optica, blur, ruido, JPEG y perspectiva
- `manifest.json`: verdad-terreno con respuestas marcadas por pregunta

El `manifest.json` guarda las respuestas seleccionadas, el estado de cada pregunta (`filled`, `blank`, `multiple`), el `barcodeFormat`, la configuracion global de augmentacion y el detalle de efectos aplicados por cada variante aumentada.

## Evaluacion sintetica del detector

Despues de generar un dataset, se puede medir el comportamiento real del lector sobre esas imagenes:

```bash
cd /Volumes/JoralmoProSSD500/Documents/Proyectos/Evalio/apps/omr-vision-service
source .venv/bin/activate
python scripts/evaluate_synthetic_omr.py \
  --manifest ./data/synthetic-simulacro/manifest.json \
  --images all
```

El reporte deja:

- `evaluation_report.json`: resumen con precision de reconocimiento de hoja, exactitud por pregunta, recall de blancos, recall de preguntas para revisar y errores por opcion.
- `failures`: una lista truncada de ejemplos con `imagePath`, pregunta esperada y lectura obtenida.

Esto sirve especialmente para calibrar:

- `SIMULACRO_ICFES_V1`
- `SIMULACRO_ICFES_V2_VERTICAL`
- bloques de `A-C`, `A-D` y `A-H`
- reconocimiento por `barcode`

Ejemplo para evaluar solo el formato vertical:

```bash
python scripts/generate_synthetic_omr.py \
  --output-dir ./data/synthetic-simulacro-v2 \
  --count 80 \
  --seed 42 \
  --template-type SIMULACRO_ICFES_V2_VERTICAL \
  --total-questions 223 \
  --options-count 8 \
  --session-config-file ./data/session-config-simulacro.json \
  --augmented-variants 3 \
  --blank-probability 0.03 \
  --multiple-probability 0.02

python scripts/evaluate_synthetic_omr.py \
  --manifest ./data/synthetic-simulacro-v2/manifest.json \
  --images all
```

### Exportar corpus y entrenar modelos

1. Exportar corpus trainable:

```bash
python scripts/export_training_corpus.py \
  --manifest ./data/synthetic-simulacro-v2/manifest.json \
  --output-dir ./data/training-corpus-v2 \
  --images all \
  --export-crops
```

2. Entrenar el modelo de burbujas:

```bash
python scripts/train_bubble_model.py \
  --manifest ./data/synthetic-simulacro-v2/manifest.json \
  --images all \
  --backend micro_cnn \
  --input-size 32 \
  --epochs 18 \
  --output ./models/bubble-model.json \
  --registry ./models/model_registry.json
```

Opciones utiles del entrenador de burbujas:

- `--backend micro_cnn|gaussian`
- `--batch-size`
- `--learning-rate`
- `--weight-decay`
- `--seed`

`micro_cnn` usa el recorte normalizado de cada burbuja como input directo y mantiene la salida en tres estados: `empty`, `filled` y `uncertain`.

3. Entrenar el localizador de barcode:

```bash
python scripts/train_barcode_localizer.py \
  --manifest ./data/synthetic-simulacro-v2/manifest.json \
  --images all \
  --output ./models/barcode-model.json \
  --registry ./models/model_registry.json
```

4. Entrenar el detector de cuadros de alineación:

```bash
python scripts/train_marker_model.py \
  --manifest ./data/synthetic-simulacro-v2/manifest.json \
  --images all \
  --output ./models/marker-model.json \
  --registry ./models/model_registry.json
```

5. Comparar `classic` vs `hybrid_ml`:

```bash
python scripts/benchmark_omr_pipeline.py \
  --manifest ./data/synthetic-simulacro-v2/manifest.json \
  --images all \
  --registry ./models/model_registry.json
```

6. Evaluar capturas reales etiquetadas:

```bash
python scripts/evaluate_real_omr.py \
  --manifest ./data/real-omr/manifest.json \
  --detector-mode hybrid_ml \
  --registry ./models/model_registry.json
```
