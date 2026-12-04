import { Platform } from "react-native";

interface PointerEvent {
  clientX: number;
  clientY: number;
  preventDefault(): void;
  stopPropagation(): void;
}

interface DragEvent extends PointerEvent {
  dataTransfer: {
    types: readonly string[];
    effectAllowed: string;
    dropEffect: string;
    setData(type: string, value: string): void;
    getData(type: string): string;
  };
}

export function projectDragProps(
  key: string,
  move: (moving: string) => void,
  over: (value: boolean) => void,
) {
  if (Platform.OS !== "web") return {};
  const type = "text/x-paseo-sidebar-project";
  return {
    draggable: true,
    onDragStart(event: DragEvent) {
      event.dataTransfer.setData(type, key);
      event.dataTransfer.effectAllowed = "move";
    },
    onDragOver(event: DragEvent) {
      if (!event.dataTransfer.types.includes(type)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      over(true);
    },
    onDragLeave() {
      over(false);
    },
    onDragEnd() {
      over(false);
    },
    onDrop(event: DragEvent) {
      const moving = event.dataTransfer.getData(type);
      if (!moving) return;
      event.preventDefault();
      event.stopPropagation();
      over(false);
      move(moving);
    },
  };
}

export function restoreFocusOnClose() {
  if (Platform.OS !== "web") return () => {};
  const browser = globalThis as unknown as {
    document?: { activeElement?: { focus?: () => void; isConnected?: boolean } };
  };
  const element = browser.document?.activeElement;
  return () => {
    if (element?.isConnected) element.focus?.();
  };
}

export function isKeyboardFocus(input: unknown) {
  if (Platform.OS !== "web") return true;
  const event = input as { currentTarget?: { matches?: (selector: string) => boolean } };
  return event.currentTarget?.matches?.(":focus-visible") === true;
}

const tooltipCleanups = new Set<() => void>();

export function dismissTooltips() {
  for (const cancel of tooltipCleanups) cancel();
}

export function scheduleTooltip(anchor: unknown, label: string, delay: number) {
  let remove = () => {};
  const cancel = () => {
    clearTimeout(timer);
    remove();
    tooltipCleanups.delete(cancel);
  };
  const timer = setTimeout(() => {
    remove = showTooltip(anchor, label);
  }, delay);
  tooltipCleanups.add(cancel);
  return cancel;
}

export function submenuKeyboardProps(open: () => void) {
  if (Platform.OS !== "web") return {};
  return {
    onKeyDown(event: { key: string; preventDefault(): void; stopPropagation(): void }) {
      if (event.key !== "ArrowRight") return;
      event.preventDefault();
      event.stopPropagation();
      open();
    },
  };
}

export function contextMenuProps(open: (point: { x: number; y: number }) => void) {
  if (Platform.OS !== "web") return {};
  return {
    onContextMenu(event: PointerEvent) {
      event.preventDefault();
      event.stopPropagation();
      open({ x: event.clientX, y: event.clientY });
    },
  };
}

export function focusWithinProps(setFocused: (value: boolean) => void) {
  if (Platform.OS !== "web") return {};
  return {
    onFocus() {
      setFocused(true);
    },
    onBlur(input: unknown) {
      const event = input as {
        currentTarget: { contains(node: unknown): boolean };
        relatedTarget: unknown;
      };
      if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
    },
  };
}

interface Focusable {
  focus(): void;
}

interface TooltipElement {
  textContent: string | null;
  style: { cssText: string; left: string; top: string };
  offsetWidth: number;
  offsetHeight: number;
  setAttribute(name: string, value: string): void;
  remove(): void;
}

export function showTooltip(anchor: unknown, label: string) {
  if (Platform.OS !== "web" || !anchor) return () => {};
  const browser = globalThis as unknown as {
    document: {
      createElement(name: string): TooltipElement;
      body: { appendChild(element: TooltipElement): void };
    };
    innerWidth: number;
  };
  const element = anchor as {
    getBoundingClientRect(): { top: number; bottom: number; right: number };
  };
  const rect = element.getBoundingClientRect();
  const tooltip = browser.document.createElement("div");
  tooltip.setAttribute("role", "tooltip");
  tooltip.textContent = label;
  tooltip.style.cssText =
    "position:fixed;z-index:2147483647;pointer-events:none;background:#171717;color:#fff;border-radius:14px;padding:6px 12px;font:13px/18px -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;white-space:normal;width:max-content;max-width:min(320px,calc(100vw - 16px));box-sizing:border-box;box-shadow:0 3px 12px #0002";
  browser.document.body.appendChild(tooltip);
  tooltip.style.left = `${Math.max(8, Math.min(rect.right - tooltip.offsetWidth, browser.innerWidth - tooltip.offsetWidth - 8))}px`;
  tooltip.style.top = `${rect.top - tooltip.offsetHeight - 7 >= 8 ? rect.top - tooltip.offsetHeight - 7 : rect.bottom + 7}px`;
  return () => tooltip.remove();
}
interface MenuElement {
  querySelectorAll(selector: string): ArrayLike<Focusable>;
}
interface KeyboardEvent {
  key: string;
  target: Focusable;
  currentTarget: MenuElement;
  preventDefault(): void;
  stopPropagation(): void;
}

export function focusFirst(menu: unknown) {
  if (Platform.OS !== "web" || !menu) return;
  const target = menu as MenuElement;
  target
    .querySelectorAll('[role="menuitem"]:not([aria-disabled="true"]):not([disabled])')[0]
    ?.focus();
}

export function menuKeyboardProps(
  close: () => void,
  back?: () => void,
  shortcut?: (key: string) => boolean,
) {
  if (Platform.OS !== "web") return {};
  return {
    onKeyDown(event: KeyboardEvent) {
      if (event.key.length === 1 && shortcut?.(event.key.toUpperCase())) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (event.key === "Escape" || (event.key === "ArrowLeft" && back)) {
        event.preventDefault();
        event.stopPropagation();
        (back || close)();
        return;
      }
      if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      const items = Array.from(
        event.currentTarget.querySelectorAll(
          '[role="menuitem"]:not([aria-disabled="true"]):not([disabled])',
        ),
      );
      const index = items.indexOf(event.target);
      const next =
        event.key === "Home"
          ? 0
          : event.key === "End"
            ? items.length - 1
            : (index + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
      items[next]?.focus();
    },
  };
}
