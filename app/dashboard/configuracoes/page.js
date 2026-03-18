"use client";
import { useState, useEffect, useRef } from "react";
import { useSession } from "next-auth/react";

/* ─── Shared style constants ─── */
const card = {
    background: "var(--bg2)", border: "1px solid var(--border)",
    borderRadius: 12, padding: 24, marginBottom: 24,
    boxShadow: "0 4px 12px rgba(0,0,0,0.15)"
};
const inputStyle = {
    width: "100%", padding: "10px 14px", borderRadius: 8,
    border: "1px solid var(--border)", background: "var(--bg3)",
    color: "var(--txt)", fontSize: 14, outline: "none", boxSizing: "border-box",
};
const btnPrimary = {
    padding: "10px 24px", background: "var(--accent)", color: "#fff",
    border: "none", borderRadius: 8, fontWeight: 700, fontSize: 13,
    cursor: "pointer", transition: "all .2s",
};
const labelStyle = { fontSize: 12, fontWeight: 600, color: "var(--txt2)", marginBottom: 6, display: "block", textTransform: "uppercase", letterSpacing: ".5px" };

export default function ConfiguracoesPage() {
    const { data: session } = useSession();
    const isCoord = session?.user?.role === "coord";
    const [activeSection, setActiveSection] = useState("senha");
    const [menuOpen, setMenuOpen] = useState(false);
    const menuRef = useRef(null);

    useEffect(() => {
        const handler = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false); };
        document.addEventListener("mousedown", handler);
        return () => document.removeEventListener("mousedown", handler);
    }, []);

    const menuItems = [
        { key: "senha", label: "Redefinir Senha", icon: "🔒", always: true },
        { key: "ano-letivo", label: "Definir Ano Letivo", icon: "📅", coordOnly: true },
        { key: "acessos", label: "Gerenciar Níveis de Acesso", icon: "👥", coordOnly: true },
    ].filter(item => item.always || (item.coordOnly && isCoord));

    return (
        <div style={{ maxWidth: 800, margin: "0 auto" }}>
            <div className="page-header" style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <h2 style={{ display: "flex", gap: 10, alignItems: "center" }}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 22, height: 22, color: "var(--brand)" }}>
                        <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
                        <circle cx="12" cy="12" r="3" />
                    </svg>
                    Configurações
                </h2>

                <div ref={menuRef} style={{ position: "relative" }}>
                    <button
                        onClick={() => setMenuOpen(!menuOpen)}
                        style={{
                            background: "var(--bg3)", border: "1px solid var(--border)",
                            borderRadius: 8, padding: 8, cursor: "pointer",
                            color: "var(--txt2)", display: "flex", alignItems: "center",
                            justifyContent: "center", transition: "all .2s",
                        }}
                    >
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                            <circle cx="12" cy="5" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="12" cy="19" r="2" />
                        </svg>
                    </button>

                    {menuOpen && (
                        <div style={{
                            position: "absolute", top: "calc(100% + 8px)", right: 0,
                            background: "var(--bg2)", border: "1px solid var(--border2)",
                            borderRadius: 12, minWidth: 260, zIndex: 100,
                            boxShadow: "0 12px 36px rgba(0,0,0,.5)", padding: 6,
                            animation: "fadeIn .12s ease-out",
                        }}>
                            {menuItems.map(item => (
                                <button
                                    key={item.key}
                                    onClick={() => { setActiveSection(item.key); setMenuOpen(false); }}
                                    style={{
                                        display: "flex", alignItems: "center", gap: 10,
                                        width: "100%", padding: "11px 14px", border: "none",
                                        background: activeSection === item.key ? "rgba(109,179,197,.15)" : "transparent",
                                        color: activeSection === item.key ? "var(--accent)" : "var(--txt)",
                                        fontWeight: activeSection === item.key ? 700 : 500,
                                        fontSize: 13, cursor: "pointer", borderRadius: 8,
                                        textAlign: "left", transition: "all .15s",
                                    }}
                                >
                                    <span style={{ fontSize: 16, width: 22, textAlign: "center" }}>{item.icon}</span>
                                    {item.label}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            <div className="page-body">
                {activeSection === "senha" && <RedefinirSenhaSection session={session} isCoord={isCoord} />}
                {activeSection === "ano-letivo" && isCoord && <AnoLetivoSection />}
                {activeSection === "acessos" && isCoord && <NiveisAcessoSection />}
            </div>

            <style>{`@keyframes fadeIn { from { opacity:0; transform: translateY(-6px); } to { opacity:1; transform: translateY(0); } }`}</style>
        </div>
    );
}

/* ─── Redefinir Senha ─── */
function RedefinirSenhaSection({ session, isCoord }) {
    const [currentPassword, setCurrentPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState({ type: "", text: "" });

    const handleSubmit = async (e) => {
        e.preventDefault();
        setMessage({ type: "", text: "" });
        if (newPassword !== confirmPassword) { setMessage({ type: "error", text: "As novas senhas não coincidem." }); return; }
        if (newPassword.length < 6) { setMessage({ type: "error", text: "A nova senha deve ter pelo menos 6 caracteres." }); return; }
        setLoading(true);
        try {
            const res = await fetch("/api/auth/profile", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ currentPassword, newPassword }),
            });
            const data = await res.json();
            if (res.ok) {
                setMessage({ type: "success", text: "Senha alterada com sucesso!" });
                setCurrentPassword(""); setNewPassword(""); setConfirmPassword("");
            } else setMessage({ type: "error", text: data.error || "Erro ao alterar senha." });
        } catch { setMessage({ type: "error", text: "Erro na conexão." }); }
        setLoading(false);
    };

    return (
        <>
            <div style={card}>
                <h3 style={{ margin: "0 0 4px", fontSize: 18, color: "var(--txt)", display: "flex", alignItems: "center", gap: 8 }}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 18, height: 18, color: "var(--brand)" }}>
                        <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                    Redefinir Senha
                </h3>
                <p style={{ color: "var(--txt3)", fontSize: 13, marginBottom: 24 }}>Mantenha sua conta segura alterando sua senha regularmente.</p>

                <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                    <div>
                        <label style={labelStyle}>Senha Atual</label>
                        <input type="password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} placeholder="••••••••" required style={inputStyle} />
                    </div>
                    <div style={{ height: 1, background: "var(--border)", margin: "4px 0" }} />
                    <div>
                        <label style={labelStyle}>Nova Senha</label>
                        <input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="Pelo menos 6 caracteres" required style={inputStyle} />
                    </div>
                    <div>
                        <label style={labelStyle}>Confirmar Nova Senha</label>
                        <input type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} placeholder="Repita a nova senha" required style={inputStyle} />
                    </div>
                    {message.text && (
                        <div style={{
                            padding: 12, borderRadius: 8, fontSize: 13, fontWeight: 500,
                            background: message.type === "success" ? "rgba(76,175,80,.1)" : "rgba(255,87,87,.1)",
                            color: message.type === "success" ? "#4caf50" : "#ff5757",
                            border: `1px solid ${message.type === "success" ? "rgba(76,175,80,.2)" : "rgba(255,87,87,.2)"}`,
                        }}>
                            {message.type === "success" ? "✅" : "⚠️"} {message.text}
                        </div>
                    )}
                    <div style={{ display: "flex", justifyContent: "flex-end" }}>
                        <button type="submit" disabled={loading} style={{ ...btnPrimary, opacity: loading ? 0.6 : 1 }}>
                            {loading ? "Salvando..." : "Atualizar Senha"}
                        </button>
                    </div>
                </form>
            </div>

            {/* Informações da Conta — only in Redefinir Senha */}
            <div style={card}>
                <h3 style={{ margin: "0 0 16px", fontSize: 18, color: "var(--txt)" }}>Informações da Conta</h3>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: 12, background: "var(--bg3)", borderRadius: 8 }}>
                        <span style={{ color: "var(--txt3)", fontSize: 13 }}>E-mail:</span>
                        <span style={{ fontWeight: 600, color: "var(--txt)", fontSize: 13 }}>{session?.user?.email}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: 12, background: "var(--bg3)", borderRadius: 8 }}>
                        <span style={{ color: "var(--txt3)", fontSize: 13 }}>Nível de Acesso:</span>
                        <span style={{
                            fontWeight: 700, fontSize: 11, textTransform: "uppercase",
                            background: "var(--accent)", color: "#fff",
                            padding: "4px 10px", borderRadius: 4, letterSpacing: ".5px"
                        }}>
                            {isCoord ? "Coordenação" : "Orientador"}
                        </span>
                    </div>
                </div>
            </div>
        </>
    );
}

/* ─── Definir Ano Letivo ─── */
function AnoLetivoSection() {
    const [inicio, setInicio] = useState("");
    const [fim, setFim] = useState("");
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState({ type: "", text: "" });

    useEffect(() => {
        fetch("/api/configuracoes").then(r => r.json()).then(data => {
            if (data.anoLetivo) { setInicio(data.anoLetivo.inicio || ""); setFim(data.anoLetivo.fim || ""); }
        }).catch(() => { });
    }, []);

    const handleSave = async () => {
        if (!inicio || !fim) { setMessage({ type: "error", text: "Preencha início e fim." }); return; }
        if (new Date(fim) <= new Date(inicio)) { setMessage({ type: "error", text: "A data de fim deve ser posterior ao início." }); return; }
        setLoading(true); setMessage({ type: "", text: "" });
        try {
            const res = await fetch("/api/configuracoes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ anoLetivo: { inicio, fim } }) });
            if (res.ok) setMessage({ type: "success", text: "Ano letivo salvo com sucesso!" });
            else setMessage({ type: "error", text: "Erro ao salvar." });
        } catch { setMessage({ type: "error", text: "Erro na conexão." }); }
        setLoading(false);
    };

    return (
        <div style={card}>
            <h3 style={{ margin: "0 0 4px", fontSize: 18, color: "var(--txt)", display: "flex", alignItems: "center", gap: 8 }}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 18, height: 18, color: "var(--brand)" }}>
                    <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                    <line x1="16" y1="2" x2="16" y2="6" />
                    <line x1="8" y1="2" x2="8" y2="6" />
                    <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
                Definir Ano Letivo
            </h3>
            <p style={{ color: "var(--txt3)", fontSize: 13, marginBottom: 24 }}>Defina o período em que as sessões podem ser agendadas.</p>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
                <div>
                    <label style={labelStyle}>Início</label>
                    <input type="date" value={inicio} onChange={e => setInicio(e.target.value)} style={inputStyle} />
                </div>
                <div>
                    <label style={labelStyle}>Fim</label>
                    <input type="date" value={fim} onChange={e => setFim(e.target.value)} style={inputStyle} />
                </div>
            </div>

            {inicio && fim && new Date(fim) > new Date(inicio) && (
                <div style={{
                    padding: "10px 14px", background: "rgba(109,179,197,.08)", borderRadius: 8,
                    fontSize: 13, color: "var(--accent)", marginBottom: 16,
                    border: "1px solid rgba(109,179,197,.15)"
                }}>
                    📆 {new Date(inicio + "T12:00:00").toLocaleDateString("pt-BR")} → {new Date(fim + "T12:00:00").toLocaleDateString("pt-BR")}
                    {" "}· {Math.round((new Date(fim) - new Date(inicio)) / 86400000)} dias
                </div>
            )}

            {message.text && (
                <div style={{
                    padding: 12, borderRadius: 8, fontSize: 13, fontWeight: 500, marginBottom: 16,
                    background: message.type === "success" ? "rgba(76,175,80,.1)" : "rgba(255,87,87,.1)",
                    color: message.type === "success" ? "#4caf50" : "#ff5757",
                }}>
                    {message.type === "success" ? "✅" : "⚠️"} {message.text}
                </div>
            )}

            <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <button onClick={handleSave} disabled={loading} style={{ ...btnPrimary, opacity: loading ? 0.6 : 1 }}>
                    {loading ? "Salvando..." : "Salvar Ano Letivo"}
                </button>
            </div>
        </div>
    );
}

/* ─── Gerenciar Níveis de Acesso ─── */
function NiveisAcessoSection() {
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(null);

    const ROLES = [
        { key: "aluno", label: "Aluno", color: "#a0a0a0", disabled: true, tooltip: "Em breve" },
        { key: "orientador", label: "Orientador", color: "#5ec4b6" },
        { key: "coord", label: "Coordenador", color: "#6db3c5" },
    ];

    useEffect(() => {
        const ts = Date.now();
        fetch(`/api/orientadores?t=${ts}`).then(r => r.json()).then(data => {
            setUsers((data || []).map(o => ({
                email: o.email, name: o.nome, roles: o.roles || [o.role || "orientador"]
            })));
            setLoading(false);
        }).catch(() => setLoading(false));
    }, []);

    const toggleRole = async (email, roleKey) => {
        const user = users.find(u => u.email === email);
        if (!user) return;
        let newRoles;
        if (user.roles.includes(roleKey)) {
            if (user.roles.length <= 1) { alert("O usuário precisa ter pelo menos 1 nível de acesso."); return; }
            newRoles = user.roles.filter(r => r !== roleKey);
        } else {
            newRoles = [...user.roles, roleKey];
        }
        setSaving(email);
        try {
            await fetch("/api/configuracoes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ updateRole: { email, roles: newRoles } }) });
            setUsers(prev => prev.map(u => u.email === email ? { ...u, roles: newRoles } : u));
        } catch (e) { alert("Erro: " + e.message); }
        setSaving(null);
    };

    return (
        <div style={card}>
            <h3 style={{ margin: "0 0 4px", fontSize: 18, color: "var(--txt)", display: "flex", alignItems: "center", gap: 8 }}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 18, height: 18, color: "var(--brand)" }}>
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
                Gerenciar Níveis de Acesso
            </h3>
            <p style={{ color: "var(--txt3)", fontSize: 13, marginBottom: 20 }}>
                Roles são cumulativos — um usuário pode ter mais de um nível simultaneamente.
            </p>

            {loading ? (
                <div style={{ textAlign: "center", color: "var(--txt3)", padding: 30 }}>Carregando...</div>
            ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {/* Table header */}
                    <div style={{
                        display: "grid", gridTemplateColumns: "1fr auto", gap: 16,
                        padding: "0 16px 10px", borderBottom: "1px solid var(--border)",
                    }}>
                        <span style={{ fontSize: 10, fontWeight: 700, color: "var(--txt3)", textTransform: "uppercase", letterSpacing: 1 }}>Usuário</span>
                        <span style={{ fontSize: 10, fontWeight: 700, color: "var(--txt3)", textTransform: "uppercase", letterSpacing: 1 }}>Níveis de Acesso</span>
                    </div>

                    {users.map(u => (
                        <div key={u.email} style={{
                            display: "grid", gridTemplateColumns: "1fr auto", gap: 16, alignItems: "center",
                            padding: "12px 16px", background: "var(--bg3)", borderRadius: 8,
                            border: "1px solid var(--border1)", transition: "all .15s",
                            opacity: saving === u.email ? 0.5 : 1,
                        }}>
                            <div>
                                <div style={{ fontWeight: 700, fontSize: 13, color: "var(--txt)", marginBottom: 2 }}>{u.name}</div>
                                <div style={{ fontSize: 11, color: "var(--txt3)" }}>{u.email}</div>
                            </div>
                            <div style={{ display: "flex", gap: 6 }}>
                                {ROLES.map(r => {
                                    const active = u.roles.includes(r.key);
                                    return (
                                        <button
                                            key={r.key}
                                            title={r.disabled ? r.tooltip : `${active ? "Remover" : "Adicionar"} ${r.label}`}
                                            disabled={r.disabled || saving === u.email}
                                            onClick={() => !r.disabled && toggleRole(u.email, r.key)}
                                            style={{
                                                padding: "4px 12px", borderRadius: 20, fontSize: 11, fontWeight: 600,
                                                cursor: r.disabled ? "not-allowed" : "pointer",
                                                border: active && !r.disabled ? `2px solid ${r.color}` : "1px solid var(--border2)",
                                                background: active && !r.disabled ? `${r.color}20` : "transparent",
                                                color: active && !r.disabled ? r.color : r.disabled ? "var(--txt3)" : "var(--txt2)",
                                                opacity: r.disabled ? 0.35 : 1,
                                                transition: "all .15s",
                                                textDecoration: r.disabled ? "line-through" : "none",
                                            }}
                                        >
                                            {r.label}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
