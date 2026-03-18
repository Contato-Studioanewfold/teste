const { google } = require("googleapis");
const admin = require("firebase-admin");
require("dotenv").config({ path: ".env.local" });

// 1. Firebase Setup
if (!admin.apps.length) {
    admin.initializeApp({
        credential: admin.credential.cert({
            projectId: process.env.FIREBASE_PROJECT_ID,
            clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
            privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
        }),
    });
}
const db = admin.firestore();

// 2. Google Sheets Setup
let decodedKey;
try {
    decodedKey = Buffer.from(process.env.GOOGLE_SERVICE_ACCOUNT_KEY, 'base64').toString('utf-8');
    decodedKey = JSON.parse(decodedKey);
} catch (e) {
    console.error("Failed to decode GOOGLE_SERVICE_ACCOUNT_KEY");
    process.exit(1);
}

const auth = new google.auth.GoogleAuth({ credentials: decodedKey, scopes: ["https://www.googleapis.com/auth/spreadsheets"] });
const sheets = google.sheets({ version: "v4", auth });
const SHEET_ID = process.env.GOOGLE_SHEET_ID;

const norm = (v) => String(v ?? "").trim();

/** Helper: convert anything to a JS Date */
function toDate(v) {
    if (!v) return null;
    if (v instanceof Date) return isNaN(v.getTime()) ? null : v;
    let d = null;
    const numV = Number(v);
    if (!isNaN(numV) && numV > 40000 && !String(v).includes("/") && !String(v).includes("-")) {
        d = new Date(Math.round((numV - 25569) * 86400 * 1000));
    } else if (String(v).includes("/")) {
        const m = String(v).match(/(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
        if (m) {
            const [, dd, mm, yyyy, hh, min, ss] = m;
            d = new Date(Date.UTC(Number(yyyy), Number(mm) - 1, Number(dd), Number(hh || 0), Number(min || 0), Number(ss || 0)));
        }
    }
    if (!d || isNaN(d.getTime())) d = new Date(v);
    return (d && !isNaN(d.getTime())) ? d : null;
}

async function clearCollection(name) {
    const snap = await db.collection(name).get();
    const batch = db.batch();
    snap.forEach(doc => batch.delete(doc.ref));
    await batch.commit();
    console.log(`🧹 Cleared ${name}`);
}

async function migrate() {
    console.log("🚀 Starting Massive Migration to Firebase...");

    // Clear existing data
    await clearCollection("users");
    await clearCollection("alunos");
    await clearCollection("sessoes");
    await clearCollection("pagamentos");
    await clearCollection("tarifas");
    await clearCollection("feedbacks");

    // --- USERS (Orientadores + Admins) ---
    console.log("Reading ORIENTADORES and CALENDARIOS...");
    const orientRows = (await sheets.spreadsheets.values.get({ spreadsheetId: SHEET_ID, range: "ORIENTADORES!A2:P" })).data.values || [];
    const calRows = (await sheets.spreadsheets.values.get({ spreadsheetId: SHEET_ID, range: "CALENDARIOS!A2:C" })).data.values || [];

    const calData = {};
    calRows.forEach(r => {
        if (r[2]) {
            calData[norm(r[2]).toLowerCase()] = {
                name: norm(r[1]).toUpperCase(),
                calendarId: norm(r[0])
            };
        }
    });

    const pagData = (await sheets.spreadsheets.values.get({ spreadsheetId: SHEET_ID, range: "PAGAMENTOS!M2:N" })).data.values || [];
    const pixMap = {};
    pagData.forEach(r => {
        if (r[0]) pixMap[norm(r[0]).toUpperCase()] = norm(r[1]);
    });

    const userBatch = db.batch();
    const adminEmails = (process.env.ADMIN_EMAILS || "").split(",").map(e => e.trim().toLowerCase());

    orientRows.forEach(r => {
        const email = norm(r[1]).toLowerCase();
        if (!email) return;
        const extra = calData[email] || {};
        const name = extra.name || norm(r[0]).toUpperCase();

        userBatch.set(db.collection("users").doc(email), {
            name: name,
            email: email,
            calendarId: extra.calendarId || null,
            role: adminEmails.includes(email) ? "coord" : "orientador",
            passwordHash: r[15] || null,
            telefone: norm(r[1]) || null,
            chavePix: pixMap[name] || null,
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });
    });

    adminEmails.forEach(email => {
        if (email) {
            userBatch.set(db.collection("users").doc(email), {
                email: email,
                role: "coord",
                updatedAt: admin.firestore.FieldValue.serverTimestamp()
            }, { merge: true });
        }
    });
    await userBatch.commit();
    console.log("✅ Users migrated.");

    // --- ALUNOS ---
    console.log("Reading ALUNOS...");
    const alunoRows = (await sheets.spreadsheets.values.get({ spreadsheetId: SHEET_ID, range: "ALUNOS!A2:J" })).data.values || [];
    const alunoBatch = db.batch();
    alunoRows.forEach(r => {
        const nome = norm(r[1]).toUpperCase();
        if (!nome) return;
        const ref = db.collection("alunos").doc();
        alunoBatch.set(ref, {
            nome: nome,
            etapa: norm(r[2]),
            email: norm(r[3]).toLowerCase(),
            telefone: norm(r[4]),
            status: norm(r[5]) || "Ativo",
            orientador: norm(r[6]).toUpperCase(),
            categoria: norm(r[9]).toUpperCase(),
            createdAt: admin.firestore.FieldValue.serverTimestamp()
        });
    });
    await alunoBatch.commit();
    console.log("✅ Alunos migrated.");

    // --- SESSOES ---
    console.log("Reading CONTROLE DE SESSÕES...");
    const sessRows = (await sheets.spreadsheets.values.get({ spreadsheetId: SHEET_ID, range: "'CONTROLE DE SESSÕES'!A2:H" })).data.values || [];
    for (let i = 0; i < sessRows.length; i += 500) {
        const chunk = sessRows.slice(i, i + 500);
        const batch = db.batch();
        chunk.forEach(r => {
            const aluno = norm(r[1]).toUpperCase();
            if (!aluno) return;
            const ref = db.collection("sessoes").doc();
            const dateObj = toDate(r[4]);
            batch.set(ref, {
                aluno: aluno,
                orientador: norm(r[2]).toUpperCase(),
                sessaoN: norm(r[3]),
                dataHora: dateObj ? admin.firestore.Timestamp.fromDate(dateObj) : null,
                status: norm(r[5]),
                feedbackLink: norm(r[7]),
                migratedFromSheet: true
            });
        });
        await batch.commit();
        console.log(`   Processed ${i + chunk.length} sessions...`);
    }
    console.log("✅ Sessions migrated.");

    // --- PAGAMENTOS ---
    console.log("Reading PAGAMENTOS...");
    const pagRows = (await sheets.spreadsheets.values.get({ spreadsheetId: SHEET_ID, range: "PAGAMENTOS!A2:E" })).data.values || [];
    const pagBatch = db.batch();
    pagRows.forEach(r => {
        if (r[0] && r[1]) {
            const docId = `${norm(r[0]).replace("/", "-")}--${norm(r[1])}`.replace(/\s+/g, "_");
            pagBatch.set(db.collection("pagamentos").doc(docId), {
                mes: norm(r[0]),
                orientador: norm(r[1]).toUpperCase(),
                nSessoes: parseInt(r[2]) || 0,
                valor: parseFloat(String(r[3] || "0").replace(",", ".")) || 0,
                status: norm(r[4]) || "Pendente",
                updatedAt: admin.firestore.FieldValue.serverTimestamp()
            });
        }
    });
    await pagBatch.commit();
    console.log("✅ Pagamentos migrated.");

    // --- FEEDBACKS ---
    console.log("Reading CONTROLE_MAPA...");
    const mapaRows = (await sheets.spreadsheets.values.get({ spreadsheetId: SHEET_ID, range: "CONTROLE_MAPA!A2:D" })).data.values || [];
    const childIds = [...new Set(mapaRows.map(r => norm(r[3])).filter(Boolean))];

    for (const childId of childIds) {
        try {
            const feedRows = (await sheets.spreadsheets.values.get({ spreadsheetId: childId, range: "Feedbacks_DB!A2:N" })).data.values || [];
            if (feedRows.length === 0) continue;
            console.log(`   - Migrating ${feedRows.length} feedbacks from ${childId}...`);
            const feedBatch = db.batch();
            feedRows.forEach(r => {
                const responseId = norm(r[13]) || `mig_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
                const dHora = toDate(r[4]);
                const dEnv = toDate(r[0]);
                feedBatch.set(db.collection("feedbacks").doc(responseId), {
                    enviadoEm: dEnv ? admin.firestore.Timestamp.fromDate(dEnv) : admin.firestore.FieldValue.serverTimestamp(),
                    orientador: norm(r[1]).toUpperCase(),
                    aluno: norm(r[2]).toUpperCase(),
                    sessaoN: r[3] || null,
                    dataHoraSessao: dHora ? admin.firestore.Timestamp.fromDate(dHora) : null,
                    idSessao: norm(r[5]) || null,
                    subjetivo: norm(r[6]),
                    objetivo: norm(r[7]),
                    avaliacao: norm(r[8]),
                    plano: norm(r[9]),
                    anotacoesLivres: norm(r[10]),
                    media: norm(r[11]),
                    responseId: responseId,
                    childId: childId,
                    updatedAt: admin.firestore.FieldValue.serverTimestamp()
                });
            });
            await feedBatch.commit();
        } catch (e) {
            console.warn(`   ⚠️  Failed to migrate feedbacks from ${childId}: ${e.message}`);
        }
    }
    console.log("✅ Feedbacks migrated.");

    // --- ALTERACOES ---
    console.log("Reading ALTERAÇÕES DA AGENDA...");
    const altRows = (await sheets.spreadsheets.values.get({ spreadsheetId: SHEET_ID, range: "'ALTERAÇÕES DA AGENDA'!A2:G" })).data.values || [];
    const altBatch = db.batch();
    altRows.forEach(r => {
        if (r[1]) {
            const ref = db.collection("alteracoes").doc();
            altBatch.set(ref, {
                dataRegistro: r[0] || "",
                status: norm(r[1]),
                aluno: norm(r[2]).toUpperCase(),
                orientador: norm(r[3]).toUpperCase(),
                sessaoN: norm(r[4]),
                dataOriginal: r[5] || "",
                dataNovo: r[6] || "",
                createdAt: admin.firestore.FieldValue.serverTimestamp()
            });
        }
    });
    await altBatch.commit();
    console.log("✅ Alterações migrated.");

    // --- TARIFAS ---
    console.log("Reading TARIFAS...");
    const tarifRows = (await sheets.spreadsheets.values.get({ spreadsheetId: SHEET_ID, range: "TARIFAS!A2:B" })).data.values || [];
    const tarifBatch = db.batch();
    tarifRows.forEach(r => {
        if (r[0]) {
            const cat = norm(r[0]).toUpperCase();
            tarifBatch.set(db.collection("tarifas").doc(cat), {
                categoria: cat,
                valor: parseFloat(r[1]) || 0,
                updatedAt: admin.firestore.FieldValue.serverTimestamp()
            });
        }
    });
    await tarifBatch.commit();
    console.log("✅ Tarifas migrated.");

    console.log("\n✨ MIGRATION FINISHED SUCCESSFULLY! ✨");
}

migrate().catch(err => {
    console.error("❌ Migration failed:", err);
    process.exit(1);
});
