"use client";

import { Compass, Eye, EyeOff, FlaskConical } from "lucide-react";
import { useActionState, useState } from "react";

import { SlowWaitNotice } from "@/components/domain/slow-wait-notice";
import { Field } from "@/components/ui/field";
import { Input, InputGroup } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { ar } from "@/lib/i18n/ar";

import { signInWithEmail } from "./actions";

export function LoginForm({ isDemo }: { isDemo: boolean }) {
  const [state, formAction, isPending] = useActionState(signInWithEmail, null);
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  function fillDemoCredentials() {
    setEmail("demo@bousla.demo");
    setPassword("demo1234");
  }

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
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
                dir="ltr"
              />
            </Field>

            <Field label={ar.auth.password} htmlFor="password" required>
              <InputGroup
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
                dir="ltr"
                endAddon={
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? ar.auth.hidePassword : ar.auth.showPassword}
                    className="p-1 text-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded"
                  >
                    {showPassword ? (
                      <EyeOff className="w-5 h-5" aria-hidden="true" />
                    ) : (
                      <Eye className="w-5 h-5" aria-hidden="true" />
                    )}
                  </button>
                }
              />
            </Field>

            {state?.error ? (
              <p role="alert" className="text-sm text-red-700 text-start">
                {state.error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={isPending}
              aria-busy={isPending || undefined}
              className="h-12 inline-flex items-center justify-center gap-2 rounded-lg bg-primary-gradient font-semibold shadow-sm active:scale-[0.98] motion-reduce:active:scale-100 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              {isPending ? <Spinner size="xs" /> : null}
              <span>{isPending ? ar.auth.signingIn : ar.auth.signInButton}</span>
            </button>
            <SlowWaitNotice pending={isPending} className="justify-center" />
          </form>
        </section>

        {isDemo ? (
          <div
            data-testid="demo-login-hint"
            className="mt-4 rounded-xl border border-amber-300/80 bg-amber-50/90 p-4 text-sm text-amber-950"
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2 font-semibold">
                <FlaskConical className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
                <span>{ar.demo.loginHintTitle}</span>
              </div>
              <button
                type="button"
                onClick={fillDemoCredentials}
                className="text-xs font-medium text-amber-900 underline underline-offset-2 hover:text-amber-700"
              >
                {ar.demo.loginHintFill}
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-amber-900">
              <span>
                {ar.auth.email}:{" "}
                <code dir="ltr" className="rounded bg-white/80 px-1.5 py-0.5 font-mono">
                  demo@bousla.demo
                </code>
              </span>
              <span>
                {ar.auth.password}:{" "}
                <code dir="ltr" className="rounded bg-white/80 px-1.5 py-0.5 font-mono">
                  demo1234
                </code>
              </span>
            </div>
          </div>
        ) : null}

        <p className="text-center text-xs text-muted mt-6">{ar.internalOnlyNote}</p>
      </div>
    </main>
  );
}
