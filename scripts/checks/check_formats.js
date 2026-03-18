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
    const all = await db.collection("sessoes").get();
    console.log("Checking session data formats...");
    let strings = 0;
    all.forEach(doc => {
        const d = doc.data();
        if (typeof d.dataHora === "string") {
            strings++;
            const date = d.dataHora;
            const aluno = d.aluno;
            if (date.includes("/03/2026")) {
                console.log(`[STRING DATE] Aluno: ${aluno} | Data: ${date}`);
            }
        }
    });
    console.log(`Total sessions with string dataHora: ${strings}`);
}

check().catch(console.error);
