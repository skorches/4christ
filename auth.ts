import NextAuth from "next-auth";
import Google from "next-auth/providers/google";

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [Google],
  session: { strategy: "jwt", maxAge: 7 * 24 * 60 * 60 },
  callbacks: {
    signIn({ account, profile }) {
      // Email-based team privileges require a verified Google email address.
      return account?.provider === "google" && profile?.email_verified === true;
    },
    jwt({ token, account }) {
      if (account?.provider === "google") token.sub = `google:${account.providerAccountId}`;
      return token;
    },
    session({ session, token }) {
      if (session.user && token.sub) session.user.id = token.sub;
      return session;
    },
  },
});
