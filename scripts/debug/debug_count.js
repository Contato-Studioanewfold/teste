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
    const snap = await db.collection("sessoes").where("status", "in", ["Pendente", "", null]).get();
    // Wait, Firestore "in" doesn't support null/empty in a single call easily if they don't exist.
    // Better fetch all and count in JS.
    const all = await db.collection("sessoes").get();
    let count = 0;
    all.forEach(doc => {
        const s = doc.data().status;
        if (!s || s === "Pendente") count++;
    });
    console.log(`Total Pending/Empty Sessions: ${count}`);
}

check().catch(console.error);
