export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/firebase-admin";
import admin from "firebase-admin";
import { getCalendar, upsertEvent } from "@/lib/calendar";
import { moveToLixeira } from "@/lib/lixeira";
import { apiCache } from "@/lib/cache";
import { recalcPayments } from "@/lib/recalc-payments";

/**
 * Parse calendar event title. Accepts:
 *   "Sessão - Aluno Teste e Orientador Bernardo Mansur."   (manual)
 *   "Sessão 3 - Aluno Teste e Orientador Bernardo Mansur." (platform)
 */
function parseSessaoTitle(title) {
    if (!title) return null;

    // Match any layout
    const mAny = title.match(/^Sess[aã]o(?:\s+(\d+))?\s*-\s*(?:Aluno|Aluna|Aluno(?:s)?(?:\(a\))?)\s+(.+?)(?:\s+e\s+(?:Orientador|Orientadora|Orientador(?:\(a\))?)\s+(.+?))?\.?$/i);

    let m = mAny;
    if (!m) return null;

    let rawAluno = m[2] || "";
    let rawOri = m[3] || "";

    rawAluno = rawAluno.replace(/\s+e\s+(?:Orientador|Orientadora|Orientador\(a\)).*/i, "");
    rawOri = rawOri.replace(/\s+e\s+(?:Orientador|Orientadora|Orientador\(a\)).*/i, "");

    let alunoName = rawAluno.trim().toUpperCase();
    let oriName = rawOri.trim() ? rawOri.trim().toUpperCase() : null;

    return {
        aluno: alunoName,
        orientador: oriName
    };
}

function toTitleCase(str) {
    return (str || "").toLowerCase().replace(/(?:^|\s)\S/g, c => c.toUpperCase());
}

/**
 * GET /api/calendar-sync
 * 
 * Polls Google Calendar for changes and syncs back to Firestore:
 * - Sessions whose calendar event was deleted → removed from Firestore
 * - Sessions whose calendar event was moved → date updated in Firestore
 * 
 * Called on page load from the frontend.
 */

// Basic in-memory throttle to protect Google Calendar API Quotas
const lastSyncTimes = global.lastSyncTimes || {};
if (process.env.NODE_ENV !== "production") global.lastSyncTimes = lastSyncTimes;

export async function GET(request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });

        const userEmail = session.user.email?.toLowerCase();
        const userDoc = await db.collection("users").doc(userEmail).get();
        if (!userDoc.exists) return NextResponse.json({ ok: true, synced: 0 });

        const userData = userDoc.data();

        // Throttling: 10 minute cooldown per role-group
        const syncKey = (userData.role === "coord" || userData.role === "admin") ? "ALL" : userEmail;
        const now = Date.now();
        const COOLDOWN_MS = 10 * 60 * 1000; // 10 minutes

        if (lastSyncTimes[syncKey] && (now - lastSyncTimes[syncKey] < COOLDOWN_MS)) {
            console.log(`[CALENDAR-SYNC] Skipped (throttled): Next sync allowed in ${Math.round((COOLDOWN_MS - (now - lastSyncTimes[syncKey])) / 60000)} mins`);
            return NextResponse.json({ ok: true, bgSync: false, reason: "Throttled to protect API quota" }, { status: 200 });
        }
        lastSyncTimes[syncKey] = now;

        let targetUsers = [];

        // If user is a Coord or Admin, sync ALL orientadores
        if (userData.role === "coord" || userData.role === "admin") {
            const allUsersSnap = await db.collection("users").where("role", "in", ["orientador", "coord"]).get();
            allUsersSnap.forEach(doc => {
                const d = doc.data();
                if (d.calendarId) targetUsers.push({ email: doc.id, ...d });
            });
        } else {
            // Regular orientador, sync only their own calendar
            if (userData.calendarId) targetUsers.push({ email: userEmail, ...userData });
        }

        if (targetUsers.length === 0) return NextResponse.json({ ok: true, synced: 0, reason: "No calendars to sync" });

        // Run sync asynchronously in the background so we don't block the frontend load
        const runBackgroundSync = async () => {
            let totalDeleted = 0, totalUpdated = 0, totalCreated = 0;
            const cal = getCalendar();
            const delay = ms => new Promise(r => setTimeout(r, ms));

            for (const targetUser of targetUsers) {
                const calendarId = targetUser.calendarId;
                const orientName = targetUser.name?.toUpperCase();
                if (!calendarId || !orientName) continue;

                const sessSnap = await db.collection("sessoes")
                    .where("orientador", "==", orientName)
                    .get();

                const knownEventIds = new Set();
                const sessionsWithCal = [];
                sessSnap.forEach(doc => {
                    const d = doc.data();
                    if (d.calendarEventId) {
                        knownEventIds.add(d.calendarEventId);
                        sessionsWithCal.push({ id: doc.id, ...d });
                    }
                });

                const calEvents = [];
                const existingEventIds = new Set();
                let pageToken = null;

                try {
                    do {
                        await delay(400); // Wait 400ms to respect Google Calendar QPS quotas
                        const res = await cal.events.list({
                            calendarId,
                            maxResults: 250,
                            pageToken,
                            singleEvents: true,
                            showDeleted: false,
                            timeMin: "2025-01-01T00:00:00Z",
                        });
                        for (const evt of (res.data.items || [])) {
                            if (evt.status !== "cancelled") {
                                existingEventIds.add(evt.id);
                                calEvents.push(evt);
                            }
                        }
                        pageToken = res.data.nextPageToken;
                    } while (pageToken);
                } catch (err) {
                    console.warn(`[CALENDAR-SYNC] skipping calendar ${calendarId} because of error:`, err.message);
                    continue;
                }

                let deleted = 0, dateUpdated = 0, created = 0;
                const affectedAlunos = new Set();

                // --- DELETIONS & UPDATES ---
                for (const s of sessionsWithCal) {
                    if (!existingEventIds.has(s.calendarEventId)) {
                        console.log(`[CALENDAR-SYNC] Event deleted → removing session ${s.id} (${s.aluno} S${s.sessaoN})`);
                        await moveToLixeira("sessoes", s.id, s, "calendar-sync");
                        await db.collection("sessoes").doc(s.id).delete();
                        totalDeleted++;
                        affectedAlunos.add(s.aluno);
                    } else {
                        // Check if date was changed in Google Calendar
                        const calDateStr = calEvents.find(e => e.id === s.calendarEventId)?.start?.dateTime;
                        if (calDateStr && s.dataHora?.toDate) {
                            const calDate = new Date(calDateStr);
                            const fsDate = s.dataHora.toDate();

                            // If difference is greater than 1 minute (60000ms), update Firestore
                            if (Math.abs(calDate.getTime() - fsDate.getTime()) > 60000) {
                                await db.collection("sessoes").doc(s.id).update({
                                    dataHora: admin.firestore.Timestamp.fromDate(calDate),
                                    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
                                });
                                console.log(`[CALENDAR-SYNC] Date updated for ${s.id} (Sessão N${s.sessaoN} - ${s.aluno})`);
                                totalUpdated++;
                                affectedAlunos.add(s.aluno);
                            }
                        }
                    }
                }

                // linkMeet ALWAYS comes from the orientador's profile (single source of truth)
                let linkMeet = targetUser.linkMeet || "";
                if (!linkMeet) {
                    const oriSnap = await db.collection("users").where("name", "==", orientName).limit(1).get();
                    if (!oriSnap.empty) linkMeet = (oriSnap.docs[0].data().linkMeet || "").trim();
                }
                console.log(`[CALENDAR-SYNC] Orientador ${orientName} linkMeet: '${linkMeet}'`);

                for (const evt of calEvents) {
                    if (knownEventIds.has(evt.id)) continue; // already linked

                    const parsed = parseSessaoTitle(evt.summary);
                    if (!parsed) continue; // ignore events that don't match the format
                    if (parsed.orientador && parsed.orientador !== orientName) continue;

                    const calDate = new Date(evt.start?.dateTime || evt.start?.date);
                    const calDateStr = calDate.toISOString().slice(0, 10);

                    // Duplicate check
                    const allAlunoSessions = [];
                    sessSnap.forEach(doc => {
                        if (doc.data().aluno === parsed.aluno) allAlunoSessions.push(doc.data());
                    });
                    const hasDupe = allAlunoSessions.some(s => {
                        const dt = s.dataHora?.toDate?.();
                        if (!dt) return false;
                        const fsDateStr = dt.toISOString().slice(0, 10);
                        return fsDateStr === calDateStr;
                    });
                    if (hasDupe) continue;

                    let studentEmail = null;
                    try {
                        const aluSnap = await db.collection("alunos").where("nome", "==", parsed.aluno).limit(1).get();
                        if (!aluSnap.empty) studentEmail = aluSnap.docs[0].data().email || null;
                    } catch (e) { }

                    const newSession = {
                        aluno: parsed.aluno,
                        orientador: orientName,
                        sessaoN: 0,
                        dataHora: admin.firestore.Timestamp.fromDate(calDate),
                        status: "Pendente",
                        linkSala: linkMeet,
                        calendarEventId: evt.id,
                        createdAt: admin.firestore.FieldValue.serverTimestamp(),
                        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
                    };
                    const docRef = await db.collection("sessoes").add(newSession);
                    console.log(`[CALENDAR-SYNC] New session: ${docRef.id} (${parsed.aluno} at ${calDate.toISOString()})`);
                    totalCreated++;
                    affectedAlunos.add(parsed.aluno);
                }

                // --- RENUMBER: recalculate sessaoN and update calendar titles ---
                if (affectedAlunos.size > 0) {
                    apiCache.invalidateMany(["sessoes", "overview", "feedbacks"]);

                    for (const aluno of affectedAlunos) {
                        const allSnap = await db.collection("sessoes").where("orientador", "==", orientName).get();
                        const allSessions = [];
                        allSnap.forEach(doc => {
                            allSessions.push({ id: doc.id, ...doc.data(), _ts: doc.data().dataHora?.toMillis?.() || 0 });
                        });
                        allSessions.sort((a, b) => a._ts - b._ts);

                        const counters = {};
                        for (const s of allSessions) {
                            const key = `${(s.aluno || "").toUpperCase()}|||${s.orientador}`;
                            counters[key] = (counters[key] || 0) + 1;
                            s._newN = counters[key];
                        }

                        const target = allSessions.filter(s => (s.aluno || "").toUpperCase() === aluno);

                        let studentEmail = null;
                        try {
                            const aluSnap = await db.collection("alunos").where("nome", "==", aluno).limit(1).get();
                            if (!aluSnap.empty) studentEmail = aluSnap.docs[0].data().email || null;
                        } catch (e) { }

                        for (const s of target) {
                            const effectiveLink = s.linkSala || linkMeet;
                            if (s.sessaoN !== s._newN || !s.linkSala) {
                                await db.collection("sessoes").doc(s.id).update({ sessaoN: s._newN, linkSala: effectiveLink });
                            }
                            if (s.calendarEventId) {
                                const title = `Sessão ${s._newN} - Aluno(a) ${toTitleCase(aluno)} e Orientador(a) ${toTitleCase(orientName)}.`;
                                try {
                                    const dt = s.dataHora?.toDate?.();
                                    if (dt) {
                                        await delay(400); // Wait 400ms to stay within Google Calendar quota bursts
                                        await upsertEvent(calendarId, s.calendarEventId, {
                                            summary: title,
                                            description: "Sessão de Orientação Pedagógica - BS FLOW",
                                            startISO: dt.toISOString(),
                                            endISO: new Date(dt.getTime() + 60 * 60 * 1000).toISOString(),
                                            studentEmail,
                                            linkSala: effectiveLink,
                                        });
                                    }
                                } catch (e) {
                                    console.warn(`[CALENDAR-SYNC] Title update failed: ${e.message}`);
                                }
                            }
                        }
                    }
                }
            } // End of per-orientador loop

            if (totalDeleted > 0) {
                try { await recalcPayments(); } catch (e) { console.warn("Recalc failed:", e.message); }
            }
        }; // End runBackgroundSync

        // Fire and forget
        runBackgroundSync().catch(e => console.error("[CALENDAR-SYNC] Background sync error:", e));

        return NextResponse.json({
            ok: true,
            bgSync: true,
            message: "Calendar sync started in the background"
        }, { status: 202 });
    } catch (e) {
        console.error("[API CALENDAR-SYNC] Global Error:", e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

