import { google } from "googleapis";
import { getAuth } from "./google-auth";

let calendarClient = null;

export function getCalendar() {
    if (!calendarClient) {
        calendarClient = google.calendar({ version: "v3", auth: getAuth() });
    }
    return calendarClient;
}

/** 
 * Creates a new Google Calendar for an Orientador. 
 * Owned by the service account/admin, shared with the orientador email.
 */
export async function createOrientadorCalendar(name) {
    const cal = getCalendar();
    const res = await cal.calendars.insert({
        requestBody: {
            summary: `BS FLOW - ${name}`,
            timeZone: "America/Sao_Paulo",
        },
    });
    return res.data.id;
}

/** 
 * Shares a calendar with an email (read/write access).
 */
export async function shareCalendar(calendarId, email) {
    const cal = getCalendar();
    await cal.acl.insert({
        calendarId,
        requestBody: {
            role: "writer",
            scope: { type: "user", value: email.toLowerCase() },
        },
    });
}

/** 
 * Creates or updates an event in a specific calendar.
 * Includes student as attendee if email is provided.
 */
export async function upsertEvent(calendarId, eventId, details) {
    const cal = getCalendar();
    const { summary, description, startISO, endISO, studentEmail, linkSala } = details;

    const eventBody = {
        summary,
        description: `${description}\n\nAluno(a): ${studentEmail || "Não informado"}\nLink da Reunião: ${linkSala || "Não informado"}`,
        location: linkSala || "",
        start: { dateTime: startISO, timeZone: "America/Sao_Paulo" },
        end: { dateTime: endISO, timeZone: "America/Sao_Paulo" },
        reminders: { useDefault: true },
    };

    if (details.recurrence !== undefined) {
        eventBody.recurrence = details.recurrence;
    }

    const doInsertOrPatch = async (body) => {
        if (eventId) {
            const res = await cal.events.patch({
                calendarId, eventId, requestBody: body, sendUpdates: "none",
            });
            return res.data;
        } else {
            const res = await cal.events.insert({
                calendarId, requestBody: body, sendUpdates: "none",
            });
            return res.data;
        }
    };

    return await doInsertOrPatch(eventBody);
}

export async function deleteEvent(calendarId, eventId) {
    const cal = getCalendar();
    try {
        await cal.events.delete({ calendarId, eventId, sendUpdates: "none" });
    } catch (e) {
        console.warn(`[CALENDAR] deleteEvent failed for ${eventId}: ${e.message}`);
    }
}
