# Estrategia de Mejora OMR Híbrido - Simulacro ICFES

Este documento detalla los pasos de acción recomendados para cerrar la brecha de precisión en el reconocimiento de respuestas (OMR) en fotografías tomadas por usuarios, solucionando los problemas actuales del pipeline híbrido en Python.

---

## 1. Lógica de Evaluación Independiente (Solución a Múltiples Marcas)

Actualmente, el sistema falla al detectar marcas múltiples porque colapsa varias marcas fuertes en una sola respuesta, resultando en un `reviewRecall` de apenas 0.0836 en el benchmark. La lógica de decisión compite por encontrar la "mejor" burbuja.

**Acciones recomendadas:**
* **Puntuación absoluta, no relativa:** Evaluar cada burbuja de forma completamente independiente. Asignar un score de confianza (0.0 a 1.0) a cada opción (A, B, C, D...) sin compararlas entre sí.
* **Umbrales de activación:** Si la opción A supera el umbral de marcado (ej. > 0.6) y la opción C también lo supera, la lógica de la pregunta debe registrar inmediatamente el estado como `multiple`. Esto evitará descartar segundas marcas reales.

---

## 2. Data Augmentation Extremo (Brecha Real vs. Sintético)

El pipeline funciona perfecto en las evaluaciones sintéticas porque el dataset actual, incluso con variantes aumentadas, sigue siendo demasiado "limpio".

**Acciones recomendadas para el script generador (`scripts/generate_synthetic_omr.py`):**
* **Iluminación asimétrica:** Introducir sombras duras simulando la mano o el celular sobre una esquina de la hoja.
* **Ruido realista:** Añadir borrones de borrador (smudges), rayones fuera del centro del círculo y cruces ("X") en lugar de rellenos perfectos.
* **Reflejos:** Simular luz especular (el flash del celular rebotando en el papel).
* **Deformación óptica:** Aplicar distorsión de lente tipo barril y pequeñas aberraciones de perspectiva antes de la etapa de "normalización".

---

## 3. Evolución del Modelo ML (De Gaussiano a Micro-CNN)

Los modelos gaussianos actuales, entrenados sobre *features* extraídos a mano (como `core_dark_ratio` o `center_darkness`), son estadísticamente frágiles ante condiciones de luz no previstas.

**Acciones recomendadas:**
* **Reemplazo por Micro-CNN:** Entrenar una Red Neuronal Convolucional (CNN) muy ligera (ej. 3 capas convolucionales, input de 32x32 px en escala de grises) exclusivamente para clasificar el recorte de la burbuja.
* **Input directo:** En lugar de calcular promedios de oscuridad, pasar la imagen de la burbuja normalizada directamente a la CNN. La red aprenderá a ignorar los bordes impresos y a identificar patrones de grafito reales.
* **Clasificación robusta:** Mantener y fortalecer la clasificación en tres estados (`empty`, `filled`, `uncertain`) entrenando con el dataset sintético altamente degradado.

---

## 4. Robustez en Identificación de Hoja (Código de Barras)

En capturas reales, la lectura física del código de barras (Code39) presenta fallos o lecturas con baja confianza.

**Acciones recomendadas:**
* **Pre-procesamiento localizado:** Aplicar un filtro de enfoque (sharpen) y binarización adaptativa (`cv2.adaptiveThreshold`) ajustada específicamente para líneas verticales antes de intentar decodificar.
* **Muestreo redundante:** Realizar la lectura de píxeles en múltiples líneas horizontales (parte superior, central e inferior del *bounding box* del código) para buscar un consenso en caso de daño en la tinta.
* **Migración a Código QR (Opcional pero definitivo):** Si el diseño de la plantilla `SIMULACRO_ICFES_V2_VERTICAL` lo permite, reemplazar el código de barras lineal por un código QR. Los QR incluyen corrección de errores (Reed-Solomon), haciendo que la lectura sea tolerante a desenfoques, sombras y manchas reales.

---

## 5. Prompts sugeridos para ejecutar esta mejora por fases

### Prompt 1. Resolver multiples marcas con evaluacion independiente

```md
Implementa una mejora focalizada en la logica de resolucion por pregunta del lector OMR en `apps/omr-vision-service`.

Objetivo:
- dejar de colapsar preguntas con varias marcas en una sola opcion

Alcance:
- revisa la logica clasica y la hibrida de resolucion por pregunta
- evalua cada burbuja de forma independiente
- usa umbrales absolutos por burbuja, no solo comparacion relativa entre la mejor y la segunda
- si dos o mas opciones superan el umbral de marcado, la pregunta debe quedar como `multiple`
- conserva `blank`, `filled`, `ambiguous` y `multiple`
- no rompas `STANDARD_V1`, `SIMULACRO_ICFES_V1` ni `SIMULACRO_ICFES_V2_VERTICAL`
- agrega pruebas unitarias o sinteticas que cubran preguntas con dobles marcas en `A-D` y `A-H`

Restricciones:
- no introducir aun CNN ni modelos nuevos
- no cambiar aun la generacion PDF

Entrega esperada:
- logica ajustada
- benchmark sintetico actualizado
- evidencia de mejora en `reviewRecall`
```

### Prompt 2. Endurecer el dataset sintetico para aproximarlo a fotos reales

```md
Implementa una mejora del generador sintetico en `apps/omr-vision-service/scripts/generate_synthetic_omr.py` y su pipeline asociado.

Objetivo:
- acercar mas el dataset sintetico a las condiciones de captura real desde celular

Alcance:
- agrega augmentations mas agresivas y realistas:
  - sombras duras y asimetricas
  - reflejos o brillo especular
  - compresion JPEG fuerte
  - blur por movimiento leve
  - deformacion de lente o warping no uniforme leve
  - manchas de borrador o smudges
  - cruces o rayones en vez de rellenos perfectos
- permite controlar esas augmentations por flags o parametros
- no rompas la generacion actual de datasets sinteticos
- actualiza `manifest.json` si hace falta para dejar trazabilidad de que augmentations se aplicaron
- deja ejemplos o comandos recomendados para regenerar datasets V1 y V2

Restricciones:
- no tocar aun la app movil
- no introducir aun capturas reales manuales en este paso

Entrega esperada:
- generador mejorado
- comandos de uso
- dataset reproducible para benchmark mas exigente
```

### Prompt 3. Migrar la plantilla vertical V2 a QR para identificar hoja y estudiante

```md
Implementa una mejora de identificacion para `SIMULACRO_ICFES_V2_VERTICAL`.

Objetivo:
- reemplazar el barcode lineal de la plantilla V2 por un codigo QR mas robusto para captura real

Alcance:
- modifica el builder PDF de `SIMULACRO_ICFES_V2_VERTICAL` para imprimir un QR por hoja
- el QR debe codificar el identificador de hoja o token equivalente ya usado para reconocer estudiante/hoja
- agrega soporte en el template del servicio de lectura para la nueva region del QR
- usa `cv2.QRCodeDetector` o una opcion equivalente ya disponible en Python/OpenCV
- conserva compatibilidad con `STANDARD_V1` y `SIMULACRO_ICFES_V1`
- si hace falta, deja `Code39` como fallback interno, pero `V2` debe priorizar QR
- actualiza fixtures, scripts demo y manifests para que generen hojas V2 con QR
- agrega pruebas sinteticas y un benchmark minimo para la tasa de reconocimiento de identidad

Restricciones:
- no rediseñar toda la hoja
- no tocar aun la decision de CNN

Entrega esperada:
- V2 con QR funcional
- lectura de identidad actualizada en Python
- comandos para regenerar e imprimir hojas nuevas
```

### Prompt 4. Validacion real desde la app con corpus etiquetado

```md
Implementa la fase de validacion real del lector OMR mejorado usando capturas desde la app.

Objetivo:
- medir la brecha real entre benchmark sintetico y captura fisica desde celular

Alcance:
- deja un flujo claro para recolectar capturas reales etiquetadas
- usa `evaluate_real_omr.py` como base o mejoralo si hace falta
- define un manifest de capturas reales que incluya:
  - `imagePath`
  - `expectedExamSheetId`
  - `templateType`
  - `sessionConfig`
  - `answerKey`
  - `examSheets`
  - si la imagen ya venia normalizada o no
- documenta como generar el corpus con hojas demo V1 y V2 impresas
- mide al menos:
  - `recognizedRate`
  - exactitud por pregunta
  - recuperacion de `multiple`
  - casos que requieren revision manual
- deja salida JSON y resumen legible

Restricciones:
- no introducir aun CNN
- no cambiar la UX completa de la app

Entrega esperada:
- flujo reproducible de evaluacion real
- formato de manifest real documentado
- resultados comparables entre `classic` y `hybrid_ml`
```

### Prompt 5. Decision tecnica sobre CNN despues de la prueba real

```md
Haz una evaluacion tecnica final para decidir si vale la pena reemplazar el clasificador actual por una micro-CNN para burbujas.

Objetivo:
- decidir con evidencia si la siguiente inversion debe ser una CNN o no

Alcance:
- revisa resultados del benchmark sintetico actualizado
- revisa resultados de capturas reales desde la app
- compara `classic` vs `hybrid_ml`
- identifica si el principal cuello de botella sigue estando en:
  - logica de multiples marcas
  - augmentations / data gap
  - identificacion de hoja
  - clasificacion de burbujas
- si la evidencia apunta a que el clasificador de burbujas sigue siendo el cuello de botella, propone una implementacion concreta de micro-CNN:
  - input
  - arquitectura minima
  - dataset requerido
  - metrica de aceptacion
  - plan de rollout
- si la evidencia no lo justifica, deja explicito por que no conviene aun

Restricciones:
- no implementar la CNN en este prompt
- esto es una decision gate posterior a la prueba real

Entrega esperada:
- findings primero
- recomendacion clara de seguir o no con CNN
- siguiente paso tecnico recomendado
```
