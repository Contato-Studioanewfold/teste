"use client";
import { useState, useEffect } from "react";

export default function TarifasPage() {
    const [rows, setRows] = useState([]);
    const [padrao, setPadrao] = useState(0);
    const load = () => fetch("/api/tarifas").then(r => r.json()).then(d => { setRows(d); if (d.length) setPadrao(d[0].valor); });
    useEffect(() => { load(); }, []);

    const update = async (ori, val) => {
        await fetch("/api/tarifas", {
            method: "PUT", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ orientador: ori, valor: Number(val) })
        });
    };

    const applyAll = async () => {
        if (!confirm(`Aplicar R$ ${Number(padrao).toFixed(2)} a TODOS os orientadores?`)) return;
        await fetch("/api/tarifas", {
            method: "PUT", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ applyAll: true, valor: Number(padrao) })
        });
        load();
    };

    if (rows.length === 0) return (
        <>
            <div className="page-header"><h2>Tarifas</h2></div>
            <div className="page-body">
                <div className="loading"><div className="spinner"></div><p>Carregando...</p></div>
            </div>
        </>
    );

    return (
        <>
            <div className="page-header">
                <h2 style={{ display: "flex", gap: 10, alignItems: "center" }}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 22, height: 22, color: "var(--brand)" }}>
                        <rect x="2" y="5" width="20" height="14" rx="2" />
                        <line x1="2" y1="10" x2="22" y2="10" />
                    </svg>
                    Tarifas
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
                <div className="section-title" style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 18, height: 18, color: "var(--brand)" }}>
                        <line x1="12" y1="1" x2="12" y2="23" />
                        <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
                    </svg>
                    Tarifas por Orientador
                </div>
                <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 18, padding: "12px 14px", background: "var(--glass)", border: "1px solid var(--border)", borderRadius: "var(--radius-sm)" }}>
                    <label style={{ fontSize: 12, color: "var(--txt2)", flexShrink: 0 }}>Valor padrão: R$</label>
                    <input type="number" value={padrao} onChange={e => setPadrao(e.target.value)} style={{ width: 100, background: "var(--bg3)", border: "1px solid var(--border2)", borderRadius: 6, padding: "6px 10px", color: "var(--txt)", fontSize: 14, outline: "none" }} />
                    <button className="action-btn" onClick={applyAll}>Aplicar a todos</button>
                </div>
                <table className="data-table">
                    <thead><tr><th>Orientador</th><th>Valor por Sessão (R$)</th><th>Ação</th></tr></thead>
                    <tbody>
                        {rows.map((r, i) => (
                            <TarifaRow key={i} r={r} onSave={update} />
                        ))}
                    </tbody>
                </table>
            </div>
        </>
    );
}

function TarifaRow({ r, onSave }) {
    const [val, setVal] = useState(r.valor);
    const [saved, setSaved] = useState(false);

    const save = async () => {
        await onSave(r.orientador, val);
        setSaved(true);
        setTimeout(() => setSaved(false), 1500);
    };

    return (
        <tr>
            <td>{r.orientador}</td>
            <td><input type="number" value={val} onChange={e => setVal(e.target.value)} style={{ width: 100, background: "var(--bg3)", border: `1px solid ${saved ? "var(--green)" : "var(--border2)"}`, borderRadius: 6, padding: "5px 8px", color: "var(--txt)", fontSize: 13, outline: "none", transition: "border-color .3s" }} /></td>
            <td><button className="action-btn secondary" onClick={save}>Salvar</button></td>
        </tr>
    );
}
