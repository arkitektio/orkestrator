import { DatePicker } from "@/core/ui/date-picker";
import { FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/core/ui/form";
import { FieldProps } from "@arkitektio/bsx/ports/forms/types";
import { useFormContext } from "react-hook-form";

/** A day in a form, kept as "2026-12-09"; empty is undefined. */
export const DateField = (props: FieldProps & { placeholder?: string; className?: string }) => {
  const form = useFormContext();
  return (
    <FormField
      control={form.control}
      name={props.name}
      render={({ field }) => (
        <FormItem className={props.className}>
          <FormLabel>{props.label ?? props.name}</FormLabel>
          <FormControl>
            <DatePicker value={field.value ?? undefined} onChange={field.onChange} placeholder={props.placeholder} />
          </FormControl>
          <FormDescription>{props.description}</FormDescription>
          <FormMessage />
        </FormItem>
      )}
    />
  );
};
