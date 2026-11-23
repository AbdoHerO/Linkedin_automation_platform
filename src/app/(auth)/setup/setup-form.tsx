"use client";

import { CircleAlert, LoaderCircle } from "lucide-react";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

import { setupOwnerAction } from "../actions";

export function SetupForm({ requireToken }: { requireToken: boolean }) {
  const [state, action, pending] = useActionState(setupOwnerAction, null);
  const fe = state && !state.ok ? state.error.fieldErrors : undefined;
  const err = (key: string) => fe?.[key]?.map((message) => ({ message }));

  return (
    <form action={action} className="space-y-5">
      <FieldGroup>
        <Field data-invalid={Boolean(fe?.name)}>
          <FieldLabel htmlFor="name">Full name</FieldLabel>
          <Input id="name" name="name" autoComplete="name" required className="h-11" />
          <FieldError errors={err("name")} />
        </Field>
        <Field data-invalid={Boolean(fe?.email)}>
          <FieldLabel htmlFor="email">Email</FieldLabel>
          <Input id="email" name="email" type="email" autoComplete="email" required className="h-11" />
          <FieldError errors={err("email")} />
        </Field>
        <Field data-invalid={Boolean(fe?.password)}>
          <FieldLabel htmlFor="password">Password</FieldLabel>
          <Input id="password" name="password" type="password" autoComplete="new-password" minLength={12} required className="h-11" />
          <FieldDescription>12+ characters with three of: lowercase, uppercase, digits, symbols.</FieldDescription>
          <FieldError errors={err("password")} />
        </Field>
        <Field data-invalid={Boolean(fe?.confirm)}>
          <FieldLabel htmlFor="confirm">Confirm password</FieldLabel>
          <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required className="h-11" />
          <FieldError errors={err("confirm")} />
        </Field>
        {requireToken ? (
          <Field>
            <FieldLabel htmlFor="setupToken">Setup token</FieldLabel>
            <Input id="setupToken" name="setupToken" type="password" autoComplete="off" required className="h-11" />
            <FieldDescription>The SETUP_TOKEN value from your hosting provider&apos;s environment settings.</FieldDescription>
          </Field>
        ) : null}
      </FieldGroup>
      {state && !state.ok && !fe ? (
        <p role="alert" className="flex items-start gap-2 rounded-2xl bg-red-50 p-3 text-sm text-red-900 dark:bg-red-500/10 dark:text-red-100">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{state.error.message}</span>
        </p>
      ) : null}
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? <LoaderCircle className="animate-spin" /> : null}
        Create owner account
      </Button>
    </form>
  );
}
