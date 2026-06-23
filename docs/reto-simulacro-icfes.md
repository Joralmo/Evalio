# Reto: soporte POC para simulacro ICFES

## Objetivo

Extender Evalio para soportar un nuevo tipo de examen llamado `simulacro icfes`, distinto a las hojas actuales de 20, 30 y 50 preguntas.

Esta primera etapa no busca un producto terminado. Busca una POC funcional y medible que permita:

- crear un examen tipo simulacro
- generar su hoja de respuestas con plantilla propia
- imprimirla y escanearla desde la app
- reconocer estudiante por barcode
- leer respuestas y calcular resultado
- mantener el mismo flujo general de revisión y guardado ya existente

## Contexto funcional

Este nuevo formato tiene estas reglas base:

- el simulacro se organiza por `sesiones`
- cada sesión se divide en `secciones` o `materias`
- cada sección tiene una cantidad propia de preguntas
- la cantidad de preguntas por sesión puede variar según el simulacro
- la numeración puede mostrarse por sesión, pero conviene persistirla de forma global para scoring y revisión
- la hoja tendrá `4` puntos de alineación
- la hoja tendrá `barcode` por hoja para reconocer estudiante/hoja
- los círculos son más grandes que los actuales
- la separación entre círculos es menor

### Observación crítica

El ejemplo recibido agrega una complejidad que cambia el diseño:

- la sección de `Inglés` usa opciones más allá de `A-D`
- en el ejemplo aparecen respuestas `E`, `G` y `H`

Por eso, aunque muchas secciones del simulacro sean `A-D`, el diseño técnico no debe asumir un único conjunto global de opciones para todo el examen.
Debe soportar `opciones por sección`.

### Observación crítica de layout

La imagen de `Inglés` muestra otra particularidad:

- no basta con saber que una sección tiene `8` opciones
- la distribución visual puede quedar `partida` en varias filas para ahorrar ancho

Por eso, la plantilla no debe inferir la posición de las opciones como una sola fila horizontal por pregunta.
Debe almacenar coordenadas explícitas por burbuja.

La POC asume que la hoja final del simulacro será controlada por Evalio, no una hoja ajena sin modificaciones.

## Qué sí cambia frente al formato actual

- cambia la geometría completa de la hoja
- cambia la cantidad de preguntas
- cambia la estructura lógica del examen: `sesión -> sección -> preguntas`
- cambia la distribución por secciones
- cambia la lógica de generación PDF
- cambia la forma de crear el examen desde web

## Qué no cambia

- el estudiante sigue identificado por una hoja única
- la app mantiene el flujo de captura guiada, revisión y confirmación
- la corrección sigue basándose en una clave de respuestas
- el backend sigue siendo la fuente de verdad del resultado guardado

## Cómo puntúa el ICFES real y qué implica

Según la documentación oficial del ICFES, la prueba Saber 11 no se resume como un conteo simple de aciertos:

- cada prueba se modela con teoría de respuesta al ítem
- el modelo reportado por ICFES usa una función logística de tres parámetros
- cada prueba termina en una escala de `0 a 100`
- el puntaje global se reporta en escala de `0 a 500`

En la reglamentación oficial consultada, el puntaje global se expresa como:

```txt
IG = (3*LC + 3*MA + 3*CN + 3*SC + IN) / 13
PG = IG * 5
```

Donde:

- `LC`: Lectura Crítica
- `MA`: Matemáticas
- `CN`: Ciencias Naturales
- `SC`: Sociales y Ciudadanas
- `IN`: Inglés

Implicaciones para Evalio:

- `sesión` no debe ser el eje principal del score final
- el score importante debe quedar por `materia/prueba`
- el sistema sí puede mostrar un subtotal por sesión para revisión operativa
- pero la salida “tipo ICFES” debe priorizar:
  - puntaje por materia
  - puntaje global

### Límite importante

Sin parámetros calibrados por ítem y sin el modelo estadístico real del ICFES, Evalio no podrá producir un puntaje oficial equivalente al del examen real.

Lo que sí puede hacer la POC es:

1. calcular aciertos y porcentaje por materia
2. construir un puntaje `tipo ICFES` o `estimado` con la misma estructura de reporte
3. calcular un `puntaje global estimado` respetando la ponderación oficial entre pruebas

### Recomendación de producto para la POC

Mostrar tres niveles de resultado:

- `total operativo`
  - aciertos sobre el total del simulacro
- `por sesión`
  - útil para revisión y control del proceso
- `por materia`
  - base del reporte tipo ICFES
- `global estimado`
  - calculado con la ponderación oficial

## Restricciones actuales del proyecto

Hoy el sistema está acoplado al formato estándar en varios puntos:

- `apps/back/src/exams/dto/create-exam.dto.ts`
  - solo permite `20`, `30` o `50` preguntas
- `apps/back/src/exams/dto/update-exam.dto.ts`
  - solo permite `20`, `30` o `50` preguntas
- `apps/back/prisma/schema.prisma`
  - `AnswerOption` solo soporta `A-E`, pero el ejemplo de simulacro obliga a contemplar opciones hasta `H`
- `apps/omr-vision-service/app/omr/template.py`
  - hoy construye una sola familia de plantilla
- `apps/omr-vision-service/app/omr/analyzer.py`
  - alinea usando marcadores y lee burbujas desde coordenadas esperadas de la plantilla actual
- `apps/omr-vision-service/app/omr/analyzer.py`
  - identifica la hoja desde un barcode en una región fija

## Decisión técnica principal

No conviene forzar el formato simulacro dentro de la lógica actual de `20/30/50`.

La forma correcta es introducir un nuevo eje de configuración:

- `examType`
  - `STANDARD`
  - `SIMULACRO_ICFES`

Y separar dos conceptos:

- tipo de examen
- estructura de plantilla

## Alcance de la POC

La POC debe cubrir:

1. creación de examen tipo simulacro desde web
2. configuración de preguntas por sesión
3. carga de clave por una de estas dos vías:
   - manual por sesión
   - importación desde Excel
4. generación de hojas del simulacro con:
   - barcode
   - puntos de alineación
   - distribución visual propia
5. lectura desde mobile con el flujo actual
6. cálculo de puntaje y revisión de resultados

La POC no necesita cubrir todavía:

- múltiples variantes de simulacro
- hojas mixtas con otras secciones no objetivas
- OCR de nombre, documento o datos escritos a mano
- compatibilidad con hojas externas ya impresas por terceros

## Cambios necesarios por capa

## 1. Modelo de datos y backend

### Nuevos campos sugeridos

Agregar en `Exam`:

- `type`
  - `STANDARD`
  - `SIMULACRO_ICFES`
- `templateType`
  - `STANDARD`
  - `SIMULACRO_ICFES_V1`
- `sessionConfig` `Json`
  - ejemplo:

```json
{
  "sessions": [
    {
      "key": "session_1",
      "name": "Primera sesión",
      "questionCount": 130,
      "sections": [
        {
          "key": "sociales",
          "subjectCode": "SOCIALES_CIUDADANAS",
          "name": "Sociales y ciudadanas",
          "displayQuestionStart": 1,
          "questionStart": 1,
          "questionCount": 25,
          "optionLabels": ["A", "B", "C", "D"]
        },
        {
          "key": "matematicas",
          "subjectCode": "MATEMATICAS",
          "name": "Matemáticas",
          "displayQuestionStart": 26,
          "questionStart": 26,
          "questionCount": 25,
          "optionLabels": ["A", "B", "C", "D"]
        }
      ]
    },
    {
      "key": "session_2",
      "name": "Segunda sesión",
      "questionCount": 93,
      "sections": [
        {
          "key": "lectura_critica",
          "subjectCode": "LECTURA_CRITICA",
          "name": "Lectura crítica",
          "displayQuestionStart": 1,
          "questionStart": 131,
          "questionCount": 35,
          "optionLabels": ["A", "B", "C", "D"]
        }
      ]
    }
  ]
}
```

### Reglas de negocio

- `STANDARD`
  - mantiene `20/30/50`
- `SIMULACRO_ICFES`
  - permite una cantidad total variable de preguntas
  - la cantidad total se deriva de la suma de sesiones y secciones
  - cada sección define sus propias `optionLabels`
  - cada sección debe guardar un `subjectCode` estable para agregación de resultados
  - el examen debe poder declarar un `maxOptionsCount` o equivalente derivado del mayor bloque del simulacro
  - debe distinguir entre:
    - `questionStart`: numeración global persistida
    - `displayQuestionStart`: numeración visible dentro de la sesión
  - obliga `sessionConfig`

### DTOs y validaciones

Actualizar:

- `apps/back/src/exams/dto/create-exam.dto.ts`
- `apps/back/src/exams/dto/update-exam.dto.ts`

Cambios:

- aceptar `type`
- validar distinto según el tipo
- dejar de asumir `223` fijo para simulacro
- bloquear valores inconsistentes entre `totalQuestions` y `sessionConfig`
- bloquear secciones superpuestas o con huecos
- validar que la suma de las secciones coincida con la suma de las sesiones
- validar `optionLabels` por sección
- validar la numeración visible dentro de cada sesión
- validar `subjectCode` por sección

### Clave de respuestas

Mantener el mismo contrato lógico:

- una respuesta correcta por pregunta
- peso opcional por pregunta

Para la POC, la clave puede seguir guardándose como lista plana y global.
Pero esa numeración debe ser `global y derivada`, no amarrada a un único ejemplo.
La separación por sesión y por materia vive en `sessionConfig`, no en otro modelo adicional.

## 2. Generación de hojas PDF

Se necesita un builder nuevo o una rama nueva dentro del builder actual:

- `STANDARD`
  - se mantiene igual
- `SIMULACRO_ICFES_V1`
  - nueva geometría

### Requisitos de la hoja simulacro

- tamaño de página definido y estable
- cuatro puntos de alineación en posiciones fijas
- barcode por hoja
- bloques separados por sesión
- coordenadas de cada burbuja definidas de forma determinística

### Recomendación

No generar esta hoja “a ojo” con offsets dispersos.

Tampoco conviene recalcular una geometría libre para cada simulacro si se quiere buena precisión de lectura.

Lo recomendado es definir una de estas dos estrategias:

1. `plantilla fija por familia`
   - recomendado
   - una o pocas variantes estables del simulacro
   - si un bloque usa menos preguntas, quedan espacios sin usar
2. `plantilla totalmente dinámica`
   - más flexible
   - más costosa y riesgosa para el reconocimiento

Conviene crear una descripción formal de plantilla, por ejemplo:

```ts
type ExamTemplateDefinition = {
  templateType: 'STANDARD' | 'SIMULACRO_ICFES_V1';
  page: { width: number; height: number };
  referenceMarks: Array<{ key: string; x: number; y: number; size: number }>;
  barcodeRegion: { x: number; y: number; width: number; height: number };
  bubbles: Array<{
    questionNumber: number;
    displayQuestionNumber: number;
    option: string;
    x: number;
    y: number;
    radius: number;
    sessionKey: string;
    sectionKey: string;
  }>;
};
```

Esa misma definición debe servir para:

- renderizar el PDF
- alimentar el servicio de lectura
- generar datasets de prueba

## 3. Servicio de lectura

La POC es viable porque la hoja tendrá:

- `4` puntos de alineación
- `barcode`

Eso permite reutilizar el enfoque actual, pero con una segunda plantilla.

### Cambios necesarios

#### 3.1 Selección de plantilla

El endpoint de análisis debe recibir algo como:

- `examType`
- o mejor `templateType`

El servicio entonces elige:

- `build_standard_template(...)`
- `build_simulacro_icfes_template(...)`

#### 3.2 Plantilla del simulacro

Crear una plantilla nueva en el servicio OMR con:

- `sum(questionCount * optionLabels.length)` burbujas
- regiones por sesión
- regiones por sección
- barcode region
- reference centers
- coordenadas explícitas también para secciones con opciones “partidas” en varias filas

#### 3.3 Lectura de respuestas

La lógica base puede mantenerse:

- warping
- normalización
- sustracción de plantilla
- medición por burbuja
- decisión de respuesta

Pero habrá que recalibrar:

- radios
- separación mínima
- umbrales de ambigüedad
- tolerancia entre burbujas vecinas

Esto importa porque los círculos serán más grandes, pero también más cercanos.

#### 3.4 Dataset de calibración

La POC no debe basarse solo en una imagen.

Hay que generar:

- plantilla vacía
- hojas sintéticas del simulacro
- variantes con blur, sombra, rotación y perspectiva

La misma estrategia actual del servicio se puede reaprovechar con la nueva plantilla.

## 4. Web

## Pantalla de creación/edición de examen

Agregar tipo de examen:

- `Examen estándar`
- `Simulacro ICFES`

Si el usuario elige `Simulacro ICFES`:

- `totalQuestions` se deriva de la configuración
- se configuran sesiones
- dentro de cada sesión se configuran materias o secciones
- cada sección define:
  - nombre
  - cantidad de preguntas
  - opciones permitidas
- permitir carga de Excel con clave

### Recomendación para la POC

Dar dos caminos:

1. configuración manual de sesiones
2. configuración manual de secciones por sesión
3. importación de Excel para poblar la clave

El Excel debería poder definir mínimo:

- `questionNumber`
- `correctOption`
- `scoreWeight` opcional
- `sessionKey` opcional si se quiere validar consistencia
- `sectionKey` opcional si se quiere validar consistencia
- `subjectCode` opcional si se quiere validar consistencia
- `displayQuestionNumber` opcional si se quiere auditar la numeración visible

Si el número de pregunta ya es global, `sessionKey` y `sectionKey` pueden ser opcionales.
Pero para simulacros es mejor soportarlos desde el inicio porque permiten validar la clave contra la estructura del examen.

## Pantalla de detalle del examen

Debe mostrar:

- tipo: `Simulacro ICFES`
- sesiones configuradas
- materias configuradas por sesión
- total de preguntas
- opción para generar hojas
- capturas y resultados como hoy

## 5. App móvil

La app puede conservar el mismo flujo:

1. seleccionar examen
2. abrir cámara guiada
3. capturar
4. revisar lectura
5. corregir manualmente si hace falta
6. confirmar y guardar

### Cambios necesarios

- mostrar que el examen es un simulacro
- enviar `templateType` al servicio de lectura
- soportar resultados con cantidad variable de preguntas
- mantener edición manual de respuestas ya implementada

### Riesgo visual

La revisión de un simulacro largo no puede mostrarse exactamente igual que una hoja de 20 preguntas.

Para la POC:

- agrupar respuestas por sesión
- agrupar también por materia
- permitir saltar por bloques
- evitar una lista única excesivamente larga

## 6. Flujo de identificación

Como la hoja tendrá barcode, el flujo recomendado es:

- el PDF genera barcode por hoja
- mobile envía `examSheets`
- el servicio identifica la hoja por barcode
- el backend vincula resultado con su `ExamSheet`

No conviene depender de:

- nombre escrito a mano
- número de documento escrito a mano
- OCR en esta etapa

## 7. Modelo de resultados para simulacro

Para que el simulacro sea compatible con una lectura “tipo ICFES”, el resultado no debe guardarse solo como:

- respuestas detectadas
- score total

Debe dejar base para:

- aciertos y porcentaje por sesión
- aciertos y porcentaje por materia
- puntaje estimado por materia
- puntaje global estimado

La agregación por materia debe hacerse por `subjectCode`, no por texto libre del nombre.

### Recomendación de estructura

Guardar un resumen derivado similar a este:

```json
{
  "operationalScore": {
    "correctCount": 180,
    "totalQuestions": 223,
    "percentage": 80.72
  },
  "sessions": [
    {
      "key": "session_1",
      "correctCount": 102,
      "totalQuestions": 130,
      "percentage": 78.46
    }
  ],
  "subjects": [
    {
      "key": "lectura_critica",
      "correctCount": 28,
      "totalQuestions": 35,
      "percentage": 80.0,
      "estimatedScore": 72.5
    }
  ],
  "estimatedGlobalScore": 356.2
}
```

Esto no reemplaza la revisión pregunta a pregunta.
Solo complementa la salida final para que el simulacro se parezca al reporte real del ICFES.

## 8. Criterios de aceptación de la POC

La POC se considera exitosa si logra:

1. crear un examen `Simulacro ICFES`
2. registrar sesiones y materias con cantidades variables
3. cargar una clave que coincida con la estructura configurada
4. generar hojas con barcode y puntos de alineación
5. imprimir y escanear una hoja real desde la app
6. reconocer correctamente la hoja
7. leer respuestas con precisión suficiente para revisión
8. calcular score y permitir corrección manual
9. guardar el resultado final sin romper el flujo actual

## Riesgos técnicos reales

### Riesgo 1: densidad de burbujas

Aunque los círculos sean más grandes, al estar más juntos aumenta la probabilidad de:

- contaminación entre opciones vecinas
- falsos múltiples
- errores por sombras

### Riesgo 2: altura total del documento

Una hoja más cargada exige:

- mejor alineación
- mejor captura
- control más estricto del tamaño impreso

### Riesgo 3: revisión móvil

El flujo de revisión para un simulacro largo puede volverse pesado si no se agrupa por sesión o bloques.

### Riesgo 4: mezcla de lógica estándar y simulacro

Si se mete todo como `if` dentro del código actual, el sistema se volverá frágil.

La plantilla nueva debe entrar como una variante bien separada, no como excepciones sueltas.

### Riesgo 5: opciones distintas por sección

Si el simulacro mezcla secciones `A-D` con otras de más opciones, no alcanza con un `optionsCount` global simple.

El contrato debe soportar:

- opciones por sección
- validación de clave por sección
- render por sección
- lectura por sección

## Lineamientos técnicos obligatorios

- no romper el flujo actual de `20/30/50`
- no reutilizar mágicamente el layout estándar para simulacro
- usar una definición formal de plantilla
- reutilizar barcode y puntos de alineación como anclas principales
- mantener las respuestas del simulacro como secuencia plana global
- separar presentación por sesión y materia de la persistencia
- no asumir un único conjunto global de opciones si la hoja no lo tiene
- no asumir que todas las opciones de una pregunta caben en una sola fila
- agregar pruebas de plantilla, lectura y scoring
- validar con impresiones reales, no solo imágenes digitales

## Orden recomendado de implementación

### Fase 1. Modelo y API

- agregar `type` y `templateType`
- permitir simulacro en DTOs
- soportar `sessionConfig` con sesiones y secciones
- revisar `AnswerOption` y opciones por sección

### Fase 2. Plantilla y PDF

- definir `SIMULACRO_ICFES_V1`
- generar hoja con puntos y barcode
- validar impresión

### Fase 3. Servicio de lectura

- elegir plantilla por `templateType`
- medir burbujas de simulacro
- calibrar thresholds

### Fase 4. Web

- crear examen simulacro
- configurar sesiones
- cargar clave manual o Excel

### Fase 5. Mobile

- usar el mismo flujo actual
- mostrar respuestas agrupadas por sesión
- confirmar y guardar

### Fase 6. Validación real

- imprimir varias hojas
- escanear con distintos celulares
- medir precisión
- ajustar densidad y thresholds

## Entregables mínimos de esta nueva línea

- soporte de examen `Simulacro ICFES` en backend
- formulario web para crearlo
- hoja PDF nueva con barcode y puntos
- plantilla de lectura nueva
- soporte de revisión desde la app
- documento de calibración y resultados de prueba

## Decisiones abiertas

Antes de implementar conviene cerrar estas decisiones:

1. ¿La numeración será global o reinicia por sesión?
   - recomendado: global
2. ¿El Excel de clave vendrá con una sola hoja o varias?
   - recomendado: una sola hoja plana
3. ¿La POC mostrará score total o score por sesión/materia?
   - recomendado: total y por sesión; por materia si ya existe el desglose
4. ¿Todas las secciones de todos los simulacros serán `A-D` o habrá bloques como Inglés con más opciones?
   - el ejemplo recibido obliga a diseñar esto como configurable por sección
5. ¿La plantilla física final será tamaño carta o un tamaño distinto?
   - esto impacta directamente el layout y el escaneo
6. ¿El simulacro usará una plantilla física fija por familia o una geometría libre por simulacro?
   - recomendado: plantilla fija por familia

## Recomendación final

Sí vale la pena hacer esta POC.

Con barcode y puntos de alineación, el problema deja de ser “reconocer una hoja totalmente ajena” y pasa a ser “soportar una segunda plantilla controlada por Evalio”.

Eso encaja bien con la arquitectura actual si se implementa como:

- un nuevo tipo de examen
- una nueva definición de plantilla
- una nueva variante de render y lectura

No conviene intentar meterlo como una excepción dentro del formato estándar.

## Prompts sugeridos para implementar de inicio a fin

Los siguientes prompts están pensados para ejecutarse uno por uno. Cada prompt debe dejar el sistema estable, con pruebas del alcance tocado y sin romper el flujo actual.

### Nota importante

La primera versión de estos prompts asumía un simulacro fijo de `130 + 93` preguntas y opciones globales `A-D`.
Ese supuesto ya no es suficiente.

La secuencia actualizada debe asumir:

- sesiones variables
- secciones o materias por sesión
- cantidad variable de preguntas por sesión y por sección
- posibilidad de opciones distintas por sección

### Prompt 1. Modelo y contratos

```md
Implementa la Fase 1 del documento `docs/reto-simulacro-icfes.md`.

Objetivo:
- introducir soporte backend para un nuevo tipo de examen `SIMULACRO_ICFES`

Alcance:
- agrega en Prisma y backend lo necesario para distinguir tipo de examen, tipo de plantilla y configuración de sesiones
- permite exámenes estándar como hoy y también simulacros
- para simulacros, `sessionConfig` debe soportar:
  - sesiones
  - secciones o materias por sesión
  - `subjectCode` por sección
  - cantidad de preguntas por sección
  - `optionLabels` por sección
- no asumas `223` fijo ni `130 + 93`
- amplía el soporte de opciones para cubrir al menos `A-H`
- si mantienes `optionsCount` a nivel de examen, define con claridad si representa el máximo de opciones del simulacro o solo aplica a estándar
- conserva la identidad de la materia o sección porque luego será necesaria para el score tipo ICFES
- modela la agregación por `subjectCode`, no por nombre visible
- actualiza DTOs, validaciones, mapeos, tipos y respuestas API
- deja migración Prisma
- deja pruebas de backend para casos válidos e inválidos

Restricciones:
- no tocar todavía front, mobile, PDFs ni servicio de lectura
- no romper el flujo actual de exámenes estándar

Entrega esperada:
- implementación completa
- pruebas ejecutadas
- resumen de cambios
```

### Prompt 2. Creación web del simulacro

```md
Implementa la Fase 2 del documento `docs/reto-simulacro-icfes.md`.

Objetivo:
- permitir crear y editar desde web un examen tipo `Simulacro ICFES`

Alcance:
- agrega selector de tipo de examen en el formulario
- si el tipo es estándar, conserva el flujo actual
- si el tipo es `Simulacro ICFES`, muestra campos para:
  - sesiones
  - secciones por sesión
  - nombre de la materia o sección
  - cantidad de preguntas por sección
  - opciones permitidas por sección, incluyendo casos como `A-C`, `A-D` o `A-H`
- el total debe derivarse automáticamente
- usa lenguaje amigable al usuario
- respeta el diseño actual de marca en web
- conecta el formulario con el contrato nuevo del backend
- deja validación de formulario y manejo de errores coherente

Restricciones:
- no implementar aún carga de Excel
- no tocar todavía PDFs, mobile ni lector

Entrega esperada:
- implementación completa del flujo web
- validaciones funcionando
- lint pasando
```

### Prompt 3. Clave de respuestas del simulacro

```md
Implementa la Fase 3 del documento `docs/reto-simulacro-icfes.md`.

Objetivo:
- soportar la clave de respuestas de un `Simulacro ICFES`

Alcance:
- permite registrar una clave según la estructura real del simulacro
- agrupa la captura por sesión y por materia para que sea usable
- conserva el modelo de respuesta correcta por pregunta
- deja preparada la base para cálculo por materia y puntaje global estimado con ponderación tipo ICFES
- soporta correctamente secciones con distinto conjunto de opciones
- si es razonable, agrega importación desde Excel
- si Excel se implementa, documenta formato esperado
- deja backend y front alineados

Restricciones:
- no tocar todavía generación PDF ni lector OMR
- no romper la carga de claves de exámenes estándar

Entrega esperada:
- flujo funcional para registrar la clave
- pruebas o validaciones del contrato
- resumen claro del formato soportado
```

### Formato esperado para importar la clave desde Excel

- Hoja principal: `respuestas`
- Columnas obligatorias:
  - `sesion`
  - `preguntaVisible`
  - `materia`
  - `respuestaCorrecta`
- Columna opcional:
  - `puntaje`

Reglas:

- `sesion` corresponde al número visible de sesión del simulacro.
- `preguntaVisible` corresponde al número visible dentro de la sesión, no al consecutivo global interno.
- `materia` debe coincidir con la sección configurada para esa pregunta.
- `respuestaCorrecta` debe respetar el conjunto de opciones permitido en esa sección, por ejemplo `A-C`, `A-D` o `A-H`.
- `puntaje` es opcional; si no se envía, se asume `1`.
- La importación puede ser parcial: solo actualiza las filas incluidas y conserva intactas las demás.
- La plantilla descargable debe incluir además una hoja `referencia` con el rango de preguntas y opciones válidas por materia.

### Prompt 4. Plantilla PDF del simulacro

```md
Implementa la Fase 4 del documento `docs/reto-simulacro-icfes.md`.

Objetivo:
- generar hojas PDF del `Simulacro ICFES`

Alcance:
- crea una nueva plantilla `SIMULACRO_ICFES_V1`
- añade 4 puntos de alineación
- añade barcode por hoja para identificar estudiante/hoja
- distribuye visualmente las preguntas por sesión y por materia
- mantiene coordenadas determinísticas para todas las burbujas
- deja intacta la plantilla estándar actual
- si hace falta, refactoriza el builder para soportar varias plantillas de forma limpia

Restricciones:
- no implementar aún el lector para esta plantilla
- no romper los PDFs actuales de 20, 30 y 50 preguntas

Entrega esperada:
- builder funcionando
- pruebas del generador PDF
- un ejemplo de salida o instrucciones para generarlo
```

### Prompt 5. Lector de la nueva plantilla

```md
Implementa la Fase 5 del documento `docs/reto-simulacro-icfes.md`.

Objetivo:
- extender el servicio de lectura para soportar `SIMULACRO_ICFES_V1`

Alcance:
- permite elegir plantilla por `templateType`
- implementa la geometría completa del simulacro en el servicio de lectura
- reutiliza los 4 puntos de alineación
- reutiliza el barcode para reconocer la hoja
- ajusta la medición de burbujas para círculos más grandes y más cercanos
- soporta que distintas secciones del mismo simulacro puedan tener distinta cantidad de opciones
- conserva el flujo actual de la plantilla estándar
- si aplica, extiende el generador sintético para calibración de esta plantilla

Restricciones:
- no cambiar todavía la experiencia de revisión móvil más allá de lo necesario para soportar el nuevo contrato
- no romper el lector actual

Entrega esperada:
- implementación funcional
- pruebas del servicio o dataset/calibración mínima
- resumen de supuestos y thresholds usados
```

### Prompt 6. Soporte móvil para simulacro

```md
Implementa la Fase 6 del documento `docs/reto-simulacro-icfes.md`.

Objetivo:
- soportar el flujo del `Simulacro ICFES` en la app móvil

Alcance:
- usa el mismo flujo general actual: seleccionar examen, escanear, revisar, corregir y guardar
- envía `templateType` al servicio de lectura
- soporta resultados con cantidad variable de preguntas
- agrupa la revisión por sesión y materia para no volver inmanejable la interfaz
- mantiene edición manual de respuestas
- muestra resultado total, por sesión, por materia y global estimado cuando ya exista esa información
- usa lenguaje amigable al usuario
- no muestra términos técnicos innecesarios

Restricciones:
- no rediseñar toda la app
- no romper el flujo de exámenes estándar

Entrega esperada:
- flujo móvil funcional para simulacro
- análisis estático limpio
- resumen de cambios de UX necesarios
```

### Prompt 7. Caso de prueba integral y validación

```md
Implementa la Fase 7 del documento `docs/reto-simulacro-icfes.md`.

Objetivo:
- dejar una base de validación real de la POC del `Simulacro ICFES`

Alcance:
- agrega scripts, fixtures o datos de prueba para crear un simulacro demo
- deja instrucciones para generar hojas, imprimir, escanear y comparar resultados
- documenta checklist de validación real
- si aplica, deja métricas esperadas de precisión y casos a revisar manualmente
- asegúrate de que el flujo completo no rompa lo existente

Restricciones:
- no inventar automatizaciones irreales si dependen de impresión física
- priorizar trazabilidad y facilidad de prueba

Entrega esperada:
- script o flujo reproducible
- documentación de validación
- resumen de riesgos abiertos
```

### Prompt 8. Cierre y endurecimiento

```md
Haz una pasada final sobre toda la implementación del documento `docs/reto-simulacro-icfes.md`.

Objetivo:
- revisar y endurecer la solución completa del `Simulacro ICFES`

Alcance:
- revisa arquitectura, regresiones, deuda técnica y consistencia de contratos
- confirma que estándar y simulacro conviven sin romperse
- revisa backend, web, mobile y servicio de lectura
- prioriza bugs, riesgos, validaciones faltantes y pruebas ausentes
- si encuentras problemas, corrígelos
- si no los encuentras, deja explícitos riesgos residuales

Entrega esperada:
- findings primero, ordenados por severidad
- correcciones aplicadas
- resumen breve del estado final
```
