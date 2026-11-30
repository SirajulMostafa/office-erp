// GET /api/import-jobs?module=...
//   -> Returns the most recent CSV import jobs for the caller (most
//      recent first). The audit-log module surfaces this as a tab.
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { db } from "@/lib/db";

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const url = new URL(req.url);
  const moduleKey = url.searchParams.get("module");
  const where: { userId: string; moduleKey?: string } = { userId: user.id };
  if (moduleKey) where.moduleKey = moduleKey;

  const jobs = await db.csvImportJob.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return NextResponse.json({
    jobs: jobs.map((j) => ({
      id: j.id,
      moduleKey: j.moduleKey,
      fileName: j.fileName,
      fileType: j.fileType,
      totalRows: j.totalRows,
      importedRows: j.importedRows,
      errorRows: j.errorRows,
      errors: j.errors ? JSON.parse(j.errors) : null,
      dryRun: j.dryRun,
      status: j.status,
      createdAt: j.createdAt.toISOString(),
    })),
  });
}
