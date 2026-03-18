import NextAuth from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import CredentialsProvider from "next-auth/providers/credentials";
import { db } from "./firebase-admin";
import bcrypt from "bcryptjs";

export const authOptions = {
    providers: [
        GoogleProvider({
            clientId: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        }),
        CredentialsProvider({
            name: "Credentials",
            credentials: {
                email: { label: "Email", type: "text" },
                password: { label: "Senha", type: "password" }
            },
            async authorize(credentials) {
                if (!credentials?.email || !credentials?.password) return null;

                const email = credentials.email.toLowerCase();

                try {
                    const userDoc = await db.collection("users").doc(email).get();
                    if (userDoc.exists) {
                        const userData = userDoc.data();
                        const hash = userData.passwordHash;
                        if (!hash) return null;

                        const isValid = await bcrypt.compare(credentials.password, hash);
                        if (isValid) {
                            return { id: email, email: email, name: userData.name };
                        }
                    }
                } catch (e) {
                    console.error("[AUTH] Firestore credentials error:", e.message);
                }

                return null;
            }
        }),
    ],
    callbacks: {
        async signIn({ user }) {
            console.log("[AUTH] signIn attempt:", user.email);
            if (!user.email) return false;
            const email = user.email.toLowerCase();

            try {
                const userDoc = await db.collection("users").doc(email).get();
                if (userDoc.exists || email === "contato.bsmethod@gmail.com") {
                    console.log("[AUTH] Authorized via Firestore:", email);
                    return true;
                }
            } catch (e) {
                console.error("[AUTH] Error checking Firestore during signIn:", e.message);
                return false;
            }

            console.log("[AUTH] Denied:", email);
            return false;
        },

        async session({ session }) {
            if (!session?.user?.email) return session;
            const email = session.user.email.toLowerCase();

            try {
                const userDoc = await db.collection("users").doc(email).get();
                const adminEmails = ["contato.bsmethod@gmail.com", "bernardomansure@gmail.com"];
                if (userDoc.exists || adminEmails.includes(email)) {
                    const userData = userDoc.exists ? userDoc.data() : {};
                    session.user.role = adminEmails.includes(email) ? "coord" : (userData.role || "orientador");

                    // Impersonation logic
                    try {
                        const { cookies } = await import("next/headers");
                        const cookieStore = cookies();

                        const roleOverride = cookieStore.get("bsflow_role_override");
                        if (roleOverride && (adminEmails.includes(email) || userData.role === "coord")) {
                            session.user.role = roleOverride.value;
                        }

                        const imp = cookieStore.get("bsflow_impersonate");
                        if (imp) {
                            const data = JSON.parse(imp.value);
                            session.user.impersonating = data;
                        }
                    } catch (e) {
                        // Ignore header errors in some environments
                    }
                }
            } catch (e) {
                console.error("[AUTH] Session error:", e.message);
            }
            return session;
        },
    },
    pages: {
        signIn: "/",
        error: "/",
    },
};

export default NextAuth(authOptions);

