import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/firebase-admin";
import admin from "firebase-admin";
import { moveToLixeira } from "@/lib/lixeira";
import { apiCache } from "@/lib/cache";
import { fmtDate, rawTs } from "@/lib/formatters";

function parseScores(subj) {
    const s = { engajamento: null, compreensao: null, dificuldade: null };
    if (!subj) return s;
    const em = subj.match(/^Engajamento:\s*(\d)/mi);
    if (em) s.engajamento = Number(em[1]);
    const cm = subj.match(/^Compreens[aã]o:\s*(\d)/mi);
    if (cm) s.compreensao = Number(cm[1]);
    const dm = subj.match(/^Dificuldade:\s*(\d)/mi);
    if (dm) s.dificuldade = Number(dm[1]);
    return s;
}

export const dynamic = "force-dynamic";

export async function GET(request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });

        const query = new URL(request.url).searchParams;
        const requestedEmail = query.get("email");
        const studentNameParam = query.get("studentName");

        const isAdmin = session.user.role === "coord";
        const effectiveEmail = (requestedEmail || session.user.impersonating?.email || session.user.email).toLowerCase();
        const isOrientadorMode = (session.user.role === "orientador" || !!session.user.impersonating) || (!!requestedEmail && isAdmin);

        const cacheKey = `feedbacks:${effectiveEmail}:${session.user.role}${studentNameParam ? `:${studentNameParam}` : ""}`;

        const all = await apiCache.get(cacheKey, 90, async () => {
            let q = db.collection("feedbacks");

            if (isOrientadorMode) {
                const userDoc = await db.collection("users").doc(effectiveEmail).get();
                if (userDoc.exists) {
                    const oriName = userDoc.data().name?.toUpperCase();
                    q = q.where("orientador", "==", oriName);
                }
            }

            const result = [];

            // For filtering BS CLASSIC/CONSULT for non-orientadors (Coord view)
            // AND for getting student status
            const alunosSnap = await db.collection("alunos").get();
            const excludedAlunos = new Set();
            const studentStatusMap = {}; // name -> status

            alunosSnap.forEach(doc => {
                const data = doc.data();
                const nome = data.nome?.toUpperCase();
                studentStatusMap[nome] = data.status || "Ativo";
                if (!isOrientadorMode && ["BS CLASSIC", "BS CONSULT"].includes(data.categoria)) {
                    excludedAlunos.add(nome);
                }
            });

            const snapshot = await q.get();

            // Build session date lookup map for accurate dataHoraSessao
            // Match by aluno+orientador+sessaoN since old idSessao values may be legacy composite IDs
            const sessSnap = await db.collection("sessoes").get();
            const sessDateMap = {};  // key: "ALUNO|||ORIENTADOR|||N" -> dataHora
            const sessIdMap = {};    // key: docId -> dataHora
            sessSnap.forEach(sd => {
                const sd2 = sd.data();
                sessIdMap[sd.id] = sd2.dataHora || null;
                const key = `${(sd2.aluno || "").toUpperCase()}|||${(sd2.orientador || "").toUpperCase()}|||${sd2.sessaoN}`;
                sessDateMap[key] = sd2.dataHora || null;
            });

            snapshot.forEach(doc => {
                const d = doc.data();
                const aluno = d.aluno?.toUpperCase();

                // Apply filtering logic
                if (studentNameParam && aluno !== studentNameParam.toUpperCase()) return;
                if (!isOrientadorMode && excludedAlunos.has(aluno)) return;

                // Use session's actual dataHora (correct) over feedback's stored dataHoraSessao (may have date swap bug)
                const compositeKey = `${aluno}|||${(d.orientador || "").toUpperCase()}|||${d.sessaoN}`;
                const sessionDate = (d.idSessao && sessIdMap[d.idSessao])
                    || sessDateMap[compositeKey]
                    || d.dataHoraSessao;

                result.push({
                    id: doc.id,
                    enviadoEm: fmtDate(d.enviadoEm),
                    orientador: d.orientador || "",
                    aluno: aluno || "",
                    alunoStatus: studentStatusMap[aluno] || "Ativo",
                    sessaoN: d.sessaoN || "",
                    dataHoraSessao: fmtDate(sessionDate),
                    idSessao: d.idSessao || "",
                    subjetivo: d.subjetivo || "",
                    objetivo: d.objetivo || "",
                    avaliacao: d.avaliacao || "",
                    plano: d.plano || "",
                    anotacoesLivres: d.anotacoesLivres || "",
                    media: d.media || "[]",
                    responseId: d.responseId || doc.id,
                    scores: parseScores(d.subjetivo),
                    childId: d.childId || "",
                    _tsSort: rawTs(sessionDate),
                    _tsEnviado: rawTs(d.enviadoEm)
                });
            });

            // Sort by session date desc (newest first)
            result.sort((a, b) => (b._tsSort || 0) - (a._tsSort || 0));

            return result;
        });

        return NextResponse.json(all);
    } catch (e) {
        console.error("[API FEEDBACKS GET] Error:", e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

export async function DELETE(request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session) {
            return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
        }

        const { id, idSessao } = await request.json();
        if (!id) return NextResponse.json({ error: "ID obrigatório" }, { status: 400 });

        const docRef = db.collection("feedbacks").doc(id);
        const docSnap = await docRef.get();
        if (docSnap.exists) {
            // Save to lixeira
            await moveToLixeira("feedbacks", id, docSnap.data(), session.user.email);
            // Delete from Firestore
            await docRef.delete();
        }

        // 2. Clear flags in sessions if idSessao is provided
        if (idSessao) {
            const sessSnapshot = await db.collection("sessoes")
                .where(admin.firestore.FieldPath.documentId(), "==", idSessao).get();

            if (!sessSnapshot.empty) {
                await sessSnapshot.docs[0].ref.update({
                    feedbackLink: null,
                    envioFeedback: null,
                    updatedAt: admin.firestore.FieldValue.serverTimestamp()
                });
            }
        }

        apiCache.invalidateMany(["feedbacks", "sessoes", "overview"]);
        return NextResponse.json({ ok: true });
    } catch (e) {
        console.error("[API FEEDBACKS DELETE] Error:", e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
