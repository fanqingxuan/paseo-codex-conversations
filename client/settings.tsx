import { useLocale } from "./i18n";
import {
  useProjects,
  useProject,
  useSettings,
  type ProjectRef,
  type PluginHostProps,
} from "@getpaseo/plugin/client";
import { SettingsAction, SettingsSection } from "@getpaseo/plugin/client/ui";
import { Text, View } from "react-native";
import { preferences } from "../shared/preferences";

export function LayoutSettings({ theme }: PluginHostProps) {
  const { t } = useLocale();
  const settings = useSettings(preferences);
  const projects = useProjects({ orderBy: "displayName" });
  if (settings.status === "loading")
    return <Text style={{ color: theme.colors.foreground }}>{t("loading")}</Text>;
  if (settings.status !== "ready")
    return (
      <View>
        <Text style={{ color: theme.colors.statusDanger }}>{settings.error}</Text>
        <SettingsAction
          label={t("layout")}
          actionLabel={t("retry")}
          onPress={() => {
            void settings.reload();
          }}
        />
      </View>
    );
  const hidden = projects.filter((project) => settings.values.hiddenProjects.includes(project.key));
  return (
    <SettingsSection title={t("hiddenProjects")}>
      <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13 }}>
        {t("hiddenDescription")}
      </Text>
      {hidden.length ? (
        hidden.map((reference) => <HiddenProject key={reference.key} reference={reference} />)
      ) : (
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13 }}>{t("noneHidden")}</Text>
      )}
      {settings.saveError ? (
        <Text accessibilityRole="alert" style={{ color: theme.colors.statusDanger }}>
          {settings.saveError}
        </Text>
      ) : null}
    </SettingsSection>
  );
}

function HiddenProject({ reference }: { reference: ProjectRef }) {
  const { t } = useLocale();
  const project = useProject(reference);
  const settings = useSettings(preferences);
  if (!project || settings.status !== "ready") return null;
  return (
    <SettingsAction
      label={settings.values.projectNames[reference.key] || project.displayName}
      actionLabel={t("restore")}
      disabled={settings.saving}
      onPress={() => {
        void settings.save(
          {
            ...settings.values,
            hiddenProjects: settings.values.hiddenProjects.filter((key) => key !== reference.key),
          },
          settings.revision,
        );
      }}
    />
  );
}
