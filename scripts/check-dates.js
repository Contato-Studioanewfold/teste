const admin = require("firebase-admin");
const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env.local") });
if (!admin.apps.length) admin.initializeApp({ credential: admin.credential.cert({ projectId: process.env.FIREBASE_PROJECT_ID, clientEmail: process.env.FIREBASE_CLIENT_EMAIL, privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n") }) });
const db = admin.firestore();

(async () => {
    // Check user
    const userDoc = await db.collection("users").doc("bernardomansure@gmail.com").get();
    console.log("User:", JSON.stringify(userDoc.data(), null, 2));

    // Check aluno TESTE
    const alunoSnap = await db.collection("alunos").where("nome", "==", "TESTE").get();
    if (alunoSnap.empty) console.log("Aluno TESTE: NOT FOUND");
    else alunoSnap.forEach(d => console.log("Aluno TESTE:", JSON.stringify(d.data(), null, 2)));

    // Check latest sessions
    const sessSnap = await db.collection("sessoes").orderBy("createdAt", "desc").limit(3).get();
    sessSnap.forEach(d => {
        const data = d.data();
        console.log("Recent session:", d.id, "aluno:", data.aluno, "calEventId:", data.calendarEventId, "linkSala:", data.linkSala);
    });

    process.exit(0);
})();
