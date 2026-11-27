import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SimplePage } from "@/components/plancia/simple-header";
import { requireSession } from "@/lib/supabase";
import { PasswordForm } from "./form";

export const metadata = { title: "Profile · Plancia" };

export default async function Profile() {
  const { user } = await requireSession();
  return (
    <SimplePage>
      <h1 className="text-2xl font-semibold tracking-tight">Profile</h1>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {user.name}
            {user.isAdmin && <Badge variant="secondary">administrator</Badge>}
          </CardTitle>
          <CardDescription>{user.email} · name and email are also the author of the commits you will make from the interface.</CardDescription>
        </CardHeader>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Password</CardTitle>
          <CardDescription>At least 12 characters.</CardDescription>
        </CardHeader>
        <CardContent>
          <PasswordForm />
        </CardContent>
      </Card>
    </SimplePage>
  );
}
