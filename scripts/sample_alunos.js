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
    const q = await db.collection("alunos").limit(10).get();
    console.log("Alunos Sample:");
    q.forEach(doc => {
        console.log(`ID: ${doc.id} | Name: ${doc.data().nome}`);
    });
}

check().catch(console.error);
