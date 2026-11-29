import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import {
  buildDefaultConfig,
  mergeWithDefaults,
  type UserViewConfig,
} from "@/lib/columns-registry";
import { getModuleByKey } from "@/lib/modules-registry";

// GET /api/preferences?module=<key>
//  - Returns { config } for the current user + module. Falls back to defaults
//    if the user has no saved pref. Always returns a fully-merged config so
//    the client can render immediately.
// PUT  /api/preferences?module=<key>  body: Partial<UserViewConfig>
//  - Upserts the user's view preference for this module. Writes an audit log.
// DELETE /api/preferences?module=<key>
//  - Resets the user's view preference for this module (delete + audit log).

export async function GET(req: Request) {
  const url = new URL(req.url);
  const moduleKey = url.searchParams.get("module");
  if (!moduleKey) {
    return NextResponse.json({ error: "missing `module` param" }, { status: 400 });
  }
  if (!getModuleByKey(moduleKey)) {
    return NextResponse.json({ error: "unknown module" }, { status: 404 });
  }
  const user = await getCurrentUser(req);
  if (!user) return NextResponse.json({ error: "no session" }, { status: 401 });

  const pref = await db.userViewPreference.findUnique({
    where: { userId_moduleKey: { userId: user.id, moduleKey } },
  });
  let stored: Partial<UserViewConfig> | null = null;
  if (pref?.config) {
    try {
      stored = JSON.parse(pref.config) as Partial<UserViewConfig>;
    } catch {
      stored = null;
    }
  }
  const merged = mergeWithDefaults(moduleKey, stored);
  return NextResponse.json({
    config: merged,
    isDefault: !pref,
    userId: user.id,
    userName: user.name,
    userRole: user.role,
  });
}

export async function PUT(req: Request) {
  const url = new URL(req.url);
  const moduleKey = url.searchParams.get("module");
  if (!moduleKey) {
    return NextResponse.json({ error: "missing `module` param" }, { status: 400 });
  }
  if (!getModuleByKey(moduleKey)) {
    return NextResponse.json({ error: "unknown module" }, { status: 404 });
  }
  const user = await getCurrentUser(req);
  if (!user) return NextResponse.json({ error: "no session" }, { status: 401 });

  const body = (await req.json()) as Partial<UserViewConfig>;
  // Merge with current stored config so partial PUTs (e.g. only `widths`)
  // don't blow away the rest.
  const existing = await db.userViewPreference.findUnique({
    where: { userId_moduleKey: { userId: user.id, moduleKey } },
  });
  let prev: Partial<UserViewConfig> = {};
  if (existing?.config) {
    try {
      prev = JSON.parse(existing.config) as Partial<UserViewConfig>;
    } catch {
      prev = {};
    }
  }
  const next: UserViewConfig = mergeWithDefaults(moduleKey, { ...prev, ...body });

  const mod = await db.module.findUnique({ where: { key: moduleKey } });
  if (!mod) return NextResponse.json({ error: "module not in db" }, { status: 500 });

  const upserted = await db.userViewPreference.upsert({
    where: { userId_moduleKey: { userId: user.id, moduleKey } },
    create: {
      userId: user.id,
      moduleId: mod.id,
      moduleKey,
      config: JSON.stringify(next),
    },
    update: { config: JSON.stringify(next) },
  });

  await db.auditLog.create({
    data: {
      userId: user.id,
      action: "view_pref_saved",
      entity: `module:${moduleKey}`,
      entityId: upserted.id,
      before: existing?.config ?? null,
      after: JSON.stringify(next),
    },
  });

  return NextResponse.json({ ok: true, config: next });
}

export async function DELETE(req: Request) {
  const url = new URL(req.url);
  const moduleKey = url.searchParams.get("module");
  if (!moduleKey) {
    return NextResponse.json({ error: "missing `module` param" }, { status: 400 });
  }
  const user = await getCurrentUser(req);
  if (!user) return NextResponse.json({ error: "no session" }, { status: 401 });

  const existing = await db.userViewPreference.findUnique({
    where: { userId_moduleKey: { userId: user.id, moduleKey } },
  });
  if (existing) {
    await db.userViewPreference.delete({ where: { id: existing.id } });
    await db.auditLog.create({
      data: {
        userId: user.id,
        action: "view_pref_reset",
        entity: `module:${moduleKey}`,
        entityId: existing.id,
        before: existing.config,
        after: null,
      },
    });
  }
  return NextResponse.json({ ok: true, config: buildDefaultConfig(moduleKey) });
}
