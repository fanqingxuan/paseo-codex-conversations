import type { PluginClientContext } from "@getpaseo/plugin/client";
import { Conversations } from "./client/conversations";
import { LayoutSettings } from "./client/settings";

export default function contribute(client: PluginClientContext) {
  const sidebar = client.addSidebarView({
    id: "conversations",
    title: "会话侧栏（Codex 风格）",
    description: "按项目直接显示会话，支持折叠、最近活动排序和工作区视图。",
    Component: Conversations,
  });
  const settings = client.addSettingsScreen({
    id: "layout",
    title: "侧栏布局",
    icon: "PanelLeft",
    Component: LayoutSettings,
  });
  return () => {
    sidebar();
    settings();
  };
}
