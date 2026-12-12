import { NextResponse } from "next/server";
import fs from "fs";
import { DATA_PATHS } from "@/lib/dataPaths";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    if (!fs.existsSync(DATA_PATHS.phase1Archive)) {
      return NextResponse.json({
        success: true,
        archive: null,
      });
    }
    const raw = JSON.parse(fs.readFileSync(DATA_PATHS.phase1Archive, "utf-8"));
    return NextResponse.json({
      success: true,
      archive: raw,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err?.message || "Failed to load archive" },
      { status: 500 }
    );
  }
}
