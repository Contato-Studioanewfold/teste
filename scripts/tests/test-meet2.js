const { google } = require('googleapis');
const credentials = require('./credentials/google-service-account.json');
const auth = new google.auth.GoogleAuth({
  credentials,
  scopes: ['https://www.googleapis.com/auth/calendar']
});
const calendar = google.calendar({version: 'v3', auth});
calendar.events.insert({
  calendarId: 'primary',
  conferenceDataVersion: 1,
  requestBody: {
    summary: 'Test Meet Link generation',
    start: { dateTime: '2026-03-05T10:00:00-03:00' },
    end: { dateTime: '2026-03-05T11:00:00-03:00' },
    conferenceData: {
      createRequest: {
        requestId: 'test-req-' + Date.now(),
        conferenceSolutionKey: { type: 'hangoutsMeet' }
      }
    }
  }
}).then(res => console.log('HangoutLink:', res.data.hangoutLink)).catch(err => console.error(err.message));
