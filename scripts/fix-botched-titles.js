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

(async () => {
    const usersSnap = await db.collection("users").get();
    const cals = [];
    usersSnap.forEach(u => {
        const data = u.data();
        if (data.name && data.calendarId) cals.push({ name: data.name.toUpperCase(), id: data.calendarId });
    });

    console.log(`Searching across ${cals.length} calendars for botched titles...`);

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
                    if (title.toLowerCase().includes("e orientador") && title.toLowerCase().split("e orientador").length > 2) {
                        // It has multiple "e orientador" in the title
                        console.log(`Found botched: ${title}`);

                        let fixedTitle = title.replace(/ E Orientador(\(a\))? .*? e Orientador(\(a\))? /i, " e Orientador(a) ");
                        fixedTitle = title.replace(/\s+E\s+Orientador\(a\).*?\s+e\s+Orientador/i, " e Orientador");
                        // Let's just aggressively clean it:
                        // Sessão 1 - Aluno Vinícius Matias E Orientador(a) Bernardo Mansur e Orientador Bernardo Mansur.
                        // We extract "Sessão 1 - Aluno(a) Vinícius Matias" and "e Orientador(a) Bernardo Mansur."
                        let parts = title.match(/^(Sess[aã]o(?:\s+\d+)?\s*-\s*Aluno(?:s)?(?:\(a\))?\s+.+?)\s+E\s+Orientador/i);
                        if (parts) {
                            let cleanAlunoPart = parts[1];
                            let cleanOriPart = ` e Orientador(a) ${cal.name}.`;

                            let finalTitle = cleanAlunoPart + cleanOriPart;
                            // Just to be sure the aluno name is Title Case and without "Aluno" prefix duplication:
                            // Let's use the robust regex:
                            const robustMatch = title.match(/^(Sess[aã]o(?:\s+\d+)?)\s*-\s*(?:Aluno|Aluna|Aluno(?:s)?(?:\(a\))?)\s+(.+?)\s+E\s+Orientador/i);
                            if (robustMatch) {
                                const numPart = robustMatch[1];
                                const alunoName = robustMatch[2].replace(/\s+E\s+Orientador.*/i, "").trim().toLowerCase().replace(/(?:^|\s)\S/g, c => c.toUpperCase());
                                const oriName = cal.name.trim().toLowerCase().replace(/(?:^|\s)\S/g, c => c.toUpperCase());
                                finalTitle = `${numPart} - Aluno(a) ${alunoName} e Orientador(a) ${oriName}.`;
                            }

                            try {
                                await calendar.events.patch({
                                    calendarId: cal.id,
                                    eventId: evt.id,
                                    requestBody: { summary: finalTitle },
                                    sendUpdates: "none"
                                });
                                console.log(`   ✅ Fixed -> ${finalTitle}`);
                                totalFixed++;
                            } catch (e) {
                                console.error(`   ❌ Failed: ${e.message}`);
                            }
                        }
                    }
                }
                pageToken = res.data.nextPageToken;
            } catch (err) {
                console.error(`Error: ${err.message}`);
                pageToken = null;
            }
        } while (pageToken);
    }
    console.log(`\n🏁 ${totalFixed} botched titles fixed.`);
    process.exit(0);
})();
