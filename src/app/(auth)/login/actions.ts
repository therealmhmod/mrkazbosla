"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { getAuth } from "@/lib/auth/server";
import { ar } from "@/lib/i18n/ar";

export type SignInState = { error: string } | null;

const signInInput = z.object({
  email: z.email(),
  password: z.string().min(1),
});

export async function signInWithEmail(
  _prevState: SignInState,
  formData: FormData,
): Promise<SignInState> {
  const parsed = signInInput.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { error: ar.auth.missingFields };
  }

  const { error } = await getAuth().signIn.email(parsed.data);
  if (error) {
    // Never reveal whether the email exists or which field was wrong.
    return {
      error:
        error.code === "invalid_credentials" ? ar.auth.invalidCredentials : ar.auth.missingFields,
    };
  }

  redirect("/");
}
