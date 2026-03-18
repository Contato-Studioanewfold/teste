const admin = require("firebase-admin");
require("dotenv").config({ path: ".env.local" });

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

async function check() {
    const snap = await db.collection("users").where("role", "==", "orientador").get();
    snap.forEach(doc => {
        const d = doc.data();
        console.log(`${d.name}: email=${d.email} | telefone=${d.telefone} | chavePix=${d.chavePix}`);
    });

    // Also check bernardo
    const snap2 = await db.collection("users").where("role", "==", "coord").get();
    snap2.forEach(doc => {
        const d = doc.data();
        console.log(`${d.name}: email=${d.email} | telefone=${d.telefone} | chavePix=${d.chavePix}`);
    });
    process.exit(0);
}

check();
