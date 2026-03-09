# agent.md — Evalio

Este archivo existe para herramientas que esperan `agent.md` en la raiz del repositorio.

## Regla principal

La fuente de verdad operativa sigue siendo [`agent-evalio.md`](./agent-evalio.md). Antes de hacer cambios, usar ese archivo como contexto principal.

## Resumen minimo

- Mantener el monorepo con `apps/front`, `apps/back` y `apps/mobile`
- No usar Turborepo ni Nx salvo solicitud explicita
- No cambiar el stack obligatorio: Next.js, NestJS, Flutter, Prisma y PostgreSQL
- No introducir microservicios ni GraphQL
- El backend es la fuente de verdad para scoring y estado
- Priorizar robustez OMR y revision manual basica sobre UI cosmetica
- Mantener el MVP enfocado en cursos, estudiantes, examenes, answer keys, hojas, escaneo, resultados y revision
