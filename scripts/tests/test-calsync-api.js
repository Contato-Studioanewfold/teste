const { google } = require('googleapis');
const credentials = require('./bs-method-d67e2-firebase-adminsdk-fbsvc-376fe22f99.json');
async function testSync() {
    try {
        const auth = new google.auth.GoogleAuth({
            credentials,
            scopes: ['https://www.googleapis.com/auth/calendar']
        });
        const cal = google.calendar({ version: 'v3', auth });
        
        // Bernardo's calendar ID from the db test
        const calendarId = "3819122bd1059d202572091ca266781f9ffdeecff6f2016f7eab4156f941afa3@group.calendar.google.com";

        console.log("Fetching events for calendar:", calendarId);
        const res = await cal.events.list({
            calendarId,
            maxResults: 5,
            singleEvents: true,
            showDeleted: false,
            timeMin: "2025-01-01T00:00:00Z"
        });
        
        console.log("Success! Events fetched:", res.data.items.length);
        if(res.data.items.length > 0) {
           console.log("First event start:", res.data.items[0].start.dateTime);
        }
    } catch (err) {
        console.error("API Error:", err.message);
    }
}
testSync();
