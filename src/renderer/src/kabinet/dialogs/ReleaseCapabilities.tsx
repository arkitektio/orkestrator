import { useReleaseCapabilitiesQuery } from "../api/graphql";
import { describeCapability } from "../lib/capabilities";
import { Section } from "./parts";

const Note = ({ children }: { children: React.ReactNode }) => (
  <p className="text-sm text-muted-foreground">{children}</p>
);

/** What the release's app is granted on the machine it runs on, for the user to read before approving. */
export const ReleaseCapabilities = ({ release }: { release: string }) => {
  const { data, error } = useReleaseCapabilitiesQuery({ variables: { id: release } });
  const capabilities = data?.release.capabilities;

  return (
    <Section title="Gets from the machine">
      {error ? (
        <Note>Kabinet could not say what this app needs from the machine.</Note>
      ) : !data ? (
        <Note>Checking…</Note>
      ) : !capabilities ? (
        <Note>Not stated. This release was made before apps said what they need, such as internet access.</Note>
      ) : capabilities.length === 0 ? (
        <Note>It asks for nothing, and does not say it uses the internet.</Note>
      ) : (
        <ul className="flex flex-col gap-1 text-sm">
          {capabilities.map((capability) => (
            <li key={JSON.stringify(capability)} className="flex min-w-0 flex-col">
              <span>
                {describeCapability(capability)}
                {!capability.required && <span className="text-muted-foreground"> · optional</span>}
              </span>
              {capability.description && (
                <span className="text-xs text-muted-foreground">{capability.description}</span>
              )}
              {capability.kind === "internet" && (
                <span className="text-xs text-muted-foreground">The app says so itself; it is not enforced.</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
};
