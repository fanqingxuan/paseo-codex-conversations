import { messages } from "./client/i18n";
import type { PluginClientContext } from "@getpaseo/plugin/client";
import { Conversations } from "./client/conversations";
import { LayoutSettings } from "./client/settings";

export default function contribute(client: PluginClientContext) {
  const sidebar = client.addSidebarView({
    id: "conversations",
    title: messages.message("sidebarTitle"),
    description: messages.message("sidebarDescription"),
    Component: Conversations,
  });
  const settings = client.addSettingsScreen({
    id: "layout",
    title: messages.message("layout"),
    icon: "PanelLeft",
    Component: LayoutSettings,
  });
  return () => {
    sidebar();
    settings();
  };
}
