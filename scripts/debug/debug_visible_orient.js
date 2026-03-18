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
    const students = ["ISABELLA PERRUCI", "ALICE SILVEIRA", "VINÍCIUS MATIAS"];
    for (const name of students) {
        const q = await db.collection("sessoes").where("aluno", "==", name).get();
        q.forEach(doc => {
            const d = doc.data();
            console.log(`Aluno: ${d.aluno} | Orientador: ${d.orientador} | Data: ${d.dataHora?.toDate().toLocaleString()}`);
        });
    }
}

check().catch(console.error);
