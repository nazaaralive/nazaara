import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { admin } from "better-auth/plugins";
import { db } from "@/db/drizzle";
import * as schema from "@/db/auth-schema";

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: schema,
  }),
  emailAndPassword: {
    enabled: true,
    // Public self-sign-up is OFF. Before this, anyone could create an account by
    // calling /api/auth/sign-up/email directly. New team members must be added
    // by an existing admin instead.
    disableSignUp: true,
  },
  baseURL: process.env.BETTER_AUTH_URL,
  // Only our own site may make authenticated requests or be used as a redirect
  // target. Never add "*" or "*.vercel.app" here: anyone can host a site on
  // vercel.app, and "*" switches the protection off entirely.
  trustedOrigins: [
    "https://nazaara.live",
    "https://www.nazaara.live",
    ...(process.env.NODE_ENV === "development"
      ? ["http://localhost:3000", "http://localhost:3001"]
      : []),
  ],
  plugins: [
    nextCookies(),
    admin({
      defaultRole: "user",
      adminRoles: ["admin"],
      adminUserIds: process.env.ADMIN_USER_IDS ? process.env.ADMIN_USER_IDS.split(",") : [],
      impersonationSessionDuration: 60 * 60, // 1 hour
      defaultBanReason: "Violation of terms of service",
      bannedUserMessage: "Your account has been suspended. Please contact support if you believe this is an error."
    })
  ]
});
