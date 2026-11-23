"use client";

import { LoaderCircle } from "lucide-react";
import { useActionState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

import { acceptInviteAction } from "../../actions";

export function InviteForm({ token, name, email }: { token: string; name: string; email: string }) {
  const [state, action, pending] = useActionState(acceptInviteAction, null);
  const fe = state && !state.ok ? state.error.fieldErrors : undefined;
  const err = (key: string) => fe?.[key]?.map((message) => ({ message }));

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="email">Email</FieldLabel>
          <Input id="email" value={email} readOnly disabled />
          <FieldDescription>You will sign in with this email.</FieldDescription>
        </Field>
        <Field data-invalid={Boolean(fe?.name)}>
          <FieldLabel htmlFor="name">Full name</FieldLabel>
          <Input id="name" name="name" defaultValue={name} autoComplete="name" required />
          <FieldError errors={err("name")} />
        </Field>
        <Field data-invalid={Boolean(fe?.password)}>
          <FieldLabel htmlFor="password">Password</FieldLabel>
          <Input id="password" name="password" type="password" autoComplete="new-password" minLength={12} required />
          <FieldDescription>At least 12 characters with three of: lowercase, uppercase, digits, symbols.</FieldDescription>
          <FieldError errors={err("password")} />
        </Field>
        <Field data-invalid={Boolean(fe?.confirm)}>
          <FieldLabel htmlFor="confirm">Confirm password</FieldLabel>
          <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
          <FieldError errors={err("confirm")} />
        </Field>
      </FieldGroup>
      {state && !state.ok && !fe ? (
        <Alert variant="destructive">
          <AlertDescription>{state.error.message}</AlertDescription>
        </Alert>
      ) : null}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? <LoaderCircle className="animate-spin" /> : null}
        Create my account
      </Button>
    </form>
  );
}
