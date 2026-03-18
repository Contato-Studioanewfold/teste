require("dotenv").config({ path: ".env.local" });
const admin = require("firebase-admin");
const { google } = require("googleapis");

const pk = process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n");
if (!admin.apps.length) {
    admin.initializeApp({
        credential: admin.credential.cert({
            projectId: process.env.FIREBASE_PROJECT_ID,
            clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
            privateKey: pk
        }),
    });
}
const db = admin.firestore();

const auth = new google.auth.GoogleAuth({
    credentials: { client_email: process.env.FIREBASE_CLIENT_EMAIL, private_key: pk },
    scopes: ["https://www.googleapis.com/auth/forms.responses.readonly"]
});
const forms = google.forms({ version: "v1", auth });
const FORM_ID = "1a5VzByAdMOn5Lv3YbjkeSolvjsTfnOPC9ds9zfnnjLc";

const I = {
    ID_SESSAO: "75b73be2",
    ALUNO: "03c0e684",
    ORIENTADOR: "2513664d",
    SESSAO_N: "675ecdc3",
    DATA_HORA: "447c120d",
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

async function run() {
    console.log("[SYNC] Starting Google Forms sync...");
    try {
        let pageToken = undefined;
        let allResponses = [];
        do {
            const res = await forms.forms.responses.list({ formId: FORM_ID, pageToken, pageSize: 50 });
            if (res.data.responses) allResponses = allResponses.concat(res.data.responses);
            pageToken = res.data.nextPageToken;
        } while (pageToken);

        console.log(`[SYNC] Found ${allResponses.length} total responses in Google Form.`);

        const sessSnap = await db.collection("sessoes").get();
        const sessMap = new Map();
        sessSnap.forEach(d => {
            const data = d.data();
            const key = `${up(data.aluno)}|||${up(data.orientador)}|||${data.sessaoN}`;
            sessMap.set(key, { id: d.id, ...data });
        });

        const batch = db.batch();
        let batchCount = 0;
        let processed = 0, linked = 0, noSession = 0;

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
            const dataHoraSessao = pick(I.DATA_HORA) || "";

            if (!aluno || !orientador || !sessaoN) continue;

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

            const anotacoesLivres = norm(pick(I.ANOTACOES_LIVRES));
            
            let filesData = [];
            if (answers[I.ARQUIVOS] && answers[I.ARQUIVOS].fileUploadAnswers && answers[I.ARQUIVOS].fileUploadAnswers.answers) {
                filesData = answers[I.ARQUIVOS].fileUploadAnswers.answers;
            }
            const mediaObj = filesData.map(f => ({ 
                id: f.fileId, 
                url: `https://drive.google.com/file/d/${f.fileId}/view`,
                name: f.fileName 
            }));
            const media = JSON.stringify(mediaObj);

            const compositeKey = `${aluno}|||${orientador}|||${sessaoN}`;
            const sess = sessMap.get(compositeKey);

            let idSessao = "";
            let dataHoraFinal = dataHoraSessao;
            
            if (sess) {
                idSessao = sess.id;
                dataHoraFinal = sess.dataHora || dataHoraSessao;
                const sessRef = db.collection("sessoes").doc(sess.id);
                batch.update(sessRef, {
                    status: "Realizada",
                    feedbackLink: "Feedback enviado",
                    envioFeedback: "Enviado",
                    updatedAt: admin.firestore.FieldValue.serverTimestamp()
                });
                linked++;
            } else {
                noSession++;
            }

            const responseId = `forms_${resp.responseId}`;
            const fbRef = db.collection("feedbacks").doc(responseId);
            const tsDate = new Date(resp.createTime);
            batch.set(fbRef, {
                enviadoEm: admin.firestore.Timestamp.fromDate(tsDate),
                orientador,
                aluno,
                sessaoN: String(sessaoN),
                dataHoraSessao: dataHoraFinal,
                idSessao,
                subjetivo,
                objetivo,
                avaliacao,
                plano,
                anotacoesLivres,
                media,
                responseId,
                updatedAt: admin.firestore.FieldValue.serverTimestamp()
            }, { merge: true });
            
            batchCount += (sess ? 2 : 1);

            if (batchCount >= 400) {
                await batch.commit();
                batchCount = 0;
            }
            processed++;
        }

        if (batchCount > 0) {
            await batch.commit();
        }

        console.log(`[SYNC] Done! Processed ${processed} form responses. Linked to sessions: ${linked}. Unlinked (No session found): ${noSession}`);

    } catch (e) {
        console.error("[SYNC] Fatal error:", e);
        process.exit(1);
    }
}

run();
