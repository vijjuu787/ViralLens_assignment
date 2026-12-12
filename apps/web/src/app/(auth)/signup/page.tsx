import type { Metadata } from "next";
import { SignupForm } from "@/components/auth/signup-form";

export const metadata: Metadata = {
  title: "Create account · ViralLens",
};

export default function SignupPage() {
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Create account</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Your session stays in an HTTP-only cookie.
        </p>
      </div>
      <SignupForm />
    </div>
  );
}
