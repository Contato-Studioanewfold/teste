"use client";
import { signIn, useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { SessionProvider } from "next-auth/react";

function LoginContent() {
    const { data: session, status } = useSession();
    const router = useRouter();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (session) router.replace("/dashboard");
    }, [session, router]);

    const handleCredentialsLogin = async (e) => {
        e.preventDefault();
        setError("");
        setLoading(true);
        try {
            const res = await signIn("credentials", {
                email,
                password,
                redirect: false
            });
            if (res?.error) {
                setError("Email ou senha incorretos.");
            }
        } catch (e) {
            setError("Erro ao tentar entrar.");
        }
        setLoading(false);
    };

    if (status === "loading") {
        return (
            <div className="login-wrap">
                <div className="loading"><div className="spinner"></div><p>Carregando...</p></div>
            </div>
        );
    }

    return (
        <div className="login-wrap">
            <div className="login-box" style={{ maxWidth: 400 }}>
                <div className="logo" style={{ justifyContent: 'center', marginBottom: 40, marginTop: -20 }}>
                    <img src="/logo-bsmethod-sub-transparent.png" alt="BS Method Logo" style={{ height: 270, maxWidth: '100%', objectFit: 'contain' }} />
                </div>

                <form onSubmit={handleCredentialsLogin} style={{ display: "flex", flexDirection: "column", gap: 14, width: "100%" }}>
                    <input
                        type="email"
                        placeholder="Seu e-mail"
                        value={email}
                        onChange={e => setEmail(e.target.value)}
                        required
                        style={{ padding: "14px 18px", borderRadius: 8, background: "var(--bg3)", border: "1px solid var(--border2)", color: "var(--txt)", outline: "none", fontSize: 14 }}
                    />
                    <input
                        type="password"
                        placeholder="Sua senha"
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        required
                        style={{ padding: "14px 18px", borderRadius: 8, background: "var(--bg3)", border: "1px solid var(--border2)", color: "var(--txt)", outline: "none", fontSize: 14 }}
                    />
                    {error && <div style={{ color: "var(--red)", fontSize: 13, textAlign: "center", marginTop: 4 }}>{error}</div>}
                    <button type="submit" className="login-btn" style={{ marginTop: 8, padding: "14px", borderRadius: 8, fontSize: 15, background: "var(--yellow)", color: "var(--bg)", fontWeight: "bold" }} disabled={loading}>
                        {loading ? "Entrando..." : "Entrar com Senha"}
                    </button>
                </form>

                <div style={{ display: "flex", alignItems: "center", gap: 12, margin: "24px 0", color: "var(--txt3)", fontSize: 12, letterSpacing: 0.5 }}>
                    <div style={{ flex: 1, height: 1, background: "var(--border1)" }}></div>
                    OU
                    <div style={{ flex: 1, height: 1, background: "var(--border1)" }}></div>
                </div>

                <button className="login-btn" style={{ background: "var(--bg3)", border: "1px solid var(--border1)", color: "var(--txt)", padding: "14px", borderRadius: 8 }} onClick={() => signIn("google")}>
                    <svg viewBox="0 0 24 24"><path fill="var(--txt)" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" /><path fill="var(--txt)" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" /><path fill="var(--txt)" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" /><path fill="var(--txt)" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" /></svg>
                    Continuar com Google
                </button>
            </div>
        </div>
    );
}

export default function LoginPage() {
    return (
        <SessionProvider>
            <LoginContent />
        </SessionProvider>
    );
}
