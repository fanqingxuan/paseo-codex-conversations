Organize Paseo conversations directly under projects, with pinned chats, custom sections, recent activity ordering, and context menus inspired by Codex. This is an independent community plugin. The interface follows Paseo's language setting and supports English and Simplified Chinese. Other languages fall back to English; conversation titles and custom names retain their original text.

After enabling the plugin, select **Conversations (Codex style)** / **会话侧栏（Codex 风格）** in Paseo's sidebar settings. It requires Paseo 0.17.4 or later. The desktop/web interface has been tested on Windows; native mobile behavior and macOS/Linux folder opening have not been verified.

Pin chats, collapse projects, show more conversations, mark chats unread, and organize the sidebar with project aliases and sections. Context menus can copy a deep link, copy user and assistant messages as Markdown, copy the conversation's actual working directory, and archive eligible conversations. Project menus can archive finished chats, hide a project, or open its directory on the daemon host. Hidden projects can be restored in the plugin's sidebar layout settings.

Aliases, pins, manual unread flags, project assignments, sections, and ordering are device-scoped sidebar settings. Renaming or moving an item here changes its presentation in this sidebar; it does not rename the underlying conversation or move its workspace. Archiving changes the real Paseo conversation state. Running chats, chats awaiting permission, and chats with background work are skipped during project archiving.

The plugin reads project, workspace, and conversation metadata from connected Paseo hosts. Copying Markdown reads conversation history and writes the selected conversation's user/assistant text to your clipboard. Deep links require access to the same Paseo host; sharing a link does not publish the conversation. The plugin adds no external service or provider requests and requires no account or token beyond your existing Paseo connections.

Opening a folder checks the selected project's directory and launches Explorer on Windows, `open` on macOS, or `xdg-open` on Linux, without a shell. The directory opens on the daemon's machine and requires an interactive desktop there. No software is downloaded or installed by the plugin.

Creating a chat branch and opening a specific conversation in a new native window remain disabled in this release. Project removal hides an entry without deleting files. This plugin is not affiliated with OpenAI or the Paseo maintainers.
