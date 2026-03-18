import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/firebase-admin";
import admin from "firebase-admin";
import { getCalendar } from "@/lib/calendar";
import { apiCache } from "@/lib/cache";

export async function POST(request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

        const { searchParams } = new URL(request.url);
        const targetEmail = searchParams.get("email");

        // Allowed: Coord (all) or Orientador (their own)
        const isCoord = session.user.role === "coord";
        const isOri = session.user.role === "orientador";
        if (!isCoord && !isOri) {
            return NextResponse.json({ error: "Acesso negado." }, { status: 403 });
        }

        const userEmail = session.user.email;
        const effectiveEmail = isCoord ? (targetEmail || null) : userEmail;

        // 1. Get users to sync (anyone with a calendarId)
        let usersQuery = db.collection("users");
        if (effectiveEmail) {
            usersQuery = usersQuery.where("email", "==", effectiveEmail.toLowerCase());
        }

        const usersSnap = await usersQuery.get();
        const orientadores = [];
        usersSnap.forEach(doc => {
            const d = doc.data();
            // Important: only sync if they have a calendarId, regardless of primary role
            if (d.calendarId && d.name) {
                orientadores.push({ name: d.name.toUpperCase(), calendarId: d.calendarId, email: d.email });
            }
        });

        if (orientadores.length === 0) {
            return NextResponse.json({ message: "Nenhum orientador configurado para sincronizar." });
        }

        const calendar = getCalendar();
        let updatedCount = 0;
        let newCount = 0;
        let deletedCount = 0;

        // Sync window: -7 to +30 days
        const timeMin = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
        const timeMax = new Date(Date.now() + 35 * 24 * 60 * 60 * 1000).toISOString();

        for (const ori of orientadores) {
            try {
                const res = await calendar.events.list({
                    calendarId: ori.calendarId,
                    timeMin,
                    timeMax,
                    singleEvents: true,
                    showDeleted: true, // Handle cancellations
                });

                const events = res.data.items || [];

                for (const evt of events) {
                    const calendarEventId = evt.id;

                    // Handle Deleted Events
                    if (evt.status === "cancelled") {
                        const snap = await db.collection("sessoes")
                            .where("calendarEventId", "==", calendarEventId)
                            .get();
                        if (!snap.empty) {
                            await snap.docs[0].ref.delete();
                            deletedCount++;
                        }
                        continue;
                    }

                    if (!evt.summary || !evt.summary.includes("Sessão")) continue;

                    const dataHora = evt.start.dateTime || evt.start.date;
                    const ts = admin.firestore.Timestamp.fromDate(new Date(dataHora));
                    const linkSala = evt.location || "";

                    const match = evt.summary.match(/Alun[oa](?:\([oa]\))?\s+(.*?)(?:\s+e\s+|$)/i);
                    const alunoName = match ? match[1].trim().toUpperCase() : "DESCONHECIDO";

                    const sessQuery = await db.collection("sessoes")
                        .where("calendarEventId", "==", calendarEventId)
                        .limit(1)
                        .get();

                    if (!sessQuery.empty) {
                        const sessDoc = sessQuery.docs[0];
                        const sessData = sessDoc.data();

                        // Detect changes
                        let changed = false;
                        const updates = { updatedAt: admin.firestore.FieldValue.serverTimestamp() };

                        if (sessData.dataHora.toMillis() !== ts.toMillis()) {
                            updates.dataHora = ts;
                            changed = true;
                        }
                        if (sessData.aluno !== alunoName) {
                            updates.aluno = alunoName;
                            changed = true;
                        }
                        if ((sessData.linkSala || "") !== linkSala) {
                            updates.linkSala = linkSala;
                            changed = true;
                        }
                        if (sessData.orientador !== ori.name) {
                            updates.orientador = ori.name;
                            changed = true;
                        }

                        if (changed) {
                            await sessDoc.ref.update(updates);
                            updatedCount++;
                        }
                    } else {
                        // New session
                        await db.collection("sessoes").add({
                            aluno: alunoName,
                            orientador: ori.name,
                            dataHora: ts,
                            calendarEventId: calendarEventId,
                            status: "Pendente",
                            linkSala: linkSala,
                            createdAt: admin.firestore.FieldValue.serverTimestamp()
                        });
                        newCount++;
                    }
                }
            } catch (err) {
                console.error(`[SYNC SESSIONS] Error for ${ori.name}:`, err.message);
            }
        }

        if (updatedCount > 0 || newCount > 0 || deletedCount > 0) {
            apiCache.invalidateMany(["sessoes", "overview"]);
        }

        return NextResponse.json({
            message: `Sincronização concluída. ${updatedCount} atualizadas, ${newCount} novas, ${deletedCount} removidas.`,
            updated: updatedCount,
            new: newCount,
            deleted: deletedCount
        });

    } catch (e) {
        console.error("[API SYNC SESSIONS] Global Error:", e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
