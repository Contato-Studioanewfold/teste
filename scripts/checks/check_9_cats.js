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
    const names = ["LÍVIA TORQUATO", "ANA JÚLIA MAIA", "CIBELE GODEIRO", "LETÍCIA LIBERATO", "OLÍVIA PACHÊCO"];
    for (const name of names) {
        const q = await db.collection("alunos").where("nome", "==", name).get();
        if (q.empty) {
            console.log(`${name}: NOT FOUND`);
        } else {
            console.log(`${name}: ${q.docs[0].data().categoria}`);
        }
    }
}

check().catch(console.error);
