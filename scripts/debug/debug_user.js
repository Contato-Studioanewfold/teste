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
    const email = "bernardomansure@gmail.com";
    const doc = await db.collection("users").doc(email).get();
    if (!doc.exists) {
        console.log(`User ${email} NOT FOUND in users collection.`);
    } else {
        console.log(`User: ${email} | Role: ${doc.data().role} | Name: ${doc.data().name}`);
    }
}

check().catch(console.error);
