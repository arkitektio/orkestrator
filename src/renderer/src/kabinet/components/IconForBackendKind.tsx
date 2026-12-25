import { Box } from "lucide-react";
import { DockerLogo } from "./DockerLogo";

export const IconForBackendKind = ({
  kind,
  ...props
}: {
  kind: string;
  className?: string;
}) => {
  switch (kind) {
    case "docker":
      return <DockerLogo {...props} />;
    default:
      return <Box {...props} />;
  }
};
