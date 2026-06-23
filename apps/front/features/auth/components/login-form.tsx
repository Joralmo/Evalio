"use client";

import type { LoginInput } from "@/features/auth/auth.types";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";

const initialCredentials: LoginInput = {
  email: "",
  password: "",
};

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [credentials, setCredentials] =
    useState<LoginInput>(initialCredentials);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const nextPath = normalizeNextPath(searchParams.get("next"));

  function handleChange<K extends keyof LoginInput>(
    key: K,
    value: LoginInput[K],
  ) {
    setCredentials((current) => ({
      ...current,
      [key]: value,
    }));
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    startTransition(() => {
      void submitLogin();
    });
  }

  async function submitLogin() {
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(credentials),
      });

      const payload = (await response.json().catch(() => null)) as
        | { message?: string }
        | null;

      if (!response.ok) {
        console.error("[login-form] Login request failed.", {
          email: credentials.email,
          status: response.status,
          payload,
        });
        setError(payload?.message ?? "No fue posible iniciar sesión.");
        return;
      }

      router.replace(nextPath);
      router.refresh();
    } catch (error) {
      console.error("[login-form] Unexpected login request error.", {
        email: credentials.email,
        error:
          error instanceof Error
            ? {
                name: error.name,
                message: error.message,
                stack: error.stack,
              }
            : error,
      });
      setError("No fue posible iniciar sesión.");
    }
  }

  return (
    <form
      className="space-y-5 rounded-[1.75rem] border p-6 shadow-[0_18px_48px_rgba(2,8,16,0.22)]"
      style={{
        borderColor: "rgba(76,139,247,0.16)",
        backgroundColor: "rgba(16,32,54,0.66)",
      }}
      onSubmit={handleSubmit}
    >
      <div className="space-y-2">
        <label className="text-sm font-medium" htmlFor="email" style={{ color: "var(--brand-text-soft)" }}>
          Correo electrónico
        </label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          required
          value={credentials.email}
          onChange={(event) => handleChange("email", event.target.value)}
          className="w-full rounded-2xl border border-[#274363] bg-[#102036] px-4 py-3 text-sm text-white outline-none transition placeholder:text-[#64748b] focus:border-[#4c8bf7] focus:ring-4 focus:ring-[#4c8bf738]"
          placeholder="profesor@evalio.test"
        />
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium" htmlFor="password" style={{ color: "var(--brand-text-soft)" }}>
          Contraseña
        </label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          required
          value={credentials.password}
          onChange={(event) => handleChange("password", event.target.value)}
          className="w-full rounded-2xl border border-[#274363] bg-[#102036] px-4 py-3 text-sm text-white outline-none transition placeholder:text-[#64748b] focus:border-[#4c8bf7] focus:ring-4 focus:ring-[#4c8bf738]"
          placeholder="Ingresa tu contraseña"
        />
      </div>

      {error ? (
        <div
          className="rounded-2xl border px-4 py-3 text-sm"
          style={{
            borderColor: "rgba(248,113,113,0.32)",
            backgroundColor: "var(--brand-danger-surface)",
            color: "var(--brand-danger-text)",
          }}
        >
          {error}
        </div>
      ) : null}

      <button
        type="submit"
        disabled={isPending}
        className="inline-flex w-full items-center justify-center rounded-2xl bg-[#4c8bf7] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#3b78de] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isPending ? "Ingresando..." : "Entrar al panel"}
      </button>

      <p className="text-xs leading-5" style={{ color: "var(--brand-text-muted)" }}>
        Tu acceso se mantiene de forma segura mientras usas el panel.
      </p>
    </form>
  );
}

function normalizeNextPath(nextPath: string | null): string {
  if (!nextPath || !nextPath.startsWith("/")) {
    return "/dashboard";
  }

  return nextPath;
}
