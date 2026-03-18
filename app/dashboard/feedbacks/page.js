"use client";
import { useState, useEffect, Suspense, useMemo } from "react";
import { useSession } from "next-auth/react";
import { useSearchParams } from "next/navigation";

const strip = (s) => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const safeParseMedia = (raw) => {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw;
    if (typeof raw === "string") {
        try { return JSON.parse(raw); } catch { return []; }
    }
    return [];
};

export default function FeedbacksPage() {
    return (
        <Suspense fallback={<div className="loading"><div className="spinner"></div></div>}>
            <FeedbacksContent />
        </Suspense>
    );
}

function FeedbacksContent() {
    const { data: session } = useSession();
    const searchParams = useSearchParams();
    const [fbData, setFbData] = useState([]);
    const [search, setSearch] = useState("");
    const [studentFilter, setStudentFilter] = useState(""); // "", "Ativo", "Inativo"
    const [loading, setLoading] = useState(true);

    // Form states
    const [modalNew, setModalNew] = useState(false);
    const [modalEdit, setModalEdit] = useState(null); // feedback object to edit
    const [sessionsToFb, setSessionsToFb] = useState([]);

    // View details state
    const [selectedStudent, setSelectedStudent] = useState(null); // student name for history view
    const [selectedFb, setSelectedFb] = useState(null); // specific feedback for SOAP detail

    const [effectiveRole, setEffectiveRole] = useState(null);

    useEffect(() => {
        const checkRole = () => {
            const override = localStorage.getItem("bsflow_role_override");
            setEffectiveRole(override || session?.user?.role);
        };
        checkRole();
        const t = setInterval(checkRole, 1000);
        return () => clearInterval(t);
    }, [session]);

    const [syncing, setSyncing] = useState(false);

    const load = async (forceSync = false) => {
        if (!session || !effectiveRole) return;
        setLoading(true);

        // Only sync if explicitly requested (e.g. via Refresh button)
        if (forceSync && effectiveRole === "coord") {
            setSyncing(true);
            try {
                await fetch("/api/sync/feedbacks", { method: "POST" });
            } catch (e) {
                console.warn("[FEEDBACKS] Forms sync failed:", e);
            }
            setSyncing(false);
        }

        const isOri = effectiveRole === "orientador";
        const userEmail = session?.user?.impersonating?.email || session?.user?.email || "";
        const email = encodeURIComponent(userEmail);

        try {
            const url = isOri ? `/api/feedbacks?email=${email}&t=${Date.now()}` : `/api/feedbacks?t=${Date.now()}`;
            const r1 = await fetch(url, { cache: 'no-store' });
            const d1 = await r1.json();
            setFbData(Array.isArray(d1) ? d1 : []);

            const formUrl = isOri ? `/api/feedback-form?email=${email}&t=${Date.now()}` : `/api/feedback-form?t=${Date.now()}`;
            const r2 = await fetch(formUrl, { cache: 'no-store' });
            const d2 = await r2.json();
            setSessionsToFb(d2.sessions || []);
        } catch (e) {
            console.error("Load error:", e);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { if (session && effectiveRole) load(false); }, [session, effectiveRole]);

    // Group feedbacks by student
    const grouped = useMemo(() => {
        const studentGroups = {};
        fbData.forEach(f => {
            const name = f.aluno.toUpperCase();
            if (!studentGroups[name]) {
                studentGroups[name] = {
                    name: f.aluno, // use original casing
                    orientador: f.orientador,
                    status: f.alunoStatus || "Ativo",
                    feedbacks: [],
                    latest: null
                };
            }
            studentGroups[name].feedbacks.push(f);
        });

        const list = Object.values(studentGroups).map(g => {
            // Sort individual feedbacks by session date (newest first)
            g.feedbacks.sort((a, b) => (b._tsSort || 0) - (a._tsSort || 0));
            g.latest = g.feedbacks[0];
            return g;
        });

        // Sort groups by latest feedback date
        list.sort((a, b) => (b.latest._tsSort || 0) - (a.latest._tsSort || 0));
        return list;
    }, [fbData]);

    // Filter grouped students by search term
    const filtered = useMemo(() => {
        let d = grouped;
        if (search) {
            const s = strip(search);
            d = d.filter(g =>
                strip(g.name).includes(s) ||
                strip(g.orientador).includes(s)
            );
        }
        if (studentFilter) {
            d = d.filter(g => g.status === studentFilter);
        }
        return d;
    }, [grouped, search, studentFilter]);

    // Calculate total feedbacks from filtered groups
    const filteredFbCount = useMemo(() => {
        return filtered.reduce((total, group) => total + group.feedbacks.length, 0);
    }, [filtered]);

    // Redirection logic from query params
    useEffect(() => {
        if (!loading && fbData.length > 0) {
            const alunoParam = searchParams.get("aluno");
            const sessaoNParam = searchParams.get("sessaoN");

            if (alunoParam) {
                const group = grouped.find(g => g.name.toUpperCase() === alunoParam.toUpperCase());
                if (group) {
                    setSelectedStudent(group);
                    if (sessaoNParam) {
                        const targetFb = group.feedbacks.find(f => String(f.sessaoN) === String(sessaoNParam));
                        if (targetFb) setSelectedFb(targetFb);
                    }
                }
            }
            const statusParam = searchParams.get("status");
            if (statusParam === "Ativo" || statusParam === "Inativo") setStudentFilter(statusParam);
        }
    }, [loading, fbData, searchParams, grouped]);

    const deleteFb = async (f) => {
        if (!window.confirm(`Deseja realmente excluir o feedback de ${f.aluno}?`)) return;
        setLoading(true);
        try {
            const res = await fetch("/api/feedbacks", {
                method: "DELETE",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id: f.id, childId: f.childId, idSessao: f.idSessao })
            });
            if (res.ok) {
                await load();
            } else {
                const errText = await res.text();
                alert(`Erro ao excluir: ${errText}`);
                setLoading(false);
            }
        } catch (e) {
            console.error("Delete error:", e);
            alert(`Erro na requisição: ${e.message}`);
            setLoading(false);
        }
    };


    if (loading && fbData.length === 0) {
        return (
            <>
                <div className="page-header"><h2>Feedbacks</h2></div>
                <div className="page-body">
                    <div className="loading">
                        <div className="spinner"></div>
                        <p>Carregando...</p>
                    </div>
                </div>
            </>
        );
    }

    return (
        <>
            <div className="page-header">
                <h2>{effectiveRole === "coord" ? "Feedbacks" : "Meus Feedbacks"}</h2>
                <div style={{ display: "flex", gap: 10 }}>
                    <button className="refresh-btn" onClick={load} disabled={syncing} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 11, height: 11, pointerEvents: "none" }} className={syncing ? "spinner" : ""}>
                            <path d="M23 4v6h-6" />
                            <path d="M1 20v-6h6" />
                            <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
                        </svg>
                        {syncing ? "Sincronizando..." : "Atualizar"}
                    </button>
                </div>
            </div>

            <div className="page-body">
                <div className="toolbar">
                    <input placeholder="Buscar aluno ou orientador..." value={search} onChange={e => setSearch(e.target.value)} />
                    <select value={studentFilter} onChange={e => setStudentFilter(e.target.value)} style={{ padding: "8px 12px", background: "var(--bg3)", border: "1px solid var(--border2)", color: "var(--txt)", borderRadius: "var(--radius-sm)" }}>
                        <option value="">Todos os Status</option>
                        <option value="Ativo">Ativos</option>
                        <option value="Inativo">Inativos</option>
                    </select>
                    <button className="action-btn" onClick={() => setModalNew(true)} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 16, height: 16 }}>
                            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                        </svg>
                        Novo Feedback
                    </button>
                    <div style={{ marginLeft: "auto", display: "flex", gap: 15, fontSize: 13, color: "var(--txt2)" }}>
                        <span>Alunos: <b style={{ color: "var(--txt)" }}>{filtered.length}</b></span>
                        <span>Feedbacks: <b style={{ color: "var(--txt)" }}>{filteredFbCount}</b></span>
                    </div>
                </div>

                <table className="data-table">
                    <thead>
                        <tr>
                            <th>Aluno</th>
                            {effectiveRole === "coord" && <th>Orientador</th>}
                            <th title="Quantidade de sessões com feedback">Qtd</th>
                            <th>Última Sessão</th>
                            <th>Engaj.</th>
                            <th>Compr.</th>
                            <th>Dific.</th>
                        </tr>
                    </thead>
                    <tbody>
                        {filtered.map((g, i) => (
                            <tr key={i} onClick={() => setSelectedStudent(g)} style={{ cursor: "pointer", background: g.status === "Inativo" ? "rgba(220, 80, 80, 0.08)" : "transparent" }} className="hover-row">
                                <td style={{ fontWeight: 600 }}>{g.name}</td>
                                {effectiveRole === "coord" && <td>{g.orientador}</td>}
                                <td><span className="sc-num" style={{ background: "var(--bg3)", color: "var(--txt2)" }}>{g.feedbacks.length}</span></td>
                                <td style={{ fontSize: 11 }}>{g.latest.dataHoraSessao || "—"}</td>
                                <td><ScoreBadge val={g.latest.scores?.engajamento} /></td>
                                <td><ScoreBadge val={g.latest.scores?.compreensao} /></td>
                                <td><ScoreBadge val={g.latest.scores?.dificuldade} isDifficulty /></td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                {filtered.length === 0 && !loading && <div style={{ padding: 40, textAlign: "center", color: "var(--txt3)", fontSize: 14 }}>Nenhum feedback encontrado.</div>}
            </div>

            {modalNew && <NovoFeedbackModal sessionsToFb={sessionsToFb} allFeedbacks={fbData} onClose={() => { setModalNew(false); load(); }} email={session?.user?.email} />}
            {modalEdit && <NovoFeedbackModal sessionsToFb={sessionsToFb} allFeedbacks={fbData} editData={modalEdit} onClose={() => { setModalEdit(null); load(); }} email={session?.user?.email} />}
            {selectedStudent && <StudentHistoryModal allGroups={filtered} group={selectedStudent} onClose={() => setSelectedStudent(null)} onSelectFb={f => setSelectedFb(f)} />}
            {selectedFb && <ViewFeedbackModal f={selectedFb} onClose={() => setSelectedFb(null)}
                onEdit={(f) => {
                    setSelectedFb(null);
                    setSelectedStudent(null); // Close history to show edit immediately
                    setModalEdit(f);
                }}
                onDelete={async (f) => {
                    await deleteFb(f);
                    setSelectedFb(null);
                    setSelectedStudent(null); // Fechar painel de histórico para evitar tela com dados velhos
                }}
            />}
        </>
    );
}

function ScoreBadge({ val, isDifficulty }) {
    if (val == null) return <span style={{ color: "var(--txt3)" }}>—</span>;
    let cls = "md";
    if (isDifficulty) {
        cls = val <= 2 ? "hi" : val >= 4 ? "lo" : "md";
    } else {
        cls = val >= 4 ? "hi" : val <= 2 ? "lo" : "md";
    }
    return <span className={`sc-pill ${cls}`}><span className="v">{val}</span>/5</span>;
}

// -------------------------------------------------------------
// STUDENT HISTORY MODAL (THE COMPILADO VIEW)
// -------------------------------------------------------------
// -------------------------------------------------------------
// STUDENT HISTORY MODAL (THE COMPILADO VIEW)
// -------------------------------------------------------------
function StudentHistoryModal({ allGroups, group, onClose, onSelectFb }) {
    const [selG, setSelG] = useState(group);
    const [subSearch, setSubSearch] = useState("");

    const sideList = subSearch
        ? allGroups.filter(g => strip(g.name).includes(strip(subSearch)))
        : allGroups;

    return (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="modal" style={{ width: "95%", maxWidth: 1200, height: "90vh", display: "flex", flexDirection: "column", padding: 0, overflow: "hidden" }}>

                {/* Header */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 24px", borderBottom: "1px solid var(--border1)", background: "var(--bg1)" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                        <div style={{ width: 32, height: 32, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 22, height: 22, color: "var(--brand)" }}>
                                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                            </svg>
                        </div>
                        <h3 style={{ margin: 0, fontSize: 18 }}>Painel de Feedbacks</h3>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
                        <div style={{ fontSize: 13, color: "var(--txt3)" }}>Feedbacks: <b style={{ color: "var(--txt)" }}>{selG.feedbacks.length}</b></div>
                        <button className="action-btn secondary" onClick={onClose} style={{ padding: "6px 10px" }}>✕</button>
                    </div>
                </div>

                <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>

                    {/* Sidebar */}
                    <div style={{ width: 300, borderRight: "1px solid var(--border1)", display: "flex", flexDirection: "column", background: "var(--bg1)" }}>
                        <div style={{ padding: 16 }}>
                            <label style={{ fontSize: 11, textTransform: "uppercase", color: "var(--txt3)", marginBottom: 8, display: "block" }}>ALUNOS ({allGroups.length})</label>
                            <input
                                placeholder="Buscar aluno..."
                                value={subSearch}
                                onChange={e => setSubSearch(e.target.value)}
                                style={{ width: "100%", fontSize: 13, padding: "8px 12px", background: "var(--bg3)" }}
                            />
                        </div>
                        <div style={{ flex: 1, overflowY: "auto", padding: "0 8px 16px" }}>
                            {sideList.map((g, i) => (
                                <div
                                    key={i}
                                    onClick={() => setSelG(g)}
                                    style={{
                                        padding: "12px 16px",
                                        borderRadius: 12,
                                        cursor: "pointer",
                                        marginBottom: 4,
                                        background: selG.name === g.name ? "rgba(109,179,197,0.15)" : "transparent",
                                        border: selG.name === g.name ? "1px solid var(--accent)" : "1px solid transparent",
                                        transition: "all 0.2s"
                                    }}
                                    className={selG.name === g.name ? "" : "hover-row"}
                                >
                                    <div style={{ fontWeight: 600, fontSize: 14, color: selG.name === g.name ? "var(--accent)" : "var(--txt)", display: "flex", justifyContent: "space-between" }}>
                                        {g.name}
                                        <span className="sc-num" style={{ fontSize: 10, width: 18, height: 18, background: "rgba(255,255,255,0.05)" }}>{g.feedbacks.length}</span>
                                    </div>
                                    <div style={{ fontSize: 11, color: "var(--txt3)", marginTop: 2 }}>{g.orientador}</div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Main History Area */}
                    <div style={{ flex: 1, padding: 40, overflowY: "auto", background: "var(--bg2)" }}>
                        <div style={{ marginBottom: 40 }}>
                            <h2 style={{ fontSize: 32, margin: "0 0 8px 0", color: "var(--txt)", fontWeight: 800 }}>{selG.name}</h2>
                            <div style={{ fontSize: 14, color: "var(--txt2)" }}>
                                Orientador(a): <span style={{ fontWeight: 600, color: "var(--accent)" }}>{selG.orientador}</span> — {selG.feedbacks.length} sessões enviadas
                            </div>
                        </div>

                        {/* Chart Area */}
                        <div style={{ background: "var(--bg3)", border: "1px solid var(--border2)", borderRadius: 20, padding: 32, marginBottom: 40, boxShadow: "0 10px 30px rgba(0,0,0,0.1)" }}>
                            <h4 style={{ fontSize: 12, textTransform: "uppercase", color: "var(--txt3)", marginBottom: 24, letterSpacing: "0.1em" }}>Evolução dos Scores</h4>
                            <div style={{ display: "flex", alignItems: "flex-end", gap: 32, height: 200, paddingBottom: 24, borderBottom: "1px solid var(--border2)", overflowX: "auto" }}>
                                {selG.feedbacks.slice().reverse().map((f, i) => (
                                    <div key={i} style={{ flex: "0 0 80px", display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
                                        <div style={{ display: "flex", alignItems: "flex-end", gap: 6, height: 150 }}>
                                            <div style={{ width: 12, height: `${(f.scores?.engajamento || 0) * 20}%`, background: "var(--green)", borderRadius: "4px 4px 0 0", boxShadow: "0 4px 10px rgba(94,196,182,0.3)" }} title={`Engajamento: ${f.scores?.engajamento}`}></div>
                                            <div style={{ width: 12, height: `${(f.scores?.compreensao || 0) * 20}%`, background: "var(--accent)", borderRadius: "4px 4px 0 0", boxShadow: "0 4px 10px rgba(74,144,164,0.3)" }} title={`Compreensão: ${f.scores?.compreensao}`}></div>
                                            <div style={{ width: 12, height: `${(f.scores?.dificuldade || 0) * 20}%`, background: "#e74c3c", borderRadius: "4px 4px 0 0", boxShadow: "0 4px 10px rgba(231,76,60,0.3)" }} title={`Dificuldade: ${f.scores?.dificuldade}`}></div>
                                        </div>
                                        <div style={{ fontSize: 12, fontWeight: 800, color: "var(--txt2)", background: "var(--bg1)", padding: "2px 8px", borderRadius: 6 }}>S{f.sessaoN || "?"}</div>
                                    </div>
                                ))}
                            </div>
                            <div style={{ display: "flex", gap: 32, marginTop: 20, justifyContent: "center" }}>
                                <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
                                    <div style={{ width: 10, height: 10, borderRadius: 3, background: "var(--green)" }}></div>
                                    <span style={{ color: "var(--txt2)" }}>Engajamento</span>
                                </div>
                                <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
                                    <div style={{ width: 10, height: 10, borderRadius: 3, background: "var(--accent)" }}></div>
                                    <span style={{ color: "var(--txt2)" }}>Compreensão</span>
                                </div>
                                <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
                                    <div style={{ width: 10, height: 10, borderRadius: 3, background: "#e74c3c" }}></div>
                                    <span style={{ color: "var(--txt2)" }}>Dificuldade</span>
                                </div>
                            </div>
                        </div>

                        {/* List of sessions */}
                        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                            {selG.feedbacks.map((f, i) => (
                                <div key={i} className="hover-row" style={{ background: "var(--bg3)", border: "1px solid var(--border2)", borderRadius: 16, padding: "20px 24px", transition: "all 0.2s" }}>
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
                                            <div className="sc-num" style={{ width: 40, height: 40, fontSize: 15, background: "var(--accent)", color: "#fff", border: "none" }}>{f.sessaoN || "?"}</div>
                                            <div>
                                                <div style={{ fontWeight: 700, fontSize: 17, color: "var(--txt)" }}>Sessão {f.sessaoN}</div>
                                                <div style={{ fontSize: 12, color: "var(--txt3)", marginTop: 2 }}>{f.dataHoraSessao}</div>
                                            </div>
                                        </div>
                                        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                                            <div style={{ padding: "8px 12px", background: "rgba(255,255,255,0.03)", borderRadius: 10, display: "flex", alignItems: "center", gap: 8 }}>
                                                <ScoreBadge val={f.scores?.engajamento} /> <span style={{ fontSize: 10, color: 'var(--txt3)', textTransform: 'uppercase' }}>Eng</span>
                                            </div>
                                            <div style={{ padding: "8px 12px", background: "rgba(255,255,255,0.03)", borderRadius: 10, display: "flex", alignItems: "center", gap: 8 }}>
                                                <ScoreBadge val={f.scores?.compreensao} /> <span style={{ fontSize: 10, color: 'var(--txt3)', textTransform: 'uppercase' }}>Comp</span>
                                            </div>
                                            <div style={{ padding: "8px 12px", background: "rgba(255,255,255,0.03)", borderRadius: 10, display: "flex", alignItems: "center", gap: 8 }}>
                                                <ScoreBadge val={f.scores?.dificuldade} isDifficulty /> <span style={{ fontSize: 10, color: 'var(--txt3)', textTransform: 'uppercase' }}>Dif</span>
                                            </div>
                                            <button className="action-btn" onClick={() => onSelectFb(f)} style={{ marginLeft: 20, padding: "8px 16px" }}>Detalhes SOAP ▾</button>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

// -------------------------------------------------------------
// VIEW MODAL (SOAP DETAIL)
// -------------------------------------------------------------
function ViewFeedbackModal({ f, onClose, onEdit, onDelete }) {
    return (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="modal" style={{ width: 600, maxHeight: "90vh", overflowY: "auto" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
                    <div>
                        <h3 style={{ marginBottom: 4 }}>Sessão {f.sessaoN || "?"} — {f.aluno}</h3>
                        <div style={{ fontSize: 11, color: "var(--txt2)" }}>{f.orientador} • {f.dataHoraSessao} (Enviado em: {f.enviadoEm || "—"})</div>
                    </div>
                    <div style={{ display: "flex", gap: 8 }}>
                        <button
                            className="action-btn secondary"
                            onClick={() => onEdit(f)}
                            title="Editar Feedback"
                            style={{ padding: "4px 8px" }}
                        >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14 }}>
                                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                            </svg>
                        </button>
                        <button
                            className="action-btn secondary"
                            onClick={() => onDelete(f)}
                            title="Excluir Feedback"
                            style={{ padding: "4px 8px", color: "var(--red)", background: "rgba(220,80,80,0.1)", borderColor: "transparent" }}
                        >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14 }}>
                                <polyline points="3 6 5 6 21 6" />
                                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                            </svg>
                        </button>
                        <button className="action-btn secondary" onClick={onClose} style={{ padding: "4px 8px" }}>✕</button>
                    </div>
                </div>

                <div style={{ display: "flex", gap: 15, marginBottom: 24, padding: 12, background: "var(--glass)", borderRadius: "var(--radius-sm)", border: "1px solid var(--border2)" }}>
                    <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 10, textTransform: "uppercase", color: "var(--txt3)", marginBottom: 4 }}>Engajamento</div>
                        <ScoreBadge val={f.scores?.engajamento} />
                    </div>
                    <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 10, textTransform: "uppercase", color: "var(--txt3)", marginBottom: 4 }}>Compreensão</div>
                        <ScoreBadge val={f.scores?.compreensao} />
                    </div>
                    <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 10, textTransform: "uppercase", color: "var(--txt3)", marginBottom: 4 }}>Dificuldade</div>
                        <ScoreBadge val={f.scores?.dificuldade} isDifficulty />
                    </div>
                </div>

                <div className="soap-grid" style={{ gridTemplateColumns: "1fr", gap: 14 }}>
                    {[{ l: "S", lb: "Subjetivo", c: "lt-s", t: f.subjetivo }, { l: "O", lb: "Objetivo", c: "lt-o", t: f.objetivo }, { l: "A", lb: "Avaliação", c: "lt-a", t: f.avaliacao }, { l: "P", lb: "Plano", c: "lt-p", t: f.plano }].map(x => (
                        <div className="soap-blk" key={x.l} style={{ background: "var(--bg3)", padding: 14 }}>
                            <h5 style={{ fontSize: 12, marginBottom: 8 }}><span className={`lt ${x.c}`} style={{ marginRight: 6 }}>{x.l}</span>{x.lb}</h5>
                            <div className="txt" style={{ fontSize: 13, color: "var(--txt)" }}>{x.t || "—"}</div>
                        </div>
                    ))}
                </div>

                {f.media && safeParseMedia(f.media).length > 0 && (
                    <div style={{ marginTop: 24, padding: 16, background: "var(--glass)", border: "1px solid var(--border2)", borderRadius: "var(--radius)" }}>
                        <h5 style={{ fontSize: 12, marginBottom: 16, textTransform: "uppercase", color: "var(--txt3)", display: "flex", alignItems: "center", gap: 8 }}>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 16, height: 16, color: "var(--brand)" }}>
                                <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                                <circle cx="8.5" cy="8.5" r="1.5" />
                                <polyline points="21 15 16 10 5 21" />
                            </svg>
                            Mídias Anexadas
                        </h5>
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                            {(() => {
                                // Sort media by dataCriacao (oldest first) before numbering horários
                                const parsed = safeParseMedia(f.media);
                                const sorted = [...parsed].sort((a, b) => {
                                    const parseD = (d) => {
                                        if (!d) return 0;
                                        if (d.includes("-")) return new Date(d).getTime() || 0;
                                        const m = d.match(/(\d{2})\/(\d{2})\/(\d{4})/);
                                        return m ? new Date(`${m[3]}-${m[2]}-${m[1]}`).getTime() || 0 : 0;
                                    };
                                    return parseD(a.dataCriacao) - parseD(b.dataCriacao);
                                });
                                let hCount = 0;
                                return sorted.map((m, i) => {
                                    const typeNorm = strip(m.tipo);
                                    const isHorario = typeNorm.includes("horario");
                                    const isFoto = typeNorm.includes("foto");
                                    const displayName = isHorario ? `Horário de Estudo ${++hCount}` : isFoto ? "Foto da Sessão" : (m.customName || m.name);
                                    const displayDate = m.dataCriacao && m.dataCriacao.includes("-")
                                        ? m.dataCriacao.split("-").reverse().join("/")
                                        : m.dataCriacao;

                                    return (
                                        <a key={i} href={m.url} target="_blank" rel="noreferrer" style={{ textDecoration: "none", color: "inherit" }}>
                                            <div className="hover-row" style={{ padding: 10, background: "var(--bg3)", borderRadius: 10, border: "1px solid var(--border2)", display: "flex", alignItems: "center", gap: 10 }}>
                                                <div style={{ width: 40, height: 40, background: "var(--bg1)", borderRadius: 6, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>
                                                    {isHorario ? (
                                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 16, height: 16 }}>
                                                            <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                                                            <line x1="16" y1="2" x2="16" y2="6" />
                                                            <line x1="8" y1="2" x2="8" y2="6" />
                                                            <line x1="3" y1="10" x2="21" y2="10" />
                                                        </svg>
                                                    ) : isFoto ? (
                                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 16, height: 16 }}>
                                                            <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                                                            <circle cx="12" cy="13" r="4" />
                                                        </svg>
                                                    ) : (
                                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 16, height: 16 }}>
                                                            <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                                                        </svg>
                                                    )}
                                                </div>
                                                <div style={{ flex: 1, minWidth: 0 }}>
                                                    <div style={{ fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{displayName}</div>
                                                    <div style={{ fontSize: 11, color: "var(--txt2)" }}>{isHorario ? `Horário de Estudo${displayDate ? ` (${displayDate})` : ""}` : isFoto ? "" : `${m.tipo || "Mídia"}${displayDate ? ` (${displayDate})` : ""}`}</div>
                                                </div>
                                            </div>
                                        </a>
                                    );
                                });
                            })()}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

// -------------------------------------------------------------
// NEW/EDIT FEEDBACK MODAL
// -------------------------------------------------------------
function NovoFeedbackModal({ sessionsToFb, email, editData, onClose, allFeedbacks = [] }) {
    const isEdit = !!editData;
    const availableFb = sessionsToFb.filter(s => !s.hasFeedback || s.idSessao === editData?.idSessao);
    const [selFbSess, setSelFbSess] = useState(isEdit ? editData.idSessao : "");
    const [savingFb, setSavingFb] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [uploadTipo, setUploadTipo] = useState("Demais Mídias");

    // Helpers to parse existing SOAP text into fields
    const getSoapVal = (text, prefix) => {
        if (!text) return "";
        const lines = text.split("\n");
        const line = lines.find(l => l.startsWith(prefix));
        return line ? line.split(":")[1]?.trim() : "";
    };

    const initialForm = isEdit ? {
        engajamento: editData.scores?.engajamento || "",
        compreensao: editData.scores?.compreensao || "",
        dificuldade: editData.scores?.dificuldade || "",
        observacao: getSoapVal(editData.subjetivo, "Observação"),
        presenca: getSoapVal(editData.objetivo, "Presença"),
        duracao: getSoapVal(editData.objetivo, "Duração (min)"),
        cumpriu: getSoapVal(editData.objetivo, "Cumpriu planejado"),
        conteudo: getSoapVal(editData.objetivo, "Conteúdo"),
        simulados: getSoapVal(editData.objetivo, "Simulados/questões"),
        evolucao: getSoapVal(editData.avaliacao, "Evolução"),
        padroes: getSoapVal(editData.avaliacao, "Padrões de erros"),
        nuances: getSoapVal(editData.avaliacao, "Nuances socioemocionais"),
        alerta: getSoapVal(editData.avaliacao, "Alerta pedagógico"),
        conduta: getSoapVal(editData.plano, "Conduta"),
        plano14d: getSoapVal(editData.plano, "Plano para os próximos 14 dias") || getSoapVal(editData.plano, "Plano 14 dias"),
        anotacoesLivres: editData.anotacoesLivres || "",
    } : {
        engajamento: "", compreensao: "", dificuldade: "", observacao: "",
        presenca: "", duracao: "", cumpriu: "", conteudo: "", simulados: "",
        evolucao: "", padroes: "", nuances: "", alerta: "",
        conduta: "", plano14d: "", anotacoesLivres: "",
    };

    const [form, setForm] = useState(initialForm);
    const [media, setMedia] = useState(() => safeParseMedia(isEdit ? editData.media : null));

    const fld = (k) => (e) => setForm({ ...form, [k]: e.target.value });

    const handleUpload = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        setUploading(true);
        const formData = new FormData();
        formData.append("file", file);
        formData.append("tipo", uploadTipo);
        // Get aluno name from sessionsToFb or editData
        const currentSession = sessionsToFb.find(x => x.idSessao === selFbSess);
        formData.append("aluno", currentSession?.aluno || editData?.aluno || "geral");

        try {
            const res = await fetch("/api/upload", { method: "POST", body: formData });
            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                throw new Error(errData.error || "Erro no servidor durante upload");
            }
            const data = await res.json();
            if (data.url) {
                setMedia([...media, { id: data.id, name: data.name, url: data.url, tipo: uploadTipo, dataCriacao: "" }]);
            }
        } catch (err) {
            alert("Erro no upload: " + err.message);
        }
        setUploading(false);
        e.target.value = "";
    };

    const removeMedia = (idx) => setMedia(media.filter((_, i) => i !== idx));
    const updateMedia = (idx, patch) => setMedia(media.map((m, i) => i === idx ? { ...m, ...patch } : m));

    const submitFb = async () => {
        if (!selFbSess) return;
        setSavingFb(true);
        const s = sessionsToFb.find(x => x.idSessao === selFbSess);

        const payload = {
            email,
            idSessao: selFbSess,
            aluno: s?.aluno || editData?.aluno,
            sessaoN: s?.sessaoN || editData?.sessaoN,
            dataHora: s?.dataHora || editData?.dataHoraSessao,
            ...form,
            media: JSON.stringify(media)
        };

        try {
            if (isEdit) {
                const res = await fetch("/api/feedback-form", {
                    method: "PUT", headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ ...payload, responseId: editData.responseId, childId: editData.childId })
                });
                if (!res.ok) {
                    const errData = await res.json().catch(() => ({}));
                    throw new Error(errData.error || "Erro ao atualizar feedback");
                }
            } else {
                const res = await fetch("/api/feedback-form", {
                    method: "POST", headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(payload)
                });
                if (!res.ok) {
                    const errData = await res.json().catch(() => ({}));
                    throw new Error(errData.error || "Erro ao enviar feedback");
                }
            }
            onClose();
        } catch (err) {
            alert(err.message);
        } finally {
            setSavingFb(false);
        }
    };

    const scoreBtn = (field, val) => (
        <button key={val} onClick={() => setForm({ ...form, [field]: val })}
            style={{
                width: 36, height: 36, borderRadius: 8, border: form[field] == val ? "2px solid var(--accent)" : "1px solid var(--border2)",
                background: form[field] == val ? "rgba(109,179,197,.2)" : "var(--bg3)",
                color: form[field] == val ? "var(--accent)" : "var(--txt2)",
                cursor: "pointer", fontSize: 14, fontWeight: 700, transition: "all .15s"
            }}>{val}</button>
    );

    return (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="modal" style={{ width: 700, maxHeight: "90vh", overflowY: "auto", position: "relative", top: "2vh", padding: 0 }}>
                {/* Header */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "20px 24px", borderBottom: "1px solid var(--border1)", background: "var(--bg1)" }}>
                    <h3 style={{ margin: 0, fontSize: 18, display: "flex", alignItems: "center", gap: 10 }}>
                        {isEdit ? (
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 18, height: 18, color: "var(--brand)" }}>
                                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                            </svg>
                        ) : (
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 18, height: 18, color: "var(--brand)" }}>
                                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                                <polyline points="14 2 14 8 20 8" />
                                <line x1="12" y1="18" x2="12" y2="12" />
                                <line x1="9" y1="15" x2="15" y2="15" />
                            </svg>
                        )}
                        {isEdit ? "Editar Feedback" : "Novo Feedback"}
                    </h3>
                    <button className="action-btn secondary" onClick={onClose} style={{ padding: "4px 8px" }}>✕</button>
                </div>

                <div style={{ padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>
                    <div>
                        <label style={{ fontSize: 11, textTransform: "uppercase", color: "var(--txt3)", marginBottom: 8, display: "block", fontWeight: 600 }}>Sessão</label>
                        <select value={selFbSess} onChange={e => setSelFbSess(e.target.value)} style={{ width: "100%", padding: "10px 12px", background: "var(--bg3)", border: "1px solid var(--border2)", color: "var(--txt)" }} disabled={isEdit}>
                            <option value="">— Selecione uma sessão —</option>
                            {isEdit ? (
                                <option value={editData.idSessao}>{editData.aluno} — Sessão {editData.sessaoN} ({editData.dataHoraSessao})</option>
                            ) : (
                                availableFb.map(s => <option key={s.idSessao} value={s.idSessao}>{s.aluno} — Sessão {s.sessaoN} ({s.dataHora})</option>)
                            )}
                        </select>
                    </div>

                    {selFbSess && (
                        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                            {/* SCORES ROW */}
                            <div style={{ display: "flex", gap: 15, padding: 16, background: "var(--glass)", borderRadius: "var(--radius-sm)", border: "1px solid var(--border2)" }}>
                                <div style={{ flex: 1 }}>
                                    <div style={{ fontSize: 10, textTransform: "uppercase", color: "var(--txt3)", marginBottom: 8 }}>Engajamento</div>
                                    <div style={{ display: "flex", gap: 4 }}>{[1, 2, 3, 4, 5].map(v => scoreBtn("engajamento", v))}</div>
                                </div>
                                <div style={{ flex: 1 }}>
                                    <div style={{ fontSize: 10, textTransform: "uppercase", color: "var(--txt3)", marginBottom: 8 }}>Compreensão</div>
                                    <div style={{ display: "flex", gap: 4 }}>{[1, 2, 3, 4, 5].map(v => scoreBtn("compreensao", v))}</div>
                                </div>
                                <div style={{ flex: 1 }}>
                                    <div style={{ fontSize: 10, textTransform: "uppercase", color: "var(--txt3)", marginBottom: 8 }}>Dificuldade</div>
                                    <div style={{ display: "flex", gap: 4 }}>{[1, 2, 3, 4, 5].map(v => scoreBtn("dificuldade", v))}</div>
                                </div>
                            </div>

                            {/* SOAP FIELDS */}
                            <div className="soap-grid" style={{ gridTemplateColumns: "1fr", gap: 14 }}>
                                {/* S - SUBJETIVO EXTRAS */}
                                <div className="soap-blk" style={{ background: "var(--bg3)", padding: 16 }}>
                                    <h5 style={{ fontSize: 12, marginBottom: 12 }}><span className="lt lt-s" style={{ marginRight: 6 }}>S</span>Percepções Subjetivas</h5>
                                    <textarea value={form.observacao} onChange={fld("observacao")} rows={2} style={{ width: "100%", padding: 8, background: "rgba(255,255,255,0.05)", border: "1px solid var(--border2)", borderRadius: 6, color: "var(--txt)", fontSize: 13, resize: "vertical" }} placeholder="Detalhes subjetivos..." />
                                </div>

                                {/* O - OBJETIVO */}
                                <div className="soap-blk" style={{ background: "var(--bg3)", padding: 16 }}>
                                    <h5 style={{ fontSize: 12, marginBottom: 12 }}><span className="lt lt-o" style={{ marginRight: 6 }}>O</span>Informações Objetivas</h5>
                                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 10 }}>
                                        <div>
                                            <label style={{ fontSize: 10, color: "var(--txt3)", display: "block", marginBottom: 4 }}>Presença</label>
                                            <select value={form.presenca} onChange={fld("presenca")} style={{ width: "100%", padding: 6, background: "rgba(255,255,255,0.05)", border: "1px solid var(--border2)", color: "var(--txt)", fontSize: 12 }}>
                                                <option value="">—</option><option>Presente</option><option>Ausente</option><option>Parcial</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label style={{ fontSize: 10, color: "var(--txt3)", display: "block", marginBottom: 4 }}>Duração (min)</label>
                                            <input type="number" value={form.duracao} onChange={fld("duracao")} style={{ width: "100%", padding: 6, background: "rgba(255,255,255,0.05)", border: "1px solid var(--border2)", color: "var(--txt)", fontSize: 12 }} />
                                        </div>
                                    </div>
                                    <div style={{ marginBottom: 10 }}>
                                        <label style={{ fontSize: 10, color: "var(--txt3)", display: "block", marginBottom: 4 }}>Cumpriu o planejado?</label>
                                        <select value={form.cumpriu} onChange={fld("cumpriu")} style={{ width: "100%", padding: 6, background: "rgba(255,255,255,0.05)", border: "1px solid var(--border2)", color: "var(--txt)", fontSize: 12 }}>
                                            <option value="">—</option><option>Sim</option><option>Parcialmente</option><option>Não</option>
                                        </select>
                                    </div>
                                    <div style={{ marginBottom: 10 }}>
                                        <label style={{ fontSize: 10, color: "var(--txt3)", display: "block", marginBottom: 4 }}>Conteúdo abordado</label>
                                        <textarea value={form.conteudo} onChange={fld("conteudo")} rows={2} style={{ width: "100%", padding: 8, background: "rgba(255,255,255,0.05)", border: "1px solid var(--border2)", borderRadius: 6, color: "var(--txt)", fontSize: 13, resize: "vertical" }} />
                                    </div>
                                    <div>
                                        <label style={{ fontSize: 10, color: "var(--txt3)", display: "block", marginBottom: 4 }}>Simulados/questões</label>
                                        <textarea value={form.simulados} onChange={fld("simulados")} rows={2} style={{ width: "100%", padding: 8, background: "rgba(255,255,255,0.05)", border: "1px solid var(--border2)", borderRadius: 6, color: "var(--txt)", fontSize: 13, resize: "vertical" }} />
                                    </div>
                                </div>

                                {/* A - AVALIAÇÃO */}
                                <div className="soap-blk" style={{ background: "var(--bg3)", padding: 16 }}>
                                    <h5 style={{ fontSize: 12, marginBottom: 12 }}><span className="lt lt-a" style={{ marginRight: 6 }}>A</span>Avaliação Pedagógica</h5>
                                    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                                        <div><label style={{ fontSize: 10, color: "var(--txt3)", display: "block", marginBottom: 4 }}>Evolução do aluno</label>
                                            <select value={form.evolucao} onChange={fld("evolucao")} style={{ width: "100%", padding: 6, background: "rgba(255,255,255,0.05)", border: "1px solid var(--border2)", color: "var(--txt)", fontSize: 12 }}>
                                                <option value="">—</option><option>Evoluiu</option><option>Estagnou</option><option>Regrediu</option>
                                            </select></div>
                                        <div><label style={{ fontSize: 10, color: "var(--txt3)", display: "block", marginBottom: 4 }}>Padrões de erros</label>
                                            <textarea value={form.padroes} onChange={fld("padroes")} rows={1} style={{ width: "100%", padding: 8, background: "rgba(255,255,255,0.05)", border: "1px solid var(--border2)", borderRadius: 6, color: "var(--txt)", fontSize: 13, resize: "vertical" }} /></div>
                                        <div><label style={{ fontSize: 10, color: "var(--txt3)", display: "block", marginBottom: 4 }}>Nuances socioemocionais</label>
                                            <textarea value={form.nuances} onChange={fld("nuances")} rows={1} style={{ width: "100%", padding: 8, background: "rgba(255,255,255,0.05)", border: "1px solid var(--border2)", borderRadius: 6, color: "var(--txt)", fontSize: 13, resize: "vertical" }} /></div>
                                        <div><label style={{ fontSize: 10, color: "var(--txt3)", display: "block", marginBottom: 4 }}>Alerta pedagógico</label>
                                            <select value={form.alerta} onChange={fld("alerta")} style={{ width: "100%", padding: 6, background: "rgba(255,255,255,0.05)", border: "1px solid var(--border2)", color: "var(--txt)", fontSize: 12 }}>
                                                <option value="">—</option><option>Não</option><option>Sim (atenção)</option><option>Sim (encaminhar à coordenação)</option>
                                            </select></div>
                                    </div>
                                </div>

                                {/* P - PLANO */}
                                <div className="soap-blk" style={{ background: "var(--bg3)", padding: 16 }}>
                                    <h5 style={{ fontSize: 12, marginBottom: 12 }}><span className="lt lt-p" style={{ marginRight: 6 }}>P</span>Plano de Conduta</h5>
                                    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                                        <div><label style={{ fontSize: 10, color: "var(--txt3)", display: "block", marginBottom: 4 }}>Conduta</label>
                                            <select value={form.conduta} onChange={e => {
                                                const val = e.target.value;
                                                setForm({ ...form, conduta: val });
                                                if (val === "Manter") {
                                                    const currentSess = sessionsToFb.find(x => x.idSessao === selFbSess);
                                                    const alunoName = currentSess?.aluno || editData?.aluno || "";
                                                    const lastFb = allFeedbacks
                                                        .filter(f => f.aluno === alunoName.toUpperCase())
                                                        .sort((a, b) => (b.dataHoraSessao || "").localeCompare(a.dataHoraSessao || ""))[0];
                                                    if (lastFb) {
                                                        const planoLine = (lastFb.plano || "").split("\n").find(l => l.startsWith("Plano 14 dias:") || l.startsWith("Plano para os próximos 14 dias:"));
                                                        const lastPlano = planoLine ? planoLine.replace(/^Plano (14 dias|para os próximos 14 dias):/, "").trim() : "";
                                                        if (lastPlano) setForm(prev => ({ ...prev, conduta: val, plano14d: lastPlano }));
                                                    }
                                                }
                                            }} style={{ width: "100%", padding: 6, background: "rgba(255,255,255,0.05)", border: "1px solid var(--border2)", color: "var(--txt)", fontSize: 12 }}>
                                                <option value="">—</option><option>Manter</option><option>Reformular</option>
                                            </select></div>
                                        <div><label style={{ fontSize: 10, color: "var(--txt3)", display: "block", marginBottom: 4 }}>Plano para os próximos 14 dias</label>
                                            <textarea value={form.plano14d} onChange={fld("plano14d")} rows={1} style={{ width: "100%", padding: 8, background: "rgba(255,255,255,0.05)", border: "1px solid var(--border2)", borderRadius: 6, color: "var(--txt)", fontSize: 13, resize: "vertical" }} /></div>
                                    </div>
                                </div>
                            </div>

                            {/* MÍDIAS / EXTRAS */}
                            <div style={{ padding: 16, background: "var(--glass)", border: "1px solid var(--border2)", borderRadius: "var(--radius)" }}>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
                                    <h5 style={{ fontSize: 12, margin: 0, textTransform: "uppercase", color: "var(--txt3)", display: "flex", alignItems: "center", gap: 8 }}>
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14, color: "var(--brand)" }}>
                                            <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                                            <circle cx="8.5" cy="8.5" r="1.5" />
                                            <polyline points="21 15 16 10 5 21" />
                                        </svg>
                                        Mídias e Anexos
                                    </h5>
                                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                                        <select value={uploadTipo} onChange={e => setUploadTipo(e.target.value)} style={{ fontSize: 11, padding: "4px 8px", background: "var(--bg3)", border: "1px solid var(--border2)", color: "var(--txt)", borderRadius: 6 }}>
                                            <option>Horário de Estudo</option>
                                            <option>Foto da Sessão</option>
                                            <option>Demais Mídias</option>
                                        </select>
                                        <div style={{ position: "relative" }}>
                                            <button className="action-btn secondary" disabled={uploading} style={{ fontSize: 11, padding: "4px 10px" }}>
                                                {uploading ? "Enviando..." : "+ Adicionar"}
                                            </button>
                                            <input type="file" onChange={handleUpload} disabled={uploading} style={{ position: "absolute", inset: 0, opacity: 0, cursor: "pointer" }} />
                                        </div>
                                    </div>
                                </div>

                                {media.length > 0 && (
                                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 16 }}>
                                        {media.map((m, i) => {
                                            const typeNorm = strip(m.tipo || "");
                                            const isHorario = typeNorm.includes("horario");
                                            const isFoto = typeNorm.includes("foto");
                                            return (
                                                <div key={i} style={{ padding: 10, background: "var(--bg3)", borderRadius: 10, border: "1px solid var(--border2)" }}>
                                                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                                                        <span style={{ fontSize: 12, fontWeight: 600 }}>
                                                            {isHorario ? (
                                                                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14, color: "var(--txt3)" }}>
                                                                        <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                                                                        <line x1="16" y1="2" x2="16" y2="6" />
                                                                        <line x1="8" y1="2" x2="8" y2="6" />
                                                                        <line x1="3" y1="10" x2="21" y2="10" />
                                                                    </svg>
                                                                    Horário
                                                                </div>
                                                            ) : isFoto ? (
                                                                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14, color: "var(--txt3)" }}>
                                                                        <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                                                                        <circle cx="12" cy="13" r="4" />
                                                                    </svg>
                                                                    Foto
                                                                </div>
                                                            ) : (
                                                                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14, color: "var(--txt3)" }}>
                                                                        <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                                                                    </svg>
                                                                    Mídia
                                                                </div>
                                                            )}
                                                        </span>
                                                        <button onClick={() => removeMedia(i)} style={{ background: "none", border: "none", color: "var(--red)", cursor: "pointer", fontSize: 10 }}>×</button>
                                                    </div>
                                                    <select value={m.tipo} onChange={e => updateMedia(i, { tipo: e.target.value })} style={{ width: "100%", padding: 4, background: "rgba(255,255,255,0.05)", border: "1px solid var(--border2)", color: "var(--txt)", fontSize: 11 }}>
                                                        <option>Demais Mídias</option><option>Horário de Estudo</option><option>Foto da Sessão</option>
                                                    </select>
                                                    {isHorario && (
                                                        <input type="date" value={m.dataCriacao} onChange={e => updateMedia(i, { dataCriacao: e.target.value })} style={{ width: "100%", padding: 4, marginTop: 4, background: "rgba(255,255,255,0.05)", border: "1px solid var(--border2)", color: "var(--txt)", fontSize: 11 }} />
                                                    )}
                                                    {(!isHorario && !isFoto) && (
                                                        <input type="text" value={m.customName || ""} onChange={e => updateMedia(i, { customName: e.target.value })} placeholder="Nome da mídia..." style={{ width: "100%", padding: 4, marginTop: 4, background: "rgba(255,255,255,0.05)", border: "1px solid var(--border2)", color: "var(--txt)", fontSize: 11 }} />
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}

                                <label style={{ fontSize: 11, textTransform: "uppercase", color: "var(--txt3)", marginBottom: 8, display: "block" }}>Anotações Livres</label>
                                <textarea value={form.anotacoesLivres} onChange={fld("anotacoesLivres")} rows={2} style={{ width: "100%", padding: 10, background: "var(--bg3)", border: "1px solid var(--border2)", color: "var(--txt)", fontSize: 13, resize: "vertical" }} />
                            </div>

                            <div style={{ display: "flex", gap: 12, paddingBottom: 20 }}>
                                <button className="action-btn secondary" onClick={onClose} style={{ flex: 1 }} disabled={savingFb}>Cancelar</button>
                                <button className="action-btn" onClick={submitFb} style={{ flex: 2 }} disabled={savingFb}>
                                    {savingFb ? "Salvando..." : isEdit ? "✓ Salvar Alterações" : "✓ Enviar Feedback"}
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
