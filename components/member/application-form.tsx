'use client';

import * as React from 'react';
import Form from 'next/form';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';

import { submitApplicationAction } from '@/actions/application';
import { type FormState } from '@/lib/validations/application';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

type PaceGroup = {
  id: string;
  name: string;
  minPages: number;
};

export function ApplicationForm({
  batchId,
  paceGroups,
  defaults,
}: {
  batchId: string;
  paceGroups: PaceGroup[];
  defaults: {
    firstName: string;
    fatherName: string;
  };
}) {
  const router = useRouter();

  const initialState: FormState = {
    values: {
      batchId,
      firstName: defaults.firstName,
      fatherName: defaults.fatherName,
      grandfatherName: '',
      phoneNumber: '',
      preferredPaceGroupId: paceGroups[0]?.id,
      requestedPagesPerDay: undefined,
    },
    errors: null,
    formError: null,
    success: false,
  };

  const [formState, formAction, pending] = React.useActionState<
    FormState,
    FormData
  >(submitApplicationAction, initialState);

  const [choice, setChoice] = React.useState(paceGroups[0]?.id ?? 'none');

  const selectedGroup = paceGroups.find((group) => group.id === choice);

  const showCustom = paceGroups.length === 0 || choice === 'none';

  React.useEffect(() => {
    if (formState.success) {
      toast.success('Application submitted successfully!');
      router.replace('/me');
    }

    if (formState.formError) {
      toast.error(formState.formError);
    }
  }, [formState.success, formState.formError, router]);

  return (
    <Form action={formAction} className="space-y-6">
      <input type="hidden" name="batchId" value={batchId} />
      <input type="hidden" name="paceChoice" value={choice} />

      <FieldGroup>
        {/* First name */}
        <Field data-invalid={!!formState.errors?.firstName?.length}>
          <FieldLabel htmlFor="firstName">First name</FieldLabel>

          <Input
            id="firstName"
            name="firstName"
            autoComplete="given-name"
            defaultValue={formState.values?.firstName}
            disabled={pending}
            placeholder="First name"
            aria-invalid={!!formState.errors?.firstName?.length}
          />

          {formState.errors?.firstName && (
            <FieldError>{formState.errors.firstName[0]}</FieldError>
          )}
        </Field>

        {/* Father name */}
        <Field data-invalid={!!formState.errors?.fatherName?.length}>
          <FieldLabel htmlFor="fatherName">Father name</FieldLabel>

          <Input
            id="fatherName"
            name="fatherName"
            defaultValue={formState.values?.fatherName}
            disabled={pending}
            placeholder="Father name"
            aria-invalid={!!formState.errors?.fatherName?.length}
          />

          {formState.errors?.fatherName && (
            <FieldError>{formState.errors.fatherName[0]}</FieldError>
          )}
        </Field>

        {/* Grandfather name */}
        <Field data-invalid={!!formState.errors?.grandfatherName?.length}>
          <FieldLabel htmlFor="grandfatherName">Grandfather name</FieldLabel>

          <Input
            id="grandfatherName"
            name="grandfatherName"
            defaultValue={formState.values?.grandfatherName}
            disabled={pending}
            placeholder="Grandfather name"
            aria-invalid={!!formState.errors?.grandfatherName?.length}
          />

          <FieldDescription>Optional</FieldDescription>

          {formState.errors?.grandfatherName && (
            <FieldError>{formState.errors.grandfatherName[0]}</FieldError>
          )}
        </Field>

        {/* Phone number */}
        <Field data-invalid={!!formState.errors?.phoneNumber?.length}>
          <FieldLabel htmlFor="phoneNumber">Phone number</FieldLabel>

          <Input
            id="phoneNumber"
            name="phoneNumber"
            type="tel"
            autoComplete="tel"
            defaultValue={formState.values?.phoneNumber}
            disabled={pending}
            placeholder="0911234567"
            aria-invalid={!!formState.errors?.phoneNumber?.length}
          />

          {formState.errors?.phoneNumber && (
            <FieldError>{formState.errors.phoneNumber[0]}</FieldError>
          )}
        </Field>

        {/* Pace preference */}
        {paceGroups.length > 0 && (
          <Field>
            <FieldLabel htmlFor="paceChoice">Preferred reading pace</FieldLabel>

            <Select
              value={choice}
              onValueChange={(value) => setChoice(value ?? 'none')}
              disabled={pending}
            >
              <SelectTrigger id="paceChoice">
                <SelectValue placeholder="Choose your reading pace">
                  {choice === 'none'
                    ? 'None of these fit me'
                    : selectedGroup
                      ? `${selectedGroup.name} · ${selectedGroup.minPages} pages/day`
                      : 'Choose your reading pace'}
                </SelectValue>
              </SelectTrigger>

              <SelectContent>
                {paceGroups.map((group) => (
                  <SelectItem key={group.id} value={group.id}>
                    {group.name} · {group.minPages} pages/day
                  </SelectItem>
                ))}

                <SelectItem value="none">None of these fit me</SelectItem>
              </SelectContent>
            </Select>

            <FieldDescription>
              This is a preference, not a placement. An admin confirms your
              group after approval.
            </FieldDescription>
          </Field>
        )}

        {/* Custom reading pace */}
        {showCustom && (
          <Field
            data-invalid={!!formState.errors?.requestedPagesPerDay?.length}
          >
            <FieldLabel htmlFor="requestedPagesPerDay">
              Pages per day you can read
            </FieldLabel>

            <Input
              id="requestedPagesPerDay"
              name="requestedPagesPerDay"
              type="number"
              min={1}
              max={100}
              defaultValue={formState.values?.requestedPagesPerDay}
              disabled={pending}
              placeholder="e.g. 5"
              aria-invalid={!!formState.errors?.requestedPagesPerDay?.length}
            />

            {formState.errors?.requestedPagesPerDay && (
              <FieldError>
                {formState.errors.requestedPagesPerDay[0]}
              </FieldError>
            )}
          </Field>
        )}
      </FieldGroup>

      {formState.formError && (
        <p className="text-sm text-destructive" role="alert">
          {formState.formError}
        </p>
      )}

      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? 'Submitting...' : 'Submit application'}
      </Button>
    </Form>
  );
}
