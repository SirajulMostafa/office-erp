import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getModuleByKey } from "@/lib/modules-registry";
import { getColumnsForModule } from "@/lib/columns-registry";
import { updateRow, deleteRow, validateRow } from "@/lib/crud";
import { can, denyReason } from "@/lib/permissions";

// PATCH /api/data/<moduleKey>/<rowId>  body: { row: { col: value, ... } }
//   -> Updates the row identified by <rowId> (which is the unique code for
//      seeded entities, or the `recordId` for unseeded modules). Returns the
//      updated row, or { error, errors }.
// DELETE /api/data/<moduleKey>/<rowId>
//   -> Soft-deletes the row. Returns { ok: true }.

type Row = Record<string, unknown>;

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ moduleKey: string; rowId: string }> },
) {
  const { moduleKey, rowId } = await params;
  if (!getModuleByKey(moduleKey)) {
    return NextResponse.json({ error: "unknown module" }, { status: 404 });
  }
  const user = await getCurrentUser(req);
  if (!user) return NextResponse.json({ error: "no session" }, { status: 401 });

  // RBAC — update access
  if (!can(user.role, "update", moduleKey)) {
    return NextResponse.json(
      { error: "access denied", reason: denyReason(user.role, "update", moduleKey) },
      { status: 403 },
    );
  }

  const body = (await req.json().catch(() => null)) as { row?: Row } | null;
  if (!body?.row || typeof body.row !== "object") {
    return NextResponse.json({ error: "missing `row` body" }, { status: 400 });
  }

  const columns = getColumnsForModule(moduleKey);
  const errors = validateRow(moduleKey, body.row, columns, "update");
  if (errors) {
    return NextResponse.json({ error: "validation failed", errors }, { status: 422 });
  }

  try {
    const updated = await updateRow(moduleKey, rowId, body.row, user.id);
    return NextResponse.json({ ok: true, row: updated });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    if (msg === "not found") {
      return NextResponse.json({ error: `Row "${rowId}" not found in module "${moduleKey}".` }, { status: 404 });
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ moduleKey: string; rowId: string }> },
) {
  const { moduleKey, rowId } = await params;
  if (!getModuleByKey(moduleKey)) {
    return NextResponse.json({ error: "unknown module" }, { status: 404 });
  }
  const user = await getCurrentUser(req);
  if (!user) return NextResponse.json({ error: "no session" }, { status: 401 });

  // RBAC — delete access
  if (!can(user.role, "delete", moduleKey)) {
    return NextResponse.json(
      { error: "access denied", reason: denyReason(user.role, "delete", moduleKey) },
      { status: 403 },
    );
  }

  try {
    await deleteRow(moduleKey, rowId, user.id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    if (msg === "not found") {
      return NextResponse.json({ error: `Row "${rowId}" not found in module "${moduleKey}".` }, { status: 404 });
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
