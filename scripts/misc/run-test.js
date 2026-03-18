require("dotenv").config({ path: ".env.local" });
const admin = require("firebase-admin");
const http = require("http");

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
    const snap = await db.collection("sessoes").where("aluno", "==", "ISABELLA PERRUCI").limit(1).get();
    if (snap.empty) {
        console.log("No sessions found");
        return;
    }
    const targetId = snap.docs[0].id;
    console.log("Target ID:", targetId);

    const data = JSON.stringify({ id: targetId, deleteScope: "all" });

    const options = {
        hostname: "localhost",
        port: 3000,
        path: "/api/sessoes",
        method: "DELETE",
        headers: {
            "Content-Type": "application/json",
            "Content-Length": data.length,
        },
    };

    const req = http.request(options, (res) => {
        let responseBody = "";
        res.on("data", (chunk) => { responseBody += chunk; });
        res.on("end", () => {
            console.log(`Status: ${res.statusCode}`);
            console.log(`Body: ${responseBody}`);
        });
    });

    req.on("error", (error) => {
        console.error(`Request error: ${error.message}`);
    });

    req.write(data);
    req.end();
}
run();
