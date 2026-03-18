import { NextResponse } from "next/server";
import { db, getStorage } from "@/lib/firebase-admin";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";

export async function POST(req) {
    try {
        const session = await getServerSession(authOptions);
        if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

        const formData = await req.formData();
        const description = formData.get("description");
        const priority = formData.get("priority");
        const file = formData.get("file");
        const userEmail = session.user.email;
        const timestamp = new Date().toISOString();

        let imageUrl = null;

        if (file && typeof file !== "string") {
            const bucket = getStorage();
            const buffer = Buffer.from(await file.arrayBuffer());
            const fileName = `reports/${Date.now()}-${file.name}`;
            const fileUpload = bucket.file(fileName);

            await fileUpload.save(buffer, {
                metadata: { contentType: file.type },
            });

            // Make the file public or get a signed URL. 
            // For simplicity in this internal tool, we can use the gstatic URL pattern if permissions allow, 
            // or better, a signed URL or just the path.
            // Let's use a simple public URL strategy if the bucket is public, or a placeholder for now.
            imageUrl = `https://storage.googleapis.com/${bucket.name}/${fileName}`;
        }

        await db.collection("error_reports").add({
            userEmail,
            timestamp,
            description,
            priority,
            imageUrl,
            status: "Pendente"
        });

        return NextResponse.json({ ok: true });
    } catch (error) {
        console.error("[REPORT_ERROR_API]", error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
