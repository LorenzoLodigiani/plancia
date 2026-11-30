import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SimplePage } from "@/components/plancia/simple-header";
import { getText, titled } from "@/lib/lang";
import { requireSession } from "@/lib/supabase";
import { PasswordForm } from "./form";

export const generateMetadata = () => titled((t) => t.titles.profile);

export default async function Profile() {
  const { user } = await requireSession();
  const { t } = await getText();
  return (
    <SimplePage>
      <h1 className="text-2xl font-semibold tracking-tight">{t.profile.title}</h1>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {user.name}
            {user.isAdmin && <Badge variant="secondary">{t.profile.admin}</Badge>}
          </CardTitle>
          <CardDescription>{user.email} · {t.profile.authorNote}</CardDescription>
        </CardHeader>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t.profile.password}</CardTitle>
          <CardDescription>{t.profile.minLength}</CardDescription>
        </CardHeader>
        <CardContent>
          <PasswordForm />
        </CardContent>
      </Card>
      {user.isAdmin && (
        <Card>
          <CardHeader>
            <CardTitle>{t.github.title}</CardTitle>
            <CardDescription>{t.github.intro}</CardDescription>
          </CardHeader>
          <CardContent>
            <Link className={buttonVariants({ variant: "outline" })} href="/setup/github">
              {t.github.title}
            </Link>
          </CardContent>
        </Card>
      )}
    </SimplePage>
  );
}
