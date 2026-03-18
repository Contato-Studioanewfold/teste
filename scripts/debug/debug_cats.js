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
    const students = ["ANA CLARA MORORÓ", "MARIANA MOURA", "DAVI FIALHO", "SOFIA LEMOS", "MARIA CAROLINA ANDRADE", "MATHEUS MONTE", "ISABELLA PERRUCI", "ALICE SILVEIRA", "VINÍCIUS MATIAS"];

    for (const name of students) {
        const q = await db.collection("alunos").where("nome", "==", name.toUpperCase()).get();
        if (q.empty) {
            console.log(`Aluno: ${name} | NOT FOUND`);
        } else {
            const d = q.docs[0].data();
            console.log(`Aluno: ${name} | Categoria: ${d.categoria || "N/A"}`);
        }
    }
}

check().catch(console.error);
