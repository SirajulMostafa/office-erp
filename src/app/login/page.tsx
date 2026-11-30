"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { LogIn, ShieldCheck, UserPlus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle,
} from "@/components/ui/card";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [twoFactorCode, setTwoFactorCode] = React.useState("");
  const [needs2FA, setNeeds2FA] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [showRegister, setShowRegister] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email || !password) {
      toast.error("Please enter your email and password.");
      return;
    }
    setSubmitting(true);
    try {
      const r = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          twoFactorCode: needs2FA ? twoFactorCode : undefined,
        }),
      });
      const data = await r.json();
      if (!r.ok) {
        // If the server says we need a 2FA code, surface the field.
        if (data.code === "NEED_2FA" || (data.error && data.error.includes("2FA"))) {
          setNeeds2FA(true);
          toast.error("Please enter your 6-digit 2FA code.");
          return;
        }
        toast.error("Login failed", { description: data.error ?? "Unknown error" });
        return;
      }
      toast.success("Welcome back.");
      router.push("/");
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-svh flex items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-950 dark:to-slate-900 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1">
          <div className="flex items-center justify-center mb-2">
            <div className="size-10 rounded-lg bg-primary flex items-center justify-center">
              <ShieldCheck className="size-5 text-primary-foreground" />
            </div>
          </div>
          <CardTitle className="text-2xl text-center">Office ERP</CardTitle>
          <CardDescription className="text-center">
            Sign in to your office management account
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={submitting}
                placeholder="you@company.com"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={submitting}
                required
              />
            </div>
            {needs2FA && (
              <div className="space-y-1.5">
                <Label htmlFor="2fa">2FA code (6 digits)</Label>
                <Input
                  id="2fa"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  value={twoFactorCode}
                  onChange={(e) => setTwoFactorCode(e.target.value.replace(/\D/g, ""))}
                  disabled={submitting}
                  placeholder="123456"
                  autoFocus
                  required
                />
                <p className="text-[11px] text-muted-foreground">
                  Open your authenticator app (Google Authenticator, 1Password, Authy) and enter the current 6-digit code.
                </p>
              </div>
            )}
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? "Signing in…" : (
                <>
                  <LogIn className="size-4 mr-1.5" />
                  {needs2FA ? "Verify & sign in" : "Sign in"}
                </>
              )}
            </Button>
            <p className="text-[11px] text-muted-foreground text-center">
              Demo seed users share password <code className="bg-muted px-1 rounded">office-erp-demo</code>.
              Try <code className="bg-muted px-1 rounded">sara@office-erp.test</code> for SUPER_ADMIN access.
            </p>
          </form>
        </CardContent>
        <CardFooter className="flex-col gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="w-full"
            onClick={() => setShowRegister(true)}
          >
            <UserPlus className="size-3.5 mr-1.5" />
            New here? Create an account
          </Button>
        </CardFooter>
      </Card>

      {showRegister && (
        <RegisterDialog onClose={() => setShowRegister(false)} onCreated={() => {
          setShowRegister(false);
          toast.success("Account created — you're now signed in.");
          router.push("/");
          router.refresh();
        }} />
      )}
    </div>
  );
}

function RegisterDialog({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name || !email || password.length < 8) {
      toast.error("All fields required; password ≥ 8 chars.");
      return;
    }
    setSubmitting(true);
    try {
      const r = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const data = await r.json();
      if (!r.ok) {
        toast.error("Registration failed", { description: data.error ?? "Unknown error" });
        return;
      }
      onCreated();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <Card className="w-full max-w-md" onClick={(e) => e.stopPropagation()}>
        <CardHeader>
          <CardTitle className="text-lg">Create an account</CardTitle>
          <CardDescription>
            The first account is automatically granted <strong>SUPER_ADMIN</strong> role. Subsequent accounts start as <strong>DEVELOPER</strong> and must be promoted by an admin.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="reg-name">Full name</Label>
              <Input id="reg-name" value={name} onChange={(e) => setName(e.target.value)} disabled={submitting} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="reg-email">Email</Label>
              <Input id="reg-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={submitting} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="reg-pw">Password (min 8 chars)</Label>
              <Input id="reg-pw" type="password" value={password} onChange={(e) => setPassword(e.target.value)} disabled={submitting} required />
            </div>
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? "Creating…" : "Create account"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
