require("dotenv").config({ path: ".env.local" });
const admin = require("firebase-admin");

if (!admin.apps.length) {
    admin.initializeApp({
        credential: admin.credential.cert({
            projectId: process.env.FIREBASE_PROJECT_ID,
            clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
            privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n"),
        }),
    });
}
const db = admin.firestore();

async function run() {
    // get an arbitrary session ID for ISABELLA PERRUCI
    const snap = await db.collection("sessoes").where("aluno", "==", "ISABELLA PERRUCI").limit(1).get();
    if (snap.empty) {
        console.log("No sessions found");
        return;
    }
    const targetId = snap.docs[0].id;
    console.log("Target ID:", targetId);

    // Call the API endpoint using a mock HTTP request instead of native fetch since auth is required,
    // wait, we can just call the DELETE exported function from route.js directly!
    // But route.js imports Next.js specific things. It's easier to just look at the code execution:
    // Let's copy the code of DELETE here and run it to see if it throws!
    
    // Determine which docs to delete
    let toDelete = [];
    const deleteScope = "all";
    const targetData = snap.docs[0].data();
    const orientadorName = targetData.orientador;
    const alunoName = targetData.aluno;
    const docRef = snap.docs[0].ref;
    
    // Emulate API logic
    const allSnap = await db.collection("sessoes")
        .where("orientador", "==", orientadorName)
        .where("aluno", "==", alunoName)
        .get();
    
    allSnap.forEach(snapDoc => {
        toDelete.push({ id: snapDoc.id, data: snapDoc.data(), ref: snapDoc.ref });
    });
    
    console.log(`Found ${toDelete.length} sessions to delete.`);
}
run();
