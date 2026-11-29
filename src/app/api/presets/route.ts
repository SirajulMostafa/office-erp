import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import {
  buildDefaultConfig,
  mergeWithDefaults,
  type UserViewConfig,
} from "@/lib/columns-registry";
import { getModuleByKey } from "@/lib/modules-registry";

// GET  /api/presets?module=<key>
//   -> { presets: [{ id, name, isDefault, updatedAt, config }] }
// PUT  /api/presets?module=<key>  body: { name, config, makeDefault? }
//   -> { ok: true, preset: {...} }   (creates or updates by name)
// POST /api/presets?module=<key>  body: { name, config, makeDefault? }
//   -> { ok: true, preset: {...} }   (alias for PUT — same semantics)
// DELETE /api/presets?id=<presetId>
//   -> { ok: true }
// PATCH /api/presets?id=<presetId>  body: { makeDefault?: boolean, name?: string }
//   -> { ok: true, preset: {...} }

async function getUser(req: Request) {
  const user = await getCurrentUser(req);
  if (!user) return null;
  return user;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const moduleKey = url.searchParams.get("module");
  if (!moduleKey) return NextResponse.json({ error: "missing `module` param" }, { status: 400 });
  if (!getModuleByKey(moduleKey)) return NextResponse.json({ error: "unknown module" }, { status: 404 });
  const user = await getUser(req);
  if (!user) return NextResponse.json({ error: "no session" }, { status: 401 });

  const mod = await db.module.findUnique({ where: { key: moduleKey } });
  if (!mod) return NextResponse.json({ error: "module not in db" }, { status: 500 });

  const rows = await db.viewPreset.findMany({
    where: { userId: user.id, moduleKey },
    orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }],
  });

  const presets = rows.map((r) => {
    let cfg: UserViewConfig;
    try {
      cfg = mergeWithDefaults(moduleKey, JSON.parse(r.config) as Partial<UserViewConfig>);
    } catch {
      cfg = buildDefaultConfig(moduleKey);
    }
    return {
      id: r.id,
      name: r.name,
      moduleKey: r.moduleKey,
      isDefault: r.isDefault,
      config: cfg,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    };
  });

  return NextResponse.json({ presets });
}

async function upsertPreset(req: Request, methodIsPost: boolean) {
  const url = new URL(req.url);
  const moduleKey = url.searchParams.get("module");
  if (!moduleKey) return NextResponse.json({ error: "missing `module` param" }, { status: 400 });
  if (!getModuleByKey(moduleKey)) return NextResponse.json({ error: "unknown module" }, { status: 404 });
  const user = await getUser(req);
  if (!user) return NextResponse.json({ error: "no session" }, { status: 401 });

  const body = (await req.json()) as { name?: string; config?: Partial<UserViewConfig>; makeDefault?: boolean };
  if (!body.name || !body.name.trim()) return NextResponse.json({ error: "preset name required" }, { status: 400 });
  if (body.name.length > 80) return NextResponse.json({ error: "preset name too long (max 80 chars)" }, { status: 400 });

  const mod = await db.module.findUnique({ where: { key: moduleKey } });
  if (!mod) return NextResponse.json({ error: "module not in db" }, { status: 500 });

  const cfg = mergeWithDefaults(moduleKey, body.config ?? null);
  const cfgJson = JSON.stringify(cfg);
  const name = body.name.trim();
  const makeDefault = body.makeDefault === true;

  // If makeDefault, clear the default flag on other presets for this user+module.
  if (makeDefault) {
    await db.viewPreset.updateMany({
      where: { userId: user.id, moduleKey, isDefault: true },
      data: { isDefault: false },
    });
  }

  const existing = await db.viewPreset.findUnique({
    where: { userId_moduleKey_name: { userId: user.id, moduleKey, name } },
  });

  let preset;
  if (existing) {
    // Update existing preset's config + default flag.
    preset = await db.viewPreset.update({
      where: { id: existing.id },
      data: { config: cfgJson, isDefault: makeDefault ? true : existing.isDefault },
    });
  } else {
    preset = await db.viewPreset.create({
      data: {
        userId: user.id,
        moduleId: mod.id,
        moduleKey,
        name,
        config: cfgJson,
        isDefault: makeDefault,
      },
    });
  }

  await db.auditLog.create({
    data: {
      userId: user.id,
      action: methodIsPost ? "view_preset_created" : "view_preset_updated",
      entity: `module:${moduleKey}`,
      entityId: preset.id,
      before: existing?.config ?? null,
      after: cfgJson,
    },
  });

  return NextResponse.json({ ok: true, preset });
}

export const PUT = (req: Request) => upsertPreset(req, false);
export const POST = (req: Request) => upsertPreset(req, true);

export async function DELETE(req: Request) {
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "missing `id` param" }, { status: 400 });
  const user = await getUser(req);
  if (!user) return NextResponse.json({ error: "no session" }, { status: 401 });

  const existing = await db.viewPreset.findUnique({ where: { id } });
  if (!existing || existing.userId !== user.id) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  await db.viewPreset.delete({ where: { id } });
  await db.auditLog.create({
    data: {
      userId: user.id,
      action: "view_preset_deleted",
      entity: `module:${existing.moduleKey}`,
      entityId: existing.id,
      before: existing.config,
      after: null,
    },
  });
  return NextResponse.json({ ok: true });
}

export async function PATCH(req: Request) {
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "missing `id` param" }, { status: 400 });
  const user = await getUser(req);
  if (!user) return NextResponse.json({ error: "no session" }, { status: 401 });

  const existing = await db.viewPreset.findUnique({ where: { id } });
  if (!existing || existing.userId !== user.id) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const body = (await req.json()) as { name?: string; makeDefault?: boolean };

  if (body.makeDefault) {
    await db.viewPreset.updateMany({
      where: { userId: user.id, moduleKey: existing.moduleKey, isDefault: true },
      data: { isDefault: false },
    });
  }
  const updated = await db.viewPreset.update({
    where: { id },
    data: {
      name: body.name?.trim() || undefined,
      isDefault: body.makeDefault === true ? true : body.makeDefault === false ? false : undefined,
    },
  });
  return NextResponse.json({ ok: true, preset: updated });
}
