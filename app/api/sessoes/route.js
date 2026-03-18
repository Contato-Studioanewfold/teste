export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/firebase-admin";
import admin from "firebase-admin";
import { upsertEvent, deleteEvent } from "@/lib/calendar";
import { recalcPayments } from "@/lib/recalc-payments";
import { moveToLixeira } from "@/lib/lixeira";
import { apiCache } from "@/lib/cache";
import { fmtDate, parseLocal, getFinancialMonth } from "@/lib/formatters";
import { stripAccents, formatLink } from "@/lib/utils";

// "VINÍCIUS MATIAS" → "Vinícius Matias"
function toTitleCase(str) {
    return (str || "").toLowerCase().replace(/(?:^|\s)\S/g, c => c.toUpperCase());
}

async function getStudentEmail(studentName) {
    try {
        const q = await db.collection("alunos").where("nome", "==", studentName.toUpperCase()).limit(1).get();
        if (!q.empty) return q.docs[0].data().email;
    } catch (e) {
        console.warn("getStudentEmail failed:", e.message);
    }
    return null;
}

async function getOrientadorCalendar(orientName) {
    try {
        let q = await db.collection("users").where("name", "==", orientName.toUpperCase()).limit(1).get();
        if (q.empty) q = await db.collection("users").where("email", "==", orientName.toLowerCase()).limit(1).get();
        if (!q.empty) return q.docs[0].data().calendarId || null;
    } catch (e) {
        console.warn("getOrientadorCalendar failed:", e.message);
    }
    return null;
}

/**
 * After any session CRUD for a student, re-number ALL sessions for the
 * student's orientador (same logic as the GET endpoint) and update calendar titles.
 */
async function syncCalendarTitlesForStudent(alunoName) {
    try {
        const alunoNorm = alunoName.toUpperCase().trim();

        // 1. Find the orientador for this student
        const alunoSess = await db.collection("sessoes").where("aluno", "==", alunoNorm).limit(1).get();
        if (alunoSess.empty) return;
        const orientador = alunoSess.docs[0].data().orientador;
        if (!orientador) return;

        // 2. Fetch ALL sessions for this orientador (same scope as GET)
        const allSnap = await db.collection("sessoes").where("orientador", "==", orientador).get();
        const allSessions = [];
        allSnap.forEach(doc => {
            const d = doc.data();
            allSessions.push({ id: doc.id, ...d, _ts: d.dataHora?.toMillis?.() || 0 });
        });

        // 3. Sort chronologically (same as GET line 173)
        allSessions.sort((a, b) => a._ts - b._ts);

        // 4. Recalculate sessaoN per aluno|||orientador (same as GET lines 176-181)
        const counters = {};
        for (const s of allSessions) {
            const key = `${(s.aluno || "").toUpperCase()}|||${s.orientador}`;
            counters[key] = (counters[key] || 0) + 1;
            s._newN = counters[key];
        }

        // 5. Update only the target student's sessions
        const targetSessions = allSessions.filter(s => (s.aluno || "").toUpperCase() === alunoNorm);
        const calendarId = await getOrientadorCalendar(orientador);

        for (const s of targetSessions) {
            // Update sessaoN in Firestore if changed
            if (s.sessaoN !== s._newN) {
                await db.collection("sessoes").doc(s.id).update({ sessaoN: s._newN });
            }
            // Update calendar event title
            if (s.calendarEventId && calendarId) {
                try {
                    const dt = s.dataHora?.toDate?.() || null;
                    if (dt) {
                        const studentEmail = await getStudentEmail(alunoNorm);
                        await new Promise(r => setTimeout(r, 400)); // Prevent Google Calendar API quota exhaustion bursts
                        await upsertEvent(calendarId, s.calendarEventId, {
                            summary: `Sessão ${s._newN} - Aluno(a) ${toTitleCase(alunoNorm)} e Orientador(a) ${toTitleCase(orientador)}.`,
                            description: `Sessão de Orientação Pedagógica - BS FLOW`,
                            startISO: dt.toISOString(),
                            endISO: new Date(dt.getTime() + 60 * 60 * 1000).toISOString(),
                            studentEmail,
                            linkSala: s.linkSala || "",
                        });
                    }
                } catch (calErr) {
                    console.warn(`[SYNC] Calendar update failed for ${s.id}:`, calErr.message);
                }
            }
        }
        console.log(`[SYNC] Updated ${targetSessions.length} session titles for ${toTitleCase(alunoNorm)}`);
    } catch (e) {
        console.warn("[SYNC] syncCalendarTitlesForStudent failed:", e.message);
    }
}

// GET: list sessions
export async function GET(request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });

        const query = new URL(request.url).searchParams;
        const requestedEmail = query.get("email");

        const isAdmin = session.user.role === "coord";
        const isOrientadorMode = (session.user.role === "orientador" || !!session.user.impersonating) || (!!requestedEmail && isAdmin);
        const effectiveEmail = (requestedEmail || session.user.impersonating?.email || session.user.email).toLowerCase();

        const cacheKey = `sessoes:${effectiveEmail}:${session.user.role}`;

        const sessoes = await apiCache.get(cacheKey, 90, async () => {
            // 1. Get orientName if in orientador mode
            let orientNameFilter = null;
            if (isOrientadorMode) {
                const userDoc = await db.collection("users").doc(effectiveEmail).get();
                if (userDoc.exists) orientNameFilter = userDoc.data().name?.toUpperCase();
            }

            // 1.5 Fetch Tarifas
            const tarifasSnap = await db.collection("tarifas").get();
            const tarifasMap = {};
            tarifasSnap.forEach(tDoc => tarifasMap[tDoc.id.toUpperCase()] = tDoc.data().valor || 0);

            // 1.6 Fetch Pagamentos to cross-reference
            let pagQ = db.collection("pagamentos");
            if (isOrientadorMode && orientNameFilter) {
                pagQ = pagQ.where("orientador", "==", orientNameFilter);
            }
            const pagSnap = await pagQ.get();
            const pagMap = {}; // KEY: MÊS||ORIENTADOR => Status
            pagSnap.forEach(pDoc => {
                const pd = pDoc.data();
                const key = `${pd.mes}||${pd.orientador}`.toUpperCase();
                // Prioritize 'Pago' if multiple docs exist for the same month/orientador
                if (pagMap[key] !== "Pago") {
                    pagMap[key] = pd.status;
                }
            });

            // 2. Fetch Sessions
            let q = db.collection("sessoes");
            if (isOrientadorMode && orientNameFilter) {
                q = q.where("orientador", "==", orientNameFilter);
            }

            const snapshot = await q.get();
            let result = [];

            // Exclude Alunos logic for Coords
            let excludedAlunos = new Set();
            if (!isOrientadorMode) {
                const alunosSnapshot = await db.collection("alunos").where("categoria", "in", ["BS CLASSIC", "BS CONSULT"]).get();
                alunosSnapshot.forEach(doc => excludedAlunos.add(doc.data().nome?.toUpperCase()));
            }

            snapshot.forEach(doc => {
                const data = doc.data();
                const alunoNome = data.aluno?.toUpperCase();
                if (!isOrientadorMode && excludedAlunos.has(alunoNome)) return;

                const tsMillis = data.dataHora?.toMillis() || 0;
                let pagamentoStatus = "Pendente";
                if (data.dataHora) {
                    const mesRef = getFinancialMonth(data.dataHora.toDate());
                    const pagKey = `${mesRef}||${data.orientador}`.toUpperCase();
                    if (pagMap[pagKey] === "Pago") {
                        pagamentoStatus = "Pago";
                    }
                }

                result.push({
                    id: doc.id,
                    aluno: alunoNome,
                    orientador: data.orientador,
                    sessaoN: data.sessaoN,
                    dataHora: data.dataHora ? fmtDate(data.dataHora) : "",
                    status: data.status,
                    feedback: data.feedbackLink || "",
                    envioFeedback: data.envioFeedback || "",
                    calendarEventId: data.calendarEventId || "",
                    linkSala: data.linkSala || "",
                    remunerada: data.remunerada !== false,
                    pagamentoStatus,
                    tarifa: tarifasMap[(data.orientador || "").toUpperCase()] || 0,
                    ts: tsMillis,
                });
            });

            result.sort((a, b) => a.ts - b.ts);

            // Recalculate sessaoN dynamically by chronological order per aluno+orientador
            const counters = {};
            for (const s of result) {
                const key = `${s.aluno}|||${s.orientador}`;
                counters[key] = (counters[key] || 0) + 1;
                s.sessaoN = counters[key];
            }

            return result;
        });

        return NextResponse.json({ sessoes });
    } catch (e) {
        console.error("[API SESSOES GET] Error:", e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

export async function POST(request) {
    try {
        const body = await request.json();
        let { aluno, orientador, sessaoN, dataHora, linkSala, tipoSessao, remunerada } = body;

        // Default to true if not explicitly provided
        if (remunerada === undefined) remunerada = true;

        // 1. Fetch Aluno to find Orientador if missing
        if (!orientador) {
            const q = await db.collection("alunos").where("nome", "==", aluno.toUpperCase()).limit(1).get();
            if (!q.empty) {
                const alunoData = q.docs[0].data();
                orientador = alunoData.orientador || "Bruno Souza";
            } else {
                orientador = "Bruno Souza";
            }
        }

        // 1.5. linkSala ALWAYS comes from the orientador's linkMeet (single source of truth)
        linkSala = "";
        if (orientador) {
            let orQuery = await db.collection("users").where("name", "==", orientador.toUpperCase()).limit(1).get();
            if (orQuery.empty) {
                // Try lowercase email just in case
                orQuery = await db.collection("users").where("email", "==", orientador.toLowerCase()).limit(1).get();
            }
            if (!orQuery.empty) {
                linkSala = (orQuery.docs[0].data().linkMeet || "").trim();
            }
        }
        if (linkSala) linkSala = formatLink(linkSala);
        console.log(`[SESSOES POST] Extracted linkSala: "${linkSala}" for orientador: "${orientador}"`);

        // 3. Find next sessaoN if missing
        const alunoNorm = aluno.toUpperCase().trim();
        if (!sessaoN) {
            const q = await db.collection("sessoes").where("aluno", "==", alunoNorm).get();
            let maxN = 0;
            q.forEach(doc => {
                const raw = doc.data().sessaoN;
                const n = parseInt(String(raw).replace(/\D/g, ""), 10);
                if (!isNaN(n) && n > maxN) maxN = n;
            });
            sessaoN = maxN + 1;
        }

        let dateObj = parseLocal(dataHora);

        // 4. Get Orientador Calendar
        let calendarId = null;
        if (orientador) {
            let oriSnap = await db.collection("users").where("name", "==", orientador.toUpperCase()).limit(1).get();
            if (oriSnap.empty) {
                oriSnap = await db.collection("users").where("email", "==", orientador.toLowerCase()).limit(1).get();
            }
            if (!oriSnap.empty) {
                calendarId = oriSnap.docs[0].data().calendarId;
                console.log(`[SESSOES POST] Found calendarId for ${orientador}: ${calendarId}`);
            } else {
                console.warn(`[SESSOES POST] No calendarId found for orientador: "${orientador}"`);
            }
        }

        // 5. Get Student Email
        let studentEmail = null;
        if (aluno) {
            const aluSnap = await db.collection("alunos").where("nome", "==", aluno.toUpperCase()).limit(1).get();
            if (!aluSnap.empty) {
                studentEmail = (aluSnap.docs[0].data().email || "").trim();
            }
        }

        // ─── RECURRING SESSIONS (Ano Letivo Limit) ───
        if (tipoSessao === "definitiva" && dateObj && calendarId) {
            // Read ano letivo end date from config
            const configDoc = await db.collection("config").doc("global").get();
            const anoLetivo = configDoc.exists ? configDoc.data().anoLetivo : null;
            let untilDate;
            if (anoLetivo?.fim) {
                untilDate = new Date(anoLetivo.fim + "T23:59:59");
            } else {
                // Fallback: 6 months from now
                untilDate = new Date(dateObj.getTime() + 180 * 24 * 60 * 60 * 1000);
            }

            // Format UNTIL as YYYYMMDDTHHMMSSZ
            const untilStr = untilDate.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
            const rrule = `RRULE:FREQ=WEEKLY;INTERVAL=2;UNTIL=${untilStr}`;

            // Create recurring calendar event
            const isoStart = dateObj.toISOString();
            const isoEnd = new Date(dateObj.getTime() + 60 * 60 * 1000).toISOString();
            let recurringEventId;
            try {
                const evt = await upsertEvent(calendarId, null, {
                    summary: `Sessão ${sessaoN} - Aluno(a) ${toTitleCase(aluno)}`,
                    description: `Sessão de Orientação Pedagógica - BS FLOW`,
                    startISO: isoStart, endISO: isoEnd,
                    studentEmail, linkSala, recurrence: [rrule]
                });
                recurringEventId = evt.id;
            } catch (calErr) {
                console.warn("Calendar recurring create failed:", calErr.message);
                return NextResponse.json({ error: "Falha ao criar evento recorrente: " + calErr.message }, { status: 500 });
            }

            // List instances of the recurring event
            const { getCalendar } = require("@/lib/calendar");
            const cal = getCalendar();
            let instances = [];
            try {
                const res = await cal.events.instances({
                    calendarId, eventId: recurringEventId,
                    maxResults: 100, timeMin: isoStart, timeMax: untilDate.toISOString(),
                });
                instances = res.data.items || [];
            } catch (instErr) {
                console.warn("Failed to list instances:", instErr.message);
                // Fallback: generate dates manually
                let d = new Date(dateObj);
                while (d <= untilDate) {
                    instances.push({
                        id: `${recurringEventId}_${d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")}`,
                        start: { dateTime: d.toISOString() }
                    });
                    d = new Date(d.getTime() + 14 * 24 * 60 * 60 * 1000);
                }
            }

            // Create a Firestore session for each instance
            const createdIds = [];
            let n = sessaoN;
            for (const inst of instances) {
                const instDate = new Date(inst.start.dateTime || inst.start.date);
                const docRef = await db.collection("sessoes").add({
                    aluno: alunoNorm,
                    orientador: orientador.toUpperCase(),
                    sessaoN: n,
                    dataHora: admin.firestore.Timestamp.fromDate(instDate),
                    status: "Pendente", feedbackLink: "",
                    calendarEventId: inst.id,
                    linkSala: linkSala || "",
                    remunerada: remunerada,
                    createdAt: admin.firestore.FieldValue.serverTimestamp()
                });
                createdIds.push(docRef.id);
                n++;
            }

            apiCache.invalidateMany(["sessoes", "overview", "feedbacks", "pagamentos"]);
            syncCalendarTitlesForStudent(aluno).catch(e => console.warn("Post-create sync failed:", e.message));

            return NextResponse.json({
                ok: true, recurring: true,
                count: createdIds.length, ids: createdIds,
                calendarEventId: recurringEventId
            });
        }

        // ─── SINGLE SESSION ───
        let calendarEventId = "";
        if (dateObj && orientador && calendarId) {
            const isoStart = dateObj.toISOString();
            const isoEnd = new Date(dateObj.getTime() + 60 * 60 * 1000).toISOString();
            try {
                const evt = await upsertEvent(calendarId, null, {
                    summary: `Sessão ${sessaoN} - Aluno(a) ${toTitleCase(aluno)}`,
                    description: `Sessão de Orientação Pedagógica - BS FLOW`,
                    startISO: isoStart, endISO: isoEnd,
                    studentEmail, linkSala
                });
                calendarEventId = evt.id;
            } catch (calErr) {
                console.warn("Calendar create failed:", calErr.message);
            }
        }

        // Save to Firestore
        const docRef = await db.collection("sessoes").add({
            aluno: alunoNorm,
            orientador: orientador.toUpperCase(),
            sessaoN,
            dataHora: dateObj ? admin.firestore.Timestamp.fromDate(dateObj) : null,
            status: "Pendente",
            feedbackLink: "",
            calendarEventId,
            linkSala: linkSala || "",
            remunerada: remunerada,
            createdAt: admin.firestore.FieldValue.serverTimestamp()
        });

        apiCache.invalidateMany(["sessoes", "overview", "feedbacks", "pagamentos"]);

        // Sync calendar titles for all sessions of this student
        syncCalendarTitlesForStudent(aluno).catch(e => console.warn("Post-create sync failed:", e.message));

        return NextResponse.json({ ok: true, id: docRef.id, calendarEventId });
    } catch (e) {
        console.error("[API SESSOES POST] Error:", e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

// PUT: update session
export async function PUT(request) {
    try {
        const body = await request.json();
        const { id, status, dataHora, linkSala, remunerada, tipoAlteracao } = body;

        const docRef = db.collection("sessoes").doc(id);
        const doc = await docRef.get();
        if (!doc.exists) return NextResponse.json({ ok: false, msg: "ID não encontrado" }, { status: 404 });

        const data = doc.data();
        const oldStatus = data.status;
        let updateData = { updatedAt: admin.firestore.FieldValue.serverTimestamp() };
        if (status !== undefined) updateData.status = status;
        if (linkSala !== undefined) updateData.linkSala = formatLink(linkSala);
        if (remunerada !== undefined) updateData.remunerada = remunerada;

        let dateObj = null;
        if (dataHora !== undefined) {
            dateObj = parseLocal(dataHora);
            if (dateObj) updateData.dataHora = admin.firestore.Timestamp.fromDate(dateObj);
        }

        await docRef.update(updateData);

        // Log alteração when date changes (native session change tracking)
        if (dateObj && data.dataHora) {
            const oldDate = data.dataHora.toDate();
            if (oldDate.getTime() !== dateObj.getTime()) {
                try {
                    await db.collection("alteracoes").add({
                        dataRegistro: fmtDate(new Date()),
                        status: status === "Cancelada" ? "CANCELADA" : "ATUALIZADA",
                        aluno: data.aluno?.toUpperCase() || "",
                        orientador: data.orientador?.toUpperCase() || "",
                        sessaoN: data.sessaoN || "",
                        dataOriginal: fmtDate(oldDate),
                        dataNovo: fmtDate(dateObj),
                        createdAt: admin.firestore.FieldValue.serverTimestamp()
                    });
                } catch (altErr) {
                    console.warn("Alteração log failed:", altErr.message);
                }
            }
        }

        // Calendar sync & Recurrence
        const calEventId = data.calendarEventId;
        const orient = data.orientador;
        let createdRecurringIds = [];

        if (calEventId && orient) {
            const calendarId = await getOrientadorCalendar(orient);
            const studentEmail = await getStudentEmail(data.aluno);
            const finalDate = dateObj || (data.dataHora ? data.dataHora.toDate() : null);

            // linkSala ALWAYS from orientador's profile (single source of truth)
            let oriLinkSala = "";
            try {
                const orQ = await db.collection("users").where("name", "==", orient).limit(1).get();
                if (!orQ.empty) oriLinkSala = (orQ.docs[0].data().linkMeet || "").trim();
            } catch (e) { }

            if (calendarId && finalDate) {
                try {
                    // Update the BASE event
                    let updatePayload = {
                        summary: `Sessão ${data.sessaoN} - Aluno(a) ${toTitleCase(data.aluno)} e Orientador(a) ${toTitleCase(orient)}.`,
                        description: `Sessão de Orientação Pedagógica - BS FLOW`,
                        startISO: finalDate.toISOString(),
                        endISO: new Date(finalDate.getTime() + 60 * 60 * 1000).toISOString(),
                        studentEmail,
                        linkSala: oriLinkSala,
                        status: status === "Cancelada" ? "cancelled" : "confirmed"
                    };

                    // ---- RECURRENCE INJECTION (Definitiva) ----
                    if (tipoAlteracao === "definitiva") {
                        const configDoc = await db.collection("config").doc("global").get();
                        const anoLetivo = configDoc.exists ? configDoc.data().anoLetivo : null;
                        let untilDate;
                        if (anoLetivo?.fim) {
                            untilDate = new Date(anoLetivo.fim + "T23:59:59");
                        } else {
                            untilDate = new Date(finalDate.getTime() + 180 * 24 * 60 * 60 * 1000); // 6 meses
                        }

                        // Set the rule for THIS specific calendar event update
                        const untilStr = untilDate.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
                        const rrule = `RRULE:FREQ=WEEKLY;INTERVAL=2;UNTIL=${untilStr}`;
                        updatePayload.recurrence = [rrule];

                        // Google Calendar API does not allow patching a single event into a recurring event easily.
                        // We must delete the old single event and create a new recurring one.
                        const { deleteEvent } = require("@/lib/calendar");
                        await deleteEvent(calendarId, calEventId).catch(() => { });
                        const newEvt = await upsertEvent(calendarId, null, updatePayload);
                        const recurringEventId = newEvt.id;

                        // Update the BASE session in Firestore to point to the new recurring root ID
                        await docRef.update({ calendarEventId: recurringEventId });

                        // Fetch generated instances to save them to Firestore
                        const { getCalendar } = require("@/lib/calendar");
                        const cal = getCalendar();
                        let instances = [];
                        try {
                            const res = await cal.events.instances({
                                calendarId, eventId: recurringEventId,
                                maxResults: 100, timeMin: finalDate.toISOString(), timeMax: untilDate.toISOString(),
                            });
                            const anchorTimeMs = finalDate.getTime();
                            instances = (res.data.items || []).filter(inst => {
                                // Skip the anchor event based on ID or exact matching start time
                                const instTime = new Date(inst.start.dateTime || inst.start.date).getTime();
                                const isAnchor = inst.id === recurringEventId || Math.abs(instTime - anchorTimeMs) < 60000;
                                return !isAnchor;
                            });
                        } catch (instErr) {
                            console.warn("[SESSOES PUT] Defaulting to manual instance generation:", instErr.message);
                            let d = new Date(finalDate.getTime() + 14 * 24 * 60 * 60 * 1000);
                            while (d <= untilDate) {
                                instances.push({
                                    id: `${recurringEventId}_${d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")}`,
                                    start: { dateTime: d.toISOString() }
                                });
                                d = new Date(d.getTime() + 14 * 24 * 60 * 60 * 1000);
                            }
                        }

                        // Create future recurrent Firebase entries
                        let n = parseInt(data.sessaoN || 0, 10) + 1;
                        for (const inst of instances) {
                            const instDate = new Date(inst.start.dateTime || inst.start.date);
                            const newDocRef = await db.collection("sessoes").add({
                                aluno: data.aluno?.toUpperCase() || "",
                                orientador: orient.toUpperCase(),
                                sessaoN: n,
                                dataHora: admin.firestore.Timestamp.fromDate(instDate),
                                status: "Pendente", feedbackLink: "",
                                calendarEventId: inst.id,
                                linkSala: oriLinkSala,
                                remunerada: remunerada !== undefined ? remunerada : data.remunerada,
                                createdAt: admin.firestore.FieldValue.serverTimestamp()
                            });
                            createdRecurringIds.push(newDocRef.id);
                            n++;
                        }

                        if (createdRecurringIds.length > 0) {
                            console.log(`[SESSOES PUT] Created ${createdRecurringIds.length} future 'Definitiva' instances in Firestore.`);
                            syncCalendarTitlesForStudent(data.aluno).catch(e => console.warn("Post-put sync failed:", e.message));
                        }
                    } else {
                        // Regular single edit
                        await upsertEvent(calendarId, calEventId, updatePayload);
                    }

                } catch (calErr) {
                    console.warn("Calendar update failed:", calErr.message);
                }
            }
        }

        // Auto-recalc payments when status changes to/from "Realizada" OR remunerada toggles
        const statusChanged = status !== undefined && status !== oldStatus;
        const involves_realizada = status === "Realizada" || oldStatus === "Realizada";
        const remunFired = remunerada !== undefined && remunerada !== !!data.remunerada;

        if ((statusChanged && involves_realizada) || remunFired) {
            try {
                await recalcPayments();
                console.log("[SESSOES PUT] Auto-recalc payments done. Triggered by:", remunFired ? "remunerada change" : "status change");
            } catch (recalcErr) {
                console.warn("Payment auto-recalc failed:", recalcErr.message);
            }
        }

        apiCache.invalidateMany(["sessoes", "overview", "feedbacks", "pagamentos"]);
        return NextResponse.json({ ok: true });
    } catch (e) {
        console.error("[API SESSOES PUT] Error:", e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}


// DELETE: remove session
export async function DELETE(request) {
    try {
        const { id, deleteScope = "this" } = await request.json(); // deleteScope: "this", "following", "all"
        const docRef = db.collection("sessoes").doc(id);
        const doc = await docRef.get();
        if (!doc.exists) return NextResponse.json({ ok: false, msg: "ID não encontrado" }, { status: 404 });

        const sessionAuth = await getServerSession(authOptions);
        const userEmail = sessionAuth?.user?.email || "unknown";

        const targetData = doc.data();
        const targetDate = targetData.dataHora?.toMillis() || 0;
        const orientadorName = targetData.orientador;
        const alunoName = targetData.aluno;

        // Determine which docs to delete
        let toDelete = [];

        if (deleteScope === "this") {
            toDelete.push({ id, data: targetData, ref: docRef });
        } else {
            // Find all sessions for this student + orientador
            const allSnap = await db.collection("sessoes")
                .where("orientador", "==", orientadorName)
                .where("aluno", "==", alunoName)
                .get();

            allSnap.forEach(snapDoc => {
                const d = snapDoc.data();
                const ts = d.dataHora?.toMillis() || 0;

                if (deleteScope === "all") {
                    toDelete.push({ id: snapDoc.id, data: d, ref: snapDoc.ref });
                } else if (deleteScope === "following") {
                    // Include this one and anything strictly geographically after it
                    // For safety, include if ts >= targetDate (or if IDs match)
                    if (ts >= targetDate || snapDoc.id === id) {
                        toDelete.push({ id: snapDoc.id, data: d, ref: snapDoc.ref });
                    }
                }
            });
        }

        const calendarId = orientadorName ? await getOrientadorCalendar(orientadorName) : null;

        for (const item of toDelete) {
            // Move to Lixeira before deleting
            await moveToLixeira("sessoes", item.id, item.data, userEmail);
            await item.ref.delete();

            // Calendar sync
            if (calendarId && item.data.calendarEventId) {
                try {
                    await deleteEvent(calendarId, item.data.calendarEventId);
                } catch (calErr) {
                    console.warn(`Calendar delete failed for event ${item.data.calendarEventId}:`, calErr.message);
                }
            }
        }
        // Auto-recalc payments if any of the deleted sessions were "Realizada"
        const deletedRealizada = toDelete.some(item => item.data.status === "Realizada");
        if (deletedRealizada) {
            try {
                await recalcPayments();
                console.log("[SESSOES DELETE] Auto-recalc payments done (deleted Realizada session).");
            } catch (recalcErr) {
                console.warn("Payment auto-recalc failed:", recalcErr.message);
            }
        }

        apiCache.invalidateMany(["sessoes", "overview", "feedbacks", "pagamentos"]);

        // Re-sync calendar titles for remaining sessions of this student
        if (alunoName) {
            syncCalendarTitlesForStudent(alunoName).catch(e => console.warn("Post-delete sync failed:", e.message));
        }

        return NextResponse.json({ ok: true, deletedCount: toDelete.length });
    } catch (e) {
        console.error("[API SESSOES DELETE] Error:", e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

