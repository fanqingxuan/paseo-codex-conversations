import { localizeError } from "../shared/translations";
import { useLocale } from "./i18n";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View, type GestureResponderEvent } from "react-native";
import { Icon } from "@getpaseo/plugin/client/ui";
import {
  useAgent,
  useAgents,
  useProject,
  useProjects,
  useWorkspaces,
  type AgentRef,
  type ProjectRef,
  type PluginSidebarViewProps,
} from "@getpaseo/plugin/client";
import { ActivityIcon, IconButton, Message, type MenuItem } from "./controls";
import { SidebarProvider, useSidebar } from "./controller";
import { archiveConversations } from "./archive";
import {
  canArchive,
  conversationIndicator,
  INITIAL_CONVERSATIONS,
  isMainConversation,
  moveProject,
  orderedProjects,
  setAlias,
  toggleKey,
} from "./model";
import { contextMenuProps, focusWithinProps, projectDragProps } from "./web";
import { useConversationMenu } from "./session-menu";
import { WorkspaceTitleSync } from "./workspace-title-sync";

export function Conversations(view: PluginSidebarViewProps) {
  return (
    <SidebarProvider view={view}>
      <WorkspaceTitleSync />
      <ProjectList />
    </SidebarProvider>
  );
}

function ProjectList() {
  const { t } = useLocale();
  const { values, view, perform, save, orderConversations, paseo } = useSidebar();
  const [creating, setCreating] = useState(false);
  const [conversationsHovered, setConversationsHovered] = useState(false);
  const [conversationsFocused, setConversationsFocused] = useState(false);
  const projects = useProjects({ orderBy: "displayName" });
  const projectless = useWorkspaces({ where: (item) => item.project == null });
  const projectlessKeys = useMemo(
    () => new Set(projectless.map((workspace) => workspace.key)),
    [projectless],
  );
  const pinned = useAgents({
    where: (agent) => isMainConversation(agent) && values.pinnedAgents.includes(agent.ref.key),
    orderBy: orderConversations,
  });
  const unassigned = useAgents({
    where: (agent) =>
      isMainConversation(agent) &&
      (values.agentProjects[agent.ref.key] === "" ||
        (values.agentProjects[agent.ref.key] === undefined &&
          projectlessKeys.has(agent.workspace.key))) &&
      !values.agentSections[agent.ref.key] &&
      !values.pinnedAgents.includes(agent.ref.key),
    orderBy: orderConversations,
  });
  const visible = orderedProjects(
    projects.filter((project) => !values.hiddenProjects.includes(project.key)),
    values.projectOrder,
  );
  const pinnedProjects = visible.filter((project) => values.pinnedProjects.includes(project.key));
  const normal = visible.filter((project) => !values.pinnedProjects.includes(project.key));
  const unsectioned = normal.filter(
    (project) =>
      !values.sections.some((section) => section.id === values.projectSections[project.key]),
  );
  const pinnedCollapsed = values.collapsed.includes("pinned");
  const hostId =
    view.active.workspace?.hostId ??
    view.active.agent?.hostId ??
    projectless[0]?.hostId ??
    projects[0]?.hostId;
  const newChat = () => {
    if (!hostId || creating) return;
    setCreating(true);
    perform(async () => {
      try {
        const workspace = await paseo.workspaces.create({
          source: { kind: "managed_directory" } as never,
        });
        view.navigation.openWorkspace({
          kind: "workspace",
          key: JSON.stringify([hostId, workspace.id]),
          hostId,
          id: workspace.id,
        });
      } finally {
        setCreating(false);
      }
    });
  };
  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingLeft: 7, paddingRight: 2, paddingTop: 0, paddingBottom: 16 }}
      testID="codex-conversations-sidebar"
    >
      {pinned.length ? (
        <View style={{ marginBottom: 16 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={pinnedCollapsed ? t("expandPinned") : t("collapsePinned")}
            aria-expanded={!pinnedCollapsed}
            onPress={() =>
              perform(() => save({ ...values, collapsed: toggleKey(values.collapsed, "pinned") }))
            }
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 4,
              minHeight: 24,
              paddingLeft: 8,
            }}
          >
            <Text style={{ color: view.theme.colors.foregroundMuted, fontSize: 14 }}>
              {t("pinned")}
            </Text>
            <Icon
              name={pinnedCollapsed ? "ChevronRight" : "ChevronDown"}
              size={12}
              color={view.theme.colors.foregroundMuted}
            />
          </Pressable>
          {!pinnedCollapsed
            ? pinned.map((reference) => (
                <ConversationRow key={reference.key} reference={reference} indent={false} />
              ))
            : null}
        </View>
      ) : null}
      <View
        onPointerEnter={() => setConversationsHovered(true)}
        onPointerLeave={() => setConversationsHovered(false)}
        {...focusWithinProps(setConversationsFocused)}
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          minHeight: 35,
          paddingTop: 4,
          paddingRight: 2,
        }}
      >
        <Text
          accessibilityRole="header"
          style={{
            paddingLeft: 8,
            color: view.theme.colors.foregroundMuted,
            fontSize: 14,
            fontWeight: "500",
          }}
        >
          {t("conversations")}
        </Text>
        <View
          style={{
            opacity:
              conversationsHovered || conversationsFocused || view.layout.compact ? 1 : 0,
            pointerEvents:
              conversationsHovered || conversationsFocused || view.layout.compact
                ? "auto"
                : "none",
          }}
        >
          <IconButton
            icon="SquarePen"
            label={t("newChat")}
            onPress={newChat}
            color={view.theme.colors.foregroundMuted}
            disabled={creating || !hostId}
          />
        </View>
      </View>
      {unassigned.length ? (
        <View style={{ marginBottom: 12 }}>
          {unassigned.map((reference) => (
            <ConversationRow key={reference.key} reference={reference} indent={false} />
          ))}
        </View>
      ) : null}
      <Text
        accessibilityRole="header"
        style={{
          paddingLeft: 8,
          minHeight: 35,
          paddingTop: 4,
          color: view.theme.colors.foregroundMuted,
          fontSize: 14,
          fontWeight: "500",
        }}
      >
        {t("projects")}
      </Text>
      {pinnedProjects.map((reference) => (
        <Project key={reference.key} reference={reference} />
      ))}
      {unsectioned.map((reference) => (
        <Project key={reference.key} reference={reference} />
      ))}
      {values.sections.map((section) => (
        <Section
          key={section.id}
          section={section}
          projects={normal.filter((project) => values.projectSections[project.key] === section.id)}
        />
      ))}
      {!visible.length ? (
        <Message theme={view.theme}>{projects.length ? t("allHidden") : t("noProjects")}</Message>
      ) : null}
    </ScrollView>
  );
}

function Section({
  section,
  projects,
}: {
  section: { id: string; name: string };
  projects: ProjectRef[];
}) {
  const { t } = useLocale();
  const { values, view, perform, save, orderConversations } = useSidebar();
  const agents = useAgents({
    where: (agent) =>
      isMainConversation(agent) &&
      values.agentSections[agent.ref.key] === section.id &&
      !values.pinnedAgents.includes(agent.ref.key),
    orderBy: orderConversations,
  });
  if (!projects.length && !agents.length) return null;
  const collapsed = values.collapsed.includes(`section:${section.id}`);
  return (
    <View style={{ marginTop: 14 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t(collapsed ? "expandSection" : "collapseSection", {
          name: section.name,
        })}
        aria-expanded={!collapsed}
        onPress={() =>
          perform(() =>
            save({ ...values, collapsed: toggleKey(values.collapsed, `section:${section.id}`) }),
          )
        }
        style={{
          minHeight: 30,
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: 8,
          gap: 5,
        }}
      >
        <Text style={{ color: view.theme.colors.foregroundMuted, fontSize: 14 }}>
          {section.name}
        </Text>
        <Icon
          name={collapsed ? "ChevronRight" : "ChevronDown"}
          size={12}
          color={view.theme.colors.foregroundMuted}
        />
      </Pressable>
      {!collapsed ? (
        <View>
          {projects.map((reference) => (
            <Project key={reference.key} reference={reference} />
          ))}
          {agents.map((reference) => (
            <ConversationRow key={reference.key} reference={reference} indent={false} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Project({ reference }: { reference: ProjectRef }) {
  const { t, locale } = useLocale();
  const {
    view,
    values,
    saving,
    menuOwner,
    save,
    perform,
    showMenu,
    showDialog,
    paseo,
    openDirectory,
    orderConversations,
  } = useSidebar();
  const project = useProject(reference);
  const workspaces = useWorkspaces({
    where: (item) => item.project?.key === reference.key && !item.background && !item.parentAgent,
  });
  const keys = useMemo(() => new Set(workspaces.map((workspace) => workspace.key)), [workspaces]);
  const agents = useAgents({
    where: (agent) =>
      isMainConversation(agent) &&
      (values.agentProjects[agent.ref.key] !== undefined
        ? values.agentProjects[agent.ref.key] === reference.key
        : keys.has(agent.workspace.key)) &&
      !values.agentSections[agent.ref.key] &&
      !values.pinnedAgents.includes(agent.ref.key),
    orderBy: orderConversations,
  });
  const archivable = useAgents({
    where: (agent) =>
      isMainConversation(agent) &&
      (values.agentProjects[agent.ref.key] !== undefined
        ? values.agentProjects[agent.ref.key] === reference.key
        : keys.has(agent.workspace.key)) &&
      !values.agentSections[agent.ref.key] &&
      canArchive(agent),
  });
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const projects = useProjects({ orderBy: "displayName" });
  if (!project) return null;
  const title = values.projectNames[reference.key] || project?.displayName || reference.key;
  const collapsed = values.collapsed.includes(reference.key);
  const expanded = values.expanded.includes(reference.key);
  const pinned = values.pinnedProjects.includes(reference.key);
  const openNew = () => view.navigation.openProject(reference);
  const assignSection = (section: string | null) =>
    perform(async () => {
      const projectSections = { ...values.projectSections };
      if (section) projectSections[reference.key] = section;
      else delete projectSections[reference.key];
      await save({ ...values, projectSections });
    });
  const createSection = () =>
    showDialog({
      title: t("newSection"),
      description: t("newProjectSection"),
      input: "",
      placeholder: t("sectionName"),
      submit: async (input) => {
        const name = input.trim();
        if (!name) throw new Error(t("sectionRequired"));
        if (name.length > 40) throw new Error(t("sectionTooLong"));
        if (values.sections.some((section) => section.name === name))
          throw new Error(t("sectionExists"));
        const id = `section-${Date.now().toString(36)}`;
        await save({
          ...values,
          sections: [...values.sections, { id, name }],
          projectSections: { ...values.projectSections, [reference.key]: id },
        });
      },
    });
  const archive = () =>
    showDialog({
      title: t("archiveChats"),
      description: t("archiveProjectConfirm", { title, count: archivable.length }),
      confirmLabel: t("archiveChats"),
      submit: async () => {
        const result = await archiveConversations(archivable, (agent) => paseo.agents.ref(agent));
        if (result.failed.length)
          throw new Error(
            t("archiveFailed", {
              archived: result.archived,
              failed: result.failed.length,
              message: localizeError(result.failed[0].message, locale),
            }),
          );
      },
    });
  const menuItems: MenuItem[] = [
    {
      id: "pin",
      label: pinned ? t("unpin") : t("pin"),
      icon: pinned ? "PinOff" : "Pin",
      action: () =>
        perform(() =>
          save({ ...values, pinnedProjects: toggleKey(values.pinnedProjects, reference.key) }),
        ),
    },
    {
      id: "edit",
      label: t("edit"),
      icon: "Settings",
      action: () =>
        showDialog({
          title: t("editProject"),
          description: t("projectAlias"),
          input: values.projectNames[reference.key] || project?.displayName || reference.key,
          submit: (input) =>
            save({ ...values, projectNames: setAlias(values.projectNames, reference.key, input) }),
        }),
    },
    {
      id: "section",
      label: t("section"),
      icon: "List",
      separator: true,
      children: [
        {
          id: "none",
          label: t("noSection"),
          icon: "Layers",
          checked: !values.projectSections[reference.key],
          action: () => assignSection(null),
        },
        ...values.sections.map((section) => ({
          id: section.id,
          label: section.name,
          icon: "Layers",
          checked: values.projectSections[reference.key] === section.id,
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
      id: "explorer",
      label: t("openDirectory"),
      icon: "FolderOpen",
      action: () =>
        perform(async () => {
          await openDirectory({ hostId: reference.hostId, projectId: reference.id });
        }),
    },
    {
      id: "archive",
      label: t("archiveChats"),
      icon: "Archive",
      separator: true,
      disabled: !archivable.length,
      action: archive,
    },
    {
      id: "remove",
      label: t("removeProject"),
      icon: "X",
      separator: true,
      action: () =>
        showDialog({
          title: t("removeProject"),
          description: t("removeProjectConfirm", { title }),
          confirmLabel: t("removeProject"),
          submit: () =>
            save({ ...values, hiddenProjects: [...values.hiddenProjects, reference.key] }),
        }),
    },
  ];
  const openMenu = (point: { x: number; y: number }) =>
    showMenu({ owner: reference.key, point, items: menuItems });
  const openMenuFromPress = (event: GestureResponderEvent) =>
    openMenu({ x: event.nativeEvent.pageX, y: event.nativeEvent.pageY });
  const menuOpen = menuOwner === reference.key;
  const controlsVisible = hovered || focused || menuOpen || view.layout.compact;
  const shown = expanded ? agents : agents.slice(0, INITIAL_CONVERSATIONS);
  return (
    <View style={{ marginBottom: !collapsed && agents.length ? 8 : 0 }}>
      <View
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => setHovered(false)}
        {...contextMenuProps(openMenu)}
        {...focusWithinProps(setFocused)}
        {...projectDragProps(
          reference.key,
          (moving) =>
            perform(() =>
              save({
                ...values,
                projectOrder: moveProject(
                  values.projectOrder,
                  projects.map((item) => item.key),
                  moving,
                  reference.key,
                ),
              }),
            ),
          setDragOver,
        )}
        style={{
          flexDirection: "row",
          alignItems: "center",
          minHeight: 31,
          borderRadius: 10,
          backgroundColor: hovered || menuOpen ? view.theme.colors.surface2 : undefined,
        }}
      >
        {dragOver ? (
          <View
            style={{
              pointerEvents: "none",
              position: "absolute",
              top: 0,
              left: 10,
              right: 10,
              height: 2,
              backgroundColor: view.theme.colors.accent,
            }}
          />
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t(collapsed ? "expandProject" : "collapseProject", { name: title })}
          accessibilityState={{ expanded: !collapsed }}
          aria-expanded={!collapsed}
          disabled={saving}
          onLongPress={openMenuFromPress}
          onPress={() =>
            perform(() =>
              save({ ...values, collapsed: toggleKey(values.collapsed, reference.key) }),
            )
          }
          style={{
            flexDirection: "row",
            alignItems: "center",
            paddingLeft: 8,
            paddingRight: 6,
            gap: 8,
            minHeight: 31,
            flex: 1,
            minWidth: 0,
          }}
        >
          <Icon
            name={!collapsed && agents.length ? "FolderOpen" : "FolderClosed"}
            size={16}
            color={view.theme.colors.foregroundMuted}
          />
          <Text
            numberOfLines={1}
            style={{ fontSize: 14, lineHeight: 20, color: view.theme.colors.foreground, flex: 1 }}
          >
            {title}
          </Text>
        </Pressable>
        <View
          style={{
            flexDirection: "row",
            paddingRight: 2,
            opacity: controlsVisible ? 1 : 0,
            pointerEvents: controlsVisible ? "auto" : "none",
          }}
        >
          <IconButton
            icon="Ellipsis"
            label={t("more")}
            onPress={openMenuFromPress}
            color={view.theme.colors.foregroundMuted}
            disabled={saving}
          />
          <IconButton
            icon="SquarePen"
            label={t("newChat")}
            onPress={openNew}
            color={view.theme.colors.foregroundMuted}
          />
        </View>
      </View>
      {!collapsed ? (
        <View>
          {shown.map((agent) => (
            <ConversationRow key={agent.key} reference={agent} />
          ))}
          {agents.length > INITIAL_CONVERSATIONS ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={expanded ? t("showLess") : t("showMore")}
              disabled={saving}
              onPress={() =>
                perform(() =>
                  save({ ...values, expanded: toggleKey(values.expanded, reference.key) }),
                )
              }
              style={{ minHeight: 31, paddingLeft: 32, justifyContent: "center" }}
            >
              <Text style={{ fontSize: 14, color: view.theme.colors.foregroundMuted }}>
                {expanded ? t("showLess") : t("showMore")}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function ConversationRow({ reference, indent = true }: { reference: AgentRef; indent?: boolean }) {
  const { t } = useLocale();
  const { view, menuOwner, showMenu } = useSidebar();
  const agent = useAgent(reference);
  const actions = useConversationMenu(reference, agent);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  if (!agent) return null;
  const selected = view.active.agent?.key === reference.key;
  const indicator = actions.unread ? "unread" : conversationIndicator(agent, selected);
  const openMenu = (point: { x: number; y: number }) =>
    showMenu({ owner: reference.key, point, items: actions.items });
  const openMenuFromPress = (event: GestureResponderEvent) =>
    openMenu({ x: event.nativeEvent.pageX, y: event.nativeEvent.pageY });
  const controlsVisible = hovered || focused || view.layout.compact || menuOwner === reference.key;
  return (
    <View
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      {...contextMenuProps(openMenu)}
      {...focusWithinProps(setFocused)}
      style={{
        flexDirection: "row",
        alignItems: "center",
        minHeight: 31,
        borderRadius: 10,
        backgroundColor:
          selected || hovered || menuOwner === reference.key
            ? view.theme.colors.surface2
            : undefined,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={actions.title}
        accessibilityState={{ selected }}
        aria-selected={selected}
        onPress={actions.open}
        onLongPress={openMenuFromPress}
        style={{
          flex: 1,
          minWidth: 0,
          minHeight: 31,
          justifyContent: "center",
          paddingLeft: indent ? 32 : 8,
          paddingRight: 4,
          paddingVertical: 5,
        }}
      >
        <Text
          numberOfLines={1}
          style={{ fontSize: 14, lineHeight: 20, color: view.theme.colors.foreground }}
        >
          {actions.title}
        </Text>
      </Pressable>
      <View
        style={{
          width: controlsVisible ? 56 : 24,
          height: 30,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          marginRight: 3,
        }}
      >
        {controlsVisible ? (
          <>
            <IconButton
              icon="Pin"
              label={actions.pinned ? t("unpin") : t("pin")}
              onPress={actions.pin}
              color={view.theme.colors.foregroundMuted}
            />
            <IconButton
              icon="Archive"
              label={t("archive")}
              onPress={actions.archive}
              color={view.theme.colors.foregroundMuted}
              disabled={!actions.canArchive}
            />
          </>
        ) : (
          <ActivityIcon indicator={indicator} theme={view.theme} />
        )}
      </View>
    </View>
  );
}
