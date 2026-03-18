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

    console.log(`Renumbering sessions strictly by chronology across ${cals.length} calendars...`);

    let totalFixed = 0;

    for (const cal of cals) {
        console.log(`\n[${cal.name}] Fetching and analyzing calendar...`);
        let pageToken = null;
        let allEvents = [];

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

                        const timeStr = evt.start?.dateTime || evt.start?.date;
                        if (!timeStr) continue;

                        // Discover Aluno Name. We've previously formatted them to:
                        // Sessão X - Aluno(a) [Nome] e Orientador(a) [Nome].
                        // Or similarly.

                        const match = title.match(/Aluno(?:s)?(?:\(a\))?\s+(.+?)(?:\s+e\s+(?:Orientador|Orientadora)(?:\(a\))?\s+(.+?))?\.?$/i);
                        if (match) {
                            let alunoName = (match[1] || "").trim().toUpperCase();
                            alunoName = alunoName.replace(/\s+E\s+(?:ORIENTADOR|ORIENTADORA).*/i, "").trim();

                            allEvents.push({
                                id: evt.id,
                                title: title,
                                aluno: alunoName,
                                orientador: cal.name, // owner of the calendar
                                ts: new Date(timeStr).getTime()
                            });
                        }
                    }
                }
                pageToken = res.data.nextPageToken;
            } catch (err) {
                console.error(`Failed reading calendar: ${err.message}`);
                pageToken = null;
            }
        } while (pageToken);

        // Group by Aluno
        const byAluno = {};
        for (const e of allEvents) {
            if (!byAluno[e.aluno]) byAluno[e.aluno] = [];
            byAluno[e.aluno].push(e);
        }

        // Enumerate and Patch
        for (const [aluno, list] of Object.entries(byAluno)) {
            // Sort chronologically using true calendar date/time
            list.sort((a, b) => a.ts - b.ts);

            let n = 1;
            for (const evt of list) {
                const correctTitle = `Sessão ${n} - Aluno(a) ${toTitleCase(aluno)} e Orientador(a) ${toTitleCase(cal.name)}.`;

                if (evt.title !== correctTitle) {
                    try {
                        await calendar.events.patch({
                            calendarId: cal.id,
                            eventId: evt.id,
                            requestBody: { summary: correctTitle },
                            sendUpdates: "none"
                        });
                        console.log(`   ✅ Renumbered: [${evt.title}] -> [${correctTitle}]`);
                        totalFixed++;
                    } catch (e) {
                        console.error(`   ❌ Failed: ${e.message}`);
                    }
                }
                n++;
            }
        }
    }

    console.log(`\n🏁 ${totalFixed} sessions successfully re-numbered chronologically.`);
    process.exit(0);
})();
