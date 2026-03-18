const { google } = require("googleapis");
const admin = require("firebase-admin");
const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env.local") });

if (!admin.apps.length) admin.initializeApp({ credential: admin.credential.cert({ projectId: process.env.FIREBASE_PROJECT_ID, clientEmail: process.env.FIREBASE_CLIENT_EMAIL, privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n") }) });
const db = admin.firestore();

const keyBase64 = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;
const key = JSON.parse(Buffer.from(keyBase64, "base64").toString("utf-8"));
const auth = new google.auth.GoogleAuth({ credentials: key, scopes: ["https://www.googleapis.com/auth/calendar"] });
const calendar = google.calendar({ version: "v3", auth });

function toTitleCase(str) {
    return (str || "").toLowerCase().replace(/(?:^|\s)\S/g, c => c.toUpperCase());
}

(async () => {
    const usersSnap = await db.collection("users").get();
    const cals = [];
    usersSnap.forEach(u => {
        const data = u.data();
        if (data.name && data.calendarId) cals.push({ name: data.name.toUpperCase(), id: data.calendarId });
    });

    console.log(`Searching across ${cals.length} calendars for straggler titles...`);

    let totalFixed = 0;

    for (const cal of cals) {
        console.log(`[${cal.name}] Fetching events...`);
        let pageToken = null;
        do {
            try {
                const res = await calendar.events.list({
                    calendarId: cal.id,
                    maxResults: 250,
                    singleEvents: true,
                    pageToken,
                    showDeleted: false,
                    timeMin: "2025-01-01T00:00:00Z"
                });

                for (const evt of res.data.items || []) {
                    const title = evt.summary || "";

                    if (title.toLowerCase().startsWith("sessão") || title.toLowerCase().startsWith("sessao")) {
                        // Check if it strictly matches exactly the target format:
                        // "Sessão N - Aluno(a) NAME e Orientador(a) NAME."
                        // We do a manual breakdown

                        // Extract number
                        const matchNum = title.match(/^Sess[aã]o(?:\s+(\d+))?\s*-\s*/i);
                        if (!matchNum) continue;
                        const num = matchNum[1] || "";

                        let rest = title.substring(matchNum[0].length).trim(); // "Aluno Vinícius Matias e Orientador Bernardo Mansur."

                        // Remove all possible "Aluno", "Aluna", "Aluno(a)" prefixes
                        rest = rest.replace(/^(Aluno\(a\)|Aluno|Aluna|Alunos\(a\)|Alunos)\s+/i, ""); // "Vinícius Matias e Orientador Bernardo Mansur."

                        // Split by "e Orientador" (case insensitive)
                        const splitRegex = /\s+e\s+(Orientador\(a\)|Orientador|Orientadora)\s+/i;
                        const parts = rest.split(splitRegex);
                        // parts[0] = "Vinícius Matias"
                        // parts[2] = "Bernardo Mansur."

                        let alunoName, oriName;
                        if (parts.length >= 3) {
                            alunoName = parts[0].trim();
                            oriName = parts[2].trim().replace(/\.$/, ""); // remove trailing dot
                        } else {
                            // No orientador found?
                            alunoName = rest.trim().replace(/\.$/, "");
                            oriName = cal.name;
                        }

                        alunoName = toTitleCase(alunoName);
                        oriName = toTitleCase(oriName);

                        const expectedTitle = `Sessão ${num} - Aluno(a) ${alunoName} e Orientador(a) ${oriName}.`.replace("Sessão  -", "Sessão -");

                        if (title !== expectedTitle) {
                            try {
                                await calendar.events.patch({
                                    calendarId: cal.id,
                                    eventId: evt.id,
                                    requestBody: { summary: expectedTitle },
                                    sendUpdates: "none"
                                });
                                console.log(`   ✅ Renamed: "${title}" -> "${expectedTitle}"`);
                                totalFixed++;
                            } catch (e) {
                                console.log(`   ❌ Failed: ${e.message}`);
                            }
                        }
                    }
                }
                pageToken = res.data.nextPageToken;
            } catch (err) {
                pageToken = null;
            }
        } while (pageToken);
    }
    console.log(`\n🏁 ${totalFixed} generic titles forcibly renamed to Aluno(a) spec.`);
    process.exit(0);
})();
