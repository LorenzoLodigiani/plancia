import { SimplePage } from "@/components/plancia/simple-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { manifest } from "@/lib/github";
import { getText, titled } from "@/lib/lang";
import { requireSession } from "@/lib/supabase";
import { githubStore, serviceClient } from "@/lib/supabase-service";
import { baseUrl } from "./base-url";
import { CreateAppForm, IndexNowForm } from "./forms";

export const generateMetadata = () => titled((t) => t.titles.github);

/** The GitHub App of this Plancia (D24): created here with one click, then installed repo by repo. */
export default async function GitHubSetup({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { user } = await requireSession();
  const { t } = await getText();
  const g = t.github;
  if (!user.isAdmin) {
    return (
      <SimplePage>
        <h1 className="text-2xl font-semibold tracking-tight">{g.title}</h1>
        <p className="text-sm text-muted-foreground">{g.adminOnly}</p>
      </SimplePage>
    );
  }
  const { error } = await searchParams;
  const db = serviceClient();
  const app = await githubStore(db).app();
  const base = await baseUrl();
  const host = new URL(base).hostname.split(".")[0] ?? "plancia";

  return (
    <SimplePage>
      <h1 className="text-2xl font-semibold tracking-tight">{g.title}</h1>
      <p className="max-w-prose text-sm text-muted-foreground">{g.intro}</p>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error === "state" ? g.stateMismatch : g.createFailed}</AlertDescription>
        </Alert>
      )}
      {!app ? (
        <Card>
          <CardHeader>
            <CardTitle>{g.createTitle}</CardTitle>
            <CardDescription>{g.createIntro}</CardDescription>
          </CardHeader>
          <CardContent>
            <CreateAppForm manifest={manifest(base, "Plancia")} defaultName={`Plancia ${host}`.slice(0, 34)} />
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle>{g.created(app.name)}</CardTitle>
              <CardDescription>
                {g.owner(app.owner)} {g.installHint}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <a className={buttonVariants()} href={`https://github.com/apps/${app.slug}/installations/new`}>
                {g.install}
              </a>
              <a className={buttonVariants({ variant: "outline" })} href={app.htmlUrl}>
                {g.settings}
              </a>
            </CardContent>
          </Card>
          <Workspaces />
        </>
      )}
    </SimplePage>
  );
}

async function Workspaces() {
  const { t } = await getText();
  const { data } = await serviceClient().from("workspace").select("id, name, repo, branch").order("name");
  const list = (data ?? []) as { id: string; name: string; repo: string; branch: string }[];
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.github.workspacesTitle}</CardTitle>
        <CardDescription>{t.github.workspacesIntro}</CardDescription>
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-4">
        {list.length === 0 && <p className="text-sm text-muted-foreground">{t.github.noWorkspaces}</p>}
        {list.map((w) => (
          <div key={w.id} className="grid grid-cols-1 gap-2 border-t pt-4 first:border-t-0 first:pt-0">
            <div className="flex flex-wrap items-baseline gap-x-3">
              <span className="font-medium">{w.name}</span>
              <span className="truncate font-mono text-xs text-muted-foreground">
                {w.repo} · {w.branch}
              </span>
            </div>
            <IndexNowForm repo={w.repo} branch={w.branch} />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
