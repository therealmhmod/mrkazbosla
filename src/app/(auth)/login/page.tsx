"use client";

import { Compass, Eye, EyeOff } from "lucide-react";
import { useActionState, useState } from "react";

import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ar } from "@/lib/i18n/ar";

import { signInWithEmail } from "./actions";

export default function LoginPage() {
  const [state, formAction, isPending] = useActionState(signInWithEmail, null);
  const [showPassword, setShowPassword] = useState(false);

  return (
    <main className="min-h-screen bg-canvas flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center gap-3 mb-8">
          <span className="inline-flex w-14 h-14 items-center justify-center rounded-2xl bg-primary-gradient text-white">
            <Compass className="w-8 h-8" aria-hidden="true" />
          </span>
          <div className="text-center">
            <h1 className="text-2xl font-bold text-ink">{ar.appName}</h1>
            <p className="text-sm text-muted mt-1">{ar.loginTagline}</p>
          </div>
        </div>

        <section className="rounded-xl border border-line bg-card shadow-sm">
          <form action={formAction} className="flex flex-col gap-5 p-6 sm:p-8">
            <div>
              <h2 className="text-lg font-semibold text-ink">{ar.auth.signInTitle}</h2>
              <p className="text-sm text-muted mt-1">{ar.auth.signInSubtitle}</p>
            </div>

            <Field label={ar.auth.email} htmlFor="email" required>
              <Input
                id="email"
                name="email"
                type="email"
                required
                autoComplete="email"
                dir="ltr"
                className="text-start"
              />
            </Field>

            <Field label={ar.auth.password} htmlFor="password" required>
              <div className="relative">
                <Input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  className="pe-11"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? ar.auth.hidePassword : ar.auth.showPassword}
                  className="absolute end-2 top-1/2 -translate-y-1/2 p-1.5 text-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded"
                >
                  {showPassword ? (
                    <EyeOff className="w-5 h-5" aria-hidden="true" />
                  ) : (
                    <Eye className="w-5 h-5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </Field>

            {state?.error ? (
              <p role="alert" className="text-sm text-red-700 text-start">
                {state.error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={isPending}
              className="h-12 rounded-lg bg-primary-gradient font-semibold shadow-sm disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              {isPending ? ar.auth.signingIn : ar.auth.signInButton}
            </button>
          </form>
        </section>

        <p className="text-center text-xs text-muted mt-6">{ar.internalOnlyNote}</p>
      </div>
    </main>
  );
}
