import type { ReactElement } from "react";
import { useTranslation } from "react-i18next";
import * as ContextMenu from "zeego/context-menu";

import type { Message } from "@/services/api";

export type MessageAction = "reply" | "copy" | "translate" | "hideTranslation" | "explain" | "report" | "block";

export type MessageActionOptions = {
  /** AI features switched on in /api/meta. */
  canTranslate?: boolean;
  canExplain?: boolean;
  /** A translation is showing under this message. */
  translated?: boolean;
};

/** What a member can do with a message: the same rules for the native menu and the sheet. */
export function messageActions(message: Message | null, options: MessageActionOptions = {}): MessageAction[] {
  if (!message) return [];
  const mine = message.isCurrentUser ?? false;
  const bot = message.user.isBot ?? false;
  // Only delivered messages from the server can be replied to, reported or sent to the AI.
  const delivered = message.status === "sent" && !message.id.startsWith("local-");
  const text = message.type === "text" && !!message.content;
  const actions: MessageAction[] = [];
  if (delivered) actions.push("reply");
  if (text) actions.push("copy");
  if (options.translated) actions.push("hideTranslation");
  else if (delivered && text && !mine && options.canTranslate) actions.push("translate");
  if (delivered && text && options.canExplain) actions.push("explain");
  // AI host messages can be reported (moderators remove them); the host itself is switched off, not blocked.
  if (delivered && !mine) actions.push("report");
  if (!mine && !bot) actions.push("block");
  return actions;
}

const ICONS: Record<MessageAction, { ios: Parameters<typeof ContextMenu.ItemIcon>[0]["ios"]; android: string }> = {
  reply: { ios: { name: "arrowshape.turn.up.left" }, android: "ic_menu_revert" },
  copy: { ios: { name: "doc.on.doc" }, android: "ic_menu_agenda" },
  translate: { ios: { name: "character.bubble" }, android: "ic_menu_sort_alphabetically" },
  hideTranslation: { ios: { name: "character.bubble.fill" }, android: "ic_menu_sort_alphabetically" },
  explain: { ios: { name: "lightbulb" }, android: "ic_menu_info_details" },
  report: { ios: { name: "flag" }, android: "ic_menu_report_image" },
  block: { ios: { name: "hand.raised" }, android: "ic_menu_close_clear_cancel" },
};

type MessageContextMenuProps = {
  message: Message;
  options?: MessageActionOptions;
  onAction?: (message: Message, action: MessageAction) => void;
  /** The bubble: long-pressing it opens the native menu. */
  children: ReactElement;
};

/**
 * Native long-press menu for a chat message (zeego: UIContextMenu on iOS, a popup menu on
 * Android). Reporting opens the report form, which needs a reason and an optional note.
 */
export function MessageContextMenu({ message, options, onAction, children }: MessageContextMenuProps) {
  const { t } = useTranslation();
  const actions = messageActions(message, options);
  if (!onAction || actions.length === 0) return children;

  const title = (action: MessageAction) =>
    action === "block" ? t("actions.block", { name: message.user.name }) : t(`actions.${action}`);

  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger>{children}</ContextMenu.Trigger>
      <ContextMenu.Content>
        {actions.map((action) => (
          <ContextMenu.Item
            key={action}
            destructive={action === "block"}
            onSelect={() => onAction(message, action)}
            textValue={title(action)}
          >
            <ContextMenu.ItemTitle>{title(action)}</ContextMenu.ItemTitle>
            <ContextMenu.ItemIcon ios={ICONS[action].ios} androidIconName={ICONS[action].android} />
          </ContextMenu.Item>
        ))}
      </ContextMenu.Content>
    </ContextMenu.Root>
  );
}
