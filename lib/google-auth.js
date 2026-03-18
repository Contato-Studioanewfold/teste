import { google } from "googleapis";

export function getAuth() {
    // For debugging: log the client email
    const keyBase64 = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;
    if (!keyBase64) throw new Error("GOOGLE_SERVICE_ACCOUNT_KEY not set");

    const key = JSON.parse(Buffer.from(keyBase64, "base64").toString("utf-8"));
    console.log(`[AUTH] Using service account: ${key.client_email}`);

    return new google.auth.GoogleAuth({
        credentials: key,
        scopes: [
            "https://www.googleapis.com/auth/spreadsheets",
            "https://www.googleapis.com/auth/calendar",
            "https://www.googleapis.com/auth/drive",
        ],
    });
}
