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
    const snapshot = await db.collection("sessoes").get();
    let result = [];
    snapshot.forEach(doc => {
        const d = doc.data();
        result.push({
            aluno: d.aluno,
            orientador: d.orientador,
            status: d.status,
            ts: d.dataHora?.toMillis() || 0,
            date: d.dataHora?.toDate().toLocaleString("pt-BR")
        });
    });

    // Sort by Date
    result.sort((a, b) => a.ts - b.ts);

    console.log(`Total sessions: ${result.length}`);
    const now = Date.now();

    console.log("Upcoming Sessions (First 20):");
    const future = result.filter(r => r.ts > now);
    future.slice(0, 20).forEach(r => {
        console.log(`- Aluno: ${r.aluno} | Data: ${r.date} | Status: "${r.status}"`);
    });
}

check().catch(console.error);
