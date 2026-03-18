const admin = require('firebase-admin');
const serviceAccount = require('./bs-method-d67e2-firebase-adminsdk-fbsvc-376fe22f99.json'); // your admin json

if (!admin.apps.length) {
    admin.initializeApp({
        credential: admin.credential.cert(serviceAccount)
    });
}

const db = admin.firestore();

async function restoreAdmin() {
    try {
        const email = "bernardomansure@gmail.com";
        const docRef = db.collection('users').doc(email);

        await docRef.set({
            role: "coord"
        }, { merge: true });

        console.log(`Successfully restored coord role to ${email}`);
        process.exit(0);
    } catch (e) {
        console.error("Error restoring:", e);
        process.exit(1);
    }
}

restoreAdmin();
