"use client";

import { LoaderCircle } from "lucide-react";
import { useActionState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

import { setupOwnerAction } from "../actions";

export function SetupForm({ requireToken }: { requireToken: boolean }) {
  const [state, action, pending] = useActionState(setupOwnerAction, null);
  const fe = state && !state.ok ? state.error.fieldErrors : undefined;
  const err = (key: string) => fe?.[key]?.map((message) => ({ message }));

  return (
    <form action={action} className="space-y-4">
      <FieldGroup>
        <Field data-invalid={Boolean(fe?.name)}>
          <FieldLabel htmlFor="name">Full name</FieldLabel>
          <Input id="name" name="name" autoComplete="name" required />
          <FieldError errors={err("name")} />
        </Field>
        <Field data-invalid={Boolean(fe?.email)}>
          <FieldLabel htmlFor="email">Email</FieldLabel>
          <Input id="email" name="email" type="email" autoComplete="email" required />
          <FieldError errors={err("email")} />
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
        {requireToken ? (
          <Field>
            <FieldLabel htmlFor="setupToken">Setup token</FieldLabel>
            <Input id="setupToken" name="setupToken" type="password" autoComplete="off" required />
            <FieldDescription>The SETUP_TOKEN value from your hosting provider&apos;s environment settings.</FieldDescription>
          </Field>
        ) : null}
      </FieldGroup>
      {state && !state.ok && !fe ? (
        <Alert variant="destructive">
          <AlertDescription>{state.error.message}</AlertDescription>
        </Alert>
      ) : null}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? <LoaderCircle className="animate-spin" /> : null}
        Create owner account
      </Button>
    </form>
  );
}
