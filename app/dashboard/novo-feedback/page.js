"use client";
import { useState, useEffect, useRef } from "react";
import { useSession } from "next-auth/react";

export default function NovoFeedbackPage() {
    const { data: session } = useSession();
    const [sessions, setSessions] = useState([]);
    const [selected, setSelected] = useState(null);
    const [saving, setSaving] = useState(false);
    const [done, setDone] = useState(false);
    const [form, setForm] = useState({
        engajamento: "", compreensao: "", dificuldade: "", observacao: "",
        presenca: "", duracao: "", cumpriu: "", conteudo: "", simulados: "",
        evolucao: "", padroes: "", nuances: "", alerta: "",
        conduta: "", plano14d: "", anotacoesLivres: "",
    });
    const [mediaFiles, setMediaFiles] = useState([]); // { file, preview, uploading, url, name }
    const fileInputRef = useRef(null);

    useEffect(() => {
        if (session?.user?.email) {
            fetch(`/api/feedback-form?email=${encodeURIComponent(session.user.email)}`)
                .then(r => r.json()).then(d => setSessions(d.sessions || []));
        }
    }, [session]);

    const f = (k) => (e) => setForm({ ...form, [k]: e.target.value });
    const available = sessions.filter(s => !s.hasFeedback);

    // --- Media Upload ---
    const handleFiles = (files) => {
        const newFiles = Array.from(files).map(file => ({
            file,
            preview: file.type.startsWith("image/") ? URL.createObjectURL(file) : null,
            uploading: false,
            url: null,
            name: file.name,
            error: null,
        }));
        setMediaFiles(prev => [...prev, ...newFiles]);
    };

    const removeMedia = (idx) => {
        setMediaFiles(prev => {
            const next = [...prev];
            if (next[idx].preview) URL.revokeObjectURL(next[idx].preview);
            next.splice(idx, 1);
            return next;
        });
    };

    const uploadAllMedia = async () => {
        const results = [];
        for (let i = 0; i < mediaFiles.length; i++) {
            const item = mediaFiles[i];
            if (item.url) { results.push({ name: item.name, url: item.url }); continue; }

            setMediaFiles(prev => {
                const next = [...prev];
                next[i] = { ...next[i], uploading: true };
                return next;
            });

            try {
                const fd = new FormData();
                fd.append("file", item.file);
                fd.append("context", "feedbacks");
                const res = await fetch("/api/upload", { method: "POST", body: fd });
                const data = await res.json();

                if (data.error) throw new Error(data.error);

                setMediaFiles(prev => {
                    const next = [...prev];
                    next[i] = { ...next[i], uploading: false, url: data.url };
                    return next;
                });
                results.push({ name: data.name || item.name, url: data.url, id: data.id });
            } catch (err) {
                setMediaFiles(prev => {
                    const next = [...prev];
                    next[i] = { ...next[i], uploading: false, error: err.message };
                    return next;
                });
                results.push({ name: item.name, error: err.message });
            }
        }
        return results;
    };

    const handleDrop = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.dataTransfer?.files?.length) handleFiles(e.dataTransfer.files);
    };

    const submit = async () => {
        if (!selected) return;
        setSaving(true);

        // Upload media first
        let mediaJson = "[]";
        if (mediaFiles.length > 0) {
            const uploaded = await uploadAllMedia();
            mediaJson = JSON.stringify(uploaded.filter(m => m.url));
        }

        const s = sessions.find(x => x.idSessao === selected);
        await fetch("/api/feedback-form", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                email: session.user.email,
                idSessao: selected,
                aluno: s?.aluno,
                sessaoN: s?.sessaoN,
                dataHora: s?.dataHora,
                ...form,
                media: mediaJson,
            })
        });
        setSaving(false); setDone(true);
        setTimeout(() => {
            setDone(false); setSelected(null);
            setForm({
                engajamento: "", compreensao: "", dificuldade: "", observacao: "",
                presenca: "", duracao: "", cumpriu: "", conteudo: "", simulados: "",
                evolucao: "", padroes: "", nuances: "", alerta: "",
                conduta: "", plano14d: "", anotacoesLivres: "",
            });
            setMediaFiles([]);
            fetch(`/api/feedback-form?email=${encodeURIComponent(session.user.email)}`)
                .then(r => r.json()).then(d => setSessions(d.sessions || []));
        }, 2000);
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

    const inputStyle = { width: "100%", background: "var(--bg3)", border: "1px solid var(--border2)", borderRadius: "var(--radius-sm)", padding: "8px 12px", color: "var(--txt)", fontSize: 13, outline: "none", resize: "vertical", fontFamily: "inherit" };
    const selectStyle = { ...inputStyle, borderRadius: 6, padding: "8px" };
    const labelStyle = { fontSize: 11, color: "var(--txt2)", marginBottom: 4, display: "block" };
    const sectionStyle = { padding: 16, background: "var(--glass)", border: "1px solid var(--border2)", borderRadius: "var(--radius)", marginBottom: 14 };
    const soapBadge = (letter, color) => (
        <span style={{ background: color, color: "#fff", width: 24, height: 24, borderRadius: 6, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700 }}>{letter}</span>
    );

    return (
        <>
            <div className="page-header">
                <h2 style={{ display: "flex", gap: 10, alignItems: "center" }}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 22, height: 22, color: "var(--brand)" }}>
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                        <polyline points="14 2 14 8 20 8" />
                        <line x1="12" y1="18" x2="12" y2="12" />
                        <line x1="9" y1="15" x2="15" y2="15" />
                    </svg>
                    Novo Feedback
                </h2>
            </div>
            <div className="page-body" style={{ maxWidth: 700 }}>
                {done && (
                    <div style={{ padding: 16, background: "rgba(94,196,182,.15)", border: "1px solid rgba(94,196,182,.3)", borderRadius: "var(--radius-sm)", marginBottom: 16, color: "var(--green)", fontWeight: 600, display: "flex", alignItems: "center", gap: 10 }}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" style={{ width: 18, height: 18 }}>
                            <polyline points="20 6 9 17 4 12" />
                        </svg>
                        Feedback enviado com sucesso!
                    </div>
                )}

                {/* SESSION SELECT */}
                <div style={{ marginBottom: 20 }}>
                    <label style={labelStyle}>Selecionar Sessão</label>
                    <select value={selected || ""} onChange={e => setSelected(e.target.value)} style={{ ...selectStyle, width: "100%" }}>
                        <option value="">— Selecione uma sessão —</option>
                        {available.map(s => <option key={s.idSessao} value={s.idSessao}>{s.aluno} — Sessão {s.sessaoN} ({s.dataHora})</option>)}
                    </select>
                    {available.length === 0 && <p style={{ fontSize: 12, color: "var(--txt3)", marginTop: 6 }}>Nenhuma sessão realizada sem feedback.</p>}
                </div>

                {selected && (
                    <>
                        {/* S — SUBJETIVO */}
                        <div style={sectionStyle}>
                            <h3 style={{ fontSize: 13, fontWeight: 700, marginBottom: 12, display: "flex", alignItems: "center", gap: 6 }}>{soapBadge("S", "#5EC4B6")}Subjetivo</h3>
                            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                                <div><label style={labelStyle}>Engajamento</label><div style={{ display: "flex", gap: 6 }}>{[1, 2, 3, 4, 5].map(v => scoreBtn("engajamento", v))}</div></div>
                                <div><label style={labelStyle}>Compreensão</label><div style={{ display: "flex", gap: 6 }}>{[1, 2, 3, 4, 5].map(v => scoreBtn("compreensao", v))}</div></div>
                                <div><label style={labelStyle}>Dificuldade</label><div style={{ display: "flex", gap: 6 }}>{[1, 2, 3, 4, 5].map(v => scoreBtn("dificuldade", v))}</div></div>
                                <div><label style={labelStyle}>Observação</label><textarea value={form.observacao} onChange={f("observacao")} rows={2} style={inputStyle} /></div>
                            </div>
                        </div>

                        {/* O — OBJETIVO */}
                        <div style={sectionStyle}>
                            <h3 style={{ fontSize: 13, fontWeight: 700, marginBottom: 12, display: "flex", alignItems: "center", gap: 6 }}>{soapBadge("O", "#4A90A4")}Objetivo</h3>
                            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                                    <div><label style={labelStyle}>Presença</label><select value={form.presenca} onChange={f("presenca")} style={selectStyle}><option value="">—</option><option>Presente</option><option>Ausente</option><option>Parcial</option></select></div>
                                    <div><label style={labelStyle}>Duração (min)</label><input type="number" value={form.duracao} onChange={f("duracao")} style={selectStyle} /></div>
                                </div>
                                <div><label style={labelStyle}>Cumpriu o planejado?</label><select value={form.cumpriu} onChange={f("cumpriu")} style={selectStyle}><option value="">—</option><option>Sim</option><option>Parcialmente</option><option>Não</option></select></div>
                                <div><label style={labelStyle}>Conteúdo abordado</label><textarea value={form.conteudo} onChange={f("conteudo")} rows={2} style={inputStyle} /></div>
                                <div><label style={labelStyle}>Simulados/questões</label><textarea value={form.simulados} onChange={f("simulados")} rows={2} style={inputStyle} /></div>
                            </div>
                        </div>

                        {/* A — AVALIAÇÃO */}
                        <div style={sectionStyle}>
                            <h3 style={{ fontSize: 13, fontWeight: 700, marginBottom: 12, display: "flex", alignItems: "center", gap: 6 }}>{soapBadge("A", "#D4856A")}Avaliação</h3>
                            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                                <div><label style={labelStyle}>Evolução do aluno</label><textarea value={form.evolucao} onChange={f("evolucao")} rows={2} style={inputStyle} /></div>
                                <div><label style={labelStyle}>Padrões de erros</label><textarea value={form.padroes} onChange={f("padroes")} rows={2} style={inputStyle} /></div>
                                <div><label style={labelStyle}>Nuances socioemocionais</label><textarea value={form.nuances} onChange={f("nuances")} rows={2} style={inputStyle} /></div>
                                <div><label style={labelStyle}>Alerta pedagógico</label><textarea value={form.alerta} onChange={f("alerta")} rows={2} style={inputStyle} /></div>
                            </div>
                        </div>

                        {/* P — PLANO */}
                        <div style={sectionStyle}>
                            <h3 style={{ fontSize: 13, fontWeight: 700, marginBottom: 12, display: "flex", alignItems: "center", gap: 6 }}>{soapBadge("P", "#6DB3C5")}Plano</h3>
                            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                                <div><label style={labelStyle}>Conduta</label><textarea value={form.conduta} onChange={f("conduta")} rows={2} style={inputStyle} /></div>
                                <div><label style={labelStyle}>Plano 14 dias</label><textarea value={form.plano14d} onChange={f("plano14d")} rows={2} style={inputStyle} /></div>
                            </div>
                        </div>

                        {/* EXTRAS */}
                        <div style={sectionStyle}>
                            <h3 style={{ fontSize: 13, fontWeight: 700, marginBottom: 12, display: "flex", alignItems: "center", gap: 8 }}>
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14, color: "var(--brand)" }}>
                                    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                                    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                                </svg>
                                Anotações Livres
                            </h3>
                            <textarea value={form.anotacoesLivres} onChange={f("anotacoesLivres")} rows={3} placeholder="Observações adicionais..." style={inputStyle} />
                        </div>

                        {/* MEDIA UPLOAD */}
                        <div style={sectionStyle}>
                            <h3 style={{ fontSize: 13, fontWeight: 700, marginBottom: 12, display: "flex", alignItems: "center", gap: 8 }}>
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14, color: "var(--brand)" }}>
                                    <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                                </svg>
                                Anexos
                            </h3>
                            <div
                                onDrop={handleDrop}
                                onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                                onClick={() => fileInputRef.current?.click()}
                                style={{
                                    border: "2px dashed var(--border2)",
                                    borderRadius: "var(--radius-sm)",
                                    padding: "24px 16px",
                                    textAlign: "center",
                                    cursor: "pointer",
                                    color: "var(--txt3)",
                                    fontSize: 13,
                                    transition: "all .2s",
                                    background: "var(--bg3)",
                                    marginBottom: mediaFiles.length ? 12 : 0,
                                }}
                            >
                                <div style={{ marginBottom: 6 }}>
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 24, height: 24, color: "var(--txt3)" }}>
                                        <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
                                    </svg>
                                </div>
                                <span style={{ fontSize: 13, fontWeight: 500 }}>Clique para anexar arquivos</span>
                                <div style={{ fontSize: 11, marginTop: 4, opacity: 0.7 }}>Imagens, PDFs, documentos...</div>
                            </div>
                            <input
                                ref={fileInputRef}
                                type="file"
                                multiple
                                accept="image/*,.pdf,.doc,.docx,.xls,.xlsx"
                                style={{ display: "none" }}
                                onChange={(e) => { if (e.target.files.length) handleFiles(e.target.files); e.target.value = ""; }}
                            />

                            {/* File list */}
                            {mediaFiles.length > 0 && (
                                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                                    {mediaFiles.map((item, idx) => (
                                        <div key={idx} style={{
                                            display: "flex", alignItems: "center", gap: 10,
                                            padding: "8px 12px", background: "var(--bg2)", borderRadius: 8, border: "1px solid var(--border2)"
                                        }}>
                                            {item.preview && (
                                                <img src={item.preview} alt="" style={{ width: 40, height: 40, borderRadius: 6, objectFit: "cover" }} />
                                            )}
                                            {!item.preview && (
                                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 20, height: 20, color: "var(--txt3)" }}>
                                                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                                                    <polyline points="14 2 14 8 20 8" />
                                                </svg>
                                            )}
                                            <div style={{ flex: 1, minWidth: 0 }}>
                                                <div style={{ fontSize: 12, fontWeight: 600, color: "var(--txt)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.name}</div>
                                                {item.uploading && <div style={{ fontSize: 10, color: "var(--accent)" }}>Enviando...</div>}
                                                {item.url && (
                                                    <div style={{ fontSize: 10, color: "var(--green)", display: "flex", alignItems: "center", gap: 4 }}>
                                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" style={{ width: 10, height: 10 }}>
                                                            <polyline points="20 6 9 17 4 12" />
                                                        </svg>
                                                        Enviado
                                                    </div>
                                                )}
                                                {item.error && (
                                                    <div style={{ fontSize: 10, color: "var(--red)", display: "flex", alignItems: "center", gap: 4 }}>
                                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" style={{ width: 10, height: 10 }}>
                                                            <line x1="18" y1="6" x2="6" y2="18" />
                                                            <line x1="6" y1="6" x2="18" y2="18" />
                                                        </svg>
                                                        {item.error}
                                                    </div>
                                                )}
                                            </div>
                                            <button onClick={(e) => { e.stopPropagation(); removeMedia(idx); }} style={{
                                                background: "none", border: "none", color: "var(--txt3)", cursor: "pointer", fontSize: 16, padding: 4
                                            }}>✕</button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        <button className="action-btn" onClick={submit} disabled={saving} style={{ width: "100%", padding: 14, fontSize: 15, borderRadius: "var(--radius-sm)" }}>
                            {saving ? "Enviando..." : (
                                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" style={{ width: 16, height: 16 }}>
                                        <polyline points="20 6 9 17 4 12" />
                                    </svg>
                                    Enviar Feedback
                                </div>
                            )}
                        </button>
                        <div style={{ height: 40 }} />
                    </>
                )}
            </div>
        </>
    );
}
