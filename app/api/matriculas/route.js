import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/firebase-admin";
import admin from "firebase-admin";
import { moveToLixeira } from "@/lib/lixeira";
import { apiCache } from "@/lib/cache";
import { deleteEvent } from "@/lib/calendar";
import { formatTel, formatLink } from "@/lib/utils";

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

const norm = (v) => (v != null ? String(v).trim() : "");

// GET: fetch students from Firestore
export const dynamic = "force-dynamic";
export async function GET(request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });

        const query = new URL(request.url).searchParams;
        const requestedEmail = query.get("email");

        const isAdmin = session.user.role === "coord";
        const isOrientadorMode = (session.user.role === "orientador" || !!session.user.impersonating) || (!!requestedEmail && isAdmin);
        const effectiveEmail = (requestedEmail || session.user.impersonating?.email || session.user.email).toLowerCase();

        const cacheKey = `matriculas:${effectiveEmail}:${session.user.role}`;

        const alunos = await apiCache.get(cacheKey, 90, async () => {
            let orientNameFilter = null;
            if (isOrientadorMode) {
                const userDoc = await db.collection("users").doc(effectiveEmail).get();
                if (userDoc.exists) orientNameFilter = userDoc.data().name?.toUpperCase();
            }

            // Build orientador linkMeet map (single source of truth for links)
            const usersSnap = await db.collection("users").get();
            const oriLinkMap = {};
            usersSnap.forEach(u => {
                const ud = u.data();
                if (ud.name) oriLinkMap[ud.name.toUpperCase()] = (ud.linkMeet || "").trim();
            });

            let q = db.collection("alunos");
            if (isOrientadorMode && orientNameFilter) {
                q = q.where("orientador", "==", orientNameFilter);
            }

            const snapshot = await q.get();
            const result = [];
            snapshot.forEach(doc => {
                const d = doc.data();
                const oriName = (d.orientador || "").toUpperCase();
                result.push({
                    id: doc.id,
                    nome: d.nome || "",
                    nomeProprio: d.nomeProprio || (d.nome?.trim().split(/\s+/)[0] || ""),
                    sobrenome: d.sobrenome || (d.nome?.trim().split(/\s+/).slice(1).join(" ") || ""),
                    etapa: d.etapa || "",
                    email: (d.email || "").toLowerCase(),
                    telefone: d.telefone || "",
                    status: d.status || "Ativo",
                    orientador: d.orientador || "",
                    linkSala: oriLinkMap[oriName] || d.linkSala || "",
                    servico: d.categoria || d.servico || "BS FLOW",
                });
            });
            result.sort((a, b) => a.nome.localeCompare(b.nome));
            return result;
        });

        return NextResponse.json({ alunos });
    } catch (e) {
        console.error("[API MATRICULAS GET] Error:", e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

// POST: Add new student
export async function POST(request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });

        const body = await request.json();
        console.log("[API MATRICULAS POST] Recebido:", body);

        let finalLinkSala = body.linkSala || "";
        if (body.orientador) {
            console.log("[API MATRICULAS POST] Buscando link do orientador:", body.orientador);
            const orQuery = await db.collection("users").where("name", "==", body.orientador).limit(1).get();
            if (!orQuery.empty && orQuery.docs[0].data().linkMeet) {
                finalLinkSala = orQuery.docs[0].data().linkMeet;
                console.log("[API MATRICULAS POST] Link encontrado:", finalLinkSala);
            }
        }

        const alunoData = {
            nome: (body.nomeCompleto || body.nome || "").toUpperCase(),
            nomeProprio: body.nome || "",
            sobrenome: body.sobrenome || "",
            etapa: body.etapa || "",
            email: (body.email || "").toLowerCase(),
            telefone: formatTel(body.telefone),
            status: body.status || "Ativo",
            orientador: body.orientador || "",
            linkSala: formatLink(finalLinkSala),
            categoria: body.servico || "BS FLOW",
            dataCadastro: admin.firestore.FieldValue.serverTimestamp()
        };

        console.log("[API MATRICULAS POST] Salvando aluno:", alunoData);
        const docRef = await db.collection("alunos").add(alunoData);
        console.log("[API MATRICULAS POST] Sucesso! ID:", docRef.id);

        apiCache.invalidateMany(["matriculas", "overview", "sessoes"]);
        return NextResponse.json({ ok: true, id: docRef.id });
    } catch (e) {
        console.error("[API MATRICULAS POST] Error:", e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

// PUT: update aluno fields by ID (doc ID)
export async function PUT(request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });

        const body = await request.json();
        const { id, rowNum, orientador, status, telefone, nome, etapa, email, linkSala, servico } = body;

        // Use ID if available, otherwise fallback to rowNum (though rowNum is legacy now)
        // If frontend still sends rowNum, we might need to find the ID first, 
        // but better to just fix the frontend.
        const targetId = id;
        if (!targetId) return NextResponse.json({ error: "ID obrigatório" }, { status: 400 });

        const { nomeProprio, sobrenome } = body;
        const targetNome = body.nome || body.nomeCompleto;

        const docRef = db.collection("alunos").doc(targetId);
        const updateData = {};
        if (targetNome !== undefined) updateData.nome = targetNome.toUpperCase();
        if (nomeProprio !== undefined) updateData.nomeProprio = nomeProprio;
        if (sobrenome !== undefined) updateData.sobrenome = sobrenome;
        if (etapa !== undefined) updateData.etapa = etapa;
        if (email !== undefined) updateData.email = email.toLowerCase();
        if (telefone !== undefined) updateData.telefone = formatTel(telefone);
        if (status !== undefined) updateData.status = status;

        let finalLinkSala = linkSala;
        if (orientador !== undefined) {
            updateData.orientador = orientador;
            if (orientador !== "") {
                const orQuery = await db.collection("users").where("name", "==", orientador).limit(1).get();
                if (!orQuery.empty && orQuery.docs[0].data().linkMeet) {
                    finalLinkSala = orQuery.docs[0].data().linkMeet;
                }
            }
        }

        if (finalLinkSala !== undefined) updateData.linkSala = formatLink(finalLinkSala);
        if (servico !== undefined) updateData.categoria = servico;

        const oldSnap = await docRef.get();
        const oldData = oldSnap.data() || {};

        await docRef.update(updateData);

        // --- INACTIVATION LOGIC ---
        if (status === "Inativo" && oldData.status !== "Inativo") {
            const nowMs = Date.now();
            const futureSessSnap = await db.collection("sessoes")
                .where("aluno", "==", oldData.nome?.toUpperCase())
                .get();

            const futureDocs = futureSessSnap.docs.filter(doc => {
                const dt = doc.data().dataHora?.toMillis?.() || 0;
                return dt > nowMs;
            });

            if (futureDocs.length > 0) {
                const orientador = oldData.orientador;
                const calendarId = orientador ? await getOrientadorCalendar(orientador) : null;
                const userEmail = session.user?.email || "unknown";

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
                console.log(`[INATIVAR] Removidas ${futureDocs.length} sessões futuras para ${oldData.nome}`);
            }
        }

        // Invalidate specific matriculas and related caches completely
        apiCache.invalidateMany(["matriculas", "overview", "sessoes", "feedbacks"]);
        return NextResponse.json({ ok: true });
    } catch (e) {
        console.error("[API MATRICULAS PUT] Error:", e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

// DELETE: soft delete aluno
export async function DELETE(request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });

        const body = await request.json();
        const { id } = body;
        if (!id) return NextResponse.json({ error: "ID obrigatório" }, { status: 400 });

        const docRef = db.collection("alunos").doc(id);
        const docSnap = await docRef.get();
        if (!docSnap.exists) return NextResponse.json({ error: "Aluno não encontrado" }, { status: 404 });

        const docData = docSnap.data();
        const alunoNome = docData.nome?.toUpperCase();
        const userEmail = session.user?.email || "unknown";

        // 1. Move Student to Lixeira
        await moveToLixeira("alunos", id, docData, userEmail);

        // 2. Cascade Sessions
        const sessSnap = await db.collection("sessoes").where("aluno", "==", alunoNome).get();
        if (!sessSnap.empty) {
            const orientador = docData.orientador;
            const calendarId = orientador ? await getOrientadorCalendar(orientador) : null;
            for (const sDoc of sessSnap.docs) {
                const sData = sDoc.data();
                await moveToLixeira("sessoes", sDoc.id, sData, userEmail);
                if (calendarId && sData.calendarEventId) {
                    await deleteEvent(calendarId, sData.calendarEventId).catch(() => { });
                }
                await sDoc.ref.delete();
            }
        }

        // 3. Cascade Feedbacks
        const fbSnap = await db.collection("feedbacks").where("aluno", "==", alunoNome).get();
        for (const fDoc of fbSnap.docs) {
            await moveToLixeira("feedbacks", fDoc.id, fDoc.data(), userEmail);
            await fDoc.ref.delete();
        }

        // 4. Delete Student
        await docRef.delete();

        apiCache.invalidateMany(["matriculas", "overview", "sessoes", "feedbacks", "pagamentos"]);
        return NextResponse.json({ ok: true });
    } catch (e) {
        console.error("[API MATRICULAS DELETE] Error:", e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

