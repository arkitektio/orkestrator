import { SwitchField } from "@/core/forms/SwitchField";
import { Card, CardContent } from "@/core/ui/card";
import { McpServerCard } from "../components/McpServerCard";
import { SettingsForm } from "../components/SettingsForm";
import { SettingsPage } from "../components/SettingsPage";

/**
 * Recent work, on by default. Switching one off falls back to how the app worked before that
 * feature landed. Below them, what is only here to be tried: off by default.
 */
export const ExperimentsPage = () => (
  <SettingsPage slug="experiments">
    <SettingsForm>
      <Card>
        <CardContent className="space-y-6">
          <SwitchField
            name="experimentMenuPrefetch"
            label="Menu prefetching"
            description="Load the right-click menu's actions and shortcuts while you hover, so it opens filled instead of empty"
          />
          <SwitchField
            name="experimentAnnotationHover"
            label="Annotation hover button"
            description="Pin a button to the annotation under the pointer in a scene; resting on it unfolds what is known about the shape and what runs on it, a click keeps it open"
          />
          <SwitchField
            name="experimentTaskIsland"
            label="Live tasks in the sidebar"
            description="Show running tasks as rows at the bottom of the rail, not only on their own page"
          />
        </CardContent>
      </Card>
      {/* Only here to be tried: off by default. */}
      <Card>
        <CardContent className="space-y-6">
          <SwitchField
            name="experimentSceneThemeSync"
            label="Scene theme sync"
            description="Tint the app to the main layer's colormap while a scene or image is open (off by default)"
          />
          <SwitchField
            name="experimentDeveloperMode"
            label="I am a developer"
            description="Show developer tools in the app, such as Copy as code beside a filter row: the query behind the view, with the filters applied right now (off by default)"
          />
        </CardContent>
      </Card>
      {/* Not a recent feature on by default: off, and meant to stay off for most. */}
      <McpServerCard />
    </SettingsForm>
  </SettingsPage>
);

export default ExperimentsPage;
