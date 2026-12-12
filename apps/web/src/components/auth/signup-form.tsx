"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { Field } from "@/components/auth/login-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { currentUserQueryKey } from "@/hooks/use-current-user";
import { signup } from "@/lib/api/auth";
import { getErrorMessage } from "@/lib/api/errors";
import { signupSchema, type SignupValues } from "@/lib/validations/auth";

export function SignupForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const form = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: { name: "", email: "", password: "", confirmPassword: "" },
  });

  const mutation = useMutation({
    mutationFn: (values: SignupValues) =>
      signup({ name: values.name, email: values.email, password: values.password }),
    onSuccess: (user) => {
      queryClient.setQueryData(currentUserQueryKey, user);
      router.push("/dashboard");
    },
  });

  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={form.handleSubmit((values) => {
        mutation.mutate(values);
      })}
    >
      <Field label="Name" error={form.formState.errors.name?.message} htmlFor="signup-name">
        <Input
          id="signup-name"
          autoComplete="name"
          aria-invalid={Boolean(form.formState.errors.name)}
          {...form.register("name")}
        />
      </Field>
      <Field label="Email" error={form.formState.errors.email?.message} htmlFor="signup-email">
        <Input
          id="signup-email"
          type="email"
          autoComplete="email"
          aria-invalid={Boolean(form.formState.errors.email)}
          {...form.register("email")}
        />
      </Field>
      <Field
        label="Password"
        error={form.formState.errors.password?.message}
        htmlFor="signup-password"
      >
        <Input
          id="signup-password"
          type="password"
          autoComplete="new-password"
          aria-invalid={Boolean(form.formState.errors.password)}
          {...form.register("password")}
        />
      </Field>
      <Field
        label="Confirm password"
        error={form.formState.errors.confirmPassword?.message}
        htmlFor="signup-confirm"
      >
        <Input
          id="signup-confirm"
          type="password"
          autoComplete="new-password"
          aria-invalid={Boolean(form.formState.errors.confirmPassword)}
          {...form.register("confirmPassword")}
        />
      </Field>
      <p className="text-muted-foreground text-xs leading-5">
        Use at least 10 characters with an uppercase letter, a lowercase letter, a number, and a
        symbol.
      </p>
      {mutation.isError ? (
        <p className="text-destructive text-sm" role="alert">
          {getErrorMessage(mutation.error, "Could not create the account.")}
        </p>
      ) : null}
      <Button type="submit" className="h-9" disabled={mutation.isPending}>
        {mutation.isPending ? "Creating account…" : "Create account"}
      </Button>
      <p className="text-muted-foreground text-sm">
        Already have an account?{" "}
        <Link href="/login" className="text-foreground font-medium underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}
