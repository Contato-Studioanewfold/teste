const admin = require('firebase-admin');
require('dotenv').config({ path: '.env.local' });
if (!admin.apps.length) {
    admin.initializeApp({
        credential: admin.credential.cert({
            projectId: process.env.FIREBASE_PROJECT_ID,
            clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
            privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
        }),
    });
}
const db = admin.firestore();
async function run() {
    console.log("Fetching sessoes where aluno == 'TESTE'...");
    const s = await db.collection('sessoes').where('aluno', '==', 'TESTE').get();
    s.forEach(doc => {
        console.log("Sessao Data:", JSON.stringify(doc.data(), null, 2));
    });

    console.log("Fetching Bernardo Mansur user data...");
    const b = await db.collection('users').where('name', '==', 'BERNARDO MANSUR').get();
    b.forEach(doc => {
        console.log("User Data:", JSON.stringify(doc.data(), null, 2));
    });
}
run();
