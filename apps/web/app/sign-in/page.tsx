import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LangSwitch } from "@/components/plancia/lang";
import { getText, titled } from "@/lib/lang";
import { previewActive } from "@/lib/preview";
import { redirect } from "next/navigation";
import { SignInForm } from "./form";

export const generateMetadata = () => titled((t) => t.titles.signIn);

export default async function SignIn({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const { from = "/" } = await searchParams;
  // The local preview has no sign-in.
  if (previewActive()) redirect("/");
  const { t } = await getText();
  return (
    <main className="flex min-h-dvh items-center justify-center bg-muted/40 px-4 py-12">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="flex items-center justify-between gap-2 text-xl">
            Plancia
            <LangSwitch />
          </CardTitle>
          <CardDescription>{t.signIn.noSignUp}</CardDescription>
        </CardHeader>
        <CardContent>
          <SignInForm from={from} />
        </CardContent>
      </Card>
    </main>
  );
}
