"use client";

import { createAuthClient } from "@neon/auth/next";

// No arguments: talks to the same-origin /api/auth proxy route.
export const authClient = createAuthClient();
