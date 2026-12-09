import { ArrowRight, Ban, Equal } from "lucide-react";
import { CATEGORY_ICON } from "../knowledge/icons";
import { PROTOCOL_TEMPLATES, type ProtocolTemplate } from "./templates";

const Mark = ({ what }: { what: ProtocolTemplate["comesOut"][number] }) => {
  const Icon = what === "nothing" ? Ban : what === "same" ? Equal : CATEGORY_ICON[what];
  return (
    <span className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-muted text-muted-foreground" title={what === "same" ? "The same thing, changed" : undefined}>
      <Icon className="size-4" />
    </span>
  );
};

/** The first step of a new protocol: what it does to things, each drawn as what goes in → what comes out. */
export const TemplatePicker = ({ onPick }: { onPick: (template: ProtocolTemplate) => void }) => (
  <div className="grid gap-3">
    <div className="grid gap-0.5">
      <h2 className="text-sm font-medium">What does it do?</h2>
      <p className="text-sm text-muted-foreground">Pick the shape of the procedure. It sets who takes part; you can change that afterwards.</p>
    </div>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {PROTOCOL_TEMPLATES.map((template) => {
        const Icon = template.icon;
        const drawn = template.goesIn.length > 0 || template.comesOut.length > 0;
        return (
          <button
            key={template.id}
            type="button"
            onClick={() => onPick(template)}
            className={`flex flex-col gap-3 rounded-xl border p-4 text-left transition-colors hover:bg-muted/40 ${template.id === "blank" ? "border-dashed border-border" : "border-border/60"}`}
          >
            <div className="flex items-center gap-2">
              <Icon className="size-5 text-muted-foreground" />
              <span className="font-medium">{template.label}</span>
            </div>
            {drawn && (
              <div className="flex items-center gap-2">
                <span className="flex gap-1">
                  {template.goesIn.map((what, index) => (
                    <Mark key={index} what={what} />
                  ))}
                </span>
                <ArrowRight className="size-4 text-muted-foreground" />
                <span className="flex gap-1">
                  {template.comesOut.map((what, index) => (
                    <Mark key={index} what={what} />
                  ))}
                </span>
              </div>
            )}
            <div className="grid gap-0.5">
              <span className="text-sm">{template.says}</span>
              {template.examples && <span className="text-xs text-muted-foreground">{template.examples}</span>}
            </div>
          </button>
        );
      })}
    </div>
  </div>
);
