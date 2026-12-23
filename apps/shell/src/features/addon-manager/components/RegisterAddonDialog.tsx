import { registerAddonInputSchema, type RegisterAddonInput } from '@oakestra/api';
import { Button } from '@oakestra/ui';
import { FormDialog, JsonField, parseJson, useSchemaForm } from '@oakestra/ui/form';
import { UploadIcon } from 'lucide-react';
import { useRef } from 'react';
import { z } from 'zod';

import { formatIssue } from '../../../lib/zod-issues';
import { useRegisterAddon } from '../api/mutations';

const PLACEHOLDER = `{
  "name": "my-addon",
  "description": "What the addon does",
  "services": [
    { "service_name": "my-addon", "image": "ghcr.io/me/my-addon:1.0.0" }
  ]
}`;

/** Parses the pasted text into a definition. Several problems become one message, one per line. */
const formSchema = z.object({
  definition: z.string().transform((text, ctx): RegisterAddonInput => {
    const parsed = parseJson(text);
    if (!parsed.ok) {
      ctx.addIssue(parsed.error.message);
      return z.NEVER;
    }
    const result = registerAddonInputSchema.safeParse(parsed.value);
    if (result.success) return parsed.value as RegisterAddonInput;
    ctx.addIssue(
      result.error.issues.map((issue) => formatIssue(issue, 'The definition')).join('\n'),
    );
    return z.NEVER;
  }),
});

interface RegisterAddonDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function RegisterAddonDialog({ open, onOpenChange }: RegisterAddonDialogProps) {
  const register = useRegisterAddon();
  const fileInput = useRef<HTMLInputElement>(null);
  const form = useSchemaForm({
    schema: formSchema,
    defaultValues: { definition: '' },
    onSubmit: ({ definition }) => register.mutateAsync(definition),
    onSaved: () => onOpenChange(false),
  });

  async function importFile(file: File | undefined) {
    if (!file) return;
    form.setValue('definition', await file.text(), { shouldDirty: true });
    form.clearErrors();
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      form={form}
      size="lg"
      title="Register an addon"
      description="Paste an addon definition or import a JSON file. New definitions are reviewed before they appear in the marketplace."
      submitLabel="Submit for review"
      pendingLabel="Submitting..."
      errorTitle="The marketplace refused the definition"
    >
      <JsonField
        name="definition"
        label="Definition (JSON)"
        description="Environment values are stored in the marketplace as entered."
        placeholder={PLACEHOLDER}
      />
      <div>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          aria-label="Import a definition file"
          tabIndex={-1}
          onChange={(event) => {
            void importFile(event.target.files?.[0]);
            // The same file can then be picked again after an edit.
            event.target.value = '';
          }}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => fileInput.current?.click()}
        >
          <UploadIcon aria-hidden />
          Import JSON file
        </Button>
      </div>
      <details className="text-muted-foreground text-sm">
        <summary className="cursor-pointer">Dashboard UI</summary>
        <p className="mt-1">
          Add a <code>ui</code> block (<code>{'{ "service", "sdk" }'}</code>) to ship a dashboard
          UI. Marketplaces that do not support it yet reject such definitions.
        </p>
      </details>
    </FormDialog>
  );
}
