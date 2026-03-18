const admin = require("firebase-admin");
const fs = require("fs");
const { getFinancialMonth } = require("./lib/formatters.js");

function getEnv(key) {
    const envPath = "/Users/bernardomansur/Library/Mobile Documents/com~apple~CloudDocs/BS Method/Códigos/plataforma-bs-method/.env.local";
    const content = fs.readFileSync(envPath, "utf8");
    const lines = content.split("\n");
    for (const line of lines) {
        if (line.startsWith(`${key}=`)) {
            let val = line.substring(key.length + 1).trim();
            if (val.startsWith('"') && val.endsWith('"')) val = val.substring(1, val.length - 1);
            return val.replace(/\\n/g, "\n");
        }
    }
    return null;
}

async function checkMatch() {
    try {
        const serviceAccountKeyRaw = getEnv("GOOGLE_SERVICE_ACCOUNT_KEY");
        let serviceAccount;
        try { serviceAccount = JSON.parse(Buffer.from(serviceAccountKeyRaw, 'base64').toString()); }
        catch (e) { serviceAccount = JSON.parse(serviceAccountKeyRaw); }

        if (!admin.apps.length) admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
        const db = admin.firestore();

        console.log("Fetching pagamentos map...");
        const pagSnap = await db.collection("pagamentos").get();
        const pagMap = {};
        pagSnap.forEach(pDoc => {
            const pd = pDoc.data();
            pagMap[`${pd.mes}||${pd.orientador}`.toUpperCase()] = pd.status;
        });

        console.log("Keys in pagMap:");
        Object.keys(pagMap).slice(0, 5).forEach(k => console.log(k, "->", pagMap[k]));

        console.log("\nChecking some 'Realizada' sessions...");
        const snap = await db.collection("sessoes").where("status", "==", "Realizada").limit(5).get();

        for (const doc of snap.docs) {
            const data = doc.data();
            const mesRef = data.dataHora ? getFinancialMonth(data.dataHora.toDate()) : "NO_DATE";
            const pagKey = `${mesRef}||${data.orientador}`.toUpperCase();
            console.log(`\nSession [${doc.id}]:`);
            console.log(`Aluno: ${data.aluno}`);
            console.log(`Orientador: ${data.orientador}`);
            console.log(`DataHora: ${data.dataHora ? data.dataHora.toDate().toISOString() : "null"}`);
            console.log(`Generated Key: ${pagKey}`);
            console.log(`Match in pagMap? ${pagMap[pagKey]}`);
        }
    } catch (e) { console.error(e); }
}
checkMatch();
