import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { db } from "@/lib/mongo";

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Google({
      authorization: {
        params: {
          scope:
            "openid email profile https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.readonly",
          access_type: "offline",
          prompt: "consent",
        },
      },
    }),
  ],
  callbacks: {
    async jwt({ token, account }) {
      // On sign-in, keep the refresh token in MongoDB (not in the browser).
      if (account?.refresh_token && token.email) {
        const d = await db();
        await d.collection("users").updateOne(
          { email: token.email },
          {
            $set: {
              email: token.email,
              name: token.name,
              refreshToken: account.refresh_token,
              updatedAt: new Date(),
            },
          },
          { upsert: true }
        );
      }
      return token;
    },
  },
});