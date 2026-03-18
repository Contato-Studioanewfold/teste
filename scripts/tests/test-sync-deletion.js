require("dotenv").config({ path: ".env.local" });
const admin = require("firebase-admin");

if (!admin.apps.length) {
    admin.initializeApp({
        credential: admin.credential.cert({
            projectId: process.env.FIREBASE_PROJECT_ID,
            clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
            privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n"),
        }),
    });
}
const db = admin.firestore();

async function run() {
    const snap = await db.collection("sessoes").where("aluno", "==", "ISABELLA PERRUCI").get();
    console.log(`Found ${snap.size} sessions for Isabella Perruci in Firestore`);
    snap.forEach(doc => {
        console.log(`- ${doc.id}: ${doc.data().calendarEventId}`);
    });
}
run();
