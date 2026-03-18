import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { cookies } from "next/headers";

export async function POST(request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || session.user.role !== "coord") {
            return NextResponse.json({ error: "Access denied" }, { status: 403 });
        }

        const { email, name } = await request.json();

        const cookieStore = cookies();

        if (email) {
            // Set impersonation cookie
            cookieStore.set("bsflow_impersonate", JSON.stringify({ email, name }), {
                path: "/",
                maxAge: 60 * 60 * 24, // 24 hours
                httpOnly: true,
                sameSite: "lax",
            });
        } else {
            // Clear impersonation cookie
            cookieStore.delete("bsflow_impersonate");
        }

        return NextResponse.json({ success: true });
    } catch (e) {
        console.error("[IMPERSONATE API] Error:", e);
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
