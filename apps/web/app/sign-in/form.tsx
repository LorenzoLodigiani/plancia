"use client";

import { useActionState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useText } from "@/components/plancia/lang";
import { signIn } from "./actions";

export function SignInForm({ from }: { from: string }) {
  const [error, submit, pending] = useActionState(signIn, null);
  const { t } = useText();
  return (
    <form action={submit} className="grid gap-4">
      <input type="hidden" name="from" value={from} />
      <div className="grid gap-2">
        <Label htmlFor="email">{t.signIn.email}</Label>
        <Input id="email" name="email" type="email" autoComplete="username" required autoFocus />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="password">{t.signIn.password}</Label>
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? t.signIn.pending : t.signIn.submit}
      </Button>
    </form>
  );
}
