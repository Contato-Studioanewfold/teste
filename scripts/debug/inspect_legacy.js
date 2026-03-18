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

const auth = new google.auth.GoogleAuth({ credentials: decodedKey, scopes: ["https://www.googleapis.com/auth/spreadsheets"] });
const sheets = google.sheets({ version: "v4", auth });

async function inspect() {
    const hdr = await sheets.spreadsheets.values.get({ spreadsheetId: LEGACY_ALUNOS_SHEET_ID, range: "'ALUNOS'!A1:Z1" });
    console.log("HEADERS:", JSON.stringify(hdr.data.values?.[0]));
    const rows = await sheets.spreadsheets.values.get({ spreadsheetId: LEGACY_ALUNOS_SHEET_ID, range: "'ALUNOS'!A2:Z3" });
    (rows.data.values || []).forEach((r, i) => {
        console.log(`\nROW ${i + 2}:`);
        r.forEach((v, j) => console.log(`  [${j}] ${v}`));
    });
}

inspect().catch(console.error);
