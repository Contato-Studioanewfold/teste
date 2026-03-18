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

async function simulate() {
    let q = db.collection("sessoes");
    const snapshot = await q.get();
    let result = [];

    // Simulate Coord logic (no orientador filter)
    snapshot.forEach(doc => {
        const data = doc.data();
        const tsMillis = data.dataHora?.toMillis() || 0;
        result.push({
            id: doc.id,
            aluno: data.aluno,
            orientador: data.orientador,
            status: data.status,
            ts: tsMillis,
            date: data.dataHora?.toDate()
        });
    });

    console.log(`Total sessions returned by API: ${result.length}`);

    // Check for Sofia Lemos on 12/03
    const sofia = result.find(r => r.aluno === "SOFIA LEMOS" && r.date && r.date.getDate() === 12 && r.date.getMonth() === 2);
    if (sofia) {
        console.log("Sofia Lemos found in API result:", sofia);
    } else {
        console.log("Sofia Lemos NOT found in API result for 12/03.");
    }

    // Check Isabella Perruci on 11/03
    const isabella = result.find(r => r.aluno === "ISABELLA PERRUCI" && r.date && r.date.getDate() === 11 && r.date.getMonth() === 2);
    if (isabella) {
        console.log("Isabella Perruci found in API result:", isabella);
    }

    // Sessions on 09/03 (Tomorrow)
    const tomorrow = result.filter(r => r.date && r.date.getDate() === 9 && r.date.getMonth() === 2);
    console.log(`Sessions on 09/03: ${tomorrow.length}`);
    tomorrow.forEach(t => console.log(`- ${t.aluno} (${t.status})`));
}

simulate().catch(console.error);
