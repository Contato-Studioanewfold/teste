"use client";
import { useState, useEffect, useMemo } from "react";

export default function PagamentosPage() {
    const [data, setData] = useState(null);
    const [orientadores, setOrientadores] = useState([]);
    const [search, setSearch] = useState("");
    const [filter, setFilter] = useState("");
    const [showTarifas, setShowTarifas] = useState(false);
    const [tarifas, setTarifas] = useState([]);
    const [padrao, setPadrao] = useState(0);

    const load = () => {
        fetch("/api/pagamentos", { cache: 'no-store' }).then(r => r.json()).then(setData);
        fetch("/api/orientadores", { cache: 'no-store' }).then(r => r.json()).then(setOrientadores);
    };
    const loadTarifas = () => fetch("/api/tarifas").then(r => r.json()).then(d => { setTarifas(d); if (d.length) setPadrao(d[0].valor); });
    useEffect(() => { load(); }, []);

    const fmt = (n) => Number(n || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    const filtered = useMemo(() => {
        if (!data) return [];
        let d = data.detalhes;
        const strip = (s) => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
        if (search) { const q = strip(search); d = d.filter(r => strip(r.orientador).includes(q)); }
        if (filter) d = d.filter(r => r.status === filter);

        // Group by orientador and status
        const grouped = [];
        const map = new Map();

        d.forEach(r => {
            const st = r.status;
            // We group Pendente by Orientador. Pagamentos we can keep separate or also group. 
            // Let's group everything by (Orientador + Status) to combine multiple months.
            const key = `${r.orientador.toUpperCase()}_${st}`;
            if (!map.has(key)) {
                map.set(key, { ...r, meses: [r.mes], nSessoes: Number(r.nSessoes), nSessoesNaoRemuneradas: Number(r.nSessoesNaoRemuneradas), total: Number(r.total) });
            } else {
                const ex = map.get(key);
                if (!ex.meses.includes(r.mes)) ex.meses.push(r.mes);
                ex.nSessoes += Number(r.nSessoes);
                ex.nSessoesNaoRemuneradas += Number(r.nSessoesNaoRemuneradas);
                ex.total += Number(r.total);
            }
        });

        // Process the grouped elements
        for (const [key, val] of map.entries()) {
            val.mesLabel = val.meses.length > 1 ? val.meses.join(", ") : val.meses[0];
            grouped.push(val);
        }

        // Sort grouped: Pendente first, then alpha
        grouped.sort((a, b) => {
            if (a.status === "Pendente" && b.status !== "Pendente") return -1;
            if (a.status !== "Pendente" && b.status === "Pendente") return 1;
            return a.orientador.localeCompare(b.orientador);
        });

        return grouped;
    }, [data, search, filter]);

    const updateTarifa = async (ori, val) => {
        await fetch("/api/tarifas", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orientador: ori, valor: Number(val) }) });
    };
    const applyAll = async () => {
        if (!confirm(`Aplicar R$ ${Number(padrao).toFixed(2)} a TODOS?`)) return;
        await fetch("/api/tarifas", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ applyAll: true, valor: Number(padrao) }) });
        loadTarifas();
    };

    const handleUpdate = async () => {
        // We use a simpler confirmation now that it's the primary refresh button
        if (!confirm("Sincronizar pagamentos com as sessões atuais?")) return;
        const res = await fetch("/api/pagamentos", {
            method: "PUT", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ recalcular: true })
        });
        const d = await res.json();
        if (d.msg) alert(d.msg);
        load();
    };

    const toggleTarifas = () => {
        if (!showTarifas) loadTarifas();
        setShowTarifas(!showTarifas);
    };

    const handlePagar = async (r) => {
        if (!confirm(`Confirmar pagamento de R$ ${fmt(r.total)} para ${r.orientador}?`)) return;

        let allOk = true;
        for (const mes of r.meses) {
            const res = await fetch("/api/pagamentos", {
                method: "PUT", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ mes: mes, orientador: r.orientador, status: "Pago" })
            });
            if (!res.ok) allOk = false;
        }

        if (allOk) {
            const ori = orientadores.find(o => o.nome.toUpperCase() === r.orientador.toUpperCase());
            const pix = ori?.chavePix || "Não cadastrada";
            const msg = `Olá ${r.orientador}, seu pagamento de R$ ${fmt(r.total)} referente a ${r.mesLabel} foi realizado!\nChave PIX: ${pix}`;
            try { await navigator.clipboard.writeText(msg); } catch (e) { }
            alert(`✅ Pagamento confirmado!\n\nMensagem copiada para a área de transferência:\n\n${msg}`);
            load();
        } else {
            alert("Erro parcial ou total ao confirmar pagamento das competências.");
            load();
        }
    };

    const handleReverter = async (r) => {
        if (!confirm(`Reverter pagamento de R$ ${fmt(r.total)} para ${r.orientador}?`)) return;

        let allOk = true;
        for (const mes of r.meses) {
            const res = await fetch("/api/pagamentos", {
                method: "PUT", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ mes: mes, orientador: r.orientador, status: "Pendente" })
            });
            if (!res.ok) allOk = false;
        }

        if (allOk) {
            alert("↩ Pagamento revertido para Pendente.");
            load();
        } else {
            alert("Erro ao reverter pagamento.");
            load();
        }
    };

    if (!data) return <><div className="page-header"><h2>Pagamentos</h2></div><div className="page-body"><div className="loading"><div className="spinner"></div><p>Carregando...</p></div></div></>;

    const totalP = data.detalhes.filter(r => r.status !== "Pago").reduce((s, r) => s + r.total, 0);
    const totalG = data.detalhes.filter(r => r.status === "Pago").reduce((s, r) => s + r.total, 0);

    return (
        <>
            <div className="page-header">
                <h2>Pagamentos</h2>
                <div style={{ display: "flex", gap: 10 }}>
                    <button className="action-btn" onClick={() => { loadTarifas(); setShowTarifas(true); }} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 16, height: 16 }}>
                            <rect x="2" y="5" width="20" height="14" rx="2" />
                            <line x1="2" y1="10" x2="22" y2="10" />
                        </svg>
                        Tarifas
                    </button>
                    <button className="refresh-btn" onClick={handleUpdate} title="Sincronizar com as sessões realizadas" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 11, height: 11, pointerEvents: "none" }}>
                            <path d="M23 4v6h-6" />
                            <path d="M1 20v-6h6" />
                            <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
                        </svg>
                        Atualizar
                    </button>
                </div>
            </div>
            <div className="page-body">
                {/* TARIFAS PANEL */}
                {showTarifas && (
                    <div style={{ marginBottom: 24, padding: 18, background: "var(--glass)", border: "1px solid var(--border2)", borderRadius: "var(--radius)" }}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
                            <div className="section-title" style={{ margin: 0, display: "flex", alignItems: "center", gap: 10 }}>
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 18, height: 18, color: "var(--brand)" }}>
                                    <line x1="12" y1="1" x2="12" y2="23" />
                                    <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
                                </svg>
                                Tarifas por Orientador
                            </div>
                            <button onClick={() => setShowTarifas(false)} style={{ background: "none", border: "none", color: "var(--txt3)", cursor: "pointer", fontSize: 16 }}>✕</button>
                        </div>
                        <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 14, padding: "10px 12px", background: "var(--bg3)", borderRadius: "var(--radius-sm)" }}>
                            <label style={{ fontSize: 12, color: "var(--txt2)", flexShrink: 0 }}>Valor padrão: R$</label>
                            <input type="number" value={padrao} onChange={e => setPadrao(e.target.value)} style={{ width: 100, background: "var(--bg)", border: "1px solid var(--border2)", borderRadius: 6, padding: "6px 10px", color: "var(--txt)", fontSize: 14, outline: "none" }} />
                            <button className="action-btn" onClick={applyAll}>Aplicar a todos</button>
                        </div>
                        <table className="data-table">
                            <thead><tr><th>Orientador</th><th>Valor/Sessão (R$)</th><th>Ação</th></tr></thead>
                            <tbody>
                                {tarifas.map((r, i) => <TarifaRow key={i} r={r} onSave={updateTarifa} />)}
                            </tbody>
                        </table>
                    </div>
                )}

                {/* PAGAMENTOS */}
                <div className="pag-summary">
                    <div className="pag-card"><div className="label" style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: ".7px", color: "var(--txt3)", fontWeight: 600 }}>Total Pendente</div><div className="val pending">R$ {fmt(totalP)}</div></div>
                    <div className="pag-card"><div className="label" style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: ".7px", color: "var(--txt3)", fontWeight: 600 }}>Total Pago</div><div className="val paid">R$ {fmt(totalG)}</div></div>
                </div>
                <div className="toolbar">
                    <input placeholder="Buscar orientador..." value={search} onChange={e => setSearch(e.target.value)} />
                    <select value={filter} onChange={e => setFilter(e.target.value)}><option value="">Todos</option><option value="Pendente">Pendente</option><option value="Pago">Pago</option></select>
                </div>
                <table className="data-table">
                    <thead><tr><th>Mês</th><th>Orientador</th><th>Sessões</th><th>Total</th><th>Status</th><th>Ação</th></tr></thead>
                    <tbody>
                        {filtered.map((r, i) => (
                            <tr key={i}>
                                <td><div style={{ fontSize: 13 }}>{r.mesLabel}</div></td>
                                <td>{r.orientador}</td>
                                <td>
                                    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                        <div style={{ fontSize: 13, fontWeight: 600, color: "var(--accent)" }}>
                                            {r.nSessoes} {r.nSessoes === 1 ? "remunerada" : "remuneradas"}
                                        </div>
                                        {r.nSessoesNaoRemuneradas > 0 && (
                                            <div style={{ fontSize: 11, color: "var(--txt3)" }}>
                                                {r.nSessoesNaoRemuneradas} {r.nSessoesNaoRemuneradas === 1 ? "não remunerada" : "não remuneradas"}
                                            </div>
                                        )}
                                    </div>
                                </td>
                                <td style={{ whiteSpace: "nowrap", fontWeight: 700 }}>R$ {fmt(r.total)}</td>
                                <td><span className={`status-badge ${r.status === "Pago" ? "pago" : "pendente"}`}>{r.status}</span></td>
                                <td>
                                    {r.status !== "Pago" && (
                                        <button className="action-btn" style={{ padding: "6px 10px", fontSize: 11 }} onClick={() => handlePagar(r)}>Pagar</button>
                                    )}
                                    {r.status === "Pago" && (
                                        <button className="action-btn secondary" onClick={() => handleReverter(r)} title="Marcar como Pendente" style={{ background: "rgba(0,0,0,0.1)", padding: "4px 8px" }}>
                                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14 }}>
                                                <path d="M9 14L4 9l5-5" />
                                                <path d="M20 21v-7a4 4 0 0 0-4-4H4" />
                                            </svg>
                                        </button>
                                    )}
                                </td>
                            </tr>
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
    const save = async () => { await onSave(r.orientador, val); setSaved(true); setTimeout(() => setSaved(false), 1500); };
    return (
        <tr>
            <td>{r.orientador}</td>
            <td><input type="number" value={val} onChange={e => setVal(e.target.value)} style={{ width: 100, background: "var(--bg)", border: `1px solid ${saved ? "var(--green)" : "var(--border2)"}`, borderRadius: 6, padding: "5px 8px", color: "var(--txt)", fontSize: 13, outline: "none", transition: "border-color .3s" }} /></td>
            <td><button className="action-btn secondary" onClick={save}>Salvar</button></td>
        </tr>
    );
}
