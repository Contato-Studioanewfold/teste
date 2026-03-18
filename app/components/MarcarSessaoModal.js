"use client";
import { useState } from "react";

export default function MarcarSessaoModal({
    alunoInicial = null, // Pode ser um objeto { nome: string, linkSala: string } (quando vem de Meus Alunos) ou null
    alunosSelecionaveis = [], // Array de strings com nomes (quando vem de Sessões)
    bloquearEdicaoAluno = false,
    saving,
    onSave,
    onClose
}) {
    const nomeInicial = typeof alunoInicial === "object" && alunoInicial !== null ? alunoInicial.nome : (alunoInicial || "");
    const linkInicial = typeof alunoInicial === "object" && alunoInicial !== null ? (alunoInicial.linkSala || "") : "";

    const [form, setForm] = useState({
        aluno: nomeInicial,
        dataVal: "",
        timeVal: "14:00",
        tipoSessao: "unica",
        linkSala: "", // Deixa vazio por padrão para pegar o link fixo do aluno/orientador
        remunerada: true
    });
    const [showSuggestions, setShowSuggestions] = useState(false);

    const strip = s => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const filtered = form.aluno
        ? alunosSelecionaveis.filter(a => strip(a).includes(strip(form.aluno)))
        : alunosSelecionaveis;

    const f = k => e => setForm({ ...form, [k]: e.target.value });

    const handleSubmit = () => {
        if (!form.aluno || !form.dataVal || !form.timeVal) {
            alert("Preencha aluno, data e hora.");
            return;
        }

        if (form.tipoSessao === "definitiva") {
            if (!confirm("⚠️ ATENÇÃO: A Sessão Definitiva substituirá todas as sessões futuras deste aluno na agenda com uma recorrência quinzenal. Deseja continuar?")) return;
        }

        const [yyyy, mm, dd] = form.dataVal.split("-");
        const dataHora = `${dd}/${mm}/${yyyy} ${form.timeVal}`;

        // Se o usuário digitou um link manual, usa ele. Senão, se temos um alunoFixo com linkSala, enviamos o do aluno. (na verdade a API já cobre a falta do link com o link do orientador, mas se houver aluno específico com link diferente, enviamos)
        const linkFinal = form.linkSala.trim() || linkInicial;

        onSave({
            aluno: form.aluno,
            dataHora,
            tipoSessao: form.tipoSessao,
            linkSala: linkFinal,
            remunerada: form.remunerada,
            sessaoN: "1" // Útil para Meus Alunos
        });
    };

    return (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="modal" style={{ maxWidth: 480, padding: 32 }}>
                <h3 style={{ fontSize: 22, color: "var(--txt)", marginBottom: 24, display: "flex", alignItems: "center", gap: 10 }}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 22, height: 22, color: "var(--brand)" }}>
                        <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                        <line x1="16" y1="2" x2="16" y2="6" />
                        <line x1="8" y1="2" x2="8" y2="6" />
                        <line x1="3" y1="10" x2="21" y2="10" />
                    </svg>
                    Marcar Sessão
                </h3>

                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                    <div>
                        <label style={{ fontSize: 12, fontWeight: 700, color: "var(--txt3)", textTransform: "uppercase" }}>Aluno *</label>
                        <div style={{ position: "relative", marginTop: 6 }}>
                            <input
                                value={form.aluno}
                                onChange={e => { setForm({ ...form, aluno: e.target.value }); setShowSuggestions(true); }}
                                onFocus={() => !bloquearEdicaoAluno && setShowSuggestions(true)}
                                placeholder="Digite para buscar o aluno..."
                                autoComplete="off"
                                disabled={bloquearEdicaoAluno}
                                style={{
                                    width: "100%", padding: "12px 14px", borderRadius: 8,
                                    border: "1px solid var(--border)",
                                    background: bloquearEdicaoAluno ? "rgba(0,0,0,0.2)" : "var(--bg3)",
                                    color: bloquearEdicaoAluno ? "var(--txt2)" : "var(--txt)",
                                    fontSize: 14, cursor: bloquearEdicaoAluno ? "not-allowed" : "text"
                                }}
                            />
                            {!bloquearEdicaoAluno && showSuggestions && filtered.length > 0 && (
                                <div style={{
                                    position: "absolute", top: "100%", left: 0, right: 0, zIndex: 99,
                                    background: "var(--bg2)", border: "1px solid var(--border2)", borderRadius: 8,
                                    maxHeight: 180, overflowY: "auto", marginTop: 4,
                                    boxShadow: "0 8px 24px rgba(0,0,0,.4)"
                                }}>
                                    {filtered.map(name => (
                                        <div key={name}
                                            onClick={() => { setForm({ ...form, aluno: name }); setShowSuggestions(false); }}
                                            style={{
                                                padding: "10px 14px", cursor: "pointer", fontSize: 13,
                                                color: "var(--txt)", borderBottom: "1px solid var(--border1)",
                                                transition: "background .1s"
                                            }}
                                            onMouseEnter={e => e.target.style.background = "var(--bg3)"}
                                            onMouseLeave={e => e.target.style.background = "transparent"}
                                        >{name}</div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                        <div>
                            <label style={{ fontSize: 12, fontWeight: 700, color: "var(--txt3)", textTransform: "uppercase" }}>Data *</label>
                            <input type="date" value={form.dataVal} onChange={f("dataVal")} style={{ width: "100%", padding: "12px 14px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg3)", color: "var(--txt)", fontSize: 14, marginTop: 6 }} />
                        </div>
                        <div>
                            <label style={{ fontSize: 12, fontWeight: 700, color: "var(--txt3)", textTransform: "uppercase" }}>Hora *</label>
                            <input type="time" value={form.timeVal} onChange={f("timeVal")} style={{ width: "100%", padding: "12px 14px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg3)", color: "var(--txt)", fontSize: 14, marginTop: 6 }} />
                        </div>
                    </div>

                    <div>
                        <label style={{ fontSize: 12, fontWeight: 700, color: "var(--txt3)", textTransform: "uppercase" }}>Recorrência</label>
                        <select
                            value={form.tipoSessao}
                            onChange={f("tipoSessao")}
                            style={{ width: "100%", padding: "12px 14px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg3)", color: "var(--txt)", fontSize: 14, marginTop: 6 }}
                        >
                            <option value="unica">Não se repete (Sessão Única)</option>
                            <option value="definitiva">A cada 15 dias (Até o fim do Ano Letivo)</option>
                        </select>
                    </div>

                    {form.tipoSessao === "unica" && (
                        <div>
                            <label style={{ fontSize: 12, fontWeight: 700, color: "var(--txt3)", textTransform: "uppercase" }}>Remuneração</label>
                            <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
                                <button
                                    onClick={() => setForm({ ...form, remunerada: true })}
                                    style={{
                                        flex: 1, padding: "10px", borderRadius: 8, fontWeight: 700, fontSize: 13, cursor: "pointer",
                                        border: form.remunerada ? "2px solid var(--green)" : "1px solid var(--border)",
                                        background: form.remunerada ? "rgba(46, 204, 113, 0.15)" : "var(--bg3)",
                                        color: form.remunerada ? "var(--green)" : "var(--txt2)"
                                    }}>
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 14, height: 14 }}>
                                        <line x1="12" y1="1" x2="12" y2="23" />
                                        <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
                                    </svg>
                                    Remunerada
                                </button>
                                <button
                                    onClick={() => setForm({ ...form, remunerada: false })}
                                    style={{
                                        flex: 1, padding: "10px", borderRadius: 8, fontWeight: 700, fontSize: 13, cursor: "pointer",
                                        border: !form.remunerada ? "2px solid var(--red)" : "1px solid var(--border)",
                                        background: !form.remunerada ? "rgba(220, 80, 80, 0.15)" : "var(--bg3)",
                                        color: !form.remunerada ? "var(--red)" : "var(--txt2)"
                                    }}>
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14 }}>
                                        <line x1="18" y1="6" x2="6" y2="18" />
                                        <line x1="6" y1="6" x2="18" y2="18" />
                                    </svg>
                                    Não Remunerada
                                </button>
                            </div>
                        </div>
                    )}

                    <div style={{ padding: "16px", background: "var(--bg3)", borderRadius: 8, border: "1px solid var(--border1)" }}>
                        <label style={{ fontSize: 11, fontWeight: 700, color: "var(--txt3)", textTransform: "uppercase" }}>Link manual da sala (Opcional)</label>
                        <p style={{ fontSize: 11, color: "var(--txt2)", margin: "4px 0 8px 0" }}>Deixe em branco para usar o Link Fixo do Orientador cadastrado automaticamente.</p>
                        <input
                            value={form.linkSala}
                            onChange={f("linkSala")}
                            placeholder="https://..."
                            style={{ width: "100%", padding: "10px 12px", borderRadius: 6, border: "1px solid var(--border)", background: "var(--bg2)", color: "var(--txt)", fontSize: 13 }}
                        />
                    </div>

                    {/* Preview Box */}
                    {form.dataVal && form.timeVal && form.aluno && !bloquearEdicaoAluno && (
                        <div style={{ padding: "12px 14px", background: "rgba(109,179,197,.1)", borderRadius: 8, border: "1px solid rgba(109,179,197,.2)", fontSize: 13, color: "var(--accent)" }}>
                            {form.tipoSessao === "unica" ? (
                                <><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 16, height: 16, verticalAlign: "text-bottom", marginRight: 4 }}><rect x="3" y="4" width="18" height="18" rx="2" ry="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg> <b>Sessão Única:</b> Será criado 1 evento para {form.dataVal.split("-").reverse().join("/")} às {form.timeVal}.</>
                            ) : (
                                <><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 16, height: 16, verticalAlign: "text-bottom", marginRight: 4 }}><path d="M23 4v6h-6" /><path d="M1 20v-6h6" /><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" /></svg> <b>Sessões Quinzenais:</b> Inicia em {form.dataVal.split("-").reverse().join("/")} às {form.timeVal} e se repete a cada 15 dias até o limite do Ano Letivo atual.</>
                            )}
                        </div>
                    )}

                </div>

                <div className="btn-row" style={{ marginTop: 28 }}>
                    <button className="action-btn secondary" onClick={onClose} disabled={saving}>Cancelar</button>
                    <button className="action-btn" onClick={handleSubmit} disabled={saving || !form.aluno || !form.dataVal || !form.timeVal}>
                        {saving ? "Salvando..." : "Salvar Agendamento"}
                    </button>
                </div>
                {bloquearEdicaoAluno && (
                    <p style={{ fontSize: 11, color: "var(--txt3)", marginTop: 16, textAlign: "center", lineHeight: 1.4 }}>
                        O aluno receberá um convite por e-mail e o evento será sincronizado diretamente com o Google Calendar.
                    </p>
                )}
            </div>
        </div>
    );
}
