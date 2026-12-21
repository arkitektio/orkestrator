import { Grid2x2, QrCode } from "lucide-react";
import { BarcodeSymbology } from "../../api/graphql";
import { IconChoices } from "./reagentIcons";

/** Which sort of code each of a BARCODED kind's entities carries. */
export const SymbologyPick = ({ label, value, onChange }: { label: string; value: BarcodeSymbology; onChange: (value: BarcodeSymbology) => void }) => (
  <div className="grid gap-2">
    <p className="text-sm text-muted-foreground">
      Every new {label} gets a code of its own, its tag, unless you give it one. Those there are get theirs when their label is printed, in the phone app.
    </p>
    <IconChoices
      label="Drawn as"
      options={[
        { value: BarcodeSymbology.DataMatrix, label: "Data Matrix", hint: "The smallest: for tubes", icon: Grid2x2 },
        { value: BarcodeSymbology.Qr, label: "QR code", hint: "Read by any phone", icon: QrCode },
      ]}
      value={value}
      onChange={onChange}
    />
  </div>
);
