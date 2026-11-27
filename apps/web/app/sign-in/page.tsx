import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SignInForm } from "./form";

export const metadata = { title: "Sign in · Plancia" };

export default async function SignIn({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const { from = "/" } = await searchParams;
  return (
    <main className="flex min-h-dvh items-center justify-center bg-muted/40 px-4 py-12">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-xl">Plancia</CardTitle>
          <CardDescription>Accounts are created by the administrator: there is no sign-up.</CardDescription>
        </CardHeader>
        <CardContent>
          <SignInForm from={from} />
        </CardContent>
      </Card>
    </main>
  );
}
