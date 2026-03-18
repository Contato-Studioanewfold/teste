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
const CAL_ID = "3819122bd1059d202572091ca266781f9ffdeecff6f2016f7eab4156f941afa3@group.calendar.google.com";

(async () => {
    // 1. List Vinícius sessions in Firestore
    console.log("=== FIRESTORE - Sessions VINÍCIUS MATIAS ===");
    const snap = await db.collection("sessoes").where("aluno", "==", "VINÍCIUS MATIAS").get();
    const sessions = [];
    snap.forEach(doc => {
        const d = doc.data();
        const dt = d.dataHora?.toDate?.();
        sessions.push({ id: doc.id, sessaoN: d.sessaoN, date: dt, calEventId: d.calendarEventId || "" });
    });
    sessions.sort((a, b) => (a.date?.getTime() || 0) - (b.date?.getTime() || 0));
    sessions.forEach(s => {
        console.log(`  S${s.sessaoN} | ${s.date?.toISOString()?.slice(0, 16) || "no date"} | calEventId: ${s.calEventId || "NONE"} | id: ${s.id}`);
    });

    // 2. List ALL calendar events
    console.log("\n=== CALENDAR - All events ===");
    try {
        let pageToken = null;
        do {
            const res = await calendar.events.list({
                calendarId: CAL_ID,
                maxResults: 100,
                pageToken,
                singleEvents: true,
                orderBy: "startTime",
                timeMin: "2025-01-01T00:00:00Z",
            });
            (res.data.items || []).forEach(evt => {
                console.log(`  "${evt.summary}" | ${evt.start?.dateTime || evt.start?.date} | id: ${evt.id}`);
            });
            pageToken = res.data.nextPageToken;
        } while (pageToken);
    } catch (e) {
        console.log("  Error:", e.message);
    }

    process.exit(0);
})();
