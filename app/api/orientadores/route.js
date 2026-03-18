import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/firebase-admin";
import admin from "firebase-admin";
import { createOrientadorCalendar, shareCalendar } from "@/lib/calendar";
import { moveToLixeira } from "@/lib/lixeira";
import { apiCache } from "@/lib/cache";
import { formatTel, formatLink } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET() {
    try {
        const session = await getServerSession(authOptions);
        if (!session || session.user.role !== "coord" || !!session.user.impersonating) {
            return NextResponse.json({ error: "Não autorizado" }, { status: 403 });
        }

        const data = await apiCache.get("orientadores", 120, async () => {
            const snapshotOri = await db.collection("users").where("role", "==", "orientador").get();
            const snapshotCoord = await db.collection("users").where("role", "==", "coord").get();

            const result = [];
            const processDoc = (doc) => {
                const d = doc.data();
                result.push({
                    id: doc.id,
                    email: doc.id,
                    nome: d.name,
                    nomeProprio: d.nomeProprio || (d.name?.trim().split(/\s+/)[0] || ""),
                    sobrenome: d.sobrenome || (d.name?.trim().split(/\s+/).slice(1).join(" ") || ""),
                    calendarId: d.calendarId || "",
                    linkMeet: d.linkMeet || "",
                    telefone: d.telefone || "",
                    chavePix: d.chavePix || "",
                    status: d.status || "Ativo",
                    role: d.role,
                    roles: d.roles || [d.role || "orientador"]
                });
            };
            snapshotOri.forEach(processDoc);
            snapshotCoord.forEach(processDoc);
            result.sort((a, b) => a.nome.localeCompare(b.nome));
            return result;
        });

        return NextResponse.json(data);
    } catch (e) {
        console.error("[API ORIENTADORES GET] Error:", e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

export async function POST(request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || session.user.role !== "coord" || !!session.user.impersonating) {
            return NextResponse.json({ error: "Não autorizado" }, { status: 403 });
        }

        const body = await request.json();
        console.log("[API ORIENTADORES POST] Recebido:", body);
        const { nome, email, calendarId, chavePix, telefone, linkMeet } = body;
        if (!email) return NextResponse.json({ error: "Email obrigatório" }, { status: 400 });

        const emailLower = email.toLowerCase();
        let finalCalendarId = calendarId;

        if (!finalCalendarId && nome && email) {
            console.log("[API ORIENTADORES POST] Criando calendário para:", nome);
            try {
                finalCalendarId = await createOrientadorCalendar(nome);
                console.log("[API ORIENTADORES POST] Calendário criado:", finalCalendarId);
                await shareCalendar(finalCalendarId, emailLower);
            } catch (calErr) {
                console.warn("[API ORIENTADORES POST] Calendar creation/share failed:", calErr.message);
            }
        }

        const userData = {
            name: body.nome || nome,
            nomeProprio: body.nomeProprio || "",
            sobrenome: body.sobrenome || "",
            email: emailLower,
            calendarId: finalCalendarId || null,
            linkMeet: formatLink(linkMeet) || null,
            telefone: formatTel(telefone) || null,
            chavePix: chavePix || null,
            role: "orientador", // Ensure role is set
            status: "Ativo",
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        };

        console.log("[API ORIENTADORES POST] Salvando usuário:", userData);
        await db.collection("users").doc(emailLower).set(userData, { merge: true });
        console.log("[API ORIENTADORES POST] Sucesso!");

        apiCache.invalidateMany(["orientadores", "overview"]);
        return NextResponse.json({ ok: true, msg: "Orientador cadastrado com sucesso.", calendarId: finalCalendarId });
    } catch (e) {
        console.error("[API ORIENTADORES POST] Error:", e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

export async function PUT(request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || session.user.role !== "coord" || !!session.user.impersonating) {
            return NextResponse.json({ error: "Não autorizado" }, { status: 403 });
        }

        const body = await request.json();
        const { nomeOriginal, nome, email, calendarId, telefone, chavePix, linkMeet, status } = body;

        // Find by name since email might change, or use doc ID if passed from frontend
        // For compatibility with the current frontend which sends nomeOriginal:
        let userDoc = null;
        const q = await db.collection("users").where("name", "==", nomeOriginal).limit(1).get();
        if (!q.empty) userDoc = q.docs[0];

        if (!userDoc) {
            return NextResponse.json({ error: "Orientador não encontrado" }, { status: 404 });
        }

        const oldEmail = userDoc.id;
        const newEmail = email ? email.toLowerCase() : oldEmail;
        const finalTel = telefone !== undefined ? formatTel(telefone) : (userDoc.data().telefone || null);

        const updateData = {
            name: nome || userDoc.data().name,
            nomeProprio: body.nomeProprio !== undefined ? body.nomeProprio : (userDoc.data().nomeProprio || ""),
            sobrenome: body.sobrenome !== undefined ? body.sobrenome : (userDoc.data().sobrenome || ""),
            calendarId: calendarId || userDoc.data().calendarId || null,
            linkMeet: linkMeet !== undefined ? formatLink(linkMeet) : (userDoc.data().linkMeet || null),
            telefone: finalTel,
            status: status !== undefined ? status : (userDoc.data().status || "Ativo"),
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        };

        const oldData = userDoc.data();
        const isInactivating = status === "Inativo" && oldData.status !== "Inativo";
        console.log(`[API ORIENTADORES PUT] Editando: ${nomeOriginal}. Novo Status: ${status}. Inativando agora? ${isInactivating}`);

        if (newEmail !== oldEmail) {
            // Delete old, create new
            const data = { ...userDoc.data(), ...updateData, email: newEmail };
            await db.collection("users").doc(newEmail).set(data);
            await db.collection("users").doc(oldEmail).delete();
        } else {
            await db.collection("users").doc(oldEmail).update(updateData);
        }

        // --- MONITOR INACTIVATION SIDE-EFFECTS ---
        if (isInactivating) {
            const monitorName = oldData.name;
            const monitorNameUpper = (monitorName || "").toUpperCase();
            console.log(`[INATIVAR MONITOR] Iniciando limpeza para: ${monitorName} (${monitorNameUpper})`);

            // 1. Unassign Students (Set to "Pendente")
            const studentsSnap = await db.collection("alunos").where("orientador", "==", monitorName).get();
            console.log(`[INATIVAR MONITOR] Alunos encontrados: ${studentsSnap.size}`);
            if (!studentsSnap.empty) {
                const batch = db.batch();
                studentsSnap.forEach(sDoc => {
                    console.log(`[INATIVAR MONITOR] Desatribuindo aluno: ${sDoc.data().nome}`);
                    batch.update(sDoc.ref, { orientador: "" });
                });
                await batch.commit();
            }

            // 2. Delete Future Sessions
            const nowMs = Date.now();
            const sessionsSnap = await db.collection("sessoes").where("orientador", "==", monitorNameUpper).get();
            const futureDocs = sessionsSnap.docs.filter(doc => {
                const d = doc.data();
                const ts = d.dataHora?.toMillis?.() || 0;
                return ts > nowMs;
            });
            console.log(`[INATIVAR MONITOR] Sessões futuras encontradas: ${futureDocs.length}`);

            if (futureDocs.length > 0) {
                const userEmail = session.user?.email || "unknown";
                const calendarId = oldData.calendarId;
                const { deleteEvent } = require("@/lib/calendar");

                for (const sessDoc of futureDocs) {
                    const sData = sessDoc.data();
                    // Move to lixeira
                    await moveToLixeira("sessoes", sessDoc.id, sData, userEmail);
                    // Remove from Calendar
                    if (calendarId && sData.calendarEventId) {
                        await deleteEvent(calendarId, sData.calendarEventId).catch(() => { });
                    }
                    // Delete from Firestore
                    await sessDoc.ref.delete();
                }
                console.log(`[INATIVAR MONITOR] Removidas ${futureDocs.length} sessões futuras de ${monitorName}`);
            }
        }

        apiCache.invalidateMany(["orientadores", "overview"]);
        return NextResponse.json({ ok: true });
    } catch (e) {
        console.error("[API ORIENTADORES PUT] Error:", e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

export async function DELETE(request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || session.user.role !== "coord") {
            return NextResponse.json({ error: "Não autorizado" }, { status: 403 });
        }

        const { email } = await request.json();
        if (!email) return NextResponse.json({ error: "Email obrigatório" }, { status: 400 });

        const emailLower = email.toLowerCase();
        const docRef = db.collection("users").doc(emailLower);
        const docSnap = await docRef.get();
        if (!docSnap.exists) return NextResponse.json({ error: "Orientador não encontrado" }, { status: 404 });

        const userEmail = session.user?.email || "unknown";

        // Move to lixeira
        await moveToLixeira("users", emailLower, docSnap.data(), userEmail);

        // Delete
        await docRef.delete();

        apiCache.invalidateMany(["orientadores", "overview"]);
        return NextResponse.json({ ok: true });
    } catch (e) {
        console.error("[API ORIENTADORES DELETE] Error:", e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

