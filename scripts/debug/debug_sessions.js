const admin = require("firebase-admin");
const dotenv = require("dotenv");
dotenv.config({ path: ".env.local" });

if (!admin.apps.length) {
    const privateKey = process.env.FIREBASE_PRIVATE_KEY ? process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n') : null;
    admin.initializeApp({
        credential: admin.credential.cert({
            projectId: process.env.FIREBASE_PROJECT_ID,
            clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
            privateKey: privateKey
        })
    });
}
const db = admin.firestore();

async function check() {
    const now = Date.now();
    console.log("Current Time (Local MS):", now);
    console.log("Current Date:", new Date().toLocaleString());

    // 1. Get all students and their categories
    const alunosSnap = await db.collection("alunos").get();
    const catMap = {};
    alunosSnap.forEach(doc => {
        const d = doc.data();
        catMap[doc.id.toUpperCase()] = d.categoria || "N/A";
    });

    // 2. Get all pending sessions
    const sessSnap = await db.collection("sessoes")
        .where("status", "==", "Pendente")
        .get();

    console.log("\nPending Sessions Found:", sessSnap.size);
    const results = [];
    sessSnap.forEach(doc => {
        const d = doc.data();
        const ts = d.dataHora?.toMillis() || 0;
        const dateObj = d.dataHora?.toDate();
        results.push({
            id: doc.id,
            aluno: d.aluno,
            dataHoraStr: d.dataHoraStr || "N/A",
            dateActual: dateObj ? dateObj.toLocaleString("pt-BR") : "N/A",
            ts,
            isFuture: ts > now,
            category: catMap[d.aluno?.toUpperCase()] || "DESCONHECIDO"
        });
    });

    // Sort by Date
    results.sort((a, b) => a.ts - b.ts);

    results.forEach(r => {
        console.log(`[${r.isFuture ? "FUTURA" : "PASSADA"}] Aluno: ${r.aluno} | Data: ${r.dateActual} | TS: ${r.ts} | Cat: ${r.category}`);
    });
}

check().catch(console.error);
