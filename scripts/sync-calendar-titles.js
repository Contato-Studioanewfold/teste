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
    // 1. Get all Calendar IDs from all active users
    const usersSnap = await db.collection("users").get();
    const cals = [];
    usersSnap.forEach(u => {
        const data = u.data();
        if (data.name && data.calendarId) cals.push({ name: data.name.toUpperCase(), id: data.calendarId });
    });

    console.log(`Searching across ${cals.length} calendars...`);

    // 2. Pre-fetch all Firestore Sessions
    const fsSnap = await db.collection("sessoes").get();
    const fsSessions = [];
    fsSnap.forEach(doc => {
        const d = doc.data();
        if (d.dataHora) {
            fsSessions.push({ id: doc.id, ...d, ts: d.dataHora.toDate().getTime() });
        }
    });

    let totalUpdated = 0;
    let totalLinked = 0;

    for (const cal of cals) {
        console.log(`\n[${cal.name}] Fetching events...`);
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

                    // Match any layout
                    const mAny = title.match(/^Sess[aã]o(?:\s+(\d+))?\s*-\s*(?:Aluno|Aluna|Aluno(?:s)?(?:\(a\))?)\s+(.+?)(?:\s+e\s+(?:Orientador|Orientadora|Orientador(?:\(a\))?)\s+(.+?))?\.?$/i);

                    let m = mAny;
                    if (!m) continue;

                    let rawAluno = m[2] || "";
                    let rawOri = m[3] || "";

                    // Clean up botch strings from previous run if any
                    rawAluno = rawAluno.replace(/\s+e\s+Orientador.*/i, "");
                    rawOri = rawOri.replace(/\s+e\s+Orientador.*/i, "");

                    let alunoName = rawAluno.trim().toUpperCase();
                    let oriName = rawOri.trim() ? rawOri.trim().toUpperCase() : cal.name; // Use calendar owner as default Orientador

                    const evtTimeStr = evt.start?.dateTime || evt.start?.date;
                    if (!evtTimeStr) continue;
                    const evtTs = new Date(evtTimeStr).getTime();

                    // Find matching Firestore session (± 12 hours offset)
                    let matchedFs = fsSessions.find(s => {
                        return (s.aluno || "").toUpperCase() === alunoName &&
                            (s.orientador || "").toUpperCase() === oriName &&
                            Math.abs(s.ts - evtTs) < 12 * 60 * 60 * 1000;
                    });

                    if (!matchedFs) {
                        matchedFs = fsSessions.find(s => {
                            return (s.aluno || "").toUpperCase() === alunoName &&
                                Math.abs(s.ts - evtTs) < 12 * 60 * 60 * 1000;
                        });
                    }

                    if (matchedFs) {
                        const sessaoN = matchedFs.sessaoN || "";
                        const officialOriName = matchedFs.orientador || oriName;

                        const newTitle = `Sessão ${sessaoN} - Aluno(a) ${toTitleCase(matchedFs.aluno)} e Orientador(a) ${toTitleCase(officialOriName)}.`.replace("Sessão  -", "Sessão -");

                        // Update Calendar Event
                        if (newTitle !== title) {
                            try {
                                await calendar.events.patch({
                                    calendarId: cal.id,
                                    eventId: evt.id,
                                    requestBody: { summary: newTitle },
                                    sendUpdates: "none"
                                });
                                console.log(`   ✅ Renamed -> ${newTitle}`);
                                totalUpdated++;
                            } catch (e) {
                                console.error(`   ❌ Failed to rename: ${e.message}`);
                            }
                        }

                        // Relink Firestore <-> Calendar Event
                        if (matchedFs.calendarEventId !== evt.id) {
                            try {
                                await db.collection("sessoes").doc(matchedFs.id).update({
                                    calendarEventId: evt.id
                                });
                                matchedFs.calendarEventId = evt.id; // update local cache
                                totalLinked++;
                                console.log(`   🔗 Linked FS ${matchedFs.id} to Event ${evt.id}`);
                            } catch (e) {
                            }
                        }
                    } else {
                        // Orphan Event: no Firestore Match
                        const parsedN = m[1] || "";
                        const newTitle = `Sessão ${parsedN} - Aluno(a) ${toTitleCase(alunoName)} e Orientador(a) ${toTitleCase(oriName)}.`.replace("Sessão  -", "Sessão -");
                        if (newTitle !== title) {
                            try {
                                await calendar.events.patch({
                                    calendarId: cal.id,
                                    eventId: evt.id,
                                    requestBody: { summary: newTitle },
                                    sendUpdates: "none"
                                });
                                console.log(`   ⚠️ Renamed (Not in FS) -> ${newTitle}`);
                                totalUpdated++;
                            } catch (e) {
                            }
                        }
                    }
                }

                pageToken = res.data.nextPageToken;
            } catch (err) {
                console.error(`   ❌ Failed to fetch calendar ${cal.id}: ${err.message}`);
                pageToken = null;
            }
        } while (pageToken);
    }

    console.log(`\n🏁 ${totalUpdated} events updated in Calendar.`);
    console.log(`🔗 ${totalLinked} historical events successfully linked to Firestore.`);
    process.exit(0);
})();
