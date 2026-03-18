"use client";
import { useState, useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { formatPhone } from "@/lib/formatters";
import { getShortName, shortName } from "@/lib/utils";

const strip = (s) => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const safeParseMedia = (raw) => {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw;
    if (typeof raw === "string") {
        try { return JSON.parse(raw); } catch { return []; }
    }
    return [];
};

const ETAPAS = ["9º ANO", "1º ANO", "2º ANO", "3º ANO", "CURSINHO"];
const SERVICOS = ["BS FLOW", "BS CLASSIC", "BS CONSULT"];

export default function MatriculasPage() {
    const { data: session } = useSession();
    const searchParams = useSearchParams();
    const oriFilter = searchParams.get("orientador") || "";

    const [rows, setRows] = useState([]);
    const [orientadores, setOrientadores] = useState([]);
    const [search, setSearch] = useState(oriFilter);
    const [statusFilter, setStatusFilter] = useState("Ativo");
    const [modal, setModal] = useState(false);
    const [editModal, setEditModal] = useState(null);
    const [assignModal, setAssignModal] = useState(null);
    const [historyModal, setHistoryModal] = useState(null);
    const [viewModal, setViewModal] = useState(null);
    const [saving, setSaving] = useState(false);
    const [effectiveRole, setEffectiveRole] = useState(null);
    const [openMenu, setOpenMenu] = useState(null); // { id, isUp }
    const menuRef = useRef(null);

    useEffect(() => {
        const handler = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setOpenMenu(null); };
        document.addEventListener("mousedown", handler);
        return () => document.removeEventListener("mousedown", handler);
    }, []);

    useEffect(() => {
        const checkRole = () => {
            const override = localStorage.getItem("bsflow_role_override");
            setEffectiveRole(override || session?.user?.role || "orientador");
        };
        checkRole();
        const t = setInterval(checkRole, 1000);
        return () => clearInterval(t);
    }, [session]);

    const isCoord = effectiveRole === "coord";
    const isMethod = session?.user?.email?.toLowerCase() === "contato.bsmethod@gmail.com" && !isCoord && !session?.user?.impersonating;

    const load = () => {
        if (!session) return;
        const userEmail = session.user.impersonating?.email || session.user.email;
        const isOri = effectiveRole === "orientador";
        const ts = Date.now();
        const url = isOri ? `/api/matriculas?email=${encodeURIComponent(userEmail)}&t=${ts}` : `/api/matriculas?t=${ts}`;
        fetch(url).then(r => r.json()).then(d => setRows(d.alunos || []));
        fetch(`/api/orientadores?t=${ts}`).then(r => r.json()).then(d => setOrientadores(Array.isArray(d) ? d : []));
    };

    useEffect(() => {
        if (session && effectiveRole) load();
    }, [session, effectiveRole]);

    const filteredBySearch = search
        ? rows.filter(r =>
            strip(r.nome).includes(strip(search)) ||
            strip(r.email).includes(strip(search)) ||
            strip(r.orientador).includes(strip(search))
        )
        : rows;

    const filtered = filteredBySearch
        .filter(r => {
            if (statusFilter === "Todos") return true;
            if (statusFilter === "Ativo") return r.status !== "Inativo";
            if (statusFilter === "Inativo") return r.status === "Inativo";
            return true;
        })
        .sort((a, b) => {
            if (statusFilter === "Todos") {
                const aIsInactive = a.status === "Inativo";
                const bIsInactive = b.status === "Inativo";
                if (aIsInactive && !bIsInactive) return 1;
                if (!aIsInactive && bIsInactive) return -1;
            }
            return a.nome.localeCompare(b.nome);
        });

    const handleAssign = async (oriName) => {
        if (!assignModal) return;
        setSaving(true);
        try {
            await fetch("/api/matriculas", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id: assignModal.id, orientador: oriName })
            });
            setAssignModal(null);
            load();
        } catch (e) { console.error(e); }
        setSaving(false);
    };

    const apagarAluno = async (id, nome) => {
        if (!window.confirm(`Tem certeza que deseja EXCLUIR o aluno(a) ${nome}?\nTodos os dados dele serão movidos para a Lixeira.`)) return;
        setSaving(true);
        try {
            const res = await fetch("/api/matriculas", {
                method: "DELETE", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id })
            });
            if (!res.ok) throw new Error("Erro ao excluir aluno");
            load();
        } catch (err) {
            alert(err.message);
        } finally {
            setSaving(false);
        }
    };

    const badgeColor = (s) => (s === "Inativo" ? "cancelada" : "pago");

    if (rows.length === 0) return (
        <>
            <div className="page-header"><h2>{oriFilter ? `Alunos de ${oriFilter}` : "Alunos"}</h2></div>
            <div className="page-body">
                <div className="loading"><div className="spinner"></div><p>Carregando...</p></div>
            </div>
        </>
    );

    return (
        <>
            <div className="page-header">
                <h2 style={{ display: "flex", gap: 10, alignItems: "center" }}>
                    Alunos
                </h2>
                <button className="refresh-btn" onClick={load} style={{ display: "flex", alignItems: "center", gap: 6 }}>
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
                    <input placeholder="Buscar aluno, email ou orientador..." value={search} onChange={e => setSearch(e.target.value)} />
                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid var(--border2)", background: "var(--bg3)", color: "var(--txt)", fontSize: 13 }}
                    >
                        <option value="Todos">Todos</option>
                        <option value="Ativo">Ativos</option>
                        <option value="Inativo">Inativos</option>
                    </select>
                    {isMethod && (
                        <button className="action-btn" onClick={() => setModal(true)} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14 }}>
                                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                                <line x1="16" y1="2" x2="16" y2="6" />
                                <line x1="8" y1="2" x2="8" y2="6" />
                                <line x1="3" y1="10" x2="21" y2="10" />
                            </svg>
                            Marcar Sessão
                        </button>
                    )}
                    {(isCoord || isMethod) && <button className="action-btn" onClick={() => setModal(true)}>+ Novo Aluno</button>}
                    <span className="count">{filtered.length} alunos</span>
                </div>

                <table className="data-table">
                    <thead>
                        <tr>
                            <th>Aluno(a)</th>
                            <th>Etapa</th>
                            <th>Status</th>
                            <th>{isMethod ? "Sessão" : "Orientador"}</th>
                            {(isCoord || isMethod) && <th style={{ textAlign: "right", paddingRight: 20 }}>Ações</th>}
                        </tr>
                    </thead>
                    <tbody>
                        {filtered.map(a => (
                            <tr key={a.id}>
                                <td style={{ fontWeight: 600 }}>{getShortName(a.nomeProprio, a.sobrenome)}</td>
                                <td>
                                    <span style={{ background: "var(--bg3)", border: "1px solid var(--border2)", padding: "3px 8px", borderRadius: 6, fontSize: 11, color: "var(--txt2)" }}>
                                        {a.etapa || "—"}
                                    </span>
                                </td>
                                <td>
                                    <span className={`status-badge ${badgeColor(a.status)}`}>
                                        {a.status || "Ativo"}
                                    </span>
                                </td>
                                <td>
                                    {isMethod ? (
                                        <button className="action-btn" style={{ fontSize: 11, padding: "5px 12px", background: "var(--accent)", color: "#000", fontWeight: 700, whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: 6 }} onClick={() => window.location.href = `/dashboard/sessoes?agendar=${encodeURIComponent(a.nome)}`}>
                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" style={{ width: 12, height: 12 }}>
                                                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                                                <line x1="16" y1="2" x2="16" y2="6" />
                                                <line x1="8" y1="2" x2="8" y2="6" />
                                                <line x1="3" y1="10" x2="21" y2="10" />
                                            </svg>
                                            Marcar Sessão
                                        </button>
                                    ) : (
                                        a.orientador ? (
                                            <span style={{ background: "var(--bg3)", border: "1px solid var(--border2)", padding: "4px 8px", borderRadius: 6, fontSize: 11, color: "var(--txt)", whiteSpace: "nowrap" }}>
                                                {a.orientador}
                                            </span>
                                        ) : (
                                            <div style={{ color: "var(--yellow)", fontSize: 11, fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
                                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" style={{ width: 12, height: 12 }}>
                                                    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                                                    <line x1="12" y1="9" x2="12" y2="13" />
                                                    <line x1="12" y1="17" x2="12.01" y2="17" />
                                                </svg>
                                                Pendente
                                            </div>
                                        )
                                    )}
                                </td>
                                {(isCoord || isMethod) && (
                                    <td style={{ textAlign: "right", paddingRight: 20 }}>
                                        <div ref={openMenu?.id === a.id ? menuRef : null} style={{ position: "relative", display: "inline-block" }}>
                                            <button
                                                onClick={(e) => {
                                                    const rect = e.currentTarget.getBoundingClientRect();
                                                    const isBottomHalf = rect.top > window.innerHeight / 2;
                                                    setOpenMenu(openMenu === a.id ? null : { id: a.id, isUp: isBottomHalf });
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

                                            {openMenu?.id === a.id && (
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
                                                        onClick={() => { setViewModal(a); setOpenMenu(null); }}
                                                        style={menuItemStyle}
                                                    >
                                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 16, height: 16 }}>
                                                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                                                            <circle cx="12" cy="12" r="3" />
                                                        </svg>
                                                        Visualizar Cadastro
                                                    </button>

                                                    {isCoord && a.orientador && (
                                                        <button
                                                            onClick={() => { setHistoryModal(a); setOpenMenu(null); }}
                                                            style={menuItemStyle}
                                                        >
                                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 16, height: 16 }}>
                                                                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                                                                <line x1="16" y1="2" x2="16" y2="6" />
                                                                <line x1="8" y1="2" x2="8" y2="6" />
                                                                <line x1="3" y1="10" x2="21" y2="10" />
                                                            </svg>
                                                            Horários de Estudo
                                                        </button>
                                                    )}

                                                    {isCoord && !a.orientador && (
                                                        <button
                                                            onClick={() => { setAssignModal(a); setOpenMenu(null); }}
                                                            style={menuItemStyle}
                                                        >
                                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 16, height: 16 }}>
                                                                <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                                                                <circle cx="8.5" cy="7" r="4" />
                                                                <line x1="20" y1="8" x2="20" y2="14" />
                                                                <line x1="23" y1="11" x2="17" y2="11" />
                                                            </svg>
                                                            Atribuir Orientador
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </td>
                                )}
                            </tr>
                        ))}
                    </tbody>
                </table>

                {filtered.length === 0 && (
                    <div style={{ padding: 40, textAlign: "center", color: "var(--txt3)", fontSize: 14 }}>
                        Nenhum aluno encontrado.
                    </div>
                )}
            </div>

            {/* STUDENT HISTORY MODAL */}
            {historyModal && (
                <StudentHistoryModal
                    aluno={historyModal}
                    onClose={() => setHistoryModal(null)}
                />
            )}

            {/* ASSIGN ORIENTADOR MODAL */}
            {assignModal && (
                <div className="modal-overlay" onClick={() => !saving && setAssignModal(null)}>
                    <div className="modal" onClick={e => e.stopPropagation()}>
                        <h3>Atribuir Orientador</h3>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 32, height: 32, color: "var(--brand)" }}>
                            <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                        </svg>
                        <p style={{ fontSize: 13, color: "var(--txt2)", marginBottom: 15 }}>
                            Selecione um orientador para <strong>{assignModal.nome}</strong>:
                        </p>
                        <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 300, overflowY: "auto" }}>
                            {orientadores.map(ori => (
                                <button key={ori.nome}
                                    onClick={() => handleAssign(ori.nome)}
                                    disabled={saving || assignModal.orientador === ori.nome}
                                    style={{
                                        padding: "10px", textAlign: "left", cursor: "pointer", fontSize: 13, fontWeight: 600,
                                        background: assignModal.orientador === ori.nome ? "var(--accent)" : "var(--bg3)",
                                        color: assignModal.orientador === ori.nome ? "#fff" : "var(--txt)",
                                        border: "1px solid var(--border2)", borderRadius: 8
                                    }}>
                                    {ori.nome} {assignModal.orientador === ori.nome && "(Atual)"}
                                </button>
                            ))}
                        </div>
                        <div className="btn-row" style={{ marginTop: 16 }}>
                            <button className="action-btn secondary" onClick={() => setAssignModal(null)} disabled={saving}>Cancelar</button>
                        </div>
                    </div>
                </div>
            )}

            {/* NOVO ALUNO MODAL */}
            {modal && <NovoAlunoModal orientadores={orientadores} isMethod={isMethod} onClose={() => { setModal(false); load(); }} />}

            {/* VIEW ALUNO MODAL */}
            {viewModal && (
                <ViewAlunoModal
                    aluno={viewModal}
                    onClose={() => setViewModal(null)}
                    onEdit={() => {
                        setEditModal(viewModal);
                        setViewModal(null);
                    }}
                />
            )}

            {/* EDIT ALUNO MODAL */}
            {editModal && (
                <EditAlunoModal
                    aluno={editModal}
                    orientadores={orientadores}
                    isMethod={isMethod}
                    onClose={() => setEditModal(null)}
                    onDelete={() => {
                        apagarAluno(editModal.id, editModal.nome);
                        setEditModal(null);
                    }}
                    onSave={async (updates) => {
                        setSaving(true);
                        const res = await fetch("/api/matriculas", {
                            method: "PUT", headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ id: editModal.id, ...updates })
                        });
                        const data = await res.json();
                        if (!res.ok || data.error) {
                            alert("Erro ao salvar: " + (data.error || "Erro desconhecido"));
                        } else {
                            setEditModal(null);
                            load();
                        }
                        setSaving(false);
                    }}
                    saving={saving}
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

function ViewAlunoModal({ aluno, onClose, onEdit }) {
    const badgeColor = (s) => (s === "Inativo" ? "cancelada" : "pago");
    const rowStyle = { display: "flex", justifyContent: "space-between", padding: "12px 0", borderBottom: "1px solid var(--border2)" };
    const labelStyle = { color: "var(--txt3)", fontSize: 12, textTransform: "uppercase", fontWeight: 600 };
    const valueStyle = { color: "var(--txt)", fontSize: 14, fontWeight: 500 };

    return (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="modal" style={{ width: 500 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 24 }}>
                    <div>
                        <h3 style={{ margin: 0, display: "flex", alignItems: "center", gap: 10 }}>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 22, height: 22, color: "var(--brand)" }}>
                                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                                <circle cx="12" cy="12" r="3" />
                            </svg>
                            Visualizar Cadastro
                        </h3>
                        <p style={{ fontSize: 12, color: "var(--txt3)", margin: "4px 0 0" }}>Dados registrados para o aluno</p>
                    </div>
                    <div style={{ display: "flex", gap: 8 }}>
                        <button className="action-btn secondary" onClick={onEdit} title="Editar Cadastro" style={{ padding: "6px 10px" }}>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14 }}>
                                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                            </svg>
                            Editar
                        </button>
                        <button className="action-btn secondary" onClick={onClose} style={{ padding: "6px 10px" }}>✕</button>
                    </div>
                </div>

                <div style={{ background: "var(--bg3)", padding: "8px 20px", borderRadius: 16, border: "1px solid var(--border1)" }}>
                    <div style={rowStyle}>
                        <span style={labelStyle}>Nome Completo</span>
                        <span style={{ ...valueStyle, fontWeight: 700 }}>{getShortName(aluno.nomeProprio, aluno.sobrenome)}</span>
                    </div>
                    <div style={rowStyle}>
                        <span style={labelStyle}>Etapa</span>
                        <span style={valueStyle}>{aluno.etapa || "—"}</span>
                    </div>
                    <div style={rowStyle}>
                        <span style={labelStyle}>Serviço</span>
                        <span style={valueStyle}>{aluno.servico || "BS FLOW"}</span>
                    </div>
                    <div style={rowStyle}>
                        <span style={labelStyle}>E-mail</span>
                        <span style={valueStyle}>{aluno.email || "—"}</span>
                    </div>
                    <div style={rowStyle}>
                        <span style={labelStyle}>Telefone</span>
                        <span style={valueStyle}>{aluno.telefone || "—"}</span>
                    </div>
                    <div style={rowStyle}>
                        <span style={labelStyle}>Status</span>
                        <span className={`status-badge ${badgeColor(aluno.status)}`} style={{ margin: 0 }}>{aluno.status || "Ativo"}</span>
                    </div>
                    <div style={rowStyle}>
                        <span style={labelStyle}>Orientador</span>
                        <span style={{ ...valueStyle, color: aluno.orientador ? "var(--accent)" : "var(--yellow)", display: "flex", alignItems: "center", gap: 6 }}>
                            {!aluno.orientador && (
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" style={{ width: 12, height: 12 }}>
                                    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                                    <line x1="12" y1="9" x2="12" y2="13" />
                                    <line x1="12" y1="17" x2="12.01" y2="17" />
                                </svg>
                            )}
                            {aluno.orientador || "Pendente"}
                        </span>
                    </div>
                    <div style={{ ...rowStyle, borderBottom: "none" }}>
                        <span style={labelStyle}>Link da Sala</span>
                        <span style={{ ...valueStyle, color: "var(--accent)", maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {aluno.linkSala ? (
                                <a href={aluno.linkSala.startsWith("http") ? aluno.linkSala : `https://${aluno.linkSala}`} target="_blank" rel="noreferrer" style={{ color: "inherit" }}>
                                    {aluno.linkSala}
                                </a>
                            ) : "—"}
                        </span>
                    </div>
                </div>

                <div style={{ marginTop: 24, textAlign: "right" }}>
                    <button className="action-btn secondary" onClick={onClose}>Fechar</button>
                </div>
            </div>
        </div>
    );
}

function EditAlunoModal({ aluno, orientadores, isMethod, onClose, onSave, onDelete, saving }) {
    const [form, setForm] = useState({
        nome: aluno.nomeProprio || (aluno.nome?.split(" ")[0] || ""),
        sobrenome: aluno.sobrenome || (aluno.nome?.split(" ").slice(1).join(" ") || ""),
        etapa: aluno.etapa || "",
        email: aluno.email || "",
        telefone: aluno.telefone || "",
        status: aluno.status || "Ativo",
        orientador: aluno.orientador || "",
        linkSala: aluno.linkSala || "",
        servico: aluno.servico || "BS FLOW",
    });
    const f = k => e => setForm({ ...form, [k]: e.target.value });

    return (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="modal" style={{ width: 500, maxHeight: "90vh", overflowY: "auto" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 16 }}>
                    <div>
                        <h3 style={{ margin: 0, display: "flex", alignItems: "center", gap: 10 }}>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 22, height: 22, color: "var(--brand)" }}>
                                <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                                <circle cx="8.5" cy="7" r="4" />
                                <path d="M17 11l2 2 4-4" />
                            </svg>
                            Editar Aluno
                        </h3>
                        <p style={{ fontSize: 12, color: "var(--txt3)", margin: "4px 0 0" }}>{aluno.nome}</p>
                    </div>
                    {onDelete && (
                        <button className="action-btn secondary" onClick={onDelete} disabled={saving} style={{ padding: "6px 10px", color: "var(--red)", background: "rgba(220,80,80,0.1)", borderColor: "transparent" }} title="Excluir Aluno">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14 }}>
                                <polyline points="3 6 5 6 21 6" />
                                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                                <line x1="10" y1="11" x2="10" y2="17" />
                                <line x1="14" y1="11" x2="14" y2="17" />
                            </svg>
                        </button>
                    )}
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <div>
                        <label>Nome *</label>
                        <input value={form.nome} onChange={f("nome")} placeholder="Ex: João" />
                    </div>
                    <div>
                        <label>Sobrenome *</label>
                        <input value={form.sobrenome} onChange={f("sobrenome")} placeholder="Ex: Silva" />
                    </div>
                </div>

                <label>Etapa</label>
                <div className="toolbar" style={{ marginBottom: 0 }}>
                    <select value={form.etapa} onChange={f("etapa")} style={{ width: "100%", marginTop: 4 }}>
                        <option value="">— Selecionar Etapa —</option>
                        {ETAPAS.map(e => <option key={e} value={e}>{e}</option>)}
                    </select>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 12 }}>
                    <div>
                        <label>Email</label>
                        <input value={form.email} onChange={f("email")} placeholder="aluno@email.com" />
                    </div>
                    <div>
                        <label>Telefone / WhatsApp</label>
                        <input value={form.telefone} onChange={f("telefone")} placeholder="(XX) 9XXXX-XXXX" />
                    </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 4 }}>
                    <div>
                        <label>Status</label>
                        <div className="toolbar" style={{ marginBottom: 0 }}>
                            <select value={form.status} onChange={f("status")} style={{ width: "100%", marginTop: 4 }}>
                                <option value="Ativo">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14, color: "var(--green)" }}>
                                        <circle cx="12" cy="12" r="10" />
                                        <polyline points="16 12 12 8 8 12" />
                                        <line x1="12" y1="16" x2="12" y2="12" />
                                    </svg>
                                    Ativo
                                </option>
                                <option value="Inativo">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14, color: "var(--red)" }}>
                                        <circle cx="12" cy="12" r="10" />
                                        <line x1="15" y1="9" x2="9" y2="15" />
                                        <line x1="9" y1="9" x2="15" y2="15" />
                                    </svg>
                                    Inativo
                                </option>
                            </select>
                        </div>
                    </div>
                    <div>
                        <label>Serviço Contratado</label>
                        <div className="toolbar" style={{ marginBottom: 0 }}>
                            <select value={form.servico} onChange={f("servico")} style={{ width: "100%", marginTop: 4 }}>
                                {SERVICOS.map(s => <option key={s} value={s}>{s}</option>)}
                            </select>
                        </div>
                    </div>
                </div>

                {!isMethod && (
                    <div style={{ marginTop: 12 }}>
                        <label>Orientador</label>
                        <div className="toolbar" style={{ marginBottom: 0 }}>
                            <select value={form.orientador} onChange={f("orientador")} style={{ width: "100%", marginTop: 4 }}>
                                <option value="">— Sem Orientador —</option>
                                {orientadores.map(o => <option key={o.nome} value={o.nome}>{o.nome}</option>)}
                            </select>
                        </div>
                    </div>
                )}

                <label style={{ marginTop: 12 }}>Link da Sala Meet</label>
                <input value={form.linkSala} onChange={f("linkSala")} placeholder="https://meet.google.com/..." />

                <div className="btn-row" style={{ marginTop: 24, justifyContent: "flex-end" }}>
                    <button className="action-btn secondary" onClick={onClose} disabled={saving}>Cancelar</button>
                    <button className="action-btn" onClick={() => onSave({
                        ...form,
                        nomeProprio: form.nome.trim(),
                        sobrenome: form.sobrenome.trim(),
                        nome: `${form.nome.trim()} ${form.sobrenome.trim()}`,
                        telefone: formatPhone(form.telefone)
                    })} disabled={saving || !form.nome}>
                        {saving ? "Salvando..." : "Salvar Alterações"}
                    </button>
                </div>
            </div>
        </div>
    );
}

function NovoAlunoModal({ orientadores, isMethod, onClose }) {
    const [form, setForm] = useState({
        nome: "", sobrenome: "", etapa: "", email: "", telefone: "", status: "Ativo",
        orientador: isMethod ? "Bruno Souza" : "", linkSala: "",
        servico: isMethod ? "BS CLASSIC" : "BS FLOW"
    });
    const [saving, setSaving] = useState(false);

    const f = k => e => setForm({ ...form, [k]: e.target.value });

    const submit = async () => {
        if (!form.nome) return;
        setSaving(true);
        try {
            const res = await fetch("/api/matriculas", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    ...form,
                    nome: form.nome.trim(),
                    sobrenome: form.sobrenome.trim(),
                    nomeProprio: form.nome.trim(), // Added for consistency
                    nomeCompleto: `${form.nome.trim()} ${form.sobrenome.trim()}`,
                    telefone: formatPhone(form.telefone)
                })
            });
            const data = await res.json();
            if (!res.ok || data.error) {
                alert("Erro ao cadastrar: " + (data.error || "Erro desconhecido"));
            } else {
                alert("Aluno cadastrado com sucesso!");
                onClose();
            }
        } catch (err) {
            alert("Erro de conexão ao cadastrar aluno.");
        }
        setSaving(false);
    };

    return (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="modal" style={{ width: 500, maxHeight: "90vh", overflowY: "auto" }}>
                <h3 style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 22, height: 22, color: "var(--brand)" }}>
                        <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                        <circle cx="8.5" cy="7" r="4" />
                        <line x1="19" y1="8" x2="19" y2="14" />
                        <line x1="16" y1="11" x2="22" y2="11" />
                    </svg>
                    Novo Aluno
                </h3>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <div>
                        <label>Nome *</label>
                        <input value={form.nome} onChange={f("nome")} placeholder="Ex: João" />
                    </div>
                    <div>
                        <label>Sobrenome *</label>
                        <input value={form.sobrenome} onChange={f("sobrenome")} placeholder="Ex: Silva" />
                    </div>
                </div>

                <label>Etapa</label>
                <div className="toolbar" style={{ marginBottom: 0 }}>
                    <select value={form.etapa} onChange={f("etapa")} style={{ width: "100%", marginTop: 4 }}>
                        <option value="">— Selecionar Etapa —</option>
                        {ETAPAS.map(e => <option key={e} value={e}>{e}</option>)}
                    </select>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 12 }}>
                    <div>
                        <label>Email</label>
                        <input value={form.email} onChange={f("email")} placeholder="aluno@email.com" />
                    </div>
                    <div>
                        <label>Telefone / WhatsApp</label>
                        <input value={form.telefone} onChange={f("telefone")} placeholder="(XX) 9XXXX-XXXX" />
                    </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 4 }}>
                    <div>
                        <label>Status</label>
                        <div className="toolbar" style={{ marginBottom: 0 }}>
                            <select value={form.status} onChange={f("status")} style={{ width: "100%", marginTop: 4 }}>
                                <option value="Ativo">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14, color: "var(--green)" }}>
                                        <circle cx="12" cy="12" r="10" />
                                        <polyline points="16 12 12 8 8 12" />
                                        <line x1="12" y1="16" x2="12" y2="12" />
                                    </svg>
                                    Ativo
                                </option>
                                <option value="Inativo">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14, color: "var(--red)" }}>
                                        <circle cx="12" cy="12" r="10" />
                                        <line x1="15" y1="9" x2="9" y2="15" />
                                        <line x1="9" y1="9" x2="15" y2="15" />
                                    </svg>
                                    Inativo
                                </option>
                            </select>
                        </div>
                    </div>
                    <div>
                        <label>Serviço Contratado</label>
                        <div className="toolbar" style={{ marginBottom: 0 }}>
                            <select value={form.servico} onChange={f("servico")} style={{ width: "100%", marginTop: 4 }}>
                                {SERVICOS.map(s => <option key={s} value={s}>{s}</option>)}
                            </select>
                        </div>
                    </div>
                </div>

                {!isMethod && (
                    <div style={{ marginTop: 12 }}>
                        <label>Orientador</label>
                        <div className="toolbar" style={{ marginBottom: 0 }}>
                            <select value={form.orientador} onChange={f("orientador")} style={{ width: "100%", marginTop: 4 }}>
                                <option value="">— Sem Orientador —</option>
                                {orientadores.map(o => <option key={o.nome} value={o.nome}>{o.nome}</option>)}
                            </select>
                        </div>
                    </div>
                )}

                <label style={{ marginTop: 12 }}>Link da Sala Meet (opcional)</label>
                <input value={form.linkSala} onChange={f("linkSala")} placeholder="https://meet.google.com/..." />

                <div className="btn-row" style={{ marginTop: 24 }}>
                    <button className="action-btn secondary" onClick={onClose}>Cancelar</button>
                    <button className="action-btn" onClick={() => submit()} disabled={saving || !form.nome}>
                        {saving ? "Cadastrando..." : "Cadastrar Aluno"}
                    </button>
                </div>
            </div>
        </div>
    );
}

function StudentHistoryModal({ aluno, onClose }) {
    const [feedbacks, setFeedbacks] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        setLoading(true);
        fetch(`/api/feedbacks?studentName=${encodeURIComponent(aluno.nome)}`)
            .then(r => r.json())
            .then(d => {
                setFeedbacks(Array.isArray(d) ? d : []);
                setLoading(false);
            })
            .catch(() => setLoading(false));
    }, [aluno.nome]);

    const horarios = feedbacks
        .filter(f => (f.aluno || "").toUpperCase() === (aluno.nome || "").toUpperCase())
        .flatMap(f => {
            if (!f.media) return [];
            try {
                const arr = safeParseMedia(f.media);
                return arr.filter(m => strip(m.tipo).includes("horario")).map(m => ({
                    ...m,
                    sessaoN: f.sessaoN,
                    orientador: f.orientador
                }));
            } catch { return []; }
        }).sort((a, b) => {
            const parseD = (d) => {
                if (!d) return 0;
                if (d.includes("-")) return new Date(d).getTime() || 0;
                const m = d.match(/(\d{2})\/(\d{2})\/(\d{4})/);
                return m ? new Date(`${m[3]}-${m[2]}-${m[1]}`).getTime() || 0 : 0;
            };
            return parseD(a.dataCriacao) - parseD(b.dataCriacao);
        });

    return (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="modal" style={{ width: "90%", maxWidth: 700, height: "80vh", display: "flex", flexDirection: "column", padding: 0, overflow: "hidden" }}>
                {/* Header */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 24px", borderBottom: "1px solid var(--border1)", background: "var(--bg1)" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                        <div style={{ width: 32, height: 32, background: "var(--accent)", borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center" }}>
                            <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.5" style={{ width: 18, height: 18 }}>
                                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                                <line x1="16" y1="2" x2="16" y2="6" />
                                <line x1="8" y1="2" x2="8" y2="6" />
                                <line x1="3" y1="10" x2="21" y2="10" />
                            </svg>
                        </div>
                        <h3 style={{ margin: 0, fontSize: 18 }}>Horários de Estudo: {getShortName(aluno.nomeProprio, aluno.sobrenome)}</h3>
                    </div>
                    <button className="action-btn secondary" onClick={onClose} style={{ padding: "6px 10px" }}>✕</button>
                </div>

                <div style={{ flex: 1, padding: 32, overflowY: "auto", background: "var(--bg2)" }}>
                    {loading ? (
                        <div style={{ padding: 40, textAlign: "center" }}><div className="spinner" style={{ margin: "0 auto 10px" }}></div> Carregando...</div>
                    ) : horarios.length === 0 ? (
                        <div style={{ padding: 40, textAlign: "center", color: "var(--txt3)" }}>Nenhum horário de estudo encontrado para este aluno(a).</div>
                    ) : (
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                            {horarios.map((h, i) => {
                                const displayDate = h.dataCriacao && h.dataCriacao.includes("-")
                                    ? h.dataCriacao.split("-").reverse().join("/")
                                    : h.dataCriacao || "Data Desconhecida";

                                return (
                                    <a key={i} href={h.url} target="_blank" rel="noreferrer" style={{ textDecoration: "none", color: "inherit" }}>
                                        <div className="hover-row" style={{ padding: 16, background: "var(--bg3)", border: "1px solid var(--border2)", borderRadius: 12, display: "flex", alignItems: "center", gap: 12, transition: "all 0.2s" }}>
                                            <div style={{ width: 48, height: 48, background: "var(--bg1)", borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center" }}>
                                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 24, height: 24 }}>
                                                    <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                                                    <line x1="16" y1="2" x2="16" y2="6" />
                                                    <line x1="8" y1="2" x2="8" y2="6" />
                                                    <line x1="3" y1="10" x2="21" y2="10" />
                                                </svg>
                                            </div>
                                            <div style={{ flex: 1, minWidth: 0 }}>
                                                <div style={{ fontSize: 14, fontWeight: 700, color: "var(--txt)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                                                    {`Horário de Estudo ${i + 1}`}
                                                </div>
                                                <div style={{ fontSize: 11, color: "var(--txt3)", marginTop: 4 }}>
                                                    {displayDate} • Sessão {h.sessaoN || "?"}
                                                </div>
                                            </div>
                                        </div>
                                    </a>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

