"use client";
import { useState, useEffect, useMemo, Suspense } from "react";
import { useSession } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import MarcarSessaoModal from "@/app/components/MarcarSessaoModal";
import { shortName, getShortName } from "@/lib/utils";

const strip = (s) => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// "DD/MM/YYYY HH:MM" or "DD/MM/YYYY HH:MM:SS" → Date
function parseDataHora(str) {
    if (!str) return null;
    // Flexible regex for "DD/MM/YYYY [separator] HH:MM"
    const m = str.match(/(\d{2})\/(\d{2})\/(\d{4}).*?(\d{2}):(\d{2})/);
    if (!m) return null;
    const [, dd, mm, yyyy, hh, min] = m;
    try {
        const d = new Date(parseInt(yyyy), parseInt(mm) - 1, parseInt(dd), parseInt(hh), parseInt(min));
        return isNaN(d.getTime()) ? null : d;
    } catch {
        return null;
    }
}

function minutesUntil(dateStr) {
    const d = parseDataHora(dateStr);
    if (!d) return null;
    return (d - Date.now()) / 60000;
}

// "DD/MM/YYYY HH:MM" ↔ HTML date/time inputs
function toDateInput(str) {
    const d = parseDataHora(str);
    if (!d) return "";
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    return `${d.getFullYear()}-${mm}-${dd}`;
}
function toTimeInput(str) {
    const d = parseDataHora(str);
    if (!d) return "";
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
function fromDateTimeInputs(dateVal, timeVal) {
    if (!dateVal || !timeVal) return "";
    const [yyyy, mm, dd] = dateVal.split("-");
    return `${dd}/${mm}/${yyyy} ${timeVal}`;
}

export default function SessoesPage() {
    return (
        <Suspense fallback={<div className="login-wrap"><div className="loading"><div className="spinner"></div><p>Carregando...</p></div></div>}>
            <SessoesContent />
        </Suspense>
    );
}

function SessoesContent() {
    const { data: session } = useSession();
    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [filter, setFilter] = useState("");
    const [fbFilter, setFbFilter] = useState("");
    const [editModal, setEditModal] = useState(null);
    const [deleteModal, setDeleteModal] = useState(null);
    const [cancelConfirm, setCancelConfirm] = useState(null);
    const [infoPopover, setInfoPopover] = useState(null);
    const [saving, setSaving] = useState(false);

    const [novoModal, setNovoModal] = useState(false);
    const [alunoPreselecionado, setAlunoPreselecionado] = useState("");
    const searchParams = useSearchParams();

    const [effectiveRole, setEffectiveRole] = useState(null);
    const [alunos, setAlunos] = useState([]); // Store actual student list

    useEffect(() => {
        const agendar = searchParams.get("agendar");
        if (agendar) {
            setAlunoPreselecionado(agendar);
            setNovoModal(true);
        }
        const f = searchParams.get("filtro");
        if (f === "FeedbackPendente") {
            setFilter("Realizada");
            setFbFilter("Pendente");
        } else if (f) {
            setFilter(f);
        }
    }, [searchParams]);

    useEffect(() => {
        const checkRole = () => {
            const override = localStorage.getItem("bsflow_role_override");
            setEffectiveRole(override || session?.user?.role);
        };
        checkRole();
        const t = setInterval(checkRole, 1000); // Check for override changes
        return () => clearInterval(t);
    }, [session]);

    const isCoord = effectiveRole === "coord";

    const [syncing, setSyncing] = useState(false);

    const load = async (forceSync = false) => {
        setLoading(true);

        // Only sync if explicitly requested (e.g. via Refresh button)
        if (forceSync && (effectiveRole === "coord" || effectiveRole === "orientador")) {
            setSyncing(true);
            try {
                const userEmail = session?.user?.impersonating?.email || session?.user?.email;
                const syncUrl = `/api/sync/sessions?email=${encodeURIComponent(userEmail || "")}`;
                await fetch(syncUrl, { method: "POST" });
            } catch (e) {
                console.warn("[SESSOES] Sync flash failed:", e);
            }
            setSyncing(false);
        }

        const userEmail = session?.user?.impersonating?.email || session?.user?.email;
        const isOri = effectiveRole === "orientador";
        const url = isOri ? `/api/sessoes?email=${encodeURIComponent(userEmail)}` : "/api/sessoes";

        fetch(url, { cache: 'no-store' })
            .then(r => r.json())
            .then(d => {
                setRows(Array.isArray(d) ? d : (d.sessoes || []));
                setLoading(false);
            })
            .catch(() => setLoading(false));

        // Also fetch the actual list of students for the new session modal
        const alunosUrl = isOri ? `/api/matriculas?email=${encodeURIComponent(userEmail)}` : "/api/matriculas";
        fetch(alunosUrl, { cache: 'no-store' })
            .then(r => r.json())
            .then(d => {
                const list = Array.isArray(d) ? d : (d.alunos || []);
                // Only allow scheduling for active students if they have status
                const active = list.filter(a => !a.status || a.status.toLowerCase().includes("ativo"));
                setAlunos(active);
            });
    };

    useEffect(() => {
        if (session && effectiveRole) {
            // Initial load from Firestore ONLY (fast)
            load(false);
        }
    }, [session, effectiveRole]);

    // Refresh clock every minute for smart Meet link
    useEffect(() => {
        const t = setInterval(() => { }, 60000);
        return () => clearInterval(t);
    }, []);

    // Close popover on outside click
    useEffect(() => {
        const handler = () => setInfoPopover(null);
        document.addEventListener("click", handler);
        return () => document.removeEventListener("click", handler);
    }, []);

    const filtered = useMemo(() => {
        let d = rows;
        const now = Date.now();
        if (search) {
            const q = strip(search);
            d = d.filter(r => strip(r.aluno).includes(q) || strip(r.orientador).includes(q));
        }

        // 1. Session Status Filter
        if (filter === "SessaoFutura") {
            d = d.filter(r => {
                const s = (r.status || "").trim();
                const isPendente = !s || s === "Pendente";
                return isPendente && r.ts && r.ts > now;
            });
        } else if (filter === "NaoRealizada") {
            d = d.filter(r => {
                const s = (r.status || "").trim();
                const isPendente = !s || s === "Pendente";
                return isPendente && r.ts && r.ts <= now;
            });
        } else if (filter) {
            d = d.filter(r => r.status === filter);
        }

        // 2. Feedback Status Filter
        if (fbFilter === "Pendente") {
            d = d.filter(r => r.status === "Realizada" && !(r.envioFeedback || r.feedback || r.feedbackLink));
        } else if (fbFilter === "Enviado") {
            d = d.filter(r => !!(r.envioFeedback || r.feedback || r.feedbackLink));
        }

        return d;
    }, [rows, search, filter, fbFilter]);

    const proximasSessoes = useMemo(() => {
        return [...rows]
            .filter(r => r.status !== "Realizada" && r.status !== "Cancelada" && parseDataHora(r.dataHora))
            .sort((a, b) => parseDataHora(a.dataHora) - parseDataHora(b.dataHora))
            .slice(0, 5);
    }, [rows]);

    if (loading) return (
        <>
            <div className="page-header">
                <h2>{isCoord ? "Sessões" : "Minhas Sessões"}</h2>
            </div>
            <div className="page-body">
                <div className="loading"><div className="spinner"></div><p>Carregando...</p></div>
            </div>
        </>
    );

    const marcar = async (id, status) => {
        setSaving(true);
        try {
            const res = await fetch("/api/sessoes", {
                method: "PUT", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id, status })
            });
            if (!res.ok) throw new Error("Erro ao atualizar status da sessão");
            load();
        } catch (err) {
            alert(err.message);
        } finally {
            setSaving(false);
        }
    };

    const statusClass = (s, dataHora, ts) => {
        const st = (s || "").trim();
        if (st === "Realizada") return "pago";
        if (st === "Cancelada") return "cancelada";
        const now = Date.now();
        return ts && ts <= now ? "nao-realizada" : "pendente";
    };

    const statusLabel = (s, dataHora, ts) => {
        const st = (s || "").trim();
        if (st && st !== "Pendente") return st;
        const now = Date.now();
        return ts && ts > now ? "Sessão Futura" : "Não Realizada";
    };

    const handleSave = async (updates) => {
        // If changing to "Cancelada", show confirmation first
        if (updates.status === "Cancelada" && editModal?.status !== "Cancelada") {
            setCancelConfirm({ id: editModal.id, sessao: editModal, updates });
            return;
        }
        setSaving(true);
        try {
            const res = await fetch("/api/sessoes", {
                method: "PUT", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id: editModal.id, ...updates })
            });
            if (!res.ok) throw new Error("Erro ao salvar alterações da sessão");
            setEditModal(null);
            load();
        } catch (err) {
            alert(err.message);
        } finally {
            setSaving(false);
        }
    };

    const confirmDelete = async (id, deleteScope) => {
        setSaving(true);
        try {
            const res = await fetch("/api/sessoes", {
                method: "DELETE", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id, deleteScope })
            });
            if (!res.ok) throw new Error("Erro ao excluir sessão(ões)");
            setDeleteModal(null);
            setEditModal(null);
            load();
        } catch (err) {
            alert(err.message);
        } finally {
            setSaving(false);
        }
    };

    const confirmCancel = async () => {
        setSaving(true);
        try {
            const res = await fetch("/api/sessoes", {
                method: "PUT", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id: cancelConfirm.id, ...cancelConfirm.updates })
            });
            if (!res.ok) throw new Error("Erro ao cancelar sessão");
            setCancelConfirm(null);
            setEditModal(null);
            load();
        } catch (err) {
            alert(err.message);
        } finally {
            setSaving(false);
        }
    };

    return (
        <>
            <div className="page-header">
                <h2>{isCoord ? "Sessões" : "Minhas Sessões"}</h2>
                <button className="refresh-btn" onClick={() => load(true)} disabled={loading || syncing} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    {syncing ? (
                        <>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 11, height: 11, pointerEvents: "none" }} className="spinner">
                                <path d="M23 4v6h-6" />
                                <path d="M1 20v-6h6" />
                                <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
                            </svg>
                            Sincronizando...
                        </>
                    ) : (
                        <>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 11, height: 11, pointerEvents: "none" }}>
                                <path d="M23 4v6h-6" />
                                <path d="M1 20v-6h6" />
                                <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
                            </svg>
                            Atualizar
                        </>
                    )}
                </button>
            </div>

            <div className="page-body">

                {/* TOOLBAR */}
                <div className="toolbar">
                    <input placeholder="Buscar aluno..." value={search} onChange={e => setSearch(e.target.value)} />
                    <select value={filter} onChange={e => setFilter(e.target.value)}>
                        <option value="">Todas</option>
                        <option value="Realizada">Realizadas</option>
                        <option value="NaoRealizada">Não Realizadas</option>
                        <option value="SessaoFutura">Sessões Futuras</option>
                        <option value="Cancelada">Canceladas</option>
                    </select>

                    <select value={fbFilter} onChange={e => setFbFilter(e.target.value)}>
                        <option value="">Feedbacks (Todos)</option>
                        <option value="Pendente">Pendentes</option>
                        <option value="Enviado">Enviados</option>
                    </select>
                    {(effectiveRole === "coord" || effectiveRole === "orientador") && (
                        <button className="action-btn" onClick={() => setNovoModal(true)} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14 }}>
                                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                                <line x1="16" y1="2" x2="16" y2="6" />
                                <line x1="8" y1="2" x2="8" y2="6" />
                                <line x1="3" y1="10" x2="21" y2="10" />
                            </svg>
                            Marcar Sessão
                        </button>
                    )}
                    <span className="count">{filtered.length} sessões</span>
                </div>

                <div style={{ overflowX: "auto" }}>
                    <table className="data-table">
                        <thead><tr>
                            <th style={{ textAlign: "left" }}>ALUNO</th>
                            {isCoord && <th style={{ textAlign: "left" }}>ORIENTADOR</th>}
                            <th style={{ textAlign: "center", width: isCoord ? 80 : 100 }}>Nº</th>
                            <th style={{ textAlign: "left", width: isCoord ? 180 : 200 }}>DATA/HORA</th>
                            <th style={{ textAlign: "center", width: 140 }}>STATUS</th>
                            <th style={{ width: 60 }}></th>
                            <th style={{ textAlign: "center" }}>LINK</th>
                            <th style={{ textAlign: "center", width: 140 }}>FEEDBACK</th>
                            <th style={{ textAlign: "center" }}>AÇÕES</th>
                        </tr></thead>
                        <tbody>
                            {filtered.map((r) => {
                                const hasAlert = r.historicoAlteracoes && r.status !== "Realizada";
                                return (
                                    <tr key={r.id}>
                                        <td style={{ fontWeight: 600, whiteSpace: "nowrap" }}>{shortName(r.aluno) || r.aluno || "—"}</td>
                                        {isCoord && <td style={{ whiteSpace: "nowrap" }}>{shortName(r.orientador) || r.orientador || "—"}</td>}
                                        <td style={{ textAlign: "center" }}><span className="sc-num">{r.sessaoN || "?"}</span></td>
                                        <td style={{ textAlign: "left" }}>{r.dataHora}</td>
                                        <td style={{ textAlign: "center" }}>
                                            <span className={`status-badge ${statusClass(r.status, r.dataHora, r.ts)}`}>{statusLabel(r.status, r.dataHora, r.ts)}</span>
                                        </td>
                                        <td style={{ textAlign: "center" }}>
                                            {r.remunerada === false && (
                                                <span style={{
                                                    background: "rgba(232, 112, 112, .12)",
                                                    color: "var(--red)",
                                                    width: 20,
                                                    height: 20,
                                                    borderRadius: "50%",
                                                    display: "inline-flex",
                                                    alignItems: "center",
                                                    justifyContent: "center",
                                                    fontSize: 12,
                                                    textDecoration: "line-through"
                                                }} title="Não remunerada">
                                                    $
                                                </span>
                                            )}
                                            {r.remunerada !== false && r.pagamentoStatus === "Pago" && (
                                                <div style={{ display: "flex", gap: 4, justifyContent: "center" }} title="Sessão Paga">
                                                    {Array.from({ length: Math.max(1, Math.floor((r.tarifa || 50) / 50)) }).map((_, idx) => (
                                                        <span key={idx} style={{
                                                            display: "flex", alignItems: "center", justifyContent: "center",
                                                            width: 20, height: 20, borderRadius: "50%",
                                                            background: "rgba(43, 187, 131, 0.15)", color: "var(--green)",
                                                            fontSize: 12, fontWeight: 700
                                                        }}>
                                                            $
                                                        </span>
                                                    ))}
                                                </div>
                                            )}
                                        </td>
                                        <td style={{ textAlign: "center" }}>
                                            {r.linkSala ? (
                                                <a href={r.linkSala.startsWith("http") ? r.linkSala : `https://${r.linkSala}`}
                                                    target="_blank" rel="noopener noreferrer"
                                                    className="action-btn secondary"
                                                    style={{ width: 28, height: 28, padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                                                    title="Ir Para o Meet">
                                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14 }}>
                                                        <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                                                        <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                                                    </svg>
                                                </a>
                                            ) : "—"}
                                        </td>
                                        <td style={{ textAlign: "center" }}>
                                            {(r.envioFeedback || r.feedback || r.feedbackLink) ? (
                                                <Link
                                                    href={`/dashboard/feedbacks?aluno=${encodeURIComponent(r.aluno)}&sessaoN=${r.sessaoN || ""}`}
                                                    className="status-badge pago"
                                                    style={{ textDecoration: "none", cursor: "pointer" }}
                                                >
                                                    Enviado
                                                </Link>
                                            ) : (
                                                r.status === "Realizada" ? (
                                                    <span className="status-badge" style={{ background: "rgba(241,196,15,0.1)", color: "#f1c40f" }}>Pendente</span>
                                                ) : "—"
                                            )}
                                        </td>
                                        <td style={{ textAlign: "center" }}>
                                            <div style={{ display: "flex", gap: 6, alignItems: "center", justifyContent: "center" }}>
                                                {/* Alerta de Alteração */}
                                                {hasAlert && (
                                                    <div style={{ position: "relative" }}>
                                                        <button
                                                            onClick={(e) => { e.stopPropagation(); setInfoPopover(infoPopover === r.id ? null : r.id); }}
                                                            className="action-btn secondary"
                                                            style={{
                                                                width: 28, height: 28, borderRadius: "50%",
                                                                background: "rgba(255, 200, 0, 0.15)",
                                                                border: "1.5px solid rgba(255, 200, 0, 0.6)",
                                                                color: "#F5C400", padding: 0,
                                                                display: "inline-flex", alignItems: "center", justifyContent: "center"
                                                            }}
                                                            title="Esta sessão teve alterações">
                                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14 }}>
                                                                <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                                                                <line x1="12" y1="9" x2="12" y2="13" />
                                                                <line x1="12" y1="17" x2="12" y2="17.01" />
                                                            </svg>
                                                        </button>
                                                        {infoPopover === r.id && (
                                                            <div onClick={e => e.stopPropagation()} style={{
                                                                position: "absolute", right: 0, top: 32, zIndex: 100, minWidth: 220,
                                                                background: "var(--bg2)", border: "1px solid var(--border2)",
                                                                borderRadius: 8, padding: "10px 14px", boxShadow: "0 8px 24px rgba(0,0,0,.4)",
                                                                fontSize: 12
                                                            }}>
                                                                <div style={{ fontWeight: 700, color: "#F5C400", marginBottom: 6 }}>Histórico de Alterações</div>
                                                                <div style={{ color: "var(--txt2)", whiteSpace: "pre-wrap", lineHeight: 1.6 }}>
                                                                    {r.historicoAlteracoes}
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                )}

                                                {/* Botão Editar */}
                                                <button className="action-btn secondary"
                                                    style={{ width: 28, height: 28, padding: 0, display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                                                    onClick={() => setEditModal({ ...r })}
                                                    title="Editar Sessão">
                                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14 }}>
                                                        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                                                        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                                                    </svg>
                                                </button>

                                                {/* Marcar/Desfazer Realizada */}
                                                {r.status === "Realizada" ? (
                                                    <button className="action-btn secondary"
                                                        style={{ width: 28, height: 28, padding: 0, display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                                                        onClick={() => marcar(r.id, "Pendente")}
                                                        disabled={saving}
                                                        title="Marcar Sessão Não Realizada">
                                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14 }}>
                                                            <path d="M1 4v6h6" />
                                                            <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
                                                        </svg>
                                                    </button>
                                                ) : (
                                                    r.status !== "Cancelada" && (
                                                        <button className="action-btn"
                                                            style={{ width: 28, height: 28, padding: 0, display: "inline-flex", alignItems: "center", justifyContent: "center", background: "var(--green)" }}
                                                            onClick={() => marcar(r.id, "Realizada")}
                                                            disabled={saving}
                                                            title="Marcar Sessão Realizada">
                                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14 }}>
                                                                <polyline points="20 6 9 17 4 12" />
                                                            </svg>
                                                        </button>
                                                    )
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                    {filtered.length === 0 && <div style={{ padding: 40, textAlign: "center", color: "var(--txt3)", fontSize: 14 }}>Nenhuma sessão encontrada.</div>}
                </div>
            </div>

            {/* EDIT MODAL */}
            {editModal && (
                <EditSessaoModal
                    sessao={editModal}
                    saving={saving}
                    onSave={handleSave}
                    onClose={() => setEditModal(null)}
                    onDelete={() => { setEditModal(null); setDeleteModal(editModal); }}
                />
            )}

            {/* CANCEL CONFIRM */}
            {cancelConfirm && (
                <div className="modal-overlay" onClick={() => !saving && setCancelConfirm(null)}>
                    <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 380 }}>
                        <h3 style={{ color: "var(--yellow)", display: "flex", alignItems: "center", gap: 10 }}>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 22, height: 22 }}>
                                <circle cx="12" cy="12" r="10" />
                                <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
                            </svg>
                            Cancelar Sessão
                        </h3>
                        <p style={{ color: "var(--txt2)", fontSize: 13, margin: "12px 0 8px" }}>
                            Confirma o cancelamento da sessão <strong>{cancelConfirm.sessao.sessaoN}</strong> de <strong>{cancelConfirm.sessao.aluno}</strong>?
                        </p>
                        <p style={{ color: "var(--txt3)", fontSize: 11, marginBottom: 20 }}>
                            O evento no Google Calendar do orientador também será cancelado.
                        </p>
                        <div className="btn-row">
                            <button className="action-btn secondary" onClick={() => setCancelConfirm(null)} disabled={saving}>Voltar</button>
                            <button
                                style={{ padding: "8px 16px", background: "rgba(220,80,80,.85)", color: "#fff", border: "none", borderRadius: "var(--radius-sm)", cursor: "pointer", fontWeight: 700, fontSize: 13 }}
                                onClick={confirmCancel} disabled={saving}>
                                {saving ? "Cancelando..." : "Confirmar Cancelamento"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* NOVO MODAL */}
            {novoModal && (
                <MarcarSessaoModal
                    alunoInicial={alunoPreselecionado}
                    // Extract just the names for the modal dropdown, sorted alphabetically
                    alunosSelecionaveis={[...new Set(alunos.map(a => a.nome))].sort()}
                    bloquearEdicaoAluno={!!alunoPreselecionado}
                    saving={saving}
                    onSave={async (novaSessao) => {
                        setSaving(true);
                        try {
                            const res = await fetch("/api/sessoes", {
                                method: "POST", headers: { "Content-Type": "application/json" },
                                body: JSON.stringify(novaSessao)
                            });
                            if (!res.ok) throw new Error("Erro ao criar sessão");
                            setNovoModal(false);
                            load();
                        } catch (err) {
                            alert(err.message);
                        } finally {
                            setSaving(false);
                        }
                    }}
                    onClose={() => setNovoModal(false)}
                />
            )}

            {/* DELETE SCOPE MODAL */}
            {deleteModal && (
                <DeleteScopeModal
                    sessao={deleteModal}
                    onClose={() => setDeleteModal(null)}
                    onConfirm={(scope) => confirmDelete(deleteModal.id, scope)}
                    saving={saving}
                />
            )}

        </>
    );
}


function EditSessaoModal({ sessao, saving, onSave, onClose, onDelete }) {
    const originalDateHora = sessao.dataHora || "";
    const [dateVal, setDateVal] = useState(toDateInput(originalDateHora));
    const [timeVal, setTimeVal] = useState(toTimeInput(originalDateHora));
    const [status, setStatus] = useState(sessao.status || "Pendente");
    const [tipoAlteracao, setTipoAlteracao] = useState("unica"); // "unica" | "definitiva"
    const [remunerada, setRemunerada] = useState(sessao.remunerada !== false); // true by default unless explicitly false

    function toDateInput(str) {
        if (!str) return "";
        const m = str.match(/(\d{2})\/(\d{2})\/(\d{4})/);
        if (!m) return "";
        const [, dd, mm, yyyy] = m;
        return `${yyyy}-${mm}-${dd}`;
    }
    function toTimeInput(str) {
        if (!str) return "";
        const m = str.match(/(\d{2}):(\d{2})/);
        if (!m) return "";
        return `${m[1]}:${m[2]}`;
    }

    const dataHoraChanged = () => {
        const newVal = fromDateTimeInputs(dateVal, timeVal);
        return newVal && newVal !== originalDateHora;
    };

    function fromDateTimeInputs(dateV, timeV) {
        if (!dateV || !timeV) return "";
        const [yyyy, mm, dd] = dateV.split("-");
        return `${dd}/${mm}/${yyyy} ${timeV}`;
    }

    const handleSubmit = () => {
        const newDataHora = fromDateTimeInputs(dateVal, timeVal);
        let historicoAlteracoes = sessao.historicoAlteracoes || "";
        if (dataHoraChanged()) {
            const now = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
            const tipo = tipoAlteracao === "definitiva" ? "Definitiva" : "Única";
            const entry = `[${now}] ${originalDateHora} → ${newDataHora} (${tipo})`;
            historicoAlteracoes = historicoAlteracoes ? `${historicoAlteracoes}\n${entry}` : entry;
        }
        onSave({ dataHora: newDataHora || originalDateHora, status, tipoAlteracao: dataHoraChanged() ? tipoAlteracao : undefined, historicoAlteracoes, remunerada });
    };

    return (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="modal" style={{ maxWidth: 480, padding: 32 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 24 }}>
                    <h3 style={{ margin: 0, fontSize: 22, display: "flex", alignItems: "center", gap: 8 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 20, height: 20, color: "var(--brand)" }}>
                                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                            </svg>
                            Editar Sessão
                        </div>
                    </h3>
                    {onDelete && (
                        <button className="action-btn secondary" onClick={onDelete} disabled={saving} style={{ padding: "8px 12px", color: "var(--red)", background: "rgba(220,80,80,0.1)", borderColor: "transparent", fontSize: 16 }} title="Excluir Sessão">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 18, height: 18 }}>
                                <polyline points="3 6 5 6 21 6" />
                                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                            </svg>
                        </button>
                    )}
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>

                    {/* ALUNO */}
                    <div>
                        <label style={{ fontSize: 12, fontWeight: 700, color: "var(--txt3)", textTransform: "uppercase" }}>Aluno</label>
                        <input
                            value={sessao.aluno}
                            disabled
                            style={{ width: "100%", padding: "12px 14px", borderRadius: 8, border: "1px solid var(--border)", background: "rgba(0,0,0,0.2)", color: "var(--txt2)", fontSize: 14, marginTop: 6, cursor: "not-allowed" }}
                        />
                    </div>

                    {/* DATE + TIME */}
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                        <div>
                            <label style={{ fontSize: 12, fontWeight: 700, color: "var(--txt3)", textTransform: "uppercase" }}>Data *</label>
                            <input type="date" value={dateVal} onChange={e => setDateVal(e.target.value)} style={{ width: "100%", padding: "12px 14px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg3)", color: "var(--txt)", fontSize: 14, marginTop: 6 }} />
                        </div>
                        <div>
                            <label style={{ fontSize: 12, fontWeight: 700, color: "var(--txt3)", textTransform: "uppercase" }}>Hora *</label>
                            <input type="time" value={timeVal} onChange={e => setTimeVal(e.target.value)} style={{ width: "100%", padding: "12px 14px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg3)", color: "var(--txt)", fontSize: 14, marginTop: 6 }} />
                        </div>
                    </div>
                    <div style={{ fontSize: 11, color: "var(--txt3)", marginTop: -8 }}>
                        Alteração reflete automaticamente no Google Calendar do Orientador.
                    </div>

                    {/* Tipo de alteração — only shown if date changed */}
                    {dataHoraChanged() && (
                        <div>
                            <label style={{ fontSize: 12, fontWeight: 700, color: "var(--txt3)", textTransform: "uppercase" }}>Tipo de Alteração</label>
                            <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
                                {[
                                    { val: "unica", label: "Única", desc: "Só esta ocorrência" },
                                    { val: "definitiva", label: "Definitiva", desc: "Altera o padrão da agenda" },
                                ].map(opt => (
                                    <button key={opt.val}
                                        onClick={() => setTipoAlteracao(opt.val)}
                                        style={{
                                            flex: 1, padding: "10px 8px", borderRadius: 8, cursor: "pointer", textAlign: "left",
                                            border: tipoAlteracao === opt.val ? "2px solid var(--accent)" : "1px solid var(--border2)",
                                            background: tipoAlteracao === opt.val ? "rgba(109,179,197,.15)" : "var(--bg3)",
                                            color: "var(--txt)", transition: "all .15s"
                                        }}>
                                        <div style={{ fontWeight: 700, fontSize: 12 }}>{opt.label}</div>
                                        <div style={{ fontSize: 10, color: "var(--txt3)", marginTop: 2 }}>{opt.desc}</div>
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* STATUS */}
                    <div>
                        <label style={{ fontSize: 12, fontWeight: 700, color: "var(--txt3)", textTransform: "uppercase" }}>Status</label>
                        <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
                            {[
                                {
                                    val: "Realizada", label: (
                                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" style={{ width: 14, height: 14, color: "var(--green)" }}>
                                                <polyline points="20 6 9 17 4 12" />
                                            </svg>
                                            Realizada
                                        </div>
                                    )
                                },
                                {
                                    val: "Cancelada", label: (
                                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" style={{ width: 14, height: 14, color: "var(--red)" }}>
                                                <circle cx="12" cy="12" r="10" />
                                                <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
                                            </svg>
                                            Cancelada
                                        </div>
                                    )
                                },
                            ].map(opt => (
                                <button key={opt.val}
                                    onClick={() => setStatus(opt.val)}
                                    style={{
                                        flex: 1, padding: "10px 8px", borderRadius: 8, cursor: "pointer",
                                        border: status === opt.val ? "2px solid var(--accent)" : "1px solid var(--border2)",
                                        background: status === opt.val ? "rgba(109,179,197,.15)" : "var(--bg3)",
                                        color: "var(--txt)", fontWeight: 600, fontSize: 13, transition: "all .15s"
                                    }}>
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* REMUNERAÇÃO */}
                    <div>
                        <label style={{ fontSize: 12, fontWeight: 700, color: "var(--txt3)", textTransform: "uppercase" }}>Remuneração</label>
                        <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
                            <button
                                onClick={() => setRemunerada(true)}
                                style={{
                                    flex: 1, padding: "10px", borderRadius: 8, fontWeight: 700, fontSize: 13, cursor: "pointer",
                                    border: remunerada ? "2px solid var(--green)" : "1px solid var(--border)",
                                    background: remunerada ? "rgba(46, 204, 113, 0.15)" : "var(--bg3)",
                                    color: remunerada ? "var(--green)" : "var(--txt2)", transition: "all .15s"
                                }}>
                                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14 }}>
                                        <line x1="12" y1="1" x2="12" y2="23" />
                                        <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
                                    </svg>
                                    Remunerada
                                </div>
                            </button>
                            <button
                                onClick={() => setRemunerada(false)}
                                style={{
                                    flex: 1, padding: "10px", borderRadius: 8, fontWeight: 700, fontSize: 13, cursor: "pointer",
                                    border: !remunerada ? "2px solid var(--red)" : "1px solid var(--border)",
                                    background: !remunerada ? "rgba(220, 80, 80, 0.15)" : "var(--bg3)",
                                    color: !remunerada ? "var(--red)" : "var(--txt2)", transition: "all .15s"
                                }}>
                                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" style={{ width: 14, height: 14 }}>
                                        <line x1="18" y1="6" x2="6" y2="18" />
                                        <line x1="6" y1="6" x2="18" y2="18" />
                                    </svg>
                                    Não Remunerada
                                </div>
                            </button>
                        </div>
                    </div>

                </div>

                <div className="btn-row" style={{ marginTop: 28, justifyContent: "flex-end" }}>
                    <button className="action-btn secondary" onClick={onClose} disabled={saving}>Cancelar</button>
                    <button className="action-btn" onClick={handleSubmit} disabled={saving}>
                        {saving ? "Salvando..." : "Salvar Alterações"}
                    </button>
                </div>
            </div>
        </div>
    );
}



function DeleteScopeModal({ sessao, onClose, onConfirm, saving }) {
    const [scope, setScope] = useState("this");

    return (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="modal" style={{ maxWidth: 460 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20 }}>
                    <div>
                        <h3 style={{ margin: 0, color: "var(--red)", display: "flex", alignItems: "center", gap: 10 }}>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 22, height: 22 }}>
                                <polyline points="3 6 5 6 21 6" />
                                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                            </svg>
                            Excluir Sessões
                        </h3>
                        <p style={{ fontSize: 13, color: "var(--txt2)", margin: "8px 0 0" }}>
                            Como você deseja apagar as sessões de {sessao.aluno}?
                        </p>
                    </div>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: 20 }}>
                    <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", background: "var(--bg3)", padding: 12, borderRadius: 8, border: scope === "this" ? "1px solid var(--accent)" : "1px solid var(--border)" }}>
                        <input type="radio" name="deleteScope" value="this" checked={scope === "this"} onChange={() => setScope("this")} style={{ width: "auto" }} />
                        <div style={{ display: "flex", flexDirection: "column" }}>
                            <span style={{ fontWeight: 600, fontSize: 14 }}>Somente esta sessão</span>
                            <span style={{ fontSize: 11, color: "var(--txt3)" }}>Sessão {sessao.sessaoN} (As demais permanecem intactas)</span>
                        </div>
                    </label>

                    <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", background: "var(--bg3)", padding: 12, borderRadius: 8, border: scope === "following" ? "1px solid var(--accent)" : "1px solid var(--border)" }}>
                        <input type="radio" name="deleteScope" value="following" checked={scope === "following"} onChange={() => setScope("following")} style={{ width: "auto" }} />
                        <div style={{ display: "flex", flexDirection: "column" }}>
                            <span style={{ fontWeight: 600, fontSize: 14 }}>Esta e as seguintes</span>
                            <span style={{ fontSize: 11, color: "var(--txt3)" }}>Exclui a Sessão {sessao.sessaoN} e todas as futuras deste aluno</span>
                        </div>
                    </label>

                    <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", background: "var(--bg3)", padding: 12, borderRadius: 8, border: scope === "all" ? "1px solid var(--accent)" : "1px solid var(--border)" }}>
                        <input type="radio" name="deleteScope" value="all" checked={scope === "all"} onChange={() => setScope("all")} style={{ width: "auto" }} />
                        <div style={{ display: "flex", flexDirection: "column" }}>
                            <span style={{ fontWeight: 600, fontSize: 14 }}>Todas as sessões</span>
                            <span style={{ fontSize: 11, color: "var(--txt3)" }}>Apaga todo o histórico de agendamentos deste aluno</span>
                        </div>
                    </label>
                </div>

                <div style={{ fontSize: 11, color: "var(--txt3)", marginBottom: 14 }}>
                    ⚠️ Esta ação removerá a(s) sessão(ões) do Google Calendar e as moverá para a Lixeira do sistema.
                </div>

                <div className="btn-row" style={{ marginTop: 28 }}>
                    <button className="action-btn secondary" onClick={onClose} disabled={saving}>Cancelar</button>
                    <button className="action-btn" style={{ background: "var(--red)", borderColor: "var(--red)" }} onClick={() => onConfirm(scope)} disabled={saving}>
                        {saving ? "Excluindo..." : "Excluir Definitivamente"}
                    </button>
                </div>
            </div>
        </div>
    );
}
