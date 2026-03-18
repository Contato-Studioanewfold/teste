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
    const q = await db.collection("alunos").where("categoria", "in", ["BS CLASSIC", "BS CONSULT"]).get();
    console.log(`Found ${q.size} classic/consult students:`);
    q.forEach(doc => {
        console.log(`- ${doc.data().nome} (${doc.data().categoria})`);
    });
}

check().catch(console.error);
