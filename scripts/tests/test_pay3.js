const { google } = require('googleapis');
require('dotenv').config({ path: '.env.local' });

async function main() {
    try {
        const keyBase64 = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;
        const key = JSON.parse(Buffer.from(keyBase64, "base64").toString("utf-8"));
        const auth = new google.auth.GoogleAuth({
            credentials: key,
            scopes: ["https://www.googleapis.com/auth/spreadsheets"],
        });
        const sheetsClient = google.sheets({ version: "v4", auth });
        const sheetId = process.env.GOOGLE_SHEET_ID;

        let res = await sheetsClient.spreadsheets.values.get({ spreadsheetId: sheetId, range: "TARIFAS!A2:B" });
        console.log("TARIFAS ROWS A2:B: ", res.data.values);

        res = await sheetsClient.spreadsheets.values.get({ spreadsheetId: sheetId, range: "PAGAMENTOS!A2:E" });
        console.log("PAGAMENTOS ROWS A2:E: ", res.data.values);
    } catch(e) {
        console.error(e);
    }
}
main();
