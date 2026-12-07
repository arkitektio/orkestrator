import { MikroScalarDataset } from "@/core/linkers";
import type { ListScalarDatasetFragment } from "../../api/graphql";
import { scalarValue } from "./scalarFacts";

/** Scalars as rows: name, key, value. */
export const ScalarTable = ({ scalars }: { scalars: readonly ListScalarDatasetFragment[] }) => (
  <table className="text-sm">
    <tbody>
      {scalars.map((scalar) => (
        <tr key={scalar.id} className="border-b border-border/60">
          <td className="py-1 pr-4">
            <MikroScalarDataset.DetailLink object={scalar}>{scalar.name}</MikroScalarDataset.DetailLink>
          </td>
          <td className="py-1 pr-4 font-mono text-xs text-muted-foreground">{scalar.key}</td>
          <td className="py-1 text-right font-mono tabular-nums">{scalarValue(scalar)}</td>
        </tr>
      ))}
    </tbody>
  </table>
);
