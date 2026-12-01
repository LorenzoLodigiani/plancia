"use client";

import { useActionState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useText } from "@/components/plancia/lang";
import { changePassword } from "./actions";

export function PasswordForm() {
  const [outcome, submit, pending] = useActionState(changePassword, null);
  const { t } = useText();
  return (
    <form action={submit} className="grid max-w-sm gap-4">
      <div className="grid gap-2">
        <Label htmlFor="current">{t.profile.currentPassword}</Label>
        <Input id="current" name="current" type="password" autoComplete="current-password" required />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="password">{t.profile.newPassword}</Label>
        <Input id="password" name="password" type="password" autoComplete="new-password" minLength={12} required />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="confirm">{t.profile.repeat}</Label>
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={12} required />
      </div>
      {outcome && (
        <Alert variant={outcome.ok ? "default" : "destructive"}>
          <AlertDescription>{outcome.message}</AlertDescription>
        </Alert>
      )}
      <Button type="submit" disabled={pending} className="w-fit">
        {pending ? t.profile.pending : t.profile.submit}
      </Button>
    </form>
  );
}
