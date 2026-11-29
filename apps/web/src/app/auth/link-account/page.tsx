import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { linkSsoSession } from "@/lib/auth/sso";
import { LinkAccountContent } from "@/components/auth/link-account-content";

export default async function LinkAccount({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const session = await auth();
  if (!session?.ssoSessionId) redirect("/login");
  if (!session.needsAccountLink) redirect("/dashboard");
  const id = session.ssoSessionId;
  const params = await searchParams;

  async function connect(data: FormData) {
    "use server";
    const current = await auth();
    if (current?.ssoSessionId !== id) redirect("/login");
    try {
      await linkSsoSession(id, String(data.get("email") || ""), String(data.get("password") || ""));
    } catch {
      redirect("/auth/link-account?error=1");
    }
    redirect("/dashboard");
  }

  return <LinkAccountContent email={session.user.email} error={Boolean(params.error)} action={connect} />;
}
