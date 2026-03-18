require("dotenv").config({ path: ".env.local" });
const { google } = require("googleapis");
const pk = process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n");
const auth = new google.auth.GoogleAuth({
  credentials: { client_email: process.env.FIREBASE_CLIENT_EMAIL, private_key: pk },
  scopes: ["https://www.googleapis.com/auth/forms.responses.readonly"]
});
const forms = google.forms({ version: "v1", auth });

async function run() {
  try {
    const res = await forms.forms.responses.list({
      formId: "1a5VzByAdMOn5Lv3YbjkeSolvjsTfnOPC9ds9zfnnjLc",
      pageSize: 2
    });
    console.log("SUCCESS! Got responses:", res.data.responses ? res.data.responses.length : 0);
  } catch(e) { console.error("Error:", e.message); }
}
run();
