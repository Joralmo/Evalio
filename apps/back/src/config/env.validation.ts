const VALID_NODE_ENVS = ['development', 'test', 'production'] as const;
const VALID_STORAGE_PROVIDERS = ['local'] as const;

const getString = (value: unknown, key: string, fallback?: string): string => {
  if (typeof value === 'string' && value.trim().length > 0) {
    return value;
  }

  if (fallback !== undefined) {
    return fallback;
  }

  throw new Error(`Environment variable ${key} is required.`);
};

const getPort = (value: unknown, key: string, fallback: number): number => {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  const port = Number(value);
  if (Number.isInteger(port) && port > 0) {
    return port;
  }

  throw new Error(`Environment variable ${key} must be a valid port number.`);
};

const getPositiveInteger = (
  value: unknown,
  key: string,
  fallback: number,
): number => {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  const parsed = Number(value);
  if (Number.isInteger(parsed) && parsed > 0) {
    return parsed;
  }

  throw new Error(`Environment variable ${key} must be a positive integer.`);
};

const getBoolean = (
  value: unknown,
  key: string,
  fallback: boolean,
): boolean => {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  if (value === 'true') {
    return true;
  }

  if (value === 'false') {
    return false;
  }

  throw new Error(`Environment variable ${key} must be "true" or "false".`);
};

export const validateEnv = (
  config: Record<string, unknown>,
): Record<string, unknown> => {
  const nodeEnv = getString(config.NODE_ENV, 'NODE_ENV', 'development');
  const storageProvider = getString(
    config.STORAGE_PROVIDER,
    'STORAGE_PROVIDER',
    'local',
  );

  if (!VALID_NODE_ENVS.includes(nodeEnv as (typeof VALID_NODE_ENVS)[number])) {
    throw new Error(
      `Environment variable NODE_ENV must be one of: ${VALID_NODE_ENVS.join(', ')}.`,
    );
  }

  if (
    !VALID_STORAGE_PROVIDERS.includes(
      storageProvider as (typeof VALID_STORAGE_PROVIDERS)[number],
    )
  ) {
    throw new Error(
      `Environment variable STORAGE_PROVIDER must be one of: ${VALID_STORAGE_PROVIDERS.join(', ')}.`,
    );
  }

  return {
    NODE_ENV: nodeEnv,
    PORT: getPort(config.PORT, 'PORT', 3001),
    API_PREFIX: getString(config.API_PREFIX, 'API_PREFIX', 'api'),
    CORS_ORIGIN: getString(config.CORS_ORIGIN, 'CORS_ORIGIN', '*'),
    CORS_CREDENTIALS: getBoolean(
      config.CORS_CREDENTIALS,
      'CORS_CREDENTIALS',
      false,
    ),
    DATABASE_URL: getString(config.DATABASE_URL, 'DATABASE_URL'),
    STORAGE_PROVIDER: storageProvider,
    LOCAL_STORAGE_BASE_PATH: getString(
      config.LOCAL_STORAGE_BASE_PATH,
      'LOCAL_STORAGE_BASE_PATH',
      'uploads',
    ),
    JWT_SECRET: getString(config.JWT_SECRET, 'JWT_SECRET'),
    JWT_EXPIRES_IN: getString(config.JWT_EXPIRES_IN, 'JWT_EXPIRES_IN', '1d'),
    BCRYPT_SALT_ROUNDS: getPositiveInteger(
      config.BCRYPT_SALT_ROUNDS,
      'BCRYPT_SALT_ROUNDS',
      12,
    ),
  };
};
