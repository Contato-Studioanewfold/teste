const { google } = require("googleapis");

const LEGACY_ALUNOS_SHEET_ID = "1sWEGw908NjEz7sLhdyq-BqlvqCIAxCrFr-m53FSeOXM";

let decodedKey;
try {
    decodedKey = Buffer.from(process.env.GOOGLE_SERVICE_ACCOUNT_KEY, 'base64').toString('utf-8');
    decodedKey = JSON.parse(decodedKey);
} catch (e) {
    console.error("Failed to decode GOOGLE_SERVICE_ACCOUNT_KEY");
    process.exit(1);
}

const auth = new google.auth.GoogleAuth({
    credentials: decodedKey,
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
});
const sheets = google.sheets({ version: "v4", auth });

async function getTabs() {
    const meta = await sheets.spreadsheets.get({ spreadsheetId: LEGACY_ALUNOS_SHEET_ID });
    console.log("Found Sheets:", meta.data.sheets.map(s => s.properties.title));
}

getTabs().catch(console.error);
