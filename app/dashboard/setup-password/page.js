"use client";
import { useState, useEffect } from "react";
import { useSearchParams, useRouter } from "next/navigation";

export default function SetupPasswordPage() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const token = searchParams.get("token");

    const [password, setPassword] = useState("");
    const [confirm, setConfirm] = useState("");
    const [status, setStatus] = useState("idle"); // idle, loading, success, error
    const [msg, setMsg] = useState("");

    if (!token) {
        return (
            <div style={{ height: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg1)" }}>
                <div style={{ textAlign: "center", padding: 40, background: "var(--bg2)", borderRadius: 20, border: "1px solid var(--border1)" }}>
                    <h2 style={{ color: "var(--red)" }}>Token Inválido</h2>
                    <p style={{ color: "var(--txt2)" }}>Este link é inválido ou expirou.</p>
                </div>
            </div>
        );
    }

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (password !== confirm) {
            setMsg("As senhas não coincidem.");
            return;
        }
        if (password.length < 6) {
            setMsg("A senha deve ter pelo menos 6 caracteres.");
            return;
        }

        setStatus("loading");
        try {
            const res = await fetch("/api/auth/setup-password", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ token, password })
            });
            const data = await res.json();
            if (res.ok) {
                setStatus("success");
                setTimeout(() => router.push("/"), 3000);
            } else {
                setStatus("error");
                setMsg(data.error || "Erro ao definir senha.");
            }
        } catch (e) {
            setStatus("error");
            setMsg("Erro de conexão.");
        }
    };

    if (status === "success") {
        return (
            <div style={{ height: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg1)" }}>
                <div style={{ textAlign: "center", padding: 40, background: "var(--bg2)", borderRadius: 20, border: "1px solid var(--border1)", maxWidth: 400 }}>
                    <div style={{ marginBottom: 20 }}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="var(--green)" strokeWidth="3" style={{ width: 50, height: 50 }}>
                            <polyline points="20 6 9 17 4 12" />
                        </svg>
                    </div>
                    <h2>Senha Definida!</h2>
                    <p style={{ color: "var(--txt2)", marginTop: 10 }}>Sua senha foi configurada com sucesso. Você será redirecionado para o login em instantes.</p>
                </div>
            </div>
        );
    }

    return (
        <div style={{ height: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg1)" }}>
            <div style={{ width: "100%", maxWidth: 400, padding: 32, background: "var(--bg2)", borderRadius: 24, border: "1px solid var(--border1)", boxShadow: "0 20px 50px rgba(0,0,0,0.3)" }}>
                <div style={{ textAlign: "center", marginBottom: 32 }}>
                    <div style={{ width: 64, height: 64, background: "var(--accent)", borderRadius: 16, display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px" }}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 32, height: 32, color: "var(--brand)" }}>
                            <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                        </svg>
                    </div>
                    <h2 style={{ fontSize: 24, fontWeight: 800 }}>Definir Senha</h2>
                    <p style={{ color: "var(--txt3)", fontSize: 14, marginTop: 8 }}>Crie uma senha segura para acessar o BS Flow.</p>
                </div>

                <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                    <div>
                        <label style={{ fontSize: 12, fontWeight: 700, color: "var(--txt2)", marginBottom: 8, display: "block" }}>NOVA SENHA</label>
                        <input
                            type="password"
                            value={password}
                            onChange={e => setPassword(e.target.value)}
                            required
                            placeholder="••••••••"
                            style={{ width: "100%", padding: "12px 16px", borderRadius: 12, background: "var(--bg3)", border: "1px solid var(--border2)", color: "var(--txt)" }}
                        />
                    </div>
                    <div>
                        <label style={{ fontSize: 12, fontWeight: 700, color: "var(--txt2)", marginBottom: 8, display: "block" }}>CONFIRMAR SENHA</label>
                        <input
                            type="password"
                            value={confirm}
                            onChange={e => setConfirm(e.target.value)}
                            required
                            placeholder="••••••••"
                            style={{ width: "100%", padding: "12px 16px", borderRadius: 12, background: "var(--bg3)", border: "1px solid var(--border2)", color: "var(--txt)" }}
                        />
                    </div>

                    {msg && <div style={{ color: "var(--red)", fontSize: 13, background: "rgba(255,100,100,0.1)", padding: "10px 14px", borderRadius: 8, border: "1px solid rgba(255,100,100,0.2)" }}>{msg}</div>}

                    <button
                        type="submit"
                        disabled={status === "loading"}
                        style={{
                            marginTop: 10,
                            padding: "14px",
                            borderRadius: 12,
                            border: "none",
                            background: "var(--accent)",
                            color: "#fff",
                            fontWeight: 700,
                            fontSize: 16,
                            cursor: "pointer",
                            boxShadow: "0 10px 20px rgba(109,179,197,0.3)"
                        }}
                    >
                        {status === "loading" ? "Processando..." : "Salvar Senha"}
                    </button>
                </form>
            </div>
        </div>
    );
}
