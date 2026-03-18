const admin = require("firebase-admin");
const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env.local") });

if (!admin.apps.length) admin.initializeApp({ credential: admin.credential.cert({ projectId: process.env.FIREBASE_PROJECT_ID, clientEmail: process.env.FIREBASE_CLIENT_EMAIL, privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n") }) });
const db = admin.firestore();

(async () => {
    console.log("Searching for corrupted sessions...");
    const snap = await db.collection("sessoes").get();

    let deleted = 0;
    const batch = db.batch();

    snap.forEach(doc => {
        const d = doc.data();
        const aluno = d.aluno || "";

        // If the aluno name contains ' E ORIENTADOR' or ' E ORIENTADORA'
        if (aluno.includes(" E ORIENTADOR") || aluno.includes(" E ORIENTADORA")) {
            console.log(`Corrupted Session Found: [${doc.id}] ${aluno}`);
            batch.delete(doc.ref);
            deleted++;
        }
    });

    if (deleted > 0) {
        console.log(`\nDeleting ${deleted} corrupted duplicate sessions...`);
        await batch.commit();
        console.log("✅ Cleanup complete.");
    } else {
        console.log("\nNo corrupted sessions found. Looks clean!");
    }
    process.exit(0);
})();
