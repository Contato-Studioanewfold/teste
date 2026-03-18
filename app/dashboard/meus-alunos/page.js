"use client";
import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";

const strip = (s) => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

import MarcarSessaoModal from "@/app/components/MarcarSessaoModal";


function MediaViewerModal({ title, media, onClose }) {
    return (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="modal" style={{ maxWidth: 500 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
                    <h3 style={{ margin: 0 }}>{title}</h3>
                    <button className="action-btn secondary" onClick={onClose} style={{ padding: "4px 8px" }}>✕</button>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 10, maxHeight: "60vh", overflowY: "auto", padding: 4 }}>
                    {media.length === 0 ? (
                        <p style={{ textAlign: "center", color: "var(--txt3)", fontSize: 13, padding: 20 }}>Nenhum arquivo encontrado.</p>
                    ) : (() => {
                        // Sort horários by dataCriacao (oldest first) before numbering
                        const sorted = [...media].sort((a, b) => {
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
                            const isHorario = m.tipo === "Horário de Estudo";
                            const displayName = isHorario ? `Horário de Estudo ${++hCount}` : m.name;
                            const displayDate = m.dataCriacao && m.dataCriacao.includes("-")
                                ? m.dataCriacao.split("-").reverse().join("/")
                                : m.dataCriacao || "Sem data";

                            return (
                                <a key={i} href={m.url} target="_blank" rel="noreferrer" style={{ textDecoration: "none", color: "inherit" }}>
                                    <div className="hover-row" style={{ padding: 12, background: "var(--bg3)", borderRadius: 12, border: "1px solid var(--border2)", display: "flex", alignItems: "center", gap: 12 }}>
                                        <div style={{ width: 40, height: 40, background: "var(--bg1)", borderRadius: 6, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>
                                            <div style={{ width: 40, height: 40, background: "var(--bg1)", borderRadius: 6, display: "flex", alignItems: "center", justifyContent: "center" }}>
                                                {isHorario ? (
                                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 16, height: 16 }}>
                                                        <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                                                        <line x1="16" y1="2" x2="16" y2="6" />
                                                        <line x1="8" y1="2" x2="8" y2="6" />
                                                        <line x1="3" y1="10" x2="21" y2="10" />
                                                    </svg>
                                                ) : m.tipo === "Foto da Sessão" ? (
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
                                        </div>
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <div style={{ fontSize: 14, fontWeight: 600 }}>{displayName}</div>
                                            <div style={{ fontSize: 11, color: "var(--txt2)" }}>{displayDate !== "Sem data" ? `Criado em: ${displayDate}` : "Sem data"}</div>
                                        </div>
                                        <span style={{ fontSize: 12, color: "var(--accent)" }}>Abrir →</span>
                                    </div>
                                </a>
                            );
                        });
                    })()}
                </div>
            </div>
        </div>
    );
}

export default function MeusAlunosPage() {
    const { data: session } = useSession();
    const [data, setData] = useState(null);
    const [feedbacks, setFeedbacks] = useState([]);
    const [search, setSearch] = useState("");
    const [marcarModal, setMarcarModal] = useState(null);
    const [viewMedia, setViewMedia] = useState(null); // { title: string, list: [] }
    const [saving, setSaving] = useState(false);

    const load = () => {
        const userEmail = session?.user?.impersonating?.email || session?.user?.email;
        if (!userEmail) return;

        // Fetch students
        fetch(`/api/matriculas?email=${encodeURIComponent(userEmail)}`, { cache: 'no-store' })
            .then(r => r.json())
            .then(d => setData(d.alunos || []));

        // Fetch feedbacks to aggregate media
        fetch(`/api/feedbacks?email=${encodeURIComponent(userEmail)}`, { cache: 'no-store' })
            .then(r => r.json())
            .then(d => setFeedbacks(Array.isArray(d) ? d : []));
    };

    const handleMarcar = async (payload) => {
        setSaving(true);
        try {
            const activeUser = session?.user?.impersonating?.name || session?.user?.name || session?.user?.email;
            const res = await fetch("/api/sessoes", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ...payload, orientador: activeUser })
            });
            if (res.ok) {
                setMarcarModal(null);
                alert("Sessão agendada e sincronizada com o calendário!");
            }
        } catch (e) {
            alert("Erro ao agendar: " + e.message);
        }
        setSaving(false);
    };

    useEffect(() => {
        if (session) {
            // Sync calendar changes (deletions, date updates) before loading data
            fetch("/api/calendar-sync").then(() => load()).catch(() => load());
        }
    }, [session]);

    if (!data) return (
        <>
            <div className="page-header"><h2>Meus Alunos</h2></div>
            <div className="page-body">
                <div className="loading"><div className="spinner"></div><p>Carregando...</p></div>
            </div>
        </>
    );

    // Filter students
    const filtered = data.filter(a => {
        const q = strip(search);
        return strip(a.nome).includes(q);
    });

    // Helper to get media for a student
    const getStudentMedia = (alunoName) => {
        const studentFbs = feedbacks.filter(f => f.aluno.toUpperCase() === alunoName.toUpperCase());
        const allMedia = [];
        studentFbs.forEach(f => {
            if (f.media) {
                try {
                    const parsed = JSON.parse(f.media);
                    if (Array.isArray(parsed)) allMedia.push(...parsed);
                } catch (e) { }
            }
        });
        return {
            horarios: allMedia.filter(m => m.tipo === "Horário de Estudo"),
            fotos: allMedia.filter(m => m.tipo === "Foto da Sessão"),
            outros: allMedia.filter(m => m.tipo !== "Horário de Estudo" && m.tipo !== "Foto da Sessão")
        };
    };

    return (
        <>
            <div className="page-header">
                <h2>Meus Alunos</h2>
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
                    <input
                        placeholder="Buscar aluno..."
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                    />
                    <span className="count">{filtered.length} alunos</span>
                </div>

                <table className="data-table">
                    <thead>
                        <tr>
                            <th>Aluno</th>
                            <th>Status</th>
                            <th>Horários de Estudo</th>
                            <th>Fotos da Sessão</th>
                            <th>Demais Mídias</th>
                            <th style={{ textAlign: "center" }}>Links</th>
                            <th>Agendamentos</th>
                        </tr>
                    </thead>
                    <tbody>
                        {filtered.map(a => {
                            const media = getStudentMedia(a.nome);
                            return (
                                <tr key={a.id}>
                                    <td style={{ fontWeight: 600 }}>{a.nome}</td>
                                    <td>
                                        <span className={`status-badge ${a.status.toLowerCase().includes("ativo") ? "pago" : "cancelada"}`}>
                                            {a.status.toUpperCase()}
                                        </span>
                                    </td>
                                    <td>
                                        <button
                                            onClick={() => setViewMedia({ title: `Horários de Estudo: ${a.nome}`, list: media.horarios })}
                                            style={{ background: "none", border: "none", color: "var(--accent)", cursor: "pointer", fontSize: 13, fontWeight: 700, display: "flex", alignItems: "center", gap: 6 }}
                                            className="hover-row"
                                        >
                                            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14, color: "var(--txt3)" }}>
                                                    <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                                                    <line x1="16" y1="2" x2="16" y2="6" />
                                                    <line x1="8" y1="2" x2="8" y2="6" />
                                                    <line x1="3" y1="10" x2="21" y2="10" />
                                                </svg>
                                                {media.horarios.length} criados
                                            </div>
                                        </button>
                                    </td>
                                    <td>
                                        <button
                                            onClick={() => setViewMedia({ title: `Fotos da Sessão: ${a.nome}`, list: media.fotos })}
                                            style={{ background: "none", border: "none", color: "var(--accent)", cursor: "pointer", fontSize: 13, fontWeight: 700, display: "flex", alignItems: "center", gap: 6 }}
                                            className="hover-row"
                                        >
                                            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14, color: "var(--txt3)" }}>
                                                    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                                                    <circle cx="12" cy="13" r="4" />
                                                </svg>
                                                {media.fotos.length} fotos
                                            </div>
                                        </button>
                                    </td>
                                    <td>
                                        <button
                                            onClick={() => setViewMedia({ title: `Demais Mídias: ${a.nome}`, list: media.outros })}
                                            style={{ background: "none", border: "none", color: "var(--txt2)", cursor: "pointer", fontSize: 13, fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}
                                            className="hover-row"
                                        >
                                            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14, color: "var(--txt3)" }}>
                                                    <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                                                </svg>
                                                {media.outros.length} arquivos
                                            </div>
                                        </button>
                                    </td>
                                    <td style={{ textAlign: "center" }}>
                                        <div style={{ display: "flex", gap: 6, alignItems: "center", justifyContent: "center" }}>
                                            {a.linkSala ? (
                                                <a href={a.linkSala.startsWith("http") ? a.linkSala : `https://${a.linkSala}`}
                                                    target="_blank" rel="noopener noreferrer"
                                                    className="action-btn secondary"
                                                    style={{ width: 28, height: 28, padding: 0, display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                                                    title="Ir Para o Meet">
                                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14 }}>
                                                        <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                                                        <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                                                    </svg>
                                                </a>
                                            ) : "—"}
                                            {a.linkAlinhamento && (
                                                <a href={a.linkAlinhamento.startsWith("http") ? a.linkAlinhamento : `https://${a.linkAlinhamento}`}
                                                    target="_blank" rel="noopener noreferrer"
                                                    className="action-btn secondary"
                                                    style={{ width: 28, height: 28, padding: 0, display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                                                    title="Ir Para o Meet">
                                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14 }}>
                                                        <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
                                                        <rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
                                                    </svg>
                                                </a>
                                            )}
                                        </div>
                                    </td>
                                    <td>
                                        <button className="action-btn" onClick={() => setMarcarModal(a)} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14 }}>
                                                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                                                <line x1="16" y1="2" x2="16" y2="6" />
                                                <line x1="8" y1="2" x2="8" y2="6" />
                                                <line x1="3" y1="10" x2="21" y2="10" />
                                            </svg>
                                            Marcar Sessão
                                        </button>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
                {filtered.length === 0 && <div style={{ padding: 40, textAlign: "center", color: "var(--txt3)", fontSize: 14 }}>Nenhum aluno na sua carteira.</div>}
            </div>

            {marcarModal && (
                <MarcarSessaoModal
                    alunoInicial={{ nome: marcarModal.nome, linkSala: marcarModal.linkSala }}
                    bloquearEdicaoAluno={true}
                    saving={saving}
                    onSave={handleMarcar}
                    onClose={() => setMarcarModal(null)}
                />
            )}

            {viewMedia && (
                <MediaViewerModal
                    title={viewMedia.title}
                    media={viewMedia.list}
                    onClose={() => setViewMedia(null)}
                />
            )}
        </>
    );
}
