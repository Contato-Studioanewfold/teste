const { google } = require('googleapis');
const credentials = require('./bs-method-d67e2-firebase-adminsdk-fbsvc-376fe22f99.json');

async function testMeet() {
    try {
        const auth = new google.auth.GoogleAuth({
            credentials,
            scopes: ['https://www.googleapis.com/auth/meetings.space.created']
        });

        const meet = google.meet({ version: 'v2', auth });

        console.log("Creating Meet space...");
        const res = await meet.spaces.create({
            requestBody: {
                config: {
                    accessType: 'OPEN'
                }
            }
        });

        console.log('Success! Meet Link:', res.data.meetingUri);
    } catch (err) {
        console.error('API Error:', err.message);
        if (err.response && err.response.data) {
            console.error('Details:', JSON.stringify(err.response.data, null, 2));
        }
    }
}

testMeet();
