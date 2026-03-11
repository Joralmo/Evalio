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
- `answerKey`: JSON string con respuestas correctas
- `examSheets`: JSON string con hojas del examen

Respuesta:

```json
{
  "message": "Lectura OMR completada.",
  "data": {
    "processingVersion": "omr-vision-service/1.0",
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
  --blank-probability 0.08 \
  --multiple-probability 0.04
```

Salida esperada:

- `template/blank_template.png`: hoja vacia base
- `template/template_metadata.json`: geometria de burbujas, barcode y marcadores
- `clean/*.png`: hojas limpias con respuestas sinteticas
- `augmented/*.png`: variantes con rotacion, blur, ruido, sombras y perspectiva
- `manifest.json`: verdad-terreno con respuestas marcadas por pregunta

El `manifest.json` guarda las respuestas seleccionadas y el estado de cada pregunta (`filled`, `blank`, `multiple`) para que luego el detector pueda compararse contra un conjunto reproducible.
