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
    const sessSnap = await db.collection("sessoes").get();
    console.log("Sessions for 11/03/2026 and 12/03/2026:");

    sessSnap.forEach(doc => {
        const d = doc.data();
        const date = d.dataHora?.toDate?.() || null;
        if (date && date.getFullYear() === 2026 && date.getMonth() === 2 && (date.getDate() === 11 || date.getDate() === 12)) {
            console.log(`Date: ${date.toLocaleString("pt-BR")} | Aluno: ${d.aluno} | Status: "${d.status}"`);
        }
    });
}

check().catch(console.error);
