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

export function Conversations(view: PluginSidebarViewProps) {
  return (
    <SidebarProvider view={view}>
      <ProjectList />
    </SidebarProvider>
  );
}

function ProjectList() {
  const { values, view, perform, save } = useSidebar();
  const projects = useProjects({ orderBy: "displayName" });
  const pinned = useAgents({
    where: (agent) => isMainConversation(agent) && values.pinnedAgents.includes(agent.ref.key),
    orderBy: ["lastActivityAt", "desc"],
  });
  const unassigned = useAgents({
    where: (agent) =>
      isMainConversation(agent) &&
      values.agentProjects[agent.ref.key] === "" &&
      !values.agentSections[agent.ref.key] &&
      !values.pinnedAgents.includes(agent.ref.key),
    orderBy: ["lastActivityAt", "desc"],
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
            accessibilityLabel={pinnedCollapsed ? "展开置顶" : "折叠置顶"}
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
            <Text style={{ color: view.theme.colors.foregroundMuted, fontSize: 14 }}>置顶</Text>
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
      {unassigned.length ? (
        <View style={{ marginBottom: 12 }}>
          <Message theme={view.theme}>会话</Message>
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
        项目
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
        <Message theme={view.theme}>
          {projects.length ? "项目已隐藏，可在插件设置中恢复。" : "添加项目后，会话会显示在这里。"}
        </Message>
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
  const { values, view, perform, save } = useSidebar();
  const agents = useAgents({
    where: (agent) =>
      isMainConversation(agent) &&
      values.agentSections[agent.ref.key] === section.id &&
      !values.pinnedAgents.includes(agent.ref.key),
    orderBy: ["lastActivityAt", "desc"],
  });
  if (!projects.length && !agents.length) return null;
  const collapsed = values.collapsed.includes(`section:${section.id}`);
  return (
    <View style={{ marginTop: 14 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${collapsed ? "展开" : "折叠"}分区 ${section.name}`}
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
  } = useSidebar();
  const project = useProject(reference);
  const workspaces = useWorkspaces({
    where: (item) => item.project.key === reference.key && !item.background && !item.parentAgent,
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
    orderBy: ["lastActivityAt", "desc"],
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
  const title = values.projectNames[reference.key] || project.displayName;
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
      title: "新建分区",
      description: "为项目创建一个侧栏分区。",
      input: "",
      placeholder: "分区名称",
      submit: async (input) => {
        const name = input.trim();
        if (!name) throw new Error("请输入分区名称。");
        if (name.length > 40) throw new Error("分区名称最多 40 个字符。");
        if (values.sections.some((section) => section.name === name))
          throw new Error("这个分区已经存在。");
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
      title: "归档聊天",
      description: `将归档“${title}”下 ${archivable.length} 个已结束的会话。运行中、等待确认及有后台任务的会话会保留。`,
      confirmLabel: "归档聊天",
      submit: async () => {
        const result = await archiveConversations(archivable, (agent) => paseo.agents.ref(agent));
        if (result.failed.length)
          throw new Error(
            `已归档 ${result.archived} 个，${result.failed.length} 个失败：${result.failed[0].message}。可重试。`,
          );
      },
    });
  const menuItems: MenuItem[] = [
    {
      id: "pin",
      label: pinned ? "取消置顶" : "置顶",
      icon: pinned ? "PinOff" : "Pin",
      action: () =>
        perform(() =>
          save({ ...values, pinnedProjects: toggleKey(values.pinnedProjects, reference.key) }),
        ),
    },
    {
      id: "edit",
      label: "编辑",
      icon: "Settings",
      action: () =>
        showDialog({
          title: "编辑项目",
          description: "自定义项目在侧栏中的显示名称。清空后恢复原名称。",
          input: values.projectNames[reference.key] || project.displayName,
          submit: (input) =>
            save({ ...values, projectNames: setAlias(values.projectNames, reference.key, input) }),
        }),
    },
    {
      id: "section",
      label: "分区",
      icon: "List",
      separator: true,
      children: [
        {
          id: "none",
          label: "无分区",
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
        { id: "new", label: "新建分区…", icon: "Plus", separator: true, action: createSection },
      ],
    },
    {
      id: "explorer",
      label: "在资源管理器中打开",
      icon: "FolderOpen",
      action: () =>
        perform(async () => {
          await openDirectory({ hostId: reference.hostId, projectId: reference.id });
        }),
    },
    {
      id: "archive",
      label: "归档聊天",
      icon: "Archive",
      separator: true,
      disabled: !archivable.length,
      action: archive,
    },
    {
      id: "remove",
      label: "移除项目",
      icon: "X",
      separator: true,
      action: () =>
        showDialog({
          title: "移除项目",
          description: `从侧栏隐藏“${title}”，保留项目文件和会话。可以在插件设置中恢复。`,
          confirmLabel: "移除项目",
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
          accessibilityLabel={`${collapsed ? "展开" : "折叠"}项目 ${title}`}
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
            label="更多操作"
            onPress={openMenuFromPress}
            color={view.theme.colors.foregroundMuted}
            disabled={saving}
          />
          <IconButton
            icon="SquarePen"
            label="新聊天"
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
              accessibilityLabel={expanded ? "收起显示" : "展开显示"}
              disabled={saving}
              onPress={() =>
                perform(() =>
                  save({ ...values, expanded: toggleKey(values.expanded, reference.key) }),
                )
              }
              style={{ minHeight: 31, paddingLeft: 32, justifyContent: "center" }}
            >
              <Text style={{ fontSize: 14, color: view.theme.colors.foregroundMuted }}>
                {expanded ? "收起显示" : "展开显示"}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function ConversationRow({ reference, indent = true }: { reference: AgentRef; indent?: boolean }) {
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
              label={actions.pinned ? "取消置顶" : "置顶"}
              onPress={actions.pin}
              color={view.theme.colors.foregroundMuted}
            />
            <IconButton
              icon="Archive"
              label="归档"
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
