import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { Modal, TextInput, useToast } from "@getpaseo/plugin/client/ui";
import {
  usePaseo,
  useRpc,
  useSettings,
  type PluginSidebarViewProps,
} from "@getpaseo/plugin/client";
import { preferences, type LayoutValues } from "../shared/preferences";
import { openProjectDirectory } from "../shared/open-directory";
import { Message, PopupMenu, type OpenMenu } from "./controls";
import { dismissTooltips } from "./web";

export interface Dialog {
  title: string;
  description: string;
  input?: string;
  placeholder?: string;
  confirmLabel?: string;
  destructive?: boolean;
  submit: (value: string) => Promise<void>;
}

interface Controller {
  view: PluginSidebarViewProps;
  values: LayoutValues;
  saving: boolean;
  menuOwner: string | undefined;
  save: (values: LayoutValues) => Promise<void>;
  perform: (action: () => Promise<void>) => void;
  showMenu: (menu: OpenMenu) => void;
  showDialog: (dialog: Dialog) => void;
  paseo: ReturnType<typeof usePaseo>;
  openDirectory: (input: { hostId: string; projectId: string }) => Promise<{ opened: true }>;
}

const Context = createContext<Controller | null>(null);

export function useSidebar() {
  const context = useContext(Context);
  if (!context) throw new Error("Sidebar context is missing");
  return context;
}

export function SidebarProvider({
  view,
  children,
}: {
  view: PluginSidebarViewProps;
  children: ReactNode;
}) {
  const settings = useSettings(preferences);
  const paseo = usePaseo();
  const openDirectory = useRpc(openProjectDirectory);
  const toast = useToast();
  const [menu, setMenu] = useState<OpenMenu | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const showMenu = (next: OpenMenu | null) => {
    dismissTooltips();
    setMenu(next);
  };
  const showDialog = (next: Dialog | null) => {
    dismissTooltips();
    setDialog(next);
  };
  const [error, setError] = useState<string | null>(null);
  const save = useCallback(
    async (values: LayoutValues) => {
      if (settings.status !== "ready" || settings.saving)
        throw new Error("正在保存侧栏布局，请稍后重试。");
      if (!(await settings.save(values, settings.revision)))
        throw new Error("侧栏布局保存失败，请重试。");
    },
    [settings],
  );
  const perform = useCallback(
    (action: () => Promise<void>) => {
      setError(null);
      void action().catch((problem: unknown) => {
        const message = problem instanceof Error ? problem.message : String(problem);
        setError(message);
        toast.error(message);
      });
    },
    [toast],
  );
  if (settings.status === "loading") return <Message theme={view.theme}>正在加载会话…</Message>;
  if (settings.status !== "ready")
    return (
      <View>
        <Message theme={view.theme}>{settings.error}</Message>
        <Pressable accessibilityRole="button" onPress={settings.reload}>
          <Message theme={view.theme}>重新加载</Message>
        </Pressable>
        {settings.status === "invalid" ? (
          <Pressable accessibilityRole="button" onPress={settings.reset}>
            <Message theme={view.theme}>重置侧栏布局</Message>
          </Pressable>
        ) : null}
      </View>
    );
  return (
    <Context.Provider
      value={{
        view,
        values: settings.values,
        saving: settings.saving,
        menuOwner: menu?.owner,
        save,
        perform,
        showMenu,
        showDialog,
        paseo,
        openDirectory,
      }}
    >
      <View style={{ flex: 1, minHeight: 0 }}>
        {error || settings.saveError ? (
          <View accessibilityRole="alert">
            <Message theme={view.theme}>{error || settings.saveError}</Message>
          </View>
        ) : null}
        {children}
      </View>
      <PopupMenu menu={menu} theme={view.theme} close={() => showMenu(null)} />
      <DialogView dialog={dialog} close={() => showDialog(null)} view={view} />
    </Context.Provider>
  );
}

function DialogView({
  dialog,
  close,
  view,
}: {
  dialog: Dialog | null;
  close: () => void;
  view: PluginSidebarViewProps;
}) {
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setDraft(dialog?.input ?? "");
    setError(null);
  }, [dialog]);
  const submit = async () => {
    if (!dialog || pending) return;
    setPending(true);
    setError(null);
    try {
      await dialog.submit(draft);
      close();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : String(problem));
    } finally {
      setPending(false);
    }
  };
  return (
    <Modal
      open={!!dialog}
      title={dialog?.title || ""}
      onOpenChange={(open) => {
        if (!open && !pending) close();
      }}
    >
      <Modal.Content>
        <Text style={{ color: view.theme.colors.foregroundMuted, fontSize: 14, lineHeight: 21 }}>
          {dialog?.description}
        </Text>
        {dialog?.input !== undefined ? (
          <TextInput
            accessibilityLabel={dialog.title}
            value={draft}
            onChangeText={setDraft}
            placeholder={dialog.placeholder}
            autoFocus
            editable={!pending}
            onSubmitEditing={() => {
              void submit();
            }}
            style={{
              color: view.theme.colors.foreground,
              borderColor: view.theme.colors.border,
              borderWidth: 1,
              borderRadius: 8,
              padding: 10,
              fontSize: 14,
            }}
          />
        ) : null}
        {error ? (
          <Text
            accessibilityRole="alert"
            style={{ color: view.theme.colors.statusDanger, fontSize: 13 }}
          >
            {error}
          </Text>
        ) : null}
        <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>
          <DialogButton label="取消" onPress={close} disabled={pending} view={view} />
          <DialogButton
            label={pending ? "处理中…" : dialog?.confirmLabel || "保存"}
            onPress={() => {
              void submit();
            }}
            disabled={pending}
            view={view}
            primary
            destructive={dialog?.destructive}
          />
        </View>
      </Modal.Content>
    </Modal>
  );
}

function DialogButton({
  label,
  onPress,
  disabled,
  view,
  primary,
  destructive,
}: {
  label: string;
  onPress: () => void;
  disabled: boolean;
  view: PluginSidebarViewProps;
  primary?: boolean;
  destructive?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      style={{
        paddingHorizontal: 16,
        paddingVertical: 9,
        borderRadius: 9,
        opacity: disabled ? 0.5 : 1,
        backgroundColor: primary
          ? destructive
            ? view.theme.colors.statusDanger
            : view.theme.colors.accent
          : view.theme.colors.surface2,
      }}
    >
      <Text
        style={{
          fontSize: 14,
          color: primary ? view.theme.colors.accentForeground : view.theme.colors.foreground,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
