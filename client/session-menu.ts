import { useProjects, useWorkspaces, type AgentRef } from "@getpaseo/plugin/client";
import { copyText, useToast } from "@getpaseo/plugin/client/ui";
import type { PluginAgentSnapshot } from "@getpaseo/plugin";
import { useSidebar } from "./controller";
import type { MenuItem } from "./controls";
import { archiveConversations } from "./archive";
import { canArchive, conversationLink, setAlias, toggleKey } from "./model";
import { conversationMarkdown } from "./copy";

export function useConversationMenu(reference: AgentRef, agent: PluginAgentSnapshot | null) {
  const { values, view, save, perform, showDialog, paseo } = useSidebar();
  const toast = useToast();
  const projects = useProjects({
    orderBy: "displayName",
    groupBy: (project) => ({ key: project.ref.key, title: project.displayName }),
  });
  const workspaces = useWorkspaces({ groupBy: (workspace) => workspace.project.key });
  const title = values.agentNames[reference.key] || agent?.title || "未命名会话";
  const pinned = values.pinnedAgents.includes(reference.key);
  const unread = values.unreadAgents.includes(reference.key);
  const originalProject = workspaces.find((group) =>
    group.items.some((workspace) => workspace.key === agent?.workspace.key),
  )?.key;
  const currentProject = values.agentProjects[reference.key] ?? originalProject;
  const pin = () =>
    perform(() => save({ ...values, pinnedAgents: toggleKey(values.pinnedAgents, reference.key) }));
  const copy = (text: string | (() => Promise<string>)) =>
    perform(async () => {
      await copyText(typeof text === "string" ? text : await text());
      toast.show("已复制");
    });
  const assignProject = (project: string) =>
    perform(async () => {
      const agentSections = { ...values.agentSections };
      delete agentSections[reference.key];
      await save({
        ...values,
        agentProjects: { ...values.agentProjects, [reference.key]: project },
        agentSections,
      });
    });
  const assignSection = (section: string | null) =>
    perform(async () => {
      const agentSections = { ...values.agentSections };
      if (section) agentSections[reference.key] = section;
      else delete agentSections[reference.key];
      await save({ ...values, agentSections });
    });
  const rename = () =>
    showDialog({
      title: "重命名会话",
      description: "自定义会话在侧栏中的显示名称。清空后恢复原名称。",
      input: title,
      submit: (input) =>
        save({ ...values, agentNames: setAlias(values.agentNames, reference.key, input) }),
    });
  const archive = () =>
    showDialog({
      title: "归档聊天",
      description: `归档“${title}”？可以从历史记录中再次查看。`,
      confirmLabel: "归档",
      submit: async () => {
        const result = await archiveConversations([reference], (item) => paseo.agents.ref(item));
        if (result.failed.length) throw new Error(result.failed[0].message);
        if (result.skipped) throw new Error("会话正在运行或等待确认，暂时不能归档。");
      },
    });
  const createSection = () =>
    showDialog({
      title: "新建分区",
      description: "为会话创建一个侧栏分区。",
      input: "",
      placeholder: "分区名称",
      submit: async (input) => {
        const name = input.trim();
        if (!name || name.length > 40) throw new Error("请输入 1–40 个字符的分区名称。");
        if (values.sections.some((section) => section.name === name))
          throw new Error("这个分区已经存在。");
        const id = `section-${Date.now().toString(36)}`;
        await save({
          ...values,
          sections: [...values.sections, { id, name }],
          agentSections: { ...values.agentSections, [reference.key]: id },
        });
      },
    });
  const items: MenuItem[] = [
    { id: "rename", label: "重命名", icon: "Pencil", shortcut: "R", action: rename },
    {
      id: "pin",
      label: pinned ? "取消置顶" : "置顶",
      icon: pinned ? "PinOff" : "Pin",
      shortcut: "P",
      action: pin,
    },
    {
      id: "unread",
      label: unread ? "标记为已读" : "标记为未读",
      icon: unread ? "EyeOff" : "Eye",
      shortcut: "U",
      action: () =>
        perform(() =>
          save({ ...values, unreadAgents: toggleKey(values.unreadAgents, reference.key) }),
        ),
    },
    {
      id: "project",
      label: "项目",
      icon: "FolderOutput",
      children: [
        ...projects.map((group) => ({
          id: group.key,
          label: values.projectNames[group.key] || group.title || "未命名项目",
          icon: "FolderClosed",
          checked: currentProject === group.key,
          action: () => assignProject(group.key),
        })),
        {
          id: "none",
          label: "无项目",
          icon: "FolderMinus",
          checked: currentProject === "",
          separator: true,
          action: () => assignProject(""),
        },
      ],
    },
    {
      id: "section",
      label: "分区",
      icon: "List",
      children: [
        {
          id: "none",
          label: "无分区",
          icon: "Layers",
          checked: !values.agentSections[reference.key],
          action: () => assignSection(null),
        },
        ...values.sections.map((section) => ({
          id: section.id,
          label: section.name,
          icon: "Layers",
          checked: values.agentSections[reference.key] === section.id,
          action: () => assignSection(section.id),
        })),
        { id: "new", label: "新建分区…", icon: "Plus", separator: true, action: createSection },
      ],
    },
    {
      id: "fork",
      label: "创建聊天分支",
      icon: "GitFork",
      separator: true,
      disabled: true,
      disabledReason: "Paseo 0.17.4 的公开插件接口尚未提供原生聊天分支入口。",
      children: [{ id: "fork-current", label: "在当前项目中", disabled: true }],
    },
    {
      id: "share",
      label: "分享",
      icon: "Upload",
      separator: true,
      action: () =>
        showDialog({
          title: "分享会话",
          description:
            "复制会话链接。接收者需要安装 Paseo 并已连接同一台主机；此操作不会公开会话内容。",
          input: conversationLink(reference),
          confirmLabel: "复制链接",
          submit: async (value) => {
            await copyText(value);
            toast.show("会话链接已复制");
          },
        }),
    },
    {
      id: "copy",
      label: "复制",
      icon: "Copy",
      childrenWidth: 198,
      children: [
        {
          id: "copy-link",
          label: "复制深度链接",
          icon: "Copy",
          shortcut: "L",
          action: () => copy(conversationLink(reference)),
        },
        {
          id: "copy-markdown",
          label: "复制为 Markdown",
          icon: "Copy",
          shortcut: "M",
          action: () =>
            copy(() => conversationMarkdown(title, paseo.agents.ref(reference).timeline)),
        },
        {
          id: "copy-directory",
          label: "复制工作目录",
          icon: "Copy",
          shortcut: "D",
          action: () =>
            copy(async () => {
              const handle = paseo.agents.ref(reference);
              await handle.refresh();
              const directory = handle.current()?.cwd || agent?.cwd;
              if (!directory) throw new Error("暂时无法读取会话的工作目录，请刷新后重试。");
              return directory;
            }),
        },
      ],
    },
    {
      id: "window",
      label: "在新窗口中打开",
      icon: "AppWindow",
      shortcut: "W",
      separator: true,
      disabled: true,
      disabledReason: "Paseo 0.17.4 的公开插件接口尚未提供在新窗口打开指定会话的入口。",
    },
    {
      id: "archive",
      label: "归档",
      icon: "Archive",
      shortcut: "A",
      separator: true,
      disabled: !agent || !canArchive(agent),
      action: archive,
    },
  ];
  const open = () => {
    if (unread)
      perform(() =>
        save({
          ...values,
          unreadAgents: values.unreadAgents.filter((key) => key !== reference.key),
        }),
      );
    view.navigation.openAgent(reference);
  };
  return {
    title,
    pinned,
    unread,
    items,
    pin,
    archive,
    open,
    canArchive: !!agent && canArchive(agent),
  };
}
