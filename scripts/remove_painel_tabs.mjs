import { getSheets, readSheet, norm } from './lib/sheets.js';
import fs from 'fs';
import path from 'path';

// Load .env.local
try {
    const envPath = path.resolve('.env.local');
    if (fs.existsSync(envPath)) {
        const envConfig = fs.readFileSync(envPath, 'utf-8');
        envConfig.split('\n').forEach(line => {
            const [key, ...valueParts] = line.split('=');
            if (key && valueParts.length > 0) {
                process.env[key.trim()] = valueParts.join('=').trim().replace(/^['"](.*)['"]$/, '$1');
            }
        });
    }
} catch (e) { }

async function cleanup() {
    const sheets = getSheets();
    const mapa = await readSheet("CONTROLE_MAPA!A2:D");
    const pares = mapa.map(r => ({ orientador: norm(r[0]), childId: norm(r[3]) })).filter(r => r.childId);

    for (const res of pares) {
        const childId = res.childId;
        try {
            console.log(`Cleaning ${res.orientador} (${childId})...`);

            const meta = await sheets.spreadsheets.get({ spreadsheetId: childId });
            const sheet = meta.data.sheets.find(s => s.properties.title === "Painel de Feedbacks");

            if (sheet) {
                console.log(`  Deleting tab...`);
                await sheets.spreadsheets.batchUpdate({
                    spreadsheetId: childId,
                    requestBody: {
                        requests: [{
                            deleteSheet: { sheetId: sheet.properties.sheetId }
                        }]
                    }
                });
                console.log(`  Deleted.`);
            } else {
                console.log(`  Tab not found.`);
            }
        } catch (e) {
            console.error(`  Error for ${res.orientador}: ${e.message}`);
        }
    }
}

cleanup();
