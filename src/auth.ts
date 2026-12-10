import "server-only";
import { PrismaAdapter } from "@auth/prisma-adapter";
import NextAuth from "next-auth";
import type { DefaultSession } from "next-auth";
import Google from "next-auth/providers/google";
import Resend from "next-auth/providers/resend";
import { buildSignInEmail } from "@/emails/signin";
import { emailCommon, send } from "@/emails/instance";
import { db } from "@/lib/db";
import { env } from "@/lib/env";

declare module "next-auth" {
  interface Session {
    user: { id: string } & DefaultSession["user"];
  }
}

const LINK_LIFETIME_SECONDS = 60 * 60; // a sign-in link works once and lasts an hour
const DAY = 24 * 60 * 60;

/** The sign-in email: the branded template, sent from the production domain (src/emails). */
async function sendSignInEmail({ identifier, url }: { identifier: string; url: string }) {
  const { subject, html, text } = buildSignInEmail({ url, lifetimeMinutes: LINK_LIFETIME_SECONDS / 60, ...emailCommon() });
  await send("signin", { to: identifier, subject, html, text });
}

// The config is a function so nothing reads the environment or opens a database connection at import time.
export const { handlers, auth, signIn, signOut } = NextAuth(() => {
  const e = env();
  return {
    // The generated client has a custom output path, so its type is not the one the adapter names.
    adapter: PrismaAdapter(db() as unknown as Parameters<typeof PrismaAdapter>[0]),
    session: { strategy: "database", maxAge: 30 * DAY, updateAge: DAY },
    providers: [
      Google({
        clientId: e.AUTH_GOOGLE_ID,
        clientSecret: e.AUTH_GOOGLE_SECRET,
        // Safe here: Google only returns verified addresses and an email link proves control of the address,
        // so Google and email-link sign-ins for one address reach one account (never use this with a provider
        // that does not verify the address).
        allowDangerousEmailAccountLinking: true,
      }),
      Resend({
        apiKey: e.AUTH_RESEND_KEY,
        from: e.EMAIL_FROM,
        maxAge: LINK_LIFETIME_SECONDS,
        sendVerificationRequest: sendSignInEmail,
      }),
    ],
    pages: { signIn: "/sign-in", verifyRequest: "/sign-in/check-email", error: "/sign-in/error" },
    events: {
      // The adapter stores the photo only when the account is created; keep it current at every Google sign-in.
      async signIn({ user, account, profile }) {
        const picture = account?.provider === "google" ? profile?.picture : undefined;
        if (user.id && typeof picture === "string" && picture !== user.image) {
          await db().user.update({ where: { id: user.id }, data: { image: picture } });
        }
      },
    },
    callbacks: {
      session({ session, user }) {
        session.user.id = user.id;
        return session;
      },
      // Only same-site addresses are ever followed after signing in.
      redirect({ url, baseUrl }) {
        if (url.startsWith("/") && !url.startsWith("//") && !url.startsWith("/\\")) return `${baseUrl}${url}`;
        try {
          return new URL(url).origin === baseUrl ? url : baseUrl;
        } catch {
          return baseUrl;
        }
      },
    },
  };
});
