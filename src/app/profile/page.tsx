"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ShieldCheck, ShieldAlert, LogOut, Smartphone, KeyRound, Save } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useMe } from "@/hooks/use-erp";

export default function ProfilePage() {
  const router = useRouter();
  const { data: meData } = useMe();
  const [qrDataUrl, setQrDataUrl] = React.useState<string | null>(null);
  const [otpauthUrl, setOtpauthUrl] = React.useState<string | null>(null);
  const [setupMode, setSetupMode] = React.useState<"idle" | "pending" | "enabled">("idle");
  const [verifyCode, setVerifyCode] = React.useState("");
  const [disableCode, setDisableCode] = React.useState("");
  const [disablePassword, setDisablePassword] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  // Fetch the user's current 2FA status once on mount.
  React.useEffect(() => {
    setSetupMode(meData?.user?.twoFactorEnabled ? "enabled" : "idle");
  }, [meData?.user?.twoFactorEnabled]);

  async function startSetup() {
    setBusy(true);
    try {
      const r = await fetch("/api/auth/2fa/setup", { method: "POST" });
      const data = await r.json();
      if (!r.ok) {
        toast.error("Failed to start 2FA setup", { description: data.error });
        return;
      }
      setQrDataUrl(data.qrDataUrl);
      setOtpauthUrl(data.otpauthUrl);
      setSetupMode("pending");
      toast.success("Scan the QR code with your authenticator app, then enter the 6-digit code below.");
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    if (verifyCode.length !== 6) {
      toast.error("Enter the 6-digit code from your authenticator app.");
      return;
    }
    setBusy(true);
    try {
      const r = await fetch("/api/auth/2fa/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: verifyCode }),
      });
      const data = await r.json();
      if (!r.ok) {
        toast.error("Verification failed", { description: data.error });
        return;
      }
      setSetupMode("enabled");
      setVerifyCode("");
      setQrDataUrl(null);
      setOtpauthUrl(null);
      toast.success(data.message ?? "2FA enabled.");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    if (disableCode.length !== 6 || !disablePassword) {
      toast.error("Enter your password and a valid 2FA code to disable.");
      return;
    }
    setBusy(true);
    try {
      const r = await fetch("/api/auth/2fa/disable", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: disableCode, password: disablePassword }),
      });
      const data = await r.json();
      if (!r.ok) {
        toast.error("Could not disable 2FA", { description: data.error });
        return;
      }
      setSetupMode("idle");
      setDisableCode("");
      setDisablePassword("");
      toast.success("2FA disabled.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    toast.success("Signed out.");
    router.push("/login");
    router.refresh();
  }

  const roleRequires2FA = (() => {
    const r = meData?.user?.role as string | undefined;
    return r === "SUPER_ADMIN" || r === "FINANCE" || r === "HR";
  })();

  return (
    <div className="container mx-auto py-8 max-w-2xl">
      <h1 className="text-2xl font-semibold mb-2">My profile</h1>
      <p className="text-sm text-muted-foreground mb-6">
        Signed in as <strong>{meData?.user?.name ?? "—"}</strong> ({meData?.user?.email ?? "—"}).
        Role: <Badge variant="secondary">{meData?.user?.role ?? "—"}</Badge>
      </p>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {setupMode === "enabled" ? (
              <ShieldCheck className="size-4 text-emerald-600" />
            ) : roleRequires2FA ? (
              <ShieldAlert className="size-4 text-amber-600" />
            ) : (
              <Smartphone className="size-4" />
            )}
            Two-Factor Authentication (2FA)
          </CardTitle>
          <CardDescription>
            {setupMode === "enabled"
              ? "2FA is enabled on this account. You are asked for a 6-digit code on every login."
              : roleRequires2FA
              ? "Your role requires 2FA. Enable it now to comply with the office security policy."
              : "Optional 2FA via TOTP. Use Google Authenticator, 1Password, or Authy."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {setupMode === "idle" && (
            <Button onClick={startSetup} disabled={busy}>
              <KeyRound className="size-4 mr-1.5" />
              Enable 2FA
            </Button>
          )}

          {setupMode === "pending" && qrDataUrl && (
            <div className="space-y-3">
              <div className="flex flex-col items-center gap-2">
                <img src={qrDataUrl} alt="2FA QR code" className="border rounded-lg" />
                <details className="text-xs text-muted-foreground w-full">
                  <summary className="cursor-pointer">Can&apos;t scan? Show manual key</summary>
                  <code className="block bg-muted p-2 rounded mt-1 break-all">{otpauthUrl}</code>
                </details>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="verify">Enter the 6-digit code from your authenticator app</Label>
                <Input
                  id="verify"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, ""))}
                  disabled={busy}
                  placeholder="123456"
                />
              </div>
              <Button onClick={verify} disabled={busy}>
                <Save className="size-4 mr-1.5" />
                Confirm & enable
              </Button>
            </div>
          )}

          {setupMode === "enabled" && (
            <div className="space-y-3">
              <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 space-y-3">
                <div className="text-sm font-medium text-destructive">Disable 2FA</div>
                <div className="space-y-1.5">
                  <Label htmlFor="dis-pw">Confirm password</Label>
                  <Input
                    id="dis-pw"
                    type="password"
                    value={disablePassword}
                    onChange={(e) => setDisablePassword(e.target.value)}
                    disabled={busy}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="dis-code">2FA code</Label>
                  <Input
                    id="dis-code"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    value={disableCode}
                    onChange={(e) => setDisableCode(e.target.value.replace(/\D/g, ""))}
                    disabled={busy}
                    placeholder="123456"
                  />
                </div>
                <Button variant="destructive" size="sm" onClick={disable} disabled={busy}>
                  Disable 2FA
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Session</CardTitle>
          <CardDescription>Sign out of your account on this device.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" onClick={signOut}>
            <LogOut className="size-4 mr-1.5" />
            Sign out
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
