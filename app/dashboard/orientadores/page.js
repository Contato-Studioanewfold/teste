"use client";
import { useState, useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { formatTel, shortName, getShortName } from "@/lib/utils";

const strip = (s) => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export default function OrientadoresPage() {
    const { data: session, update } = useSession();
    const isCoord = session?.user?.role !== "orientador";
    const [rows, setRows] = useState([]);
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("Ativo");
    const [modal, setModal] = useState(false);
    const [editModal, setEditModal] = useState(null);
    const [resetModal, setResetModal] = useState(null); // { email, name, token }
    const [saving, setSaving] = useState(false);
    const load = () => {
        const ts = Date.now();
        fetch(`/api/orientadores?t=${ts}`).then(r => r.json()).then(data => setRows(Array.isArray(data) ? data : []));
    };
    useEffect(() => { load(); }, []);

    const apagarOrientador = async (email, nome) => {
        if (!window.confirm(`Tem certeza que deseja EXCLUIR o orientador(a) ${nome}?\nTodos os dados serão movidos para a Lixeira.`)) return;
        setSaving(true);
        try {
            const res = await fetch("/api/orientadores", {
                method: "DELETE", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email })
            });
            if (!res.ok) throw new Error("Erro ao excluir orientador");
            load();
        } catch (err) {
            alert(err.message);
        } finally {
            setSaving(false);
        }
    };

    const filteredBySearch = search ? rows.filter(r => strip(r.nome).includes(strip(search))) : rows;
    const filtered = filteredBySearch
        .filter(r => r.email.toLowerCase() !== "contato.bsmethod@gmail.com")
        .filter(r => {
            if (statusFilter === "Todos") return true;
            const s = r.status || "Ativo";
            return s === statusFilter;
        })
        .sort((a, b) => {
            const sA = a.status || "Ativo";
            const sB = b.status || "Ativo";
            if (statusFilter === "Todos") {
                const aIsInactive = sA === "Inativo";
                const bIsInactive = sB === "Inativo";
                if (aIsInactive && !bIsInactive) return 1;
                if (!aIsInactive && bIsInactive) return -1;
            }
            return a.nome.localeCompare(b.nome);
        });

    const [openMenu, setOpenMenu] = useState(null); // { email, isUp }
    const menuRef = useRef(null);

    useEffect(() => {
        const handler = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setOpenMenu(null); };
        document.addEventListener("mousedown", handler);
        return () => document.removeEventListener("mousedown", handler);
    }, []);

    if (rows.length === 0) return (
        <>
            <div className="page-header"><h2>Orientadores</h2></div>
            <div className="page-body">
                <div className="loading"><div className="spinner"></div><p>Carregando...</p></div>
            </div>
        </>
    );

    return (
        <>
            <div className="page-header">
                <h2 style={{ display: "flex", gap: 10, alignItems: "center" }}>
                    Orientadores
                </h2>
                <button className="refresh-btn" onClick={() => load()} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 11, height: 11, pointerEvents: "none" }}>
                        <path d="M23 4v6h-6" />
                        <path d="M1 20v-6h6" />
                        <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
                    </svg>
                    Atualizar
                </button>
            </div>
            <div className="page-body">
                <div className="toolbar">
                    <input placeholder="Buscar orientador..." value={search} onChange={e => setSearch(e.target.value)} />
                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid var(--border2)", background: "var(--bg3)", color: "var(--txt)", fontSize: 13 }}
                    >
                        <option value="Todos">Todos</option>
                        <option value="Ativo">Ativos</option>
                        <option value="Inativo">Inativos</option>
                    </select>
                    <button className="action-btn" onClick={() => setModal(true)}>+ Novo Orientador</button>
                    <span className="count">{filtered.length} orientadores</span>
                </div>
                <table className="data-table">
                    <thead><tr>
                        <th>Nome</th>
                        <th>Status</th>
                        <th>Email</th>
                        <th>Telefone</th>
                        <th>Chave PIX</th>
                        {isCoord && <th>Ações</th>}
                    </tr></thead>
                    <tbody>
                        {filtered.map((r, i) => (
                            <tr key={i}>
                                <td style={{ fontWeight: 600 }}>{getShortName(r.nomeProprio, r.sobrenome)}</td>
                                <td>
                                    <span className={`status-badge ${r.status === "Inativo" ? "cancelada" : "pago"}`}>
                                        {r.status || "Ativo"}
                                    </span>
                                </td>
                                <td>{r.email}</td>
                                <td>{r.telefone || "—"}</td>
                                <td>{r.chavePix || "—"}</td>
                                {isCoord && (
                                    <td style={{ textAlign: "right", paddingRight: 20 }}>
                                        <div ref={openMenu?.email === r.email ? menuRef : null} style={{ position: "relative", display: "inline-block" }}>
                                            <button
                                                onClick={(e) => {
                                                    const rect = e.currentTarget.getBoundingClientRect();
                                                    const isBottomHalf = rect.top > window.innerHeight / 2;
                                                    setOpenMenu(openMenu === r.email ? null : { email: r.email, isUp: isBottomHalf });
                                                }}
                                                style={{
                                                    background: "var(--bg3)", border: "1px solid var(--border2)",
                                                    borderRadius: 8, padding: 6, cursor: "pointer",
                                                    color: "var(--txt2)", display: "flex", alignItems: "center",
                                                    justifyContent: "center", transition: "all .2s"
                                                }}
                                            >
                                                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                                                    <circle cx="12" cy="5" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="12" cy="19" r="2" />
                                                </svg>
                                            </button>
                                            {openMenu?.email === r.email && (
                                                <div style={{
                                                    position: "absolute",
                                                    [openMenu.isUp ? "bottom" : "top"]: "100%",
                                                    right: 0,
                                                    [openMenu.isUp ? "marginBottom" : "marginTop"]: 8,
                                                    background: "var(--bg2)", border: "1px solid var(--border2)",
                                                    borderRadius: 12, minWidth: 220, zIndex: 100,
                                                    boxShadow: "0 12px 36px rgba(0,0,0,.5)", padding: 6,
                                                    animation: openMenu.isUp ? "fadeInUp .12s ease-out" : "fadeIn .12s ease-out"
                                                }}>
                                                    <button
                                                        onClick={() => { setEditModal({ ...r }); setOpenMenu(null); }}
                                                        style={menuItemStyle}
                                                    >
                                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 16, height: 16 }}>
                                                            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                                                            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                                                        </svg>
                                                        Editar Orientador
                                                    </button>

                                                    <Link
                                                        href={`/dashboard/matriculas?orientador=${encodeURIComponent(r.nome)}`}
                                                        style={{ ...menuItemStyle, textDecoration: "none", color: "var(--txt)" }}
                                                    >
                                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 16, height: 16 }}>
                                                            <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                                                            <circle cx="8.5" cy="7" r="4" />
                                                            <polyline points="17 11 19 13 23 9" />
                                                        </svg>
                                                        Ver Alunos
                                                    </Link>

                                                    <button
                                                        onClick={async () => {
                                                            setOpenMenu(null);
                                                            if (!confirm(`Gerar link de redefinição para ${r.nome}?`)) return;
                                                            const res = await fetch("/api/auth/reset-token", {
                                                                method: "POST",
                                                                body: JSON.stringify({ email: r.email })
                                                            });
                                                            const data = await res.json();
                                                            if (data.token) setResetModal({ ...r, token: data.token });
                                                        }}
                                                        style={menuItemStyle}
                                                    >
                                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 16, height: 16 }}>
                                                            <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                                                            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                                                        </svg>
                                                        Redefinir Senha
                                                    </button>

                                                    <button
                                                        onClick={async () => {
                                                            setOpenMenu(null);
                                                            if (!confirm(`Entrar como ${r.nome}?`)) return;
                                                            await fetch("/api/auth/impersonate", {
                                                                method: "POST",
                                                                body: JSON.stringify({ email: r.email, name: r.nome })
                                                            });
                                                            await update();
                                                            window.location.href = "/dashboard/meus-alunos";
                                                        }}
                                                        style={menuItemStyle}
                                                    >
                                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 16, height: 16 }}>
                                                            <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
                                                            <polyline points="10 17 15 12 10 7" />
                                                            <line x1="15" y1="12" x2="3" y2="12" />
                                                        </svg>
                                                        Acessar Portal
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    </td>
                                )}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {modal && <NovoOrientadorModal onClose={() => { setModal(false); load(); }} />}
            {editModal && (
                <EditOrientadorModal
                    orientador={editModal}
                    saving={saving}
                    onClose={() => setEditModal(null)}
                    onDelete={() => { apagarOrientador(editModal.email, editModal.nome); setEditModal(null); }}
                    onSave={async (updates) => {
                        setSaving(true);
                        console.log("[FRONTEND ORIENTADORES] Salvando alterações:", updates);
                        const res = await fetch("/api/orientadores", {
                            method: "PUT", headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ nomeOriginal: editModal.nome, ...updates })
                        });
                        const data = await res.json();
                        console.log("[FRONTEND ORIENTADORES] Resposta do servidor:", data);
                        if (data.error) alert("Erro ao salvar: " + data.error);
                        setEditModal(null);
                        load();
                        setSaving(false);
                    }}
                />
            )}
            {resetModal && (
                <ResetPasswordModal
                    orientador={resetModal}
                    onClose={() => setResetModal(null)}
                />
            )}
            <style>{`
                @keyframes fadeIn { from { opacity:0; transform: translateY(-6px); } to { opacity:1; transform: translateY(0); } }
                @keyframes fadeInUp { from { opacity:0; transform: translateY(6px); } to { opacity:1; transform: translateY(0); } }
            `}</style>
        </>
    );
}

const menuItemStyle = {
    display: "flex", alignItems: "center", gap: 10,
    width: "100%", padding: "11px 14px", border: "none",
    background: "transparent", color: "var(--txt)",
    fontWeight: 500, fontSize: 13, cursor: "pointer", borderRadius: 8,
    textAlign: "left", transition: "all .15s"
};

function NovoOrientadorModal({ onClose }) {
    const [nome, setNome] = useState("");
    const [sobrenome, setSobrenome] = useState("");
    const [email, setEmail] = useState("");
    const [tel, setTel] = useState("");
    const [cal, setCal] = useState("");
    const [pix, setPix] = useState("");
    const [status, setStatus] = useState("Ativo");
    const [linkMeet, setLinkMeet] = useState("");
    const [saving, setSaving] = useState(false);
    const [result, setResult] = useState(null);

    const submit = async () => {
        if (!nome || !email) {
            alert("Nome e Email são obrigatórios.");
            return;
        }
        setSaving(true);
        try {
            const formattedTel = formatTel(tel);
            const res = await fetch("/api/orientadores", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    nomeProprio: nome.trim(),
                    sobrenome: sobrenome.trim(),
                    nome: `${nome.trim()} ${sobrenome.trim()}`,
                    email, calendarId: cal, chavePix: pix, telefone: formattedTel, linkMeet, status
                })
            });
            const data = await res.json();
            if (!res.ok || data.error) {
                alert("Erro ao cadastrar: " + (data.error || "Erro desconhecido"));
            } else {
                alert("Orientador cadastrado com sucesso!");
                onClose(); // Closes modal and triggers load() in parent
            }
        } catch (err) {
            alert("Erro de conexão ao cadastrar orientador.");
        }
        setSaving(false);
    };

    return (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="modal">
                <h3 style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 22, height: 22, color: "var(--brand)" }}>
                        <circle cx="12" cy="12" r="10" />
                        <circle cx="12" cy="12" r="6" />
                        <circle cx="12" cy="12" r="2" />
                    </svg>
                    Novo Orientador
                </h3>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <div>
                        <label style={{ display: "block", fontSize: 11, textTransform: "uppercase", letterSpacing: ".6px", color: "var(--txt3)", fontWeight: 600, marginBottom: 4 }}>Nome</label>
                        <input value={nome} onChange={e => setNome(e.target.value)} placeholder="Ex: João" style={{ width: "100%", background: "var(--bg3)", border: "1px solid var(--border2)", borderRadius: "var(--radius-sm)", padding: "9px 12px", color: "var(--txt)", fontSize: 13, outline: "none", marginBottom: 8 }} />
                    </div>
                    <div>
                        <label style={{ display: "block", fontSize: 11, textTransform: "uppercase", letterSpacing: ".6px", color: "var(--txt3)", fontWeight: 600, marginBottom: 4 }}>Sobrenome</label>
                        <input value={sobrenome} onChange={e => setSobrenome(e.target.value)} placeholder="Ex: Silva" style={{ width: "100%", background: "var(--bg3)", border: "1px solid var(--border2)", borderRadius: "var(--radius-sm)", padding: "9px 12px", color: "var(--txt)", fontSize: 13, outline: "none", marginBottom: 8 }} />
                    </div>
                </div>
                <label style={{ display: "block", fontSize: 11, textTransform: "uppercase", letterSpacing: ".6px", color: "var(--txt3)", fontWeight: 600, marginBottom: 4, marginTop: 8 }}>Email</label>
                <input value={email} onChange={e => setEmail(e.target.value)} placeholder="email@orientador.com" style={{ width: "100%", background: "var(--bg3)", border: "1px solid var(--border2)", borderRadius: "var(--radius-sm)", padding: "9px 12px", color: "var(--txt)", fontSize: 13, outline: "none", marginBottom: 8 }} />
                <label style={{ display: "block", fontSize: 11, textTransform: "uppercase", letterSpacing: ".6px", color: "var(--txt3)", fontWeight: 600, marginBottom: 4, marginTop: 8 }}>Telefone / WhatsApp</label>
                <input value={tel} onChange={e => setTel(e.target.value)} placeholder="(XX) 9XXXX-XXXX" style={{ width: "100%", background: "var(--bg3)", border: "1px solid var(--border2)", borderRadius: "var(--radius-sm)", padding: "9px 12px", color: "var(--txt)", fontSize: 13, outline: "none", marginBottom: 8 }} />
                <label style={{ display: "block", fontSize: 11, textTransform: "uppercase", letterSpacing: ".6px", color: "var(--txt3)", fontWeight: 600, marginBottom: 4, marginTop: 8 }}>Chave PIX</label>
                <input value={pix} onChange={e => setPix(e.target.value)} placeholder="CPF, Celular ou Email" style={{ width: "100%", background: "var(--bg3)", border: "1px solid var(--border2)", borderRadius: "var(--radius-sm)", padding: "9px 12px", color: "var(--txt)", fontSize: 13, outline: "none", marginBottom: 8 }} />

                <label style={{ display: "block", fontSize: 11, textTransform: "uppercase", letterSpacing: ".6px", color: "var(--txt3)", fontWeight: 600, marginBottom: 4, marginTop: 8 }}>Status</label>
                <select value={status} onChange={e => setStatus(e.target.value)} style={{ width: "100%", background: "var(--bg3)", border: "1px solid var(--border2)", borderRadius: "var(--radius-sm)", padding: "9px 12px", color: "var(--txt)", fontSize: 13, outline: "none", marginBottom: 8 }}>
                    <option value="Ativo">🟢 Ativo</option>
                    <option value="Inativo">🔴 Inativo</option>
                </select>

                <label style={{ display: "block", fontSize: 11, textTransform: "uppercase", letterSpacing: ".6px", color: "var(--txt3)", fontWeight: 600, marginBottom: 4, marginTop: 8 }}>Link Fixo da Sala (Meet/Zoom)</label>
                <input value={linkMeet} onChange={e => setLinkMeet(e.target.value)} placeholder="https://meet.google.com/..." style={{ width: "100%", background: "var(--bg3)", border: "1px solid var(--border2)", borderRadius: "var(--radius-sm)", padding: "9px 12px", color: "var(--txt)", fontSize: 13, outline: "none", marginBottom: 8 }} />
                <label style={{ display: "block", fontSize: 11, textTransform: "uppercase", letterSpacing: ".6px", color: "var(--txt3)", fontWeight: 600, marginBottom: 4, marginTop: 8 }}>Calendar ID</label>
                <input value={cal} onChange={e => setCal(e.target.value)} placeholder="Google Calendar ID" style={{ width: "100%", background: "var(--bg3)", border: "1px solid var(--border2)", borderRadius: "var(--radius-sm)", padding: "9px 12px", color: "var(--txt)", fontSize: 13, outline: "none" }} />
                <div style={{ display: "flex", gap: 10, marginTop: 18, justifyContent: "flex-end" }}>
                    <button className="action-btn secondary" onClick={onClose}>Cancelar</button>
                    <button className="action-btn" onClick={submit} disabled={saving}>{saving ? "Cadastrando..." : "Cadastrar"}</button>
                </div>
                {result && (
                    <div style={{ marginTop: 14, padding: 12, background: "var(--bg3)", borderRadius: "var(--radius-sm)", fontSize: 12, color: "var(--green)" }}>
                        ✅ Orientador cadastrado!{result.childUrl && <><br />Planilha: <a href={result.childUrl} target="_blank" rel="noreferrer" style={{ color: "var(--accent)" }}>{result.childUrl}</a></>}
                    </div>
                )}
            </div>
        </div>
    );
}

function EditOrientadorModal({ orientador, saving, onClose, onSave, onDelete }) {
    const [nome, setNome] = useState(orientador.nomeProprio || (orientador.nome?.split(" ")[0] || ""));
    const [sobrenome, setSobrenome] = useState(orientador.sobrenome || (orientador.nome?.split(" ").slice(1).join(" ") || ""));
    const [email, setEmail] = useState(orientador.email || "");
    const [tel, setTel] = useState(orientador.telefone || "");
    const [pix, setPix] = useState(orientador.chavePix || "");
    const [status, setStatus] = useState(orientador.status || "Ativo");
    const [linkMeet, setLinkMeet] = useState(orientador.linkMeet || "");
    // calendarId kept in state for PUT but not shown
    const cal = orientador.calendarId || "";

    const inp = { width: "100%", background: "var(--bg3)", border: "1px solid var(--border2)", borderRadius: "var(--radius-sm)", padding: "9px 12px", color: "var(--txt)", fontSize: 13, outline: "none", marginBottom: 8 };
    const lbl = { display: "block", fontSize: 11, textTransform: "uppercase", letterSpacing: ".6px", color: "var(--txt3)", fontWeight: 600, marginBottom: 4, marginTop: 8 };

    return (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="modal">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20 }}>
                    <h3 style={{ margin: 0, display: "flex", alignItems: "center", gap: 10 }}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 22, height: 22, color: "var(--brand)" }}>
                            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                        </svg>
                        Editar Orientador
                    </h3>
                    <div style={{ display: "flex", gap: 8 }}>
                        <button className="action-btn secondary" onClick={() => onDelete(orientador.email)} title="Excluir Orientador" style={{ color: "var(--red)", borderColor: "var(--red)" }}>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14 }}>
                                <polyline points="3 6 5 6 21 6" />
                                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                            </svg>
                        </button>
                        <button className="action-btn secondary" onClick={onClose} style={{ padding: "6px 10px" }}>✕</button>
                    </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <div>
                        <label style={lbl}>Nome</label>
                        <input value={nome} onChange={e => setNome(e.target.value)} style={inp} />
                    </div>
                    <div>
                        <label style={lbl}>Sobrenome</label>
                        <input value={sobrenome} onChange={e => setSobrenome(e.target.value)} style={inp} />
                    </div>
                </div>
                <label style={lbl}>Email</label>
                <input value={email} onChange={e => setEmail(e.target.value)} style={inp} />
                <label style={lbl}>Telefone / WhatsApp</label>
                <input value={tel} onChange={e => setTel(e.target.value)} placeholder="(XX) 9XXXX-XXXX" style={inp} />
                <label style={lbl}>Chave PIX</label>
                <input value={pix} onChange={e => setPix(e.target.value)} placeholder="CPF, Celular ou Email" style={inp} />

                <label style={lbl}>Status</label>
                <select value={status} onChange={e => setStatus(e.target.value)} style={inp}>
                    <option value="Ativo">🟢 Ativo</option>
                    <option value="Inativo">🔴 Inativo</option>
                </select>

                <label style={lbl}>Link Fixo da Sala (Meet/Zoom)</label>
                <input value={linkMeet} onChange={e => setLinkMeet(e.target.value)} placeholder="https://meet.google.com/..." style={{ ...inp, marginBottom: 0 }} />

                <div style={{ display: "flex", gap: 10, marginTop: 20, justifyContent: "flex-end" }}>
                    <button className="action-btn secondary" onClick={onClose} disabled={saving}>Cancelar</button>
                    <button className="action-btn" onClick={() => onSave({ nomeProprio: nome.trim(), sobrenome: sobrenome.trim(), nome: `${nome.trim()} ${sobrenome.trim()}`, email, calendarId: cal, telefone: formatTel(tel), chavePix: pix, linkMeet, status })} disabled={saving}>
                        {saving ? "Salvando..." : "Salvar Alterações"}
                    </button>
                </div>
            </div>
        </div>
    );
}
function ResetPasswordModal({ orientador, onClose }) {
    const url = `${window.location.origin}/dashboard/setup-password?token=${orientador.token}`;
    const waText = encodeURIComponent(`Olá ${orientador.nome}! Aqui está seu link de acesso para o BS Flow. Por favor, acesse para definir sua senha:\n\n${url}`);
    const waUrl = `https://wa.me/${orientador.telefone?.replace(/\D/g, "")}?text=${waText}`;

    return (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="modal" style={{ maxWidth: 450 }}>
                <h3>🔑 Redefinir Senha</h3>
                <p style={{ fontSize: 13, color: "var(--txt2)", marginBottom: 20 }}>Link gerado para <strong>{orientador.nome}</strong>:</p>

                <div style={{ background: "var(--bg3)", padding: 12, borderRadius: 12, border: "1px solid var(--border2)", marginBottom: 20, wordBreak: "break-all" }}>
                    <code style={{ fontSize: 11, color: "var(--accent)" }}>{url}</code>
                </div>

                <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
                    <button
                        className="action-btn"
                        onClick={() => {
                            navigator.clipboard.writeText(url);
                            alert("Link copiado!");
                        }}
                    >
                        📋 Copiar Link
                    </button>
                    <a
                        href={waUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="action-btn"
                        style={{ background: "#25D366", color: "#fff", textDecoration: "none", display: "flex", alignItems: "center", gap: 6 }}
                    >
                        💬 Enviar p/ WhatsApp
                    </a>
                </div>

                <div style={{ marginTop: 20, textAlign: "right" }}>
                    <button className="action-btn secondary" onClick={onClose}>Fechar</button>
                </div>
            </div>
        </div>
    );
}
