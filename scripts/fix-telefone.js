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
    const snap = await db.collection("users").get();
    let count = 0;
    const batch = db.batch();

    snap.forEach(doc => {
        const d = doc.data();
        // If telefone is identical to email, wipe it
        if (d.telefone && d.telefone.toLowerCase() === d.email.toLowerCase()) {
            console.log(`Fixing duplicated telefone for ${d.name} (${d.email})`);
            batch.update(doc.ref, { telefone: null });
            count++;
        }
    });

    if (count > 0) {
        await batch.commit();
        console.log(`✅ Fixed ${count} users.`);
    } else {
        console.log("Nothing to fix.");
    }
    process.exit(0);
}

check();
