"use client";

import { useActionState, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useText } from "@/components/plancia/lang";
import { indexWorkspace } from "./actions";

/**
 * GitHub's manifest flow: a form posted to GitHub with the App described in JSON. The `state` is a random
 * value kept in a cookie too, so the page GitHub sends back to can tell the request started here.
 */
export function CreateAppForm({ manifest, defaultName }: { manifest: Record<string, unknown>; defaultName: string }) {
  const { t } = useText();
  const [name, setName] = useState(defaultName);
  const [org, setOrg] = useState("");

  // The address is set as the form leaves, with a fresh state also kept in a cookie.
  function start(e: React.FormEvent<HTMLFormElement>) {
    const state = crypto.randomUUID();
    // Secure only over https: on a self-hosted http address the cookie would never be sent back.
    document.cookie = `plancia-gh-state=${state}; path=/setup/github; max-age=3600; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
    const owner = org.trim();
    e.currentTarget.action = owner
      ? `https://github.com/organizations/${encodeURIComponent(owner)}/settings/apps/new?state=${state}`
      : `https://github.com/settings/apps/new?state=${state}`;
  }

  return (
    <form method="post" action="https://github.com/settings/apps/new" onSubmit={start} className="grid max-w-md gap-4">
      <input type="hidden" name="manifest" value={JSON.stringify({ ...manifest, name: name.trim().slice(0, 34) })} />
      <div className="grid gap-2">
        <Label htmlFor="gh-name">{t.github.name}</Label>
        <Input id="gh-name" value={name} maxLength={34} onChange={(e) => setName(e.target.value)} required />
        <p className="text-xs text-muted-foreground">{t.github.nameHint}</p>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="gh-org">{t.github.org}</Label>
        <Input id="gh-org" value={org} onChange={(e) => setOrg(e.target.value)} autoComplete="off" />
        <p className="text-xs text-muted-foreground">{t.github.orgHint}</p>
      </div>
      <Button type="submit" className="w-fit">
        {t.github.create}
      </Button>
    </form>
  );
}

export function IndexNowForm({ repo, branch }: { repo: string; branch: string }) {
  const [outcome, submit, pending] = useActionState(indexWorkspace, null);
  const { t } = useText();
  return (
    <form action={submit} className="grid grid-cols-1 gap-2">
      <input type="hidden" name="repo" value={repo} />
      <input type="hidden" name="branch" value={branch} />
      <Button type="submit" variant="outline" size="sm" disabled={pending} className="w-fit">
        {pending ? t.github.indexing : t.github.indexNow}
      </Button>
      {outcome && (
        <Alert variant={outcome.ok ? "default" : "destructive"}>
          <AlertDescription>{outcome.message}</AlertDescription>
        </Alert>
      )}
    </form>
  );
}
