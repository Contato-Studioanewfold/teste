const admin = require("firebase-admin");
const serviceAccount = require("./bs-method-d67e2-firebase-adminsdk-fbsvc-376fe22f99.json");

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
  });
}
const db = admin.firestore();

async function run() {
    const snap = await db.collection("feedbacks").where("aluno", "==", "Aluno TESTE").get();
    console.log(`Found ${snap.size} feedbacks for Aluno TESTE.`);
    snap.forEach(doc => {
        console.log("ID:", doc.id);
        console.log("Data:", doc.data());
    });
}
run();
