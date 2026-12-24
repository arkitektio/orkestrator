import { cn } from "@/core/util/utils";
import { wavelengthToColor } from "../lightpath/lightPathModel";
import type { CodeLine, Token, TokenKind } from "./codeLines";

const PAINT: Record<TokenKind, string> = {
  word: "text-spectrum-violet",
  part: "text-spectrum-blue",
  name: "text-foreground/80",
  number: "text-spectrum-orange",
  text: "text-spectrum-green",
  axis: "text-spectrum-cyan",
  note: "italic text-muted-foreground",
  plain: "text-muted-foreground",
};

const Painted = ({ token }: { token: Token }) => (
  <span className={PAINT[token.kind]}>
    {token.nm !== undefined && (
      <span
        className="mr-1 inline-block size-1.5 rounded-full align-middle"
        style={{ background: wavelengthToColor(token.nm) }}
      />
    )}
    {token.text}
  </span>
);

/**
 * A recording as code. What has no part in what is looked at stands back; what
 * a value came to there follows its line, as a debugger says it.
 */
export const RecordingCode = ({ lines }: { lines: readonly CodeLine[] }) => (
  <div className="w-max min-w-full py-2 font-mono text-[11px] leading-[1.65]" role="list" aria-label="Recording">
    {lines.map(({ key, indent, tokens, live, now, made }) => (
      <div
        key={key}
        role="listitem"
        data-live={live}
        data-made={made || undefined}
        className={cn(
          "whitespace-pre border-l-2 border-transparent pr-4 transition-opacity duration-150",
          !live && "opacity-35",
          made && "border-primary bg-primary/10",
        )}
        style={{ paddingLeft: `${0.75 + indent * 1.1}rem` }}
      >
        {tokens.map((token, index) => (
          <Painted key={index} token={token} />
        ))}
        {now !== null && (
          <span data-now className="ml-3 rounded bg-foreground/10 px-1.5 py-px text-foreground">
            {now}
          </span>
        )}
      </div>
    ))}
  </div>
);
