import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/firebase-admin";
import admin from "firebase-admin";
import { google } from "googleapis";
import { getAuth } from "@/lib/google-auth";

const FORM_ID = "1a5VzByAdMOn5Lv3YbjkeSolvjsTfnOPC9ds9zfnnjLc";

// mapping from sync-cli.js
const I = {
    ALUNO: "03c0e684",
    ORIENTADOR: "2513664d",
    SESSAO_N: "675ecdc3",
    DATA_HORA: "447c120d",
    CPF_SESSAO: "75b73be2", // if exists
    S_ENGAJAMENTO: "02acf57b",
    S_COMPREENSAO: "1ae31f74",
    S_DIFICULDADE: "1bdac2f8",
    S_OBSERVACAO: "0ed4d828",
    O_PRESENCA: "003b1c50",
    O_DURACAO: "6b7d7267",
    O_CUMPRIU: "3863edf1",
    O_CONTEUDO: "4e1348bd",
    O_SIMULADOS: "64d6a460",
    A_EVOLUCAO: "40442560",
    A_PADROES: "600a7e30",
    A_NUANCES: "5660834d",
    A_ALERTA: "5c82b9e1",
    P_CONDUTA: "243e930d",
    P_PLANO_14D: "60c5f2a6",
    ARQUIVOS: "4505ce5b",
    ANOTACOES_LIVRES: "6c499ed7"
};

const norm = v => (v || "").trim();
const up = v => norm(v).toUpperCase();

export async function POST(request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || session.user.role !== "coord") {
            return NextResponse.json({ error: "Acesso restrito a coordenadores." }, { status: 403 });
        }

        const auth = getAuth();
        const forms = google.forms({ version: "v1", auth });

        let pageToken = undefined;
        let allResponses = [];
        do {
            const res = await forms.forms.responses.list({ formId: FORM_ID, pageToken, pageSize: 50 });
            if (res.data.responses) allResponses = allResponses.concat(res.data.responses);
            pageToken = res.data.nextPageToken;
        } while (pageToken);

        if (allResponses.length === 0) {
            return NextResponse.json({ message: "Nenhuma resposta encontrada no formulário." });
        }

        let newFeedbacks = 0;
        let matchedSessions = 0;

        for (const resp of allResponses) {
            const answers = resp.answers || {};
            const pick = (id) => {
                const ans = answers[id];
                if (!ans) return null;
                if (ans.textAnswers && ans.textAnswers.answers) {
                    const vals = ans.textAnswers.answers.map(a => a.value);
                    return vals.length === 1 ? vals[0] : vals;
                }
                return null;
            };

            const aluno = up(pick(I.ALUNO));
            const orientador = up(pick(I.ORIENTADOR));
            const sessaoN = pick(I.SESSAO_N) || "";
            const dataHoraSessaoStr = pick(I.DATA_HORA) || "";
            const cpfSessao = pick(I.CPF_SESSAO) || null;

            if (!aluno || !orientador) continue;

            const responseId = `forms_${resp.responseId}`;

            // Check if feedback already exists
            const fbCheck = await db.collection("feedbacks").where("responseId", "==", responseId).limit(1).get();
            if (!fbCheck.empty) continue;

            // 1. Precise Match: via CPF (calendarEventId)
            let sessionDoc = null;
            if (cpfSessao) {
                const q = await db.collection("sessoes")
                    .where("calendarEventId", "==", cpfSessao)
                    .limit(1).get();
                if (!q.empty) sessionDoc = q.docs[0];
            }

            // 2. Fallback Match: Aluno + Orientador + Session N
            if (!sessionDoc) {
                const q = await db.collection("sessoes")
                    .where("aluno", "==", aluno)
                    .where("orientador", "==", orientador)
                    .where("sessaoN", "==", Number(sessaoN))
                    .limit(1).get();
                if (!q.empty) sessionDoc = q.docs[0];
            }

            // SOAP construction logic (from sync-cli.js)
            const sEng = norm(pick(I.S_ENGAJAMENTO)), sComp = norm(pick(I.S_COMPREENSAO)), sDif = norm(pick(I.S_DIFICULDADE)), sObs = norm(pick(I.S_OBSERVACAO));
            const subParts = [];
            if (sEng) subParts.push(`Engajamento: ${sEng}/5`);
            if (sComp) subParts.push(`Compreensão: ${sComp}/5`);
            if (sDif) subParts.push(`Dificuldade: ${sDif}/5`);
            if (sObs) subParts.push(`Observação: ${sObs}`);
            const subjetivo = subParts.join("\n");

            const oPres = norm(pick(I.O_PRESENCA)), oDur = norm(pick(I.O_DURACAO)), oCum = norm(pick(I.O_CUMPRIU)), oCont = norm(pick(I.O_CONTEUDO)), oSim = norm(pick(I.O_SIMULADOS));
            const objParts = [];
            if (oPres) objParts.push(`Presença: ${oPres}`);
            if (oDur) objParts.push(`Duração (min): ${oDur}`);
            if (oCum) objParts.push(`Cumpriu planejado: ${oCum}`);
            if (oCont) objParts.push(`Conteúdo: ${oCont}`);
            if (oSim) objParts.push(`Simulados/questões: ${oSim}`);
            const objetivo = objParts.join("\n");

            const aEvo = norm(pick(I.A_EVOLUCAO)), aPad = norm(pick(I.A_PADROES)), aNua = norm(pick(I.A_NUANCES)), aAle = norm(pick(I.A_ALERTA));
            const avaParts = [];
            if (aEvo) avaParts.push(`Evolução: ${aEvo}`);
            if (aPad) avaParts.push(`Padrões de erros: ${aPad}`);
            if (aNua) avaParts.push(`Nuances socioemocionais: ${aNua}`);
            if (aAle) avaParts.push(`Alerta pedagógico: ${aAle}`);
            const avaliacao = avaParts.join("\n");

            const pCon = norm(pick(I.P_CONDUTA)), p14 = norm(pick(I.P_PLANO_14D));
            const plaParts = [];
            if (pCon) plaParts.push(`Conduta: ${pCon}`);
            if (p14) plaParts.push(`Plano para os próximos 14 dias: ${p14}`);
            const plano = plaParts.join("\n");

            const mediaArr = [];
            if (answers[I.ARQUIVOS] && answers[I.ARQUIVOS].fileUploadAnswers && answers[I.ARQUIVOS].fileUploadAnswers.answers) {
                const files = answers[I.ARQUIVOS].fileUploadAnswers.answers;
                files.forEach(f => {
                    mediaArr.push({ id: f.fileId, name: f.fileName, url: `https://drive.google.com/file/d/${f.fileId}/view` });
                });
            }

            const feedbackData = {
                enviadoEm: admin.firestore.Timestamp.fromDate(new Date(resp.createTime)),
                orientador,
                aluno,
                sessaoN: String(sessaoN),
                dataHoraSessao: sessionDoc ? sessionDoc.data().dataHora : null,
                idSessao: sessionDoc ? sessionDoc.id : null,
                subjetivo,
                objetivo,
                avaliacao,
                plano,
                anotacoesLivres: norm(pick(I.ANOTACOES_LIVRES)),
                media: JSON.stringify(mediaArr),
                responseId,
                createdAt: admin.firestore.FieldValue.serverTimestamp()
            };

            await db.collection("feedbacks").doc(responseId).set(feedbackData);
            newFeedbacks++;

            if (sessionDoc) {
                await sessionDoc.ref.update({
                    status: "Realizada",
                    feedbackLink: "Feedback sincronizado via Form API",
                    envioFeedback: "Enviado",
                    updatedAt: admin.firestore.FieldValue.serverTimestamp()
                });
                matchedSessions++;
            }
        }

        return NextResponse.json({
            message: `Sincronização concluída. ${newFeedbacks} novos feedbacks, ${matchedSessions} sessões vinculadas.`,
            new: newFeedbacks,
            matched: matchedSessions
        });

    } catch (e) {
        console.error("[API SYNC FEEDBACKS] Error:", e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
