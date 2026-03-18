const { google } = require('googleapis');
const credentials = require('/tmp/bsflow-credentials.json');

async function test() {
    try {
        const auth = new google.auth.GoogleAuth({
            credentials,
            scopes: ['https://www.googleapis.com/auth/calendar']
        });
        const calendar = google.calendar({ version: 'v3', auth });
        const res = await calendar.calendars.get({
            calendarId: 'cfe3bdafec25f082086d305bd74f38f771e1e1d73e2da5974bb85d2f2616f74d@group.calendar.google.com'
        });
        console.log("Success! Old SA can access calendar.");
        console.log(res.data.summary);
    } catch (e) {
        console.error("Error:", e.message);
    }
}

test();
