import { auth } from "@/lib/auth"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { db } from "@/db/drizzle"
import { user } from "@/db/auth-schema"
import { count } from "drizzle-orm"
import Link from "next/link"
import { Shield } from "lucide-react"

// SECURITY: never log request headers, cookies, sign-in results or errors from
// this page. They contain session tokens and can contain submitted passwords.

async function signInAction(formData: FormData) {
  "use server"

  const email = String(formData.get("email") ?? "")
  const password = String(formData.get("password") ?? "")

  try {
    await auth.api.signInEmail({
      body: { email, password },
      headers: await headers(),
    })
  } catch {
    throw new Error("Invalid credentials")
  }

  redirect("/admin")
}

async function checkIfFirstUser() {
  const userCount = await db.select({ count: count() }).from(user)
  return userCount[0].count === 0
}

export default async function AuthPage() {
  const session = await auth.api
    .getSession({ headers: await headers() })
    .catch(() => null)

  // Admins who are already signed in go straight to the dashboard. Signed-in
  // non-admins stay here: sending them to /admin would bounce them straight
  // back and loop forever.
  if (session?.user.role === "admin") {
    redirect("/admin")
  }
  if (session?.user.role === "editor") {
    redirect("/admin/my-galleries")
  }

  const isFirstUser = await checkIfFirstUser()

  return (
    <div className="min-h-[80dvh] flex items-center justify-center bg-background p-4">
      <div className="w-full max-w-md space-y-8">
        <div className="text-center space-y-2">
          <h1 className="text-3xl font-bold tracking-tight font-serif text-foreground">
            Admin Access
          </h1>
          <p className="text-muted-foreground">
            {isFirstUser ? "Set up your admin account" : "Sign in to continue"}
          </p>
        </div>

        {session && (
          <p className="text-sm text-center text-destructive">
            You&apos;re signed in as {session.user.email}, which doesn&apos;t have admin
            access. Sign in with an admin account below.
          </p>
        )}

        {isFirstUser && (
          <div className="p-4 bg-[--gold]/10 border border-[--gold]/20 rounded-lg">
            <div className="flex items-center gap-2 mb-2">
              <Shield className="h-5 w-5 text-[--gold]" />
              <span className="font-medium text-foreground">First Time Setup</span>
            </div>
            <p className="text-sm text-muted-foreground mb-3">
              No admin users exist. Create the first admin account to get started.
            </p>
            <Link href="/admin/setup">
              <Button className="w-full bg-[--gold] text-[--maroon-red] hover:bg-[--gold]/90">
                Create First Admin Account
              </Button>
            </Link>
          </div>
        )}

        {!isFirstUser && (
          <div className="space-y-4">
            <h2 className="text-xl font-semibold text-foreground">Sign In</h2>
            <form action={signInAction} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="signin-email" className="text-foreground">
                  Email
                </Label>
                <Input
                  id="signin-email"
                  name="email"
                  type="email"
                  placeholder="Enter your email"
                  required
                  className="bg-input border-border text-foreground placeholder:text-muted-foreground"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="signin-password" className="text-foreground">
                  Password
                </Label>
                <Input
                  id="signin-password"
                  name="password"
                  type="password"
                  placeholder="Enter your password"
                  required
                  className="bg-input border-border text-foreground placeholder:text-muted-foreground"
                />
              </div>

              <Button
                type="submit"
                className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
              >
                Sign In
              </Button>
            </form>
          </div>
        )}
      </div>
    </div>
  )
}
