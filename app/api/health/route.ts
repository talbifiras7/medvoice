import { connection } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  // Never prerender: the result must reflect the database at request time.
  await connection();

  try {
    // $connect() only creates a pool, so run a real query.
    await prisma.$queryRaw`SELECT 1`;
    return Response.json({ status: "ok" });
  } catch (error) {
    console.error("Database health check failed:", error);
    return Response.json({ status: "unavailable" }, { status: 503 });
  }
}
