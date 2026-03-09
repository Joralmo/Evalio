# Evalio Back

API de Evalio construida con NestJS, Prisma y PostgreSQL.

La guia principal del monorepo, variables de entorno, comandos, Prisma, Railway y mobile esta en el README raiz:

- [`/Volumes/JoralmoProSSD500/Documents/Proyectos/Evalio/README.md`](/Volumes/JoralmoProSSD500/Documents/Proyectos/Evalio/README.md)

## Variables

Base:

- [`/Volumes/JoralmoProSSD500/Documents/Proyectos/Evalio/apps/back/.env.example`](/Volumes/JoralmoProSSD500/Documents/Proyectos/Evalio/apps/back/.env.example)

Crear archivo local:

```bash
cp apps/back/.env.example apps/back/.env
```

## Scripts utiles

```bash
pnpm --dir apps/back run start:dev
pnpm --dir apps/back run build
pnpm --dir apps/back run lint
pnpm --dir apps/back run prisma:generate
pnpm --dir apps/back run prisma:migrate
pnpm --dir apps/back run prisma:studio
```
