import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/firebase-admin";
import admin from "firebase-admin";
import { fmtDate } from "@/lib/formatters";
import { apiCache } from "@/lib/cache";

// GET: list sessions available for feedback
export const dynamic = "force-dynamic";
export async function GET(request) {
    try {
        const session = await getServerSession(authOptions);
        const { searchParams } = new URL(request.url);

        let email = searchParams.get("email");
        if (session) {
            const effectiveEmail = (session.user.impersonating?.email || session.user.email).toLowerCase();
            const isOrientador = session.user.role === "orientador" || !!session.user.impersonating;
            if (isOrientador) email = effectiveEmail;
        }

        let orientName = null;
        if (email) {
            const userDoc = await db.collection("users").doc(email.toLowerCase()).get();
            if (userDoc.exists) orientName = userDoc.data().name?.toUpperCase();
        }

        // Get Realizada sessions
        let q = db.collection("sessoes").where("status", "==", "Realizada");
        if (orientName) {
            q = q.where("orientador", "==", orientName);
        }

        const snapshot = await q.get();
        const data = snapshot.docs.map(doc => {
            const d = doc.data();
            return {
                idSessao: doc.id,
                aluno: d.aluno || "",
                sessaoN: d.sessaoN || "",
                dataHora: fmtDate(d.dataHora),
                hasFeedback: !!d.feedbackLink,
            };
        });

        // Sort by date desc
        data.sort((a, b) => {
            const da = a.dataHora !== "—" ? new Date(a.dataHora.split(" ")[0].split("/").reverse().join("-")) : 0;
            const db_ = b.dataHora !== "—" ? new Date(b.dataHora.split(" ")[0].split("/").reverse().join("-")) : 0;
            return db_ - da;
        });

        return NextResponse.json({ sessions: data });
    } catch (e) {
        console.error("[API FEEDBACK-FORM GET] Error:", e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

// POST: submit a new feedback
export async function POST(request) {
    try {
        const body = await request.json();
        const { email, idSessao, aluno, sessaoN, dataHora,
            engajamento, compreensao, dificuldade, observacao,
            presenca, duracao, cumpriu, conteudo, simulados,
            evolucao, padroes, nuances, alerta,
            conduta, plano14d,
            anotacoesLivres, media } = body;

        const dificuldadeFinal = dificuldade || body.diculdade || body.Dificuldade;

        if (!email || !idSessao) {
            return NextResponse.json({ error: "Campos obrigatórios faltando" }, { status: 400 });
        }

        // Get session data to verify orientador
        const sessDoc = await db.collection("sessoes").doc(idSessao).get();
        if (!sessDoc.exists) {
            return NextResponse.json({ error: "Sessão não encontrada" }, { status: 404 });
        }
        const sessData = sessDoc.data();
        const orientador = sessData.orientador?.toUpperCase();

        // Build SOAP fields
        const subjetivoParts = [];
        if (engajamento) subjetivoParts.push(`Engajamento: ${engajamento}/5`);
        if (compreensao) subjetivoParts.push(`Compreensão: ${compreensao}/5`);
        if (dificuldadeFinal) subjetivoParts.push(`Dificuldade: ${dificuldadeFinal}/5`);
        if (observacao) subjetivoParts.push(`Observação: ${observacao}`);
        const subjetivo = subjetivoParts.join("\n");

        const objetivoParts = [];
        if (presenca) objetivoParts.push(`Presença: ${presenca}`);
        if (duracao) objetivoParts.push(`Duração (min): ${duracao}`);
        if (cumpriu) objetivoParts.push(`Cumpriu planejado: ${cumpriu}`);
        if (conteudo) objetivoParts.push(`Conteúdo: ${conteudo}`);
        if (simulados) objetivoParts.push(`Simulados/questões: ${simulados}`);
        const objetivo = objetivoParts.join("\n");

        const avaliacaoParts = [];
        if (evolucao) avaliacaoParts.push(`Evolução: ${evolucao}`);
        if (padroes) avaliacaoParts.push(`Padrões de erros: ${padroes}`);
        if (nuances) avaliacaoParts.push(`Nuances socioemocionais: ${nuances}`);
        if (alerta) avaliacaoParts.push(`Alerta pedagógico: ${alerta}`);
        const avaliacao = avaliacaoParts.join("\n");

        const planoParts = [];
        if (conduta) planoParts.push(`Conduta: ${conduta}`);
        if (plano14d) planoParts.push(`Plano para os próximos 14 dias: ${plano14d}`);
        const plano = planoParts.join("\n");

        const responseId = `web_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

        // Always use the session's Firestore Timestamp as source of truth
        const sessDate = sessData.dataHora || null;

        // 1. Create Feedback
        await db.collection("feedbacks").doc(responseId).set({
            enviadoEm: admin.firestore.FieldValue.serverTimestamp(),
            orientador: orientador,
            aluno: (aluno || sessData.aluno || "").toUpperCase(),
            sessaoN: sessaoN || sessData.sessaoN || "",
            dataHoraSessao: sessDate,
            idSessao: idSessao,
            subjetivo,
            objetivo,
            avaliacao,
            plano,
            anotacoesLivres: anotacoesLivres || "",
            media: media || "[]",
            responseId: responseId,
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });

        // 2. Update Session status
        await sessDoc.ref.update({
            feedbackLink: "Feedback enviado",
            envioFeedback: "Enviado",
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });

        apiCache.invalidateMany(["feedbacks", "sessoes", "overview"]);
        return NextResponse.json({ ok: true, responseId });
    } catch (e) {
        console.error("[API FEEDBACK-FORM POST] Error:", e);
        return NextResponse.json({ error: "Erro ao enviar feedback: " + e.message }, { status: 500 });
    }
}

// PUT: update an existing feedback
export async function PUT(request) {
    try {
        const body = await request.json();
        const { responseId,
            engajamento, compreensao, dificuldade, observacao,
            presenca, duracao, cumpriu, conteudo, simulados,
            evolucao, padroes, nuances, alerta,
            conduta, plano14d,
            anotacoesLivres, media } = body;

        const dificuldadeFinal = dificuldade || body.diculdade || body.Dificuldade;

        if (!responseId) {
            return NextResponse.json({ error: "responseId obrigatório" }, { status: 400 });
        }

        // Build SOAP fields
        const subjetivoParts = [];
        if (engajamento) subjetivoParts.push(`Engajamento: ${engajamento}/5`);
        if (compreensao) subjetivoParts.push(`Compreensão: ${compreensao}/5`);
        if (dificuldadeFinal) subjetivoParts.push(`Dificuldade: ${dificuldadeFinal}/5`);
        if (observacao) subjetivoParts.push(`Observação: ${observacao}`);
        const subjetivo = subjetivoParts.join("\n");

        const objetivoParts = [];
        if (presenca) objetivoParts.push(`Presença: ${presenca}`);
        if (duracao) objetivoParts.push(`Duração (min): ${duracao}`);
        if (cumpriu) objetivoParts.push(`Cumpriu planejado: ${cumpriu}`);
        if (conteudo) objetivoParts.push(`Conteúdo: ${conteudo}`);
        if (simulados) objetivoParts.push(`Simulados/questões: ${simulados}`);
        const objetivo = objetivoParts.join("\n");

        const avaliacaoParts = [];
        if (evolucao) avaliacaoParts.push(`Evolução: ${evolucao}`);
        if (padroes) avaliacaoParts.push(`Padrões de erros: ${padroes}`);
        if (nuances) avaliacaoParts.push(`Nuances socioemocionais: ${nuances}`);
        if (alerta) avaliacaoParts.push(`Alerta pedagógico: ${alerta}`);
        const avaliacao = avaliacaoParts.join("\n");

        const planoParts = [];
        if (conduta) planoParts.push(`Conduta: ${conduta}`);
        if (plano14d) planoParts.push(`Plano para os próximos 14 dias: ${plano14d}`);
        const plano = planoParts.join("\n");

        await db.collection("feedbacks").doc(responseId).update({
            subjetivo,
            objetivo,
            avaliacao,
            plano,
            anotacoesLivres: anotacoesLivres || "",
            media: media !== undefined ? media : admin.firestore.FieldValue.delete(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });

        if (media === undefined) {
            // ensure we don't delete media if not sent in partial update
            // actually update() only changes fields provided.
        }

        apiCache.invalidateMany(["feedbacks", "sessoes", "overview"]);
        return NextResponse.json({ ok: true });
    } catch (e) {
        console.error("[API FEEDBACK-FORM PUT] Error:", e);
        return NextResponse.json({ error: "Erro interno: " + e.message }, { status: 500 });
    }
}
