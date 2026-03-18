const { google } = require('googleapis');
require('dotenv').config({ path: '.env.local' });

async function main() {
    try {
        const keyBase64 = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;
        if (!keyBase64) throw new Error("Key not set");
        const key = JSON.parse(Buffer.from(keyBase64, "base64").toString("utf-8"));
        
        const auth = new google.auth.GoogleAuth({
            credentials: key,
            scopes: ["https://www.googleapis.com/auth/spreadsheets"],
        });
        const sheetsClient = google.sheets({ version: "v4", auth });
        const sheetId = process.env.GOOGLE_SHEET_ID;

        // Simplified implementation of MP_pay_atualizarPagamentos__ run locally for testing
        // 1. Read TARIFAS
        let res = await sheetsClient.spreadsheets.values.get({ spreadsheetId: sheetId, range: "TARIFAS!A2:B" });
        const tarifasRows = res.data.values || [];
        const tariffByOrient = new Map();
        tarifasRows.forEach(r => {
            if (r[0] && r[1]) tariffByOrient.set(r[0].trim().toUpperCase(), Number(r[1]));
        });

        // 2. Read CONTROLE DE SESSÕES
        res = await sheetsClient.spreadsheets.values.get({ spreadsheetId: sheetId, range: "CONTROLE DE SESSÕES!A2:F" });
        const ctrlRows = res.data.values || [];
        const agg = new Map();

        // monthKeyFromDate
        function monthKeyFromDateCompetencia(v) {
            if (!v) return "";
            const d = new Date(v);
            if (isNaN(d.getTime())) {
                const parts = v.split(/[\/\-\s:]+/);
                if (parts.length >= 3) {
                    if (parts[2].length === 4) return `${parts[2]}-${parts[1].padStart(2, '0')}`;
                    if (parts[0].length === 4) return `${parts[0]}-${parts[1].padStart(2, '0')}`;
                }
                return "";
            }
            let day = d.getDate();
            let y = d.getFullYear();
            let m = d.getMonth();
            if (day < 10) {
                m -= 1;
                if (m < 0) { m = 11; y -= 1; }
            }
            return `${y}-${String(m + 1).padStart(2, "0")}`;
        }

        // monthLabelFromKey
        function monthLabelFromKey(k) {
            const parts = k.split("-");
            if (parts.length === 2) return `${parts[1]}/${parts[0]}`;
            return k;
        }

        ctrlRows.forEach(r => {
            const orient = (r[2] || "").trim().toUpperCase();
            const inicio = r[4];
            const status = (r[5] || "").trim();
            if (!orient || status !== "Realizada" || !inicio) return;

            const mesKey = monthKeyFromDateCompetencia(inicio);
            if (!mesKey) return;

            const valorSessao = tariffByOrient.has(orient) ? tariffByOrient.get(orient) : 0;
            const key = `${mesKey}||${orient}`;

            if (!agg.has(key)) {
                agg.set(key, { mesKey, mesLabel: monthLabelFromKey(mesKey), orientador: (r[2]||"").trim(), nSessoes: 0, total: 0 });
            }
            const it = agg.get(key);
            it.nSessoes += 1;
            it.total += valorSessao;
        });

        console.log("Aggregated Payments:");
        console.log(Array.from(agg.values()));

        // Check if there are differences against PAGAMENTOS
        res = await sheetsClient.spreadsheets.values.get({ spreadsheetId: sheetId, range: "PAGAMENTOS!A2:E" });
        const pagRows = res.data.values || [];
        const existingMap = new Map();
        pagRows.forEach(r => {
            if (r[0] && r[1]) {
                const k = `${r[0].trim().toUpperCase()}||${r[1].trim().toUpperCase()}`;
                existingMap.set(k, { total: Number(r[3]||0), status: r[4]||"Pendente" });
            }
        });

        const rowsToWrite = [];
        const keys = Array.from(agg.keys()).sort();
        keys.forEach(k => {
            const it = agg.get(k);
            const lookup = `${it.mesLabel.toUpperCase()}||${it.orientador.toUpperCase()}`;
            const prev = existingMap.get(lookup);
            const status = (prev && (prev.status === "Pago" || prev.status === "Pendente")) ? prev.status : "Pendente";
            rowsToWrite.push([it.mesLabel, it.orientador, it.nSessoes, it.total, status]);
        });
        
        console.log("Rows to Write for Left Table:", rowsToWrite);

        if (rowsToWrite.length > 0) {
            // First clear content
            await sheetsClient.spreadsheets.values.clear({ spreadsheetId: sheetId, range: "PAGAMENTOS!A2:E" });
            await sheetsClient.spreadsheets.values.update({
                spreadsheetId: sheetId,
                range: "PAGAMENTOS!A2:E",
                valueInputOption: "USER_ENTERED",
                requestBody: { values: rowsToWrite },
            });
            console.log("Updated PAGAMENTOS!A2:E!");
        } else {
            console.log("No Realizadas sessions found to generate Pagamentos.");
        }

    } catch(e) {
        console.error(e);
    }
}
main();
