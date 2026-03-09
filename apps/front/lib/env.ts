const defaultApiUrl = "http://localhost:3001/api";

export const publicEnv = {
  apiUrl: (process.env.NEXT_PUBLIC_API_URL ?? defaultApiUrl).replace(/\/$/, ""),
};
