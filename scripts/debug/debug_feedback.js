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
    const sessSnap = await db.collection("sessoes")
        .where("aluno", "==", "ALANA SAMPAIO")
        .limit(5)
        .get();

    console.log("Sessions for ALANA SAMPAIO:");
    sessSnap.forEach(doc => {
        const d = doc.data();
        console.log(`ID: ${doc.id} | Status: ${d.status} | feedbackLink: "${d.feedbackLink}" | envioFeedback: "${d.envioFeedback}" | feedback: "${d.feedback}"`);
    });
}

check().catch(console.error);
