# Validacion de la POC del Simulacro ICFES

## Objetivo

Dejar un flujo repetible para validar la POC del `Simulacro ICFES` con datos reales, hojas impresas y comparacion contra resultados esperados.

Esta validacion no intenta automatizar la impresion ni el escaneo fisico. El objetivo es que cualquier persona del equipo pueda:

- crear un simulacro demo siempre igual
- imprimir las hojas llenas o en blanco
- escanear desde la app
- comparar lo detectado contra un set esperado y trazable
- reiniciar la prueba sin duplicar basura innecesaria

## Comando principal

Desde la raiz del repo:

```bash
pnpm --dir apps/back run simulacro:test-case -- --tag demo-icfes --user-email tu@correo.com
```

Comandos utiles:

```bash
pnpm --dir apps/back run simulacro:test-case -- --tag demo-icfes --reuse-tag
pnpm --dir apps/back run simulacro:test-case -- --tag demo-icfes --replace-tag
pnpm --dir apps/back run simulacro:test-case -- --tag demo-icfes --reset-tag
pnpm --dir apps/back run simulacro:test-case -- --tag demo-icfes --delete-tag
```

## Que genera

Por defecto los archivos quedan en:

```txt
apps/back/generated/simulacro-icfes-test-cases/<tag>/
```

Archivos esperados:

- `filled-answer-sheets.pdf`
- `blank-answer-sheets.pdf`
- `expected-results.csv`
- `answer-key.json`
- `session-config.json`
- `manifest.json`
- `README.txt`

## Escenario demo incluido

El caso demo crea un simulacro con:

- `2` sesiones
- materias distribuidas por sesion
- opciones variables por seccion
- bloque de Ingles con opciones `A-H`
- `6` estudiantes demo con escenarios distintos

Escenarios incluidos:

- `Clave exacta`
- `Sesion 1 exacta, sesion 2 corrida +1`
- `Ingles exacto, resto corrido +1`
- `Un blanco por materia`
- `Multiples y blancos para revision manual`
- `Mixto realista por materias`

Esto permite probar:

- lectura perfecta
- errores sistematicos por sesion
- lectura de Ingles con `A-H`
- preguntas en blanco
- preguntas con multiples marcas
- casos que deberian pasar por revision manual

## Recomendaciones de impresion

Configuracion recomendada:

- tamano del papel: `A4`
- doble cara: `desactivado`
- copias por pagina: `1`
- escala: `100%` o `tamano real`

Si solo tienes papel `Letter`:

- usa `ajustar al area imprimible`
- revisa en vista previa que no se recorten los puntos de alineacion
- si el preview ya se ve mal, no imprimas asi

## Flujo sugerido de validacion real

1. Genera el caso demo.
2. Abre `filled-answer-sheets.pdf`.
3. Imprime una copia del PDF lleno.
4. Desde la app, abre el examen demo.
5. Escanea una hoja a la vez.
6. Revisa el resultado detectado.
7. Compara contra `expected-results.csv`.
8. Si necesitas detalle por pregunta, abre `manifest.json`.
9. Si quieres repetir sin volver a imprimir, usa `--reset-tag`.

## Como comparar resultados

Usa `expected-results.csv` para comparar:

- puntaje total
- porcentaje total
- resultado por sesion
- resultado por materia
- global estimado
- si deberia requerir revision manual

Usa `manifest.json` para comparar:

- respuesta esperada por pregunta
- sesion y materia de cada pregunta
- numeracion visible dentro de la sesion
- opcion correcta
- opcion marcada en el escenario demo
- estado esperado: `filled`, `blank` o `multiple`

## Checklist de validacion

Antes de cerrar la POC, revisa al menos esto:

- la hoja correcta se reconoce por barcode
- el estudiante reconocido coincide con la hoja impresa
- la sesion 1 y la sesion 2 se separan correctamente
- cada bloque queda agrupado bajo su materia
- la seccion de Ingles distingue `E`, `F`, `G` y `H`
- las preguntas en blanco no se marcan como correctas por error
- las preguntas con multiples marcas se envian a revision manual o quedan corregibles
- la edicion manual posterior en la app permite completar una respuesta faltante
- una hoja ya guardada vuelve a mostrar aviso de que ya fue revisada si se escanea otra vez
- los examenes estandar de `20`, `30` y `50` preguntas siguen funcionando igual que antes

## Metricas esperadas

Estas metricas son metas operativas razonables, no una garantia matematica:

- reconocimiento de hoja: `6/6` en condiciones de impresion limpia y buena luz
- hoja de `Clave exacta`: ideal `100%`; aceptacion practica `>= 98%` antes de correccion manual
- escenarios con blancos o multiples: deben marcarse como casos a revisar
- bloque de Ingles: no debe colapsar sistematicamente las opciones `E-H` hacia `A-D`

## Casos que conviene revisar manualmente

- hojas impresas con escalado incorrecto
- fotos con sombras duras o reflejos
- hojas dobladas o curvadas
- burbujas parcialmente marcadas
- bloque de Ingles cuando la captura corta la parte baja de las opciones

## Dataset sintetico opcional para calibracion

Si quieres complementar la prueba fisica con datos sinteticos:

```bash
cd /Volumes/JoralmoProSSD500/Documents/Proyectos/Evalio/apps/omr-vision-service
source .venv/bin/activate
python scripts/generate_synthetic_omr.py \
  --output-dir ./data/synthetic-simulacro-demo \
  --count 40 \
  --seed 42 \
  --template-type SIMULACRO_ICFES_V2_VERTICAL \
  --total-questions 223 \
  --options-count 8 \
  --session-config-file /Volumes/JoralmoProSSD500/Documents/Proyectos/Evalio/apps/back/generated/simulacro-icfes-test-cases/demo-icfes/session-config.json

python scripts/evaluate_synthetic_omr.py \
  --manifest ./data/synthetic-simulacro-demo/manifest.json \
  --images all
```

Ese dataset no reemplaza la prueba impresa. Solo ayuda a calibrar el lector en condiciones controladas.

Si quieres comparar ambos formatos de hoja del simulacro, tambien puedes regenerar el caso demo con:

```bash
pnpm --dir apps/back run simulacro:test-case -- --tag demo-icfes --replace-tag --template-type SIMULACRO_ICFES_V1
pnpm --dir apps/back run simulacro:test-case -- --tag demo-icfes --replace-tag --template-type SIMULACRO_ICFES_V2_VERTICAL
```

## Riesgos abiertos

- el bloque de Ingles sigue siendo el mas sensible porque concentra muchas opciones y filas cercanas
- una impresora con escalado agresivo puede mover los puntos de alineacion y afectar toda la lectura
- el `global estimado` sigue una estructura tipo ICFES, pero no es un puntaje oficial del ICFES
- esta primera POC usa una plantilla fija; si luego aparecen muchas variantes de simulacro, habra que versionar la plantilla

## Resultado esperado de esta fase

Al terminar esta validacion deberias poder decir, con evidencia real:

- si la hoja del simulacro se imprime bien
- si la app la escanea y agrupa bien por sesion y materia
- si el lector reconoce `A-H` en condiciones reales
- si el flujo completo convive con los examenes estandar sin romperlos
