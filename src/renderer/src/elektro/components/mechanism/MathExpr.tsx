/** Mechanism expressions typeset: the parsed expression as TeX, drawn by the app's KaTeX renderer. */
import { Tex } from "@/core/ui/tex";
import { useMemo } from "react";
import { parseExpr } from "../../lib/mechanismEval";
import { type TexContext, texExpr } from "../../lib/mechanismTex";

/** An expression typeset, its text kept as the tooltip; the text itself where it does not parse. */
export const ExprMath = ({ text, ctx }: { text: string; ctx?: TexContext }) => {
  const tex = useMemo(() => {
    try {
      return texExpr(parseExpr(text), ctx);
    } catch {
      return null;
    }
  }, [text, ctx]);
  if (tex === null) return <code className="font-mono text-xs">{text}</code>;
  return <Tex tex={tex} title={text} displayStyle />;
};
