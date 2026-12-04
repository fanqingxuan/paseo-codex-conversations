import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Animated,
  Easing,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
} from "react-native";
import { Icon } from "@getpaseo/plugin/client/ui";
import type { PluginTheme } from "@getpaseo/plugin";
import { useLocale } from "./i18n";
import { menuPosition } from "./model";
import {
  focusFirst,
  menuKeyboardProps,
  restoreFocusOnClose,
  scheduleTooltip,
  dismissTooltips,
  isKeyboardFocus,
  submenuKeyboardProps,
} from "./web";

export interface MenuItem {
  id: string;
  label: string;
  icon?: string;
  action?: () => void;
  children?: MenuItem[];
  childrenWidth?: number;
  separator?: boolean;
  disabled?: boolean;
  checked?: boolean;
  shortcut?: string;
  disabledReason?: string;
}
export interface OpenMenu {
  owner?: string;
  point: { x: number; y: number };
  items: MenuItem[];
}

export function IconButton({
  icon,
  label,
  onPress,
  color,
  disabled = false,
}: {
  icon: string;
  label: string;
  onPress: (event: GestureResponderEvent) => void;
  color: string;
  disabled?: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  const reference = useRef<View>(null);
  const dismissed = useRef(false);
  useEffect(() => {
    if (!hovered || disabled || dismissed.current) return;
    return scheduleTooltip(reference.current, label, 650);
  }, [hovered, label, disabled]);
  const dismiss = () => {
    dismissed.current = true;
    setHovered(false);
    dismissTooltips();
  };
  return (
    <View ref={reference} style={{ position: "relative" }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        disabled={disabled}
        onHoverIn={() => {
          if (!dismissed.current) setHovered(true);
        }}
        onHoverOut={() => {
          dismissed.current = false;
          setHovered(false);
        }}
        onFocus={(event) => {
          if (!dismissed.current && isKeyboardFocus(event)) setHovered(true);
        }}
        onBlur={() => setHovered(false)}
        onPressIn={dismiss}
        onPress={(event) => {
          dismiss();
          onPress(event);
        }}
        style={{
          width: 28,
          height: 30,
          alignItems: "center",
          justifyContent: "center",
          opacity: disabled ? 0.4 : 1,
        }}
      >
        <View style={{ transform: [{ rotate: icon === "Pin" ? "35deg" : "0deg" }] }}>
          <Icon name={icon} size={16} color={color} />
        </View>
      </Pressable>
    </View>
  );
}

export function ActivityIcon({ indicator, theme }: { indicator: string; theme: PluginTheme }) {
  const rotation = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (indicator !== "running") return;
    const animation = Animated.loop(
      Animated.timing(rotation, {
        toValue: 1,
        duration: 1100,
        easing: Easing.linear,
        useNativeDriver: Platform.OS !== "web",
      }),
    );
    animation.start();
    return () => {
      animation.stop();
      rotation.setValue(0);
    };
  }, [indicator, rotation]);
  if (indicator === "none") return null;
  if (indicator === "unread") return <Icon name="Dot" size={30} color="#0078d4" />;
  if (indicator === "waiting")
    return <Icon name="Clock3" size={14} color={theme.colors.foregroundMuted} />;
  if (indicator === "error")
    return <Icon name="CircleAlert" size={14} color={theme.colors.statusDanger} />;
  return (
    <Animated.View
      style={{
        transform: [
          { rotate: rotation.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) },
        ],
      }}
    >
      <Icon name="LoaderCircle" size={15} color={theme.colors.foregroundMuted} />
    </Animated.View>
  );
}

export function PopupMenu({
  menu,
  theme,
  close,
}: {
  menu: OpenMenu | null;
  theme: PluginTheme;
  close: () => void;
}) {
  const dimensions = useWindowDimensions();
  const { locale } = useLocale();
  const menuWidth = locale.toLowerCase().startsWith("zh") ? 182 : 238;
  const [submenu, setSubmenu] = useState<number | null>(null);
  useEffect(() => {
    if (menu) return restoreFocusOnClose();
  }, [menu]);
  useEffect(() => setSubmenu(null), [menu]);
  if (!menu) return null;
  const height = menu.items.reduce((total, item) => total + 30 + (item.separator ? 9 : 0), 12);
  const position = menuPosition(
    menu.point.x,
    menu.point.y,
    dimensions.width,
    dimensions.height,
    height,
    menuWidth,
  );
  const child = submenu === null ? null : menu.items[submenu]?.children;
  const childWidth =
    submenu === null ? menuWidth : (menu.items[submenu]?.childrenWidth ?? menuWidth);
  const childHeight = child
    ? child.reduce((total, item) => total + 30 + (item.separator ? 9 : 0), 12)
    : 0;
  const childTop =
    submenu === null
      ? 0
      : 6 +
        menu.items
          .slice(0, submenu)
          .reduce((total, item) => total + 30 + (item.separator ? 9 : 0), 0);
  return (
    <Modal transparent visible animationType="none" onRequestClose={close}>
      <Pressable
        accessible={false}
        onPress={close}
        style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
      />
      <MenuPanel
        items={menu.items}
        theme={theme}
        close={close}
        style={position}
        width={menuWidth}
        submenu={submenu}
        onSubmenu={setSubmenu}
      />
      {child ? (
        <MenuPanel
          items={child}
          theme={theme}
          close={close}
          back={() => setSubmenu(null)}
          width={childWidth}
          style={{
            left:
              position.left + menuWidth + 6 + childWidth < dimensions.width - 8
                ? position.left + menuWidth + 6
                : Math.max(8, position.left - childWidth - 6),
            top: Math.max(
              8,
              Math.min(position.top + childTop - 10, dimensions.height - childHeight - 8),
            ),
          }}
        />
      ) : null}
    </Modal>
  );
}

function MenuPanel({
  items,
  theme,
  close,
  back,
  style,
  submenu,
  onSubmenu,
  width = 182,
}: {
  items: MenuItem[];
  theme: PluginTheme;
  close: () => void;
  back?: () => void;
  style: { left: number; top: number };
  submenu?: number | null;
  onSubmenu?: (index: number | null) => void;
  width?: number;
}) {
  const reference = useRef<View>(null);
  const dimensions = useWindowDimensions();
  useEffect(() => {
    if (back) return restoreFocusOnClose();
  }, [back]);
  useEffect(() => {
    const timer = setTimeout(() => focusFirst(reference.current), 40);
    return () => clearTimeout(timer);
  }, []);
  return (
    <View
      ref={reference}
      accessibilityRole="menu"
      {...menuKeyboardProps(close, back, (key) => {
        const item = items.find((entry) => entry.shortcut === key && !entry.disabled);
        if (!item) return false;
        close();
        item.action?.();
        return true;
      })}
      style={{
        position: "absolute",
        ...style,
        width,
        maxHeight: dimensions.height - 16,
        padding: 6,
        borderRadius: 14,
        backgroundColor: theme.colors.surface1,
        borderWidth: 1,
        borderColor: theme.colors.border,
        boxShadow: "0 5px 20px rgba(0,0,0,0.14)",
        elevation: 12,
      }}
    >
      <ScrollView style={{ maxHeight: dimensions.height - 30, flexShrink: 1 }}>
        {items.map((item, index) => (
          <View key={item.id}>
            {item.separator ? (
              <View
                style={{
                  height: 1,
                  marginVertical: 4,
                  marginHorizontal: 5,
                  backgroundColor: theme.colors.border,
                }}
              />
            ) : null}
            <MenuOption
              item={item}
              theme={theme}
              active={submenu === index}
              onHover={() => onSubmenu?.(item.children ? index : null)}
              onPress={() => {
                if (item.children) onSubmenu?.(index);
                else {
                  close();
                  item.action?.();
                }
              }}
            />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

function MenuOption({
  item,
  theme,
  active,
  onHover,
  onPress,
}: {
  item: MenuItem;
  theme: PluginTheme;
  active: boolean;
  onHover: () => void;
  onPress: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const reference = useRef<View>(null);
  useEffect(() => {
    if (!hovered || !item.disabledReason) return;
    return scheduleTooltip(reference.current, item.disabledReason, 350);
  }, [hovered, item.disabledReason]);
  return (
    <View
      ref={reference}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
    >
      <Pressable
        accessibilityRole="menuitem"
        {...(item.children ? submenuKeyboardProps(onPress) : {})}
        accessibilityLabel={item.label}
        accessibilityHint={item.disabledReason}
        disabled={item.disabled}
        onHoverIn={() => {
          setHovered(true);
          onHover();
        }}
        onHoverOut={() => setHovered(false)}
        onFocus={() => setHovered(true)}
        onBlur={() => setHovered(false)}
        onPress={onPress}
        style={{
          minHeight: 30,
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: 8,
          gap: 10,
          borderRadius: 9,
          opacity: item.disabled ? 0.4 : 1,
          backgroundColor: hovered || active ? theme.colors.surface2 : undefined,
        }}
      >
        {item.icon ? (
          <View
            style={{
              transform: [{ rotate: item.icon === "Pin" ? "35deg" : "0deg" }],
            }}
          >
            <Icon name={item.icon} size={16} color={theme.colors.foreground} />
          </View>
        ) : null}
        <Text
          numberOfLines={1}
          style={{ color: theme.colors.foreground, fontSize: 14, flex: 1, minWidth: 0 }}
        >
          {item.label}
        </Text>
        {item.children ? (
          <Icon name="ChevronRight" size={14} color={theme.colors.foregroundMuted} />
        ) : null}
        {item.checked ? <Icon name="Check" size={14} color={theme.colors.foregroundMuted} /> : null}
        {item.shortcut ? (
          <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12 }}>{item.shortcut}</Text>
        ) : null}
      </Pressable>
    </View>
  );
}

export function Message({ theme, children }: { theme: PluginTheme; children: ReactNode }) {
  return (
    <Text
      style={{ color: theme.colors.foregroundMuted, padding: 12, fontSize: 13, lineHeight: 20 }}
    >
      {children}
    </Text>
  );
}
