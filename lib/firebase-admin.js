import admin from "firebase-admin";

if (!admin.apps.length) {
    try {
        admin.initializeApp({
            credential: admin.credential.cert({
                projectId: process.env.FIREBASE_PROJECT_ID,
                clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
                // Handle private key newlines correctly
                privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
            }),
            storageBucket: process.env.FIREBASE_STORAGE_BUCKET || `${process.env.FIREBASE_PROJECT_ID}.firebasestorage.app`,
        });
        console.log("[FIREBASE] Initialized successfully");
    } catch (error) {
        console.error("[FIREBASE] Initialization error:", error.stack);
    }
}

export const db = admin.firestore();

// Lazy storage getter — only called when upload is needed
let _bucket = null;
export function getStorage() {
    if (!_bucket) {
        _bucket = admin.storage().bucket();
    }
    return _bucket;
}

export default admin;
