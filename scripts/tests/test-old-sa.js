const { google } = require('googleapis');
const credentials = require('/tmp/bsflow-credentials.json');

async function test() {
    try {
        const auth = new google.auth.GoogleAuth({
            credentials,
            scopes: ['https://www.googleapis.com/auth/calendar']
        });
        const calendar = google.calendar({ version: 'v3', auth });
        const res = await calendar.calendarList.list();
        console.log("Success! Old SA can still list calendars.", res.data.items.length);
        res.data.items.forEach(cal => console.log(cal.summary, cal.id));
    } catch (e) {
        console.error("Error:", e.message);
    }
}

test();
