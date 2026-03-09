# PostgreSQL local para Evalio

Este contenedor sirve para probar Prisma localmente con Podman usando la misma
base de configuracion que `apps/back/.env.example`.

## Build

```bash
cd apps/back/docker/postgres
podman compose up -d
```

## Ver logs

```bash
podman compose logs -f
```

## Probar Prisma

```bash
cd /Volumes/JoralmoProSSD500/Documents/Proyectos/Evalio
cp apps/back/.env.example apps/back/.env
cd apps/back
npm run prisma:generate
npm run prisma:migrate -- --name init
```

Para detenerlo:

```bash
cd apps/back/docker/postgres
podman compose down
```
