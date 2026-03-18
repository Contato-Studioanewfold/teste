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
    const s = await db.collection('sessoes').where('aluno', '==', 'TESTE').get();
    s.forEach(doc => {
       const d = doc.data();
       console.log(doc.id, "=>", d.calendarEventId, "=> dataHora is:", d.dataHora ? d.dataHora.toDate() : "null");
    });
}
run();
