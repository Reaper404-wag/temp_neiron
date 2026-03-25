import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { admin } from "better-auth/plugins";
import { apiKey } from "@better-auth/api-key";
import { prisma } from "./prisma";
import { sendEmail } from "./email";
import { verifyEmailTemplate, resetPasswordTemplate } from "./email-templates";

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  baseURL: process.env.PUBLIC_SITE_URL || import.meta.env.PUBLIC_SITE_URL || "http://localhost:4321",
  trustedOrigins: [
    process.env.PUBLIC_SITE_URL || import.meta.env.PUBLIC_SITE_URL || "http://localhost:4321",
    ...(process.env.EXTRA_ORIGINS ? process.env.EXTRA_ORIGINS.split(",") : []),
    "http://localhost:4322",
  ],
  secret: process.env.BETTER_AUTH_SECRET || import.meta.env.BETTER_AUTH_SECRET,
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 6,
    requireEmailVerification: true,
    sendResetPassword: async ({ user, url }) => {
      await sendEmail({
        to: user.email,
        subject: "Сброс пароля — Нейрон",
        html: resetPasswordTemplate(url),
      });
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      await sendEmail({
        to: user.email,
        subject: "Подтвердите email — Нейрон",
        html: verifyEmailTemplate(url),
      });
    },
  },
  session: {
    expiresIn: 30 * 24 * 60 * 60,
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60,
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          // Prevent duplicate email registration
          const existing = await prisma.user.findFirst({
            where: { email: user.email },
          });
          if (existing) {
            return false;
          }
          return user;
        },
      },
    },
  },
  plugins: [
    admin({
      defaultRole: "user",
      adminRoles: ["admin"],
    }),
    apiKey({
      defaultRateLimitEnabled: true,
      defaultRateLimitTimeWindow: 60 * 1000,
      defaultRateLimitMax: 60,
      enableMetadata: true,
    }),
  ],
  advanced: {
    useSecureCookies: process.env.NODE_ENV === "production",
    ipAddress: {
      ipAddressHeaders: ["x-forwarded-for", "x-real-ip"],
    },
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 30,
  },
});

export type Auth = typeof auth;
