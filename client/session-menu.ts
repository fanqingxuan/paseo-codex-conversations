import { useLocale } from "./i18n";
import { useProjects, useWorkspaces, type AgentRef } from "@getpaseo/plugin/client";
import { copyText, useToast } from "@getpaseo/plugin/client/ui";
import type { PluginAgentSnapshot } from "@getpaseo/plugin";
import { useSidebar } from "./controller";
import type { MenuItem } from "./controls";
import { archiveConversations } from "./archive";
import { canArchive, conversationLink, setAlias, toggleKey } from "./model";
import { conversationMarkdown } from "./copy";

export function useConversationMenu(reference: AgentRef, agent: PluginAgentSnapshot | null) {
  const { t, locale } = useLocale();
  const { values, view, save, perform, showDialog, paseo } = useSidebar();
  const toast = useToast();
  const projects = useProjects({
    orderBy: "displayName",
    groupBy: (project) => ({ key: project.ref.key, title: project.displayName }),
  });
  const workspaces = useWorkspaces({ groupBy: (workspace) => workspace.project?.key ?? "__no_project__" });
  const title = values.agentNames[reference.key] || agent?.title || t("untitledConversation");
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
      toast.show(t("copied"));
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
      title: t("renameConversation"),
      description: t("conversationAlias"),
      input: title,
      submit: (input) =>
        save({ ...values, agentNames: setAlias(values.agentNames, reference.key, input) }),
    });
  const archive = () =>
    showDialog({
      title: t("archiveChats"),
      description: t("archiveConversationConfirm", { title }),
      confirmLabel: t("archive"),
      submit: async () => {
        const result = await archiveConversations([reference], (item) => paseo.agents.ref(item));
        if (result.failed.length) throw new Error(result.failed[0].message);
        if (result.skipped) throw new Error(t("errorArchiveBusy"));
      },
    });
  const createSection = () =>
    showDialog({
      title: t("newSection"),
      description: t("newConversationSection"),
      input: "",
      placeholder: t("sectionName"),
      submit: async (input) => {
        const name = input.trim();
        if (!name || name.length > 40) throw new Error(t("sectionLength"));
        if (values.sections.some((section) => section.name === name))
          throw new Error(t("sectionExists"));
        const id = `section-${Date.now().toString(36)}`;
        await save({
          ...values,
          sections: [...values.sections, { id, name }],
          agentSections: { ...values.agentSections, [reference.key]: id },
        });
      },
    });
  const items: MenuItem[] = [
    { id: "rename", label: t("rename"), icon: "Pencil", shortcut: "R", action: rename },
    {
      id: "pin",
      label: pinned ? t("unpin") : t("pin"),
      icon: pinned ? "PinOff" : "Pin",
      shortcut: "P",
      action: pin,
    },
    {
      id: "unread",
      label: unread ? t("markRead") : t("markUnread"),
      icon: unread ? "EyeOff" : "Eye",
      shortcut: "U",
      action: () =>
        perform(() =>
          save({ ...values, unreadAgents: toggleKey(values.unreadAgents, reference.key) }),
        ),
    },
    {
      id: "project",
      label: t("project"),
      icon: "FolderOutput",
      children: [
        ...projects.map((group) => ({
          id: group.key,
          label: values.projectNames[group.key] || group.title || t("untitledProject"),
          icon: "FolderClosed",
          checked: currentProject === group.key,
          action: () => assignProject(group.key),
        })),
        {
          id: "none",
          label: t("noProject"),
          icon: "FolderMinus",
          checked: currentProject === "",
          separator: true,
          action: () => assignProject(""),
        },
      ],
    },
    {
      id: "section",
      label: t("section"),
      icon: "List",
      children: [
        {
          id: "none",
          label: t("noSection"),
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
        {
          id: "new",
          label: t("newSectionMenu"),
          icon: "Plus",
          separator: true,
          action: createSection,
        },
      ],
    },
    {
      id: "fork",
      label: t("fork"),
      icon: "GitFork",
      separator: true,
      disabled: true,
      disabledReason: t("forkUnavailable"),
      children: [{ id: "fork-current", label: t("currentProject"), disabled: true }],
    },
    {
      id: "share",
      label: t("share"),
      icon: "Upload",
      separator: true,
      action: () =>
        showDialog({
          title: t("shareConversation"),
          description: t("shareDescription"),
          input: conversationLink(reference),
          confirmLabel: t("copyLink"),
          submit: async (value) => {
            await copyText(value);
            toast.show(t("linkCopied"));
          },
        }),
    },
    {
      id: "copy",
      label: t("copy"),
      icon: "Copy",
      childrenWidth: locale.toLowerCase().startsWith("zh") ? 198 : 242,
      children: [
        {
          id: "copy-link",
          label: t("copyDeepLink"),
          icon: "Copy",
          shortcut: "L",
          action: () => copy(conversationLink(reference)),
        },
        {
          id: "copy-markdown",
          label: t("copyMarkdown"),
          icon: "Copy",
          shortcut: "M",
          action: () =>
            copy(() =>
              conversationMarkdown(title, paseo.agents.ref(reference).timeline, {
                user: t("roleUser"),
                assistant: t("roleAssistant"),
              }),
            ),
        },
        {
          id: "copy-directory",
          label: t("copyDirectory"),
          icon: "Copy",
          shortcut: "D",
          action: () =>
            copy(async () => {
              const handle = paseo.agents.ref(reference);
              await handle.refresh();
              const directory = handle.current()?.cwd || agent?.cwd;
              if (!directory) throw new Error(t("errorCwd"));
              return directory;
            }),
        },
      ],
    },
    {
      id: "window",
      label: t("newWindow"),
      icon: "AppWindow",
      shortcut: "W",
      separator: true,
      disabled: true,
      disabledReason: t("newWindowUnavailable"),
    },
    {
      id: "archive",
      label: t("archive"),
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
