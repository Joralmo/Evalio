const parseCorsOrigins = (value: string): string[] => {
  const origins = value
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return origins.length === 0 || origins.includes('*') ? ['*'] : origins;
};

export default () => ({
  app: {
    nodeEnv: process.env.NODE_ENV ?? 'development',
    port: Number(process.env.PORT ?? 3001),
    apiPrefix: process.env.API_PREFIX ?? 'api',
  },
  cors: {
    origins: parseCorsOrigins(process.env.CORS_ORIGIN ?? '*'),
    credentials: process.env.CORS_CREDENTIALS === 'true',
  },
  database: {
    url: process.env.DATABASE_URL ?? '',
  },
  storage: {
    provider: process.env.STORAGE_PROVIDER ?? 'local',
    localBasePath: process.env.LOCAL_STORAGE_BASE_PATH ?? 'uploads',
  },
  auth: {
    jwtSecret: process.env.JWT_SECRET ?? '',
    jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '1d',
    bcryptSaltRounds: Number(process.env.BCRYPT_SALT_ROUNDS ?? 12),
  },
});
