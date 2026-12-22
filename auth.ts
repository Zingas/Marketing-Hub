import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { resolveAccess } from "@/lib/access";
import { askLink } from "@/lib/access-requests";
import { getSettingsFresh } from "@/lib/settings";

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [Google],
  pages: { signIn: "/login", error: "/login" },
  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 },
  callbacks: {
    async signIn({ user, profile }) {
      if (!user.email || profile?.email_verified === false) return false;
      if (resolveAccess(user.email, await getSettingsFresh()) !== null) return true;
      // Google has confirmed who they are, so they can ask HQ to let them in.
      return askLink({ email: user.email, name: user.name ?? "" });
    },
  },
});
