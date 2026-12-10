/**
 * Notification system — sends change summaries via Discord, Telegram, or Line.
 *
 * Configure via env vars:
 *   DISCORD_WEBHOOK_URL   — Discord channel webhook
 *   TELEGRAM_BOT_TOKEN    — Telegram bot token
 *   TELEGRAM_CHAT_ID      — Telegram chat/group ID
 *   LINE_NOTIFY_TOKEN     — LINE Notify access token
 */

export interface ChangeEntry {
  product_name: string;
  product_line: string;
  changes_summary: string;
  edited_by: string | null;
  edited_at: string | null;
}

/**
 * Something sync noticed in a sheet that a person should fix there — not a
 * change, so it isn't in change_logs. Sent with the change report, listed
 * first, and sent even when nothing changed: a duplicate section that is
 * already in the database matches the sheet, so it produces no change.
 */
export interface SyncWarning {
  product_line: string;
  product_name: string;
  message: string;
}

/** "Cloud AP / ECW536", or just the line for a whole-line (layout) warning stored as "@<line>". */
const warningSubject = (w: SyncWarning) =>
  w.product_name.startsWith("@") ? `${w.product_line}（規格表版型）` : `${w.product_line} / ${w.product_name}`;

function warningLines(warnings: SyncWarning[]): string[] {
  if (warnings.length === 0) return [];
  return [
    "⚠️ 請檢查 Sheet",
    ...warnings.map((w) => `  • ${warningSubject(w)} — ${w.message}`),
    "",
  ];
}

// ---------------------------------------------------------------------------
// Message formatting
// ---------------------------------------------------------------------------

export function formatPlainText(changes: ChangeEntry[], warnings: SyncWarning[] = []): string {
  const grouped = new Map<string, ChangeEntry[]>();
  for (const c of changes) {
    const key = c.product_line || "Other";
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push(c);
  }

  const lines: string[] = [
    `📋 Datasheet Sync Report — ${new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`,
    "",
    ...warningLines(warnings),
  ];

  let totalProducts = 0;

  for (const [line, entries] of grouped) {
    const products = entries.filter((e) => e.product_name !== "[Comparison]");
    const comparison = entries.find((e) => e.product_name === "[Comparison]");
    const countLabel = products.length > 0 ? ` ${products.length} product${products.length > 1 ? "s" : ""}` : "";
    lines.push(`【${line}】${countLabel}`);
    for (const e of products) {
      lines.push(`  • ${e.product_name} — ${e.changes_summary}`);
    }
    if (comparison) {
      lines.push(`  📊 Comparison — ${comparison.changes_summary}`);
    }
    lines.push("");
    totalProducts += products.length;
  }

  const compCount = changes.filter((c) => c.product_name === "[Comparison]").length;
  const compSuffix = compCount > 0 ? ` + ${compCount} comparison${compCount > 1 ? "s" : ""}` : "";
  if (changes.length > 0) lines.push(`Total: ${totalProducts} product(s) updated${compSuffix}`);
  lines.push(`🔗 Details → https://ds-generator-eg.vercel.app/changelog`);
  return lines.join("\n");
}

function formatDiscordEmbed(changes: ChangeEntry[], warnings: SyncWarning[] = []) {
  const grouped = new Map<string, ChangeEntry[]>();
  for (const c of changes) {
    const key = c.product_line || "Other";
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push(c);
  }

  const fields = [];
  if (warnings.length > 0) {
    fields.push({
      name: "⚠️ 請檢查 Sheet",
      value: warnings.map((w) => `• **${warningSubject(w)}** — ${w.message}`).join("\n"),
      inline: false,
    });
  }
  for (const [line, entries] of grouped) {
    const lines: string[] = [];
    for (const e of entries) {
      if (e.product_name === "[Comparison]") {
        lines.push(`📊 **Comparison** — ${e.changes_summary}`);
      } else {
        lines.push(`• **${e.product_name}** — ${e.changes_summary}`);
      }
    }
    fields.push({ name: line, value: lines.join("\n"), inline: false });
  }

  const totalProducts = changes.filter((c) => c.product_name !== "[Comparison]").length;
  return {
    embeds: [
      {
        title: "📋 Datasheet Sync Report",
        color: 0x03a9f4,
        fields,
        footer: { text: `${totalProducts} product(s) updated` },
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// Senders
// ---------------------------------------------------------------------------

async function sendDiscord(changes: ChangeEntry[], warnings: SyncWarning[]): Promise<void> {
  const url = process.env.DISCORD_WEBHOOK_URL;
  if (!url) return;

  const body = formatDiscordEmbed(changes, warnings);
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    throw new Error(`Discord webhook failed: ${res.status} ${await res.text()}`);
  }
}

async function sendTelegram(changes: ChangeEntry[], warnings: SyncWarning[]): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return;

  let text = formatPlainText(changes, warnings);
  // Telegram message limit is 4096 chars
  if (text.length > 4000) {
    text = text.slice(0, 3950) + "\n\n… (truncated)";
  }

  const res = await fetch(
    `https://api.telegram.org/bot${token}/sendMessage`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
      }),
    }
  );

  if (!res.ok) {
    throw new Error(`Telegram send failed: ${res.status} ${await res.text()}`);
  }
}

async function sendLine(changes: ChangeEntry[], warnings: SyncWarning[]): Promise<void> {
  const token = process.env.LINE_NOTIFY_TOKEN;
  if (!token) return;

  const message = formatPlainText(changes, warnings);
  const res = await fetch("https://notify-api.line.me/api/notify", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ message }),
  });

  if (!res.ok) {
    throw new Error(`LINE Notify failed: ${res.status} ${await res.text()}`);
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export interface NotifyResult {
  sent: string[];
  errors: string[];
}

/**
 * Send change notifications to all configured channels.
 * Returns which channels succeeded/failed.
 */
export async function sendNotifications(
  changes: ChangeEntry[],
  warnings: SyncWarning[] = [],
): Promise<NotifyResult> {
  if (changes.length === 0 && warnings.length === 0) return { sent: [], errors: [] };

  const result: NotifyResult = { sent: [], errors: [] };

  const channels: { name: string; send: () => Promise<void> }[] = [
    { name: "Discord", send: () => sendDiscord(changes, warnings) },
    { name: "Telegram", send: () => sendTelegram(changes, warnings) },
    { name: "LINE", send: () => sendLine(changes, warnings) },
  ];

  // Check which channels are configured
  const configured = channels.filter(({ name }) => {
    if (name === "Discord") return !!process.env.DISCORD_WEBHOOK_URL;
    if (name === "Telegram")
      return !!process.env.TELEGRAM_BOT_TOKEN && !!process.env.TELEGRAM_CHAT_ID;
    if (name === "LINE") return !!process.env.LINE_NOTIFY_TOKEN;
    return false;
  });

  if (configured.length === 0) {
    return { sent: [], errors: ["No notification channels configured"] };
  }

  await Promise.allSettled(
    configured.map(async ({ name, send }) => {
      try {
        await send();
        result.sent.push(name);
      } catch (err) {
        result.errors.push(
          `${name}: ${err instanceof Error ? err.message : String(err)}`
        );
      }
    })
  );

  return result;
}

/**
 * Send one plain message to the ops channels.
 *
 * `sendNotifications` above is shaped for product changes; this is for the
 * health check, which has nothing to do with a product. Same channels, same
 * credentials, no formatting of its own — the caller writes the message.
 *
 * Returns which channels took it, so a health check can say in its own
 * response whether the alert actually left the building.
 */
export async function sendOpsMessage(text: string): Promise<NotifyResult> {
  const result: NotifyResult = { sent: [], errors: [] };
  const body = text.length > 4000 ? text.slice(0, 3950) + "\n\n… (truncated)" : text;

  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (token && chatId) {
    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, text: body }),
      });
      if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
      result.sent.push("Telegram");
    } catch (err) {
      result.errors.push(`Telegram: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  const discord = process.env.DISCORD_WEBHOOK_URL;
  if (discord) {
    try {
      const res = await fetch(discord, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: body }),
      });
      if (!res.ok) throw new Error(`${res.status}`);
      result.sent.push("Discord");
    } catch (err) {
      result.errors.push(`Discord: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  if (result.sent.length === 0 && result.errors.length === 0) {
    result.errors.push("No notification channels configured");
  }
  return result;
}

/**
 * Send an HTML-formatted message to one specific Telegram chat, with the same
 * bot. For audiences other than the ops chat: the website datasheet reminders
 * go to a small push group and a marketing group (see lib/website/daily.ts).
 *
 * `chatId` undefined means that audience isn't set up yet — reported as
 * skipped, not as an error, so the daily check can run before the groups exist.
 */
export async function sendTelegramHtml(
  chatId: string | undefined,
  html: string,
): Promise<{ status: "sent" | "skipped" | "failed"; detail?: string }> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token || !chatId) return { status: "skipped", detail: !token ? "TELEGRAM_BOT_TOKEN not set" : "chat id not set" };
  // Telegram's limit is 4096 characters. Cut at a line break so no HTML tag is left open.
  let text = html;
  if (text.length > 4000) {
    const cut = text.lastIndexOf("\n", 3800);
    text = `${text.slice(0, cut > 0 ? cut : 3800)}\n\n…訊息太長，其餘請到 SpecHub 看`;
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true }),
    });
    if (!res.ok) return { status: "failed", detail: `${res.status} ${(await res.text()).slice(0, 200)}` };
    return { status: "sent" };
  } catch (err) {
    return { status: "failed", detail: err instanceof Error ? err.message : String(err) };
  }
}
