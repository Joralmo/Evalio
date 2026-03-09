# Evalio Front

Dashboard web de Evalio construido con Next.js, TypeScript y Tailwind.

La guia principal del monorepo, variables de entorno, comandos y despliegue esta en el README raiz:

- [`/Volumes/JoralmoProSSD500/Documents/Proyectos/Evalio/README.md`](/Volumes/JoralmoProSSD500/Documents/Proyectos/Evalio/README.md)

## Variables

Base:

- [`/Volumes/JoralmoProSSD500/Documents/Proyectos/Evalio/apps/front/.env.example`](/Volumes/JoralmoProSSD500/Documents/Proyectos/Evalio/apps/front/.env.example)

Crear archivo local:

```bash
cp apps/front/.env.example apps/front/.env.local
```

## Scripts utiles

```bash
pnpm --dir apps/front run dev
pnpm --dir apps/front run build
pnpm --dir apps/front run lint
```
