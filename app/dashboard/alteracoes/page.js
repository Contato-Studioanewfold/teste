"use client";
import { useState, useEffect, useMemo } from "react";

export default function AlteracoesPage() {
    const [loading, setLoading] = useState(true);
    const load = () => {
        setLoading(true);
        fetch("/api/alteracoes")
            .then(r => r.json())
            .then(d => { setRows(d); setLoading(false); })
            .catch(() => setLoading(false));
    };
    useEffect(() => { load(); }, []);

    const filtered = useMemo(() => {
        if (!search) return rows;
        const strip = (s) => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
        const q = strip(search);
        return rows.filter(r => strip(r.aluno).includes(q));
    }, [rows, search]);

    const badgeCls = (st) => {
        const n = (st || "").toUpperCase();
        if (n.includes("CANCEL")) return "cancelada";
        if (n.includes("DEFINITIVA")) return "definitiva";
        return "atualizada";
    };

    if (loading) return (
        <>
            <div className="page-header"><h2>Alterações</h2></div>
            <div className="page-body">
                <div className="loading"><div className="spinner"></div><p>Carregando...</p></div>
            </div>
        </>
    );

    return (
        <>
            <div className="page-header">
                <h2>Alterações</h2>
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
                <div className="toolbar"><input placeholder="Buscar aluno..." value={search} onChange={e => setSearch(e.target.value)} /></div>
                {!filtered.length ? <div className="loading"><p>Nenhuma alteração.</p></div> : (
                    <div className="feed-list">
                        {filtered.map((r, i) => (
                            <div className="feed-item" key={i}>
                                <div style={{ minWidth: 70, display: "flex", flexDirection: "column", alignItems: "center", gap: 3 }}>
                                    <span className={`type-badge ${badgeCls(r.status)}`}>{r.status}</span>
                                    {r.sessaoN && <span style={{ fontSize: 10, color: "var(--txt3)" }}>S{r.sessaoN}</span>}
                                </div>
                                <div style={{ flex: 1 }}>
                                    <div style={{ fontWeight: 600, fontSize: 13 }}>{r.aluno} <span style={{ color: "var(--txt3)", fontWeight: 400 }}>/ {r.orientador}</span></div>
                                    <div style={{ fontSize: 12, color: "var(--txt2)", marginTop: 3 }}>{r.dataOriginal} <span style={{ color: "var(--accent)" }}>→</span> {r.dataNovo}</div>
                                </div>
                                <div style={{ fontSize: 11, color: "var(--txt3)", minWidth: 100, textAlign: "right" }}>{r.dataRegistro}</div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </>
    );
}
