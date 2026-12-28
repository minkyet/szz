import { mergeAttributes } from "@tiptap/react";
import Image from "@tiptap/extension-image";
import Link from "@tiptap/extension-link";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Markdown, MarkdownManager } from "@tiptap/markdown";
import { TableKit } from "@tiptap/extension-table";
import { Placeholder } from "@tiptap/extensions";
import StarterKit from "@tiptap/starter-kit";
import { sanitizeExternalHttpsUrl, sanitizePreviewImageUrl } from "./urlPolicy";

export interface StudioMarkdownOptions {
  getAllowedBlobUrls: () => ReadonlySet<string>;
  allowedHost?: string | null;
  placeholder?: string;
  onBlockedImage?: () => void;
}

const INLINE_ACTIVE_HTML_BLOCK_RE = /^<(script|style|iframe)\b[^>]*>[\s\S]*?<\/\1\s*>/i;

/**
 * Builds an isolated marked instance configured for GFM that discards block and inline
 * raw HTML tokens during lexing so MarkdownManager never emits raw HTML or literal tags.
 */
function formatMarkdownTitle(rawTitle: unknown): string {
  if (typeof rawTitle !== "string") {
    return "";
  }
  const trimmed = rawTitle.trim();
  return trimmed ? ` "${trimmed.replace(/"/g, '\\"')}"` : "";
}

function createHtmlStrippingMarked() {
  const markedInstance = new MarkdownManager({
    markedOptions: { gfm: true, breaks: false },
    extensions: [],
  }).instance;

  markedInstance.use({
    tokenizer: {
      html(this: { rules: { block: { html: RegExp } } }, src: string) {
        const match = this.rules.block.html.exec(src);
        if (match) {
          return { type: "space", raw: match[0] };
        }
        return false;
      },
      tag(this: { rules: { inline: { tag: RegExp } } }, src: string) {
        const activeMatch = INLINE_ACTIVE_HTML_BLOCK_RE.exec(src);
        if (activeMatch) {
          return { type: "text", raw: activeMatch[0], text: "" };
        }
        const match = this.rules.inline.tag.exec(src);
        if (match) {
          return { type: "text", raw: match[0], text: "" };
        }
        return false;
      },
    },
  } as Parameters<typeof markedInstance.use>[0]);

  return markedInstance;
}

const StudioLink = Link.extend({
  parseHTML() {
    return [
      {
        tag: "a[href]",
        getAttrs: (node) => {
          if (typeof node === "string") return false;
          const href = node.getAttribute("href");
          const safeHref = sanitizeExternalHttpsUrl(href);
          if (!safeHref) return false;
          return { href: safeHref };
        },
      },
    ];
  },
  renderHTML({ HTMLAttributes }) {
    const safeHref = sanitizeExternalHttpsUrl(
      typeof HTMLAttributes.href === "string" ? HTMLAttributes.href : null
    );
    if (!safeHref) {
      return ["span", {}, 0];
    }
    return [
      "a",
      mergeAttributes(this.options.HTMLAttributes, HTMLAttributes, {
        href: safeHref,
        rel: "noopener noreferrer",
      }),
      0,
    ];
  },
  parseMarkdown(token, helpers) {
    const safeHref = sanitizeExternalHttpsUrl(
      typeof token.href === "string" ? token.href : null
    );
    const children = helpers.parseInline(token.tokens || []);
    if (!safeHref) {
      return children;
    }
    return helpers.applyMark("link", children, {
      href: safeHref,
      title: token.title || null,
    });
  },
  renderMarkdown(node, helpers) {
    const safeHref = sanitizeExternalHttpsUrl(
      typeof node.attrs?.href === "string" ? node.attrs.href : null
    );
    const text = helpers.renderChildren(node);
    if (!safeHref) {
      return text;
    }
    return `[${text}](${safeHref}${formatMarkdownTitle(node.attrs?.title)})`;
  },
}).configure({
  openOnClick: false,
  autolink: true,
  defaultProtocol: "https",
  isAllowedUri: (url) => Boolean(sanitizeExternalHttpsUrl(url)),
});

/**
 * Extends Tiptap Image to validate src against the live session blob set and R2 host
 * allowlist across HTML parsing, Markdown parsing, DOM rendering, and Markdown serialization.
 */
function createStudioImageExtension(options: {
  getAllowedBlobUrls: () => ReadonlySet<string>;
  allowedHost?: string | null;
  onBlockedImage?: () => void;
}) {
  const { getAllowedBlobUrls, allowedHost, onBlockedImage } = options;

  return Image.extend({
    parseHTML() {
      return [
        {
          tag: "img[src]",
          getAttrs: (node) => {
            if (typeof node === "string") return false;
            const rawSrc = node.getAttribute("src");
            const safeSrc = sanitizePreviewImageUrl(rawSrc, getAllowedBlobUrls(), allowedHost);
            if (!safeSrc) {
              onBlockedImage?.();
              return false;
            }
            return {
              src: safeSrc,
              alt: node.getAttribute("alt") ?? "",
              title: node.getAttribute("title") ?? null,
            };
          },
        },
      ];
    },
    parseMarkdown(token, helpers) {
      const rawSrc = typeof token.href === "string" ? token.href : null;
      const safeSrc = sanitizePreviewImageUrl(rawSrc, getAllowedBlobUrls(), allowedHost);
      if (!safeSrc) {
        onBlockedImage?.();
        return [];
      }
      return helpers.createNode("image", {
        src: safeSrc,
        alt: token.text || "",
        title: token.title || null,
      });
    },
    renderHTML({ HTMLAttributes }) {
      const safeSrc = sanitizePreviewImageUrl(
        typeof HTMLAttributes.src === "string" ? HTMLAttributes.src : null,
        getAllowedBlobUrls(),
        allowedHost
      );
      if (!safeSrc) {
        return ["span", { class: "hidden", "data-blocked-image": "true" }];
      }
      return [
        "img",
        mergeAttributes(this.options.HTMLAttributes, HTMLAttributes, {
          src: safeSrc,
          loading: "lazy",
        }),
      ];
    },
    renderMarkdown(node) {
      const safeSrc = sanitizePreviewImageUrl(
        typeof node.attrs?.src === "string" ? node.attrs.src : null,
        getAllowedBlobUrls(),
        allowedHost
      );
      if (!safeSrc) {
        return "";
      }
      const alt = typeof node.attrs?.alt === "string" ? node.attrs.alt : "";
      return `![${alt}](${safeSrc}${formatMarkdownTitle(node.attrs?.title)})`;
    },
  }).configure({
    inline: false,
    allowBase64: false,
  });
}

function decodeBasicHtmlAttrEntities(value: string): string {
  return value
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
}

export function sanitizePastedHtml(
  html: string,
  allowedBlobUrls: ReadonlySet<string>,
  allowedHost?: string | null
): { html: string; blockedImages: boolean } {
  let blockedImages = false;

  let cleaned = html
    .replace(/<(script|style|iframe|object|embed|svg)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<(script|style|iframe|object|embed|svg)\b[^>]*\/?>/gi, "")
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");

  cleaned = cleaned.replace(/<img\b[^>]*>/gi, (tag) => {
    const srcMatch = tag.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const rawSrc = decodeBasicHtmlAttrEntities(srcMatch?.[1] ?? srcMatch?.[2] ?? srcMatch?.[3] ?? "");
    const safeSrc = sanitizePreviewImageUrl(rawSrc, allowedBlobUrls, allowedHost);
    if (!safeSrc) {
      blockedImages = true;
      return "";
    }
    const altMatch = tag.match(/\balt\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const alt = altMatch?.[1] ?? altMatch?.[2] ?? altMatch?.[3] ?? "";
    const escapedAlt = alt.replace(/"/g, "&quot;");
    const escapedSrc = safeSrc.replace(/"/g, "&quot;");
    return `<img src="${escapedSrc}" alt="${escapedAlt}" />`;
  });

  return { html: cleaned, blockedImages };
}

function buildStudioMarkdownExtensions(
  options: StudioMarkdownOptions,
  markedInstance: ReturnType<typeof createHtmlStrippingMarked>
) {
  return [
    StarterKit.configure({
      link: false,
      underline: false,
      heading: { levels: [1, 2, 3] },
    }),
    StudioLink,
    TaskList,
    TaskItem.configure({ nested: true }),
    TableKit.configure({
      table: { resizable: false },
    }),
    createStudioImageExtension({
      getAllowedBlobUrls: options.getAllowedBlobUrls,
      allowedHost: options.allowedHost,
      onBlockedImage: options.onBlockedImage,
    }),
    Placeholder.configure({
      placeholder: options.placeholder ?? "",
    }),
    Markdown.configure({
      marked: markedInstance,
      markedOptions: { gfm: true, breaks: false },
    }),
  ];
}

export function createStudioMarkdownExtensions(options: StudioMarkdownOptions) {
  return buildStudioMarkdownExtensions(options, createHtmlStrippingMarked());
}

export function createStudioMarkdownManager(options: StudioMarkdownOptions): MarkdownManager {
  const markedInstance = createHtmlStrippingMarked();
  return new MarkdownManager({
    marked: markedInstance,
    markedOptions: { gfm: true, breaks: false },
    extensions: buildStudioMarkdownExtensions(options, markedInstance),
  });
}

export function roundTripStudioMarkdown(
  markdown: string,
  options: StudioMarkdownOptions
): string {
  const manager = createStudioMarkdownManager(options);
  return manager.serialize(manager.parse(markdown));
}
