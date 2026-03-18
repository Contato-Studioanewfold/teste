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
    console.log("Current Time:", now, new Date(now).toLocaleString("pt-BR"));

    const sessSnap = await db.collection("sessoes").get();

    const results = [];
    sessSnap.forEach(doc => {
        const d = doc.data();
        const ts = d.dataHora?.toMillis?.() || 0;
        const date = d.dataHora?.toDate?.() || null;

        // Filter for March 2026
        if (date && date.getMonth() === 2 && date.getFullYear() === 2026) {
            results.push({
                id: doc.id,
                aluno: d.aluno,
                status: d.status,
                dataHora: date.toLocaleString("pt-BR"),
                ts,
                isFuture: ts > now
            });
        }
    });

    results.sort((a, b) => a.ts - b.ts);
    results.forEach(r => {
        console.log(`[${r.status}] [${r.isFuture ? "FUTURA" : "PASSADA"}] Aluno: ${r.aluno} | Data: ${r.dataHora}`);
    });
}

check().catch(console.error);
