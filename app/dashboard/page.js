"use client";
import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";

export default function DashboardPage() {
    const { data: session } = useSession();
    const router = useRouter();
    const [data, setData] = useState(null);
    const [error, setError] = useState(null);
    const [effectiveRole, setEffectiveRole] = useState(null);

    useEffect(() => {
        const override = localStorage.getItem("bsflow_role_override");
        setEffectiveRole(override || session?.user?.role);
    }, [session]);

    const load = () => {
        if (!session || !effectiveRole) return;
        setData(null);
        setError(null);
        const isOri = effectiveRole === "orientador";
        const url = isOri ? `/api/overview?email=${encodeURIComponent(session.user.email)}` : "/api/overview";

        fetch(url, { cache: 'no-store' })
            .then(r => {
                if (!r.ok) return r.json().then(e => { throw new Error(e.error || "Erro ao carregar dados") });
                return r.json();
            })
            .then(setData)
            .catch(err => {
                console.error("[DASHBOARD] load error:", err);
                setError(err.message);
            });
    };

    useEffect(() => { load(); }, [session, effectiveRole]);

    if (error) return (
        <>
            <div className="page-header">
                <h2 style={{ display: "flex", gap: 10, alignItems: "center" }}>Visão Geral</h2>
                <button className="refresh-btn" onClick={load} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 11, height: 11, pointerEvents: "none" }}>
                        <path d="M23 4v6h-6" />
                        <path d="M1 20v-6h6" />
                        <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
                    </svg>
                    Tentar Novamente
                </button>
            </div>
            <div className="page-body">
                <div style={{ padding: 40, textAlign: "center", color: "var(--red)" }}>
                    <p style={{ fontSize: 16, fontWeight: 600 }}>Erro ao carregar dashboard</p>
                    <p style={{ fontSize: 13, opacity: 0.8 }}>{error}</p>
                </div>
            </div>
        </>
    );

    if (!data) return (
        <>
            <div className="page-header">
                <h2 style={{ display: "flex", gap: 10, alignItems: "center" }}>Visão Geral</h2>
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
                <div className="loading"><div className="spinner"></div><p>Carregando...</p></div>
            </div>
        </>
    );

    const fmt = (n) => Number(n || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const isMethod = session?.user?.email?.toLowerCase() === "contato.bsmethod@gmail.com" && effectiveRole !== "coord";

    return (
        <>
            <div className="page-header">
                <h2 style={{ display: "flex", gap: 10, alignItems: "center" }}>Visão Geral</h2>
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
                <div className="kpi-grid">
                    {/* 1. Sessões Realizadas */}
                    <div className="kpi-card clickable" onClick={() => router.push("/dashboard/sessoes?filtro=NaoRealizada")}>
                        <div className="accent-line" style={{ background: "var(--green)" }}></div>
                        <div className="label">Sessões Realizadas</div>
                        <div className="value" style={{ color: "var(--green)" }}>{data.realizadas}</div>
                        <div className="kpi-sub">{data.naoRealizadas} não realizada{data.naoRealizadas !== 1 ? 's' : ''}</div>
                    </div>

                    {/* 2. Feedbacks */}
                    <div className="kpi-card clickable" onClick={() => router.push("/dashboard/sessoes?filtro=FeedbackPendente")}>
                        <div className="accent-line" style={{ background: "var(--yellow)" }}></div>
                        <div className="label">Feedbacks</div>
                        <div className="value" style={{ color: "var(--yellow)" }}>{data.feedbackEnviados}</div>
                        <div className="kpi-sub">{data.feedbackPendentes} pendente{data.feedbackPendentes !== 1 ? 's' : ''}</div>
                    </div>

                    {!isMethod && (
                        <>
                            {/* 3. Pag. Pendente */}
                            <div className="kpi-card">
                                <div className="accent-line" style={{ background: "var(--red)" }}></div>
                                <div className="label">Pag. Pendente</div>
                                <div className="value" style={{ color: "var(--red)" }}>R$ {fmt(data.pagPendente)}</div>
                            </div>

                            {/* 4. Pag. Realizado */}
                            <div className="kpi-card">
                                <div className="accent-line" style={{ background: "var(--green)" }}></div>
                                <div className="label">{effectiveRole === "orientador" ? "Pag. Recebido" : "Pag. Realizado"}</div>
                                <div className="value" style={{ color: "var(--green)" }}>R$ {fmt(data.pagPago)}</div>
                            </div>

                            {effectiveRole === "coord" && (
                                <>
                                    {/* 5. Alunos */}
                                    <div className="kpi-card">
                                        <div className="accent-line" style={{ background: "var(--accent-g)" }}></div>
                                        <div className="label">Alunos</div>
                                        <div className="value">{data.totalAlunosAtivos}</div>
                                    </div>

                                    {/* 6. Orientadores */}
                                    <div className="kpi-card">
                                        <div className="accent-line" style={{ background: "var(--accent)" }}></div>
                                        <div className="label">Orientadores</div>
                                        <div className="value" style={{ color: "var(--accent)" }}>{data.totalOrientadores}</div>
                                    </div>
                                </>
                            )}
                        </>
                    )}
                </div>
                {data.proximasSessoes?.length > 0 && (
                    <>
                        <div className="section-title" style={{ display: "flex", alignItems: "center", gap: 10 }}>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14, color: "var(--brand)" }}>
                                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                                <line x1="16" y1="2" x2="16" y2="6" />
                                <line x1="8" y1="2" x2="8" y2="6" />
                                <line x1="3" y1="10" x2="21" y2="10" />
                            </svg>
                            Próximas Sessões
                        </div>
                        <div className="prox-list">
                            {data.proximasSessoes.map((s, i) => (
                                <div className="prox-item" key={i}>
                                    <span className="time">{s.dataHora}</span>
                                    <span style={{ flex: 1, fontSize: 13, fontWeight: 600 }}>{s.aluno}</span>
                                    <span style={{ fontSize: 11, color: "var(--txt3)", marginRight: 6 }}>{s.orientador}</span>
                                </div>
                            ))}
                        </div>
                    </>
                )}
            </div>
        </>
    );
}
