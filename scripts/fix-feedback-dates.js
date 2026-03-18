/**
 * Fix dataHoraSessao in feedbacks by matching to sessoes by aluno + sessaoN.
 * This corrects dates that were incorrectly parsed (DD/MM vs MM/DD swap).
 * 
 * Run:  node scripts/fix-feedback-dates.js
 */

const admin = require("firebase-admin");
const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env.local") });

const serviceAccount = {
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
};

if (!admin.apps.length) {
    admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
}

const db = admin.firestore();

async function fixDates() {
    console.log("🔄 Fetching all sessions...");
    const sessSnap = await db.collection("sessoes").get();

    // Build lookup: "ALUNO|SESSAON" -> session dataHora
    const sessLookup = {};
    sessSnap.forEach(doc => {
        const d = doc.data();
        const key = `${(d.aluno || "").toUpperCase()}|${d.sessaoN || ""}`;
        if (d.dataHora) {
            // If multiple sessions, keep the one from this doc id
            sessLookup[key] = d.dataHora;
            // Also store by doc.id
            sessLookup[doc.id] = d.dataHora;
        }
    });
    console.log(`   Built lookup with ${Object.keys(sessLookup).length} entries.`);

    console.log("🔄 Fetching all feedbacks...");
    const fbSnap = await db.collection("feedbacks").get();
    console.log(`   Found ${fbSnap.size} feedbacks.`);

    let fixed = 0, skipped = 0, noMatch = 0;

    for (const doc of fbSnap.docs) {
        const data = doc.data();
        const aluno = (data.aluno || "").toUpperCase();
        const sessaoN = data.sessaoN || "";
        const key = `${aluno}|${sessaoN}`;

        // Try to find session by aluno+sessaoN, or by idSessao
        const correctTs = sessLookup[key] || sessLookup[data.idSessao];
        if (!correctTs) {
            noMatch++;
            console.log(`  ⚠️  No session match: ${doc.id} (${aluno} S${sessaoN})`);
            continue;
        }

        const correctDate = correctTs.toDate();
        const currentDate = data.dataHoraSessao?.toDate?.();

        if (currentDate && currentDate.getTime() === correctDate.getTime()) {
            skipped++;
            continue;
        }

        // Fix the date
        await doc.ref.update({ dataHoraSessao: correctTs });
        fixed++;
        const oldStr = currentDate ? currentDate.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "N/A";
        const newStr = correctDate.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
        console.log(`  ✅ ${aluno} S${sessaoN}: ${oldStr} → ${newStr}`);
    }

    console.log(`\n🏁 Done! Fixed: ${fixed}, OK: ${skipped}, No match: ${noMatch}`);
    process.exit(0);
}

fixDates().catch(e => { console.error("❌ Error:", e); process.exit(1); });
