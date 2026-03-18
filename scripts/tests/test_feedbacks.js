const { google } = require('googleapis');
require('dotenv').config({ path: '.env.local' });
const fs = require("fs");

async function main() {
    try {
        const keyBase64 = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;
        const keyText = Buffer.from(keyBase64, "base64").toString("utf-8");
        const key = JSON.parse(keyText);
        
        const auth = new google.auth.GoogleAuth({
            credentials: key,
            scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
        });
        const sheetsClient = google.sheets({ version: "v4", auth });
        const sheetId = process.env.GOOGLE_SHEET_ID;

        console.log("Reading CONTROLE_MAPA!A2:D...");
        let res = await sheetsClient.spreadsheets.values.get({ spreadsheetId: sheetId, range: "CONTROLE_MAPA!A2:D" });
        const mapa = res.data.values || [];
        const childIds = [...new Set(mapa.map((r) => r[3] && r[3].trim()).filter(Boolean))];
        console.log("Child IDs found:", childIds);

        for (const childId of childIds) {
            console.log(`\nTrying to read Feedbacks_DB from Child ID: ${childId}`);
            try {
                const childRes = await sheetsClient.spreadsheets.values.get({
                    spreadsheetId: childId,
                    range: "Feedbacks_DB!A2:N"
                });
                console.log(`Success! Found ${childRes.data.values ? childRes.data.values.length : 0} rows.`);
            } catch (error) {
                console.error(`ERROR reading child ${childId}:`, error.message);
            }
        }
    } catch(e) {
        console.error("Global Error:", e);
    }
}
main();
