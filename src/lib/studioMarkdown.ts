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

const INLINE_ACTIVE_HTML_BLOCK_RE = /^<(script|style|iframe|object|embed|svg)\b[^>]*>[\s\S]*?<\/\1\s*>/i;

const KNOWN_HTML_TAGS = new Set([
  "a", "abbr", "address", "area", "article", "aside", "audio", "b", "base", "bdi", "bdo",
  "blockquote", "body", "br", "button", "canvas", "caption", "cite", "code", "col", "colgroup",
  "data", "datalist", "dd", "del", "details", "dfn", "dialog", "div", "dl", "dt", "em", "embed",
  "fieldset", "figcaption", "figure", "footer", "form", "h1", "h2", "h3", "h4", "h5", "h6",
  "head", "header", "hgroup", "hr", "html", "i", "iframe", "img", "input", "ins", "kbd", "label",
  "legend", "li", "link", "main", "map", "mark", "math", "menu", "meta", "meter", "nav",
  "noscript", "object", "ol", "optgroup", "option", "output", "p", "param", "picture", "pre",
  "progress", "q", "rp", "rt", "ruby", "s", "samp", "script", "section", "select", "slot",
  "small", "source", "span", "strong", "style", "sub", "summary", "sup", "svg", "table", "tbody",
  "td", "template", "textarea", "tfoot", "th", "thead", "time", "title", "tr", "track", "u",
  "ul", "var", "video", "wbr", "path", "circle", "rect", "line", "polygon", "polyline",
  "ellipse", "g", "defs", "use", "symbol", "text", "tspan", "image", "foreignobject", "animate",
  "set",
]);

const ALLOWED_PASTE_TAGS = new Set([
  "p", "br", "h1", "h2", "h3", "strong", "b", "em", "i", "s", "del", "code", "pre",
  "blockquote", "ul", "ol", "li", "input", "hr", "table", "thead", "tbody", "tr", "th", "td",
  "a", "img",
]);

const VOID_PASTE_TAGS = new Set(["br", "hr", "img", "input"]);

const DROPPED_SUBTREE_TAGS = new Set([
  "script", "style", "iframe", "object", "embed", "svg", "noscript", "template",
]);

function formatMarkdownTitle(rawTitle: unknown): string {
  if (typeof rawTitle !== "string") {
    return "";
  }
  const normalized = rawTitle.trim().replace(/[\r\n]+/g, " ");
  return normalized ? ` "${normalized.replace(/["\\]/g, "\\$&")}"` : "";
}

function escapeMarkdownAlt(rawAlt: unknown): string {
  if (typeof rawAlt !== "string") {
    return "";
  }
  return rawAlt.replace(/[\r\n]+/g, " ").replace(/([\\[\]])/g, "\\$1");
}

function isRecognizedHtmlToken(raw: string): boolean {
  if (/^\s*(?:<!--|<!|<\?)/.test(raw)) {
    return true;
  }
  const match = raw.match(/^\s*<\/?\s*([a-z][a-z0-9-]*)(?=[\s/>]|$)/i);
  if (!match) {
    return false;
  }
  const tagName = match[1].toLowerCase();
  return KNOWN_HTML_TAGS.has(tagName) || tagName.includes("-");
}

interface MarkedTokenLike {
  type?: string;
  raw?: string;
  text?: string;
  href?: string;
  title?: string | null;
  tokens?: MarkedTokenLike[];
  items?: Array<{ tokens?: MarkedTokenLike[]; [key: string]: unknown }>;
  [key: string]: unknown;
}

function hasVisibleInlineContent(tokens: readonly MarkedTokenLike[]): boolean {
  for (const token of tokens) {
    if (token.type === "space") continue;
    if (token.type === "text") {
      if ((token.text ?? token.raw ?? "").trim().length > 0) {
        return true;
      }
      continue;
    }
    return true;
  }
  return false;
}

function sanitizeInlineTokens(
  tokens: readonly MarkedTokenLike[],
  options: Pick<StudioMarkdownOptions, "getAllowedBlobUrls" | "allowedHost" | "onBlockedImage">
): MarkedTokenLike[] {
  const result: MarkedTokenLike[] = [];
  for (const token of tokens) {
    if (token.type === "image") {
      const safeSrc = sanitizePreviewImageUrl(
        typeof token.href === "string" ? token.href : null,
        options.getAllowedBlobUrls(),
        options.allowedHost
      );
      if (!safeSrc) {
        options.onBlockedImage?.();
        continue;
      }
      result.push({ ...token, href: safeSrc });
      continue;
    }
    if (Array.isArray(token.tokens)) {
      result.push({
        ...token,
        tokens: sanitizeInlineTokens(token.tokens, options),
      });
      continue;
    }
    result.push(token);
  }
  return result;
}

function sanitizeLexedTokens(
  tokens: MarkedTokenLike[],
  options: Pick<StudioMarkdownOptions, "getAllowedBlobUrls" | "allowedHost" | "onBlockedImage">
): MarkedTokenLike[] {
  const result: MarkedTokenLike[] = [];

  for (const token of tokens) {
    if (token.type === "paragraph" && Array.isArray(token.tokens)) {
      const cleanedInline = sanitizeInlineTokens(token.tokens, options);
      const containsImage = cleanedInline.some((child) => child.type === "image");

      if (!containsImage) {
        if (hasVisibleInlineContent(cleanedInline)) {
          result.push({ ...token, tokens: cleanedInline });
        }
        continue;
      }

      let currentInline: MarkedTokenLike[] = [];
      const flushParagraph = () => {
        if (hasVisibleInlineContent(currentInline)) {
          result.push({
            type: "paragraph",
            raw: currentInline.map((t) => t.raw ?? "").join(""),
            text: currentInline.map((t) => t.text ?? t.raw ?? "").join(""),
            tokens: currentInline,
          });
        }
        currentInline = [];
      };

      for (const inlineToken of cleanedInline) {
        if (inlineToken.type === "image") {
          flushParagraph();
          result.push(inlineToken);
        } else {
          currentInline.push(inlineToken);
        }
      }
      flushParagraph();
      continue;
    }

    if (token.type === "blockquote" && Array.isArray(token.tokens)) {
      result.push({
        ...token,
        tokens: sanitizeLexedTokens(token.tokens, options),
      });
      continue;
    }

    if (token.type === "list" && Array.isArray(token.items)) {
      result.push({
        ...token,
        items: token.items.map((item) =>
          Array.isArray(item.tokens)
            ? { ...item, tokens: sanitizeLexedTokens(item.tokens, options) }
            : item
        ),
      });
      continue;
    }

    result.push(token);
  }

  const withLinks = tokens as MarkedTokenLike[] & { links?: Record<string, unknown> };
  if (withLinks.links !== undefined) {
    Object.assign(result, { links: withLinks.links });
  }
  return result;
}

/**
 * Builds an isolated marked instance configured for GFM that discards recognized HTML/SVG
 * tokens during lexing, filters blocked image tokens before parseToken, and splits block
 * images out of paragraphs so ProseMirror always receives schema-valid AST nodes.
 */
function createHtmlStrippingMarked(
  options: Pick<StudioMarkdownOptions, "getAllowedBlobUrls" | "allowedHost" | "onBlockedImage">
) {
  const markedInstance = new MarkdownManager({
    markedOptions: { gfm: true, breaks: false },
    extensions: [],
  }).instance;

  markedInstance.use({
    tokenizer: {
      html(this: { rules: { block: { html: RegExp } } }, src: string) {
        const match = this.rules.block.html.exec(src);
        if (match && isRecognizedHtmlToken(match[0])) {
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
        if (!match) {
          return false;
        }
        if (isRecognizedHtmlToken(match[0])) {
          return { type: "text", raw: match[0], text: "" };
        }
        return { type: "text", raw: match[0], text: match[0] };
      },
    },
  } as Parameters<typeof markedInstance.use>[0]);

  const BaseLexer = markedInstance.Lexer;
  markedInstance.Lexer = class StudioLexer extends BaseLexer {
    override lex(src: string) {
      const tokens = super.lex(src);
      return sanitizeLexedTokens(
        tokens as unknown as MarkedTokenLike[],
        options
      ) as unknown as typeof tokens;
    }
  } as unknown as typeof BaseLexer;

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
      const alt = escapeMarkdownAlt(node.attrs?.alt);
      return `![${alt}](${safeSrc}${formatMarkdownTitle(node.attrs?.title)})`;
    },
  }).configure({
    inline: false,
    allowBase64: false,
  });
}

function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
}

function sanitizeDomNode(
  node: Node,
  allowedBlobUrls: ReadonlySet<string>,
  allowedHost: string | null | undefined,
  onBlocked: () => void
): string {
  if (node.nodeType === 3) {
    return escapeHtmlText(node.nodeValue ?? "");
  }
  if (node.nodeType !== 1) {
    return "";
  }
  const el = node as Element;
  const tag = el.tagName.toLowerCase();
  if (DROPPED_SUBTREE_TAGS.has(tag)) {
    return "";
  }

  const childrenHtml = Array.from(el.childNodes)
    .map((child) => sanitizeDomNode(child, allowedBlobUrls, allowedHost, onBlocked))
    .join("");

  if (!ALLOWED_PASTE_TAGS.has(tag)) {
    return childrenHtml;
  }

  if (tag === "img") {
    const safeSrc = sanitizePreviewImageUrl(el.getAttribute("src"), allowedBlobUrls, allowedHost);
    if (!safeSrc) {
      onBlocked();
      return "";
    }
    const alt = escapeHtmlText(el.getAttribute("alt") ?? "");
    return `<img src="${escapeHtmlText(safeSrc)}" alt="${alt}" />`;
  }

  if (tag === "a") {
    const safeHref = sanitizeExternalHttpsUrl(el.getAttribute("href"));
    if (!safeHref) {
      return childrenHtml;
    }
    return `<a href="${escapeHtmlText(safeHref)}" rel="noopener noreferrer">${childrenHtml}</a>`;
  }

  if (tag === "input") {
    if (el.getAttribute("type")?.toLowerCase() !== "checkbox") {
      return "";
    }
    const checkedAttr = el.hasAttribute("checked") ? " checked" : "";
    return `<input type="checkbox"${checkedAttr} disabled />`;
  }

  if (VOID_PASTE_TAGS.has(tag)) {
    return `<${tag} />`;
  }

  return `<${tag}>${childrenHtml}</${tag}>`;
}

type ScannedHtmlToken =
  | { kind: "text"; text: string }
  | { kind: "close"; name: string }
  | { kind: "open" | "self"; name: string; attrs: Map<string, string> };

function isAsciiLetter(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

function isTagNameChar(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return (
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122) ||
    (code >= 48 && code <= 57) ||
    ch === "-" ||
    ch === ":"
  );
}

function isSpaceChar(ch: string): boolean {
  return ch === " " || ch === "\t" || ch === "\n" || ch === "\r" || ch === "\f";
}

function scanHtmlTokens(html: string): ScannedHtmlToken[] {
  const tokens: ScannedHtmlToken[] = [];
  let i = 0;
  let textStart = 0;

  const flushText = (end: number) => {
    if (end > textStart) {
      tokens.push({ kind: "text", text: html.slice(textStart, end) });
    }
  };

  while (i < html.length) {
    if (html[i] !== "<") {
      i += 1;
      continue;
    }

    if (html.startsWith("<!--", i)) {
      flushText(i);
      const closeIdx = html.indexOf("-->", i + 4);
      i = closeIdx === -1 ? html.length : closeIdx + 3;
      textStart = i;
      continue;
    }

    const next = html[i + 1];
    if (next === "!" || next === "?") {
      flushText(i);
      const closeIdx = html.indexOf(">", i + 2);
      i = closeIdx === -1 ? html.length : closeIdx + 1;
      textStart = i;
      continue;
    }

    if (next === "/" && i + 2 < html.length && isAsciiLetter(html[i + 2])) {
      let j = i + 2;
      while (j < html.length && isTagNameChar(html[j])) j += 1;
      const name = html.slice(i + 2, j).toLowerCase();
      const closeIdx = html.indexOf(">", j);
      if (closeIdx !== -1) {
        flushText(i);
        tokens.push({ kind: "close", name });
        i = closeIdx + 1;
        textStart = i;
        continue;
      }
    }

    if (next && isAsciiLetter(next)) {
      let j = i + 1;
      while (j < html.length && isTagNameChar(html[j])) j += 1;
      const boundary = html[j];
      if (!boundary || isSpaceChar(boundary) || boundary === ">" || boundary === "/") {
        const name = html.slice(i + 1, j).toLowerCase();
        const attrs = new Map<string, string>();
        let selfClosing = false;
        let closed = false;

        while (j < html.length) {
          while (j < html.length && (isSpaceChar(html[j]) || html[j] === "/")) {
            if (html[j] === "/" && html[j + 1] === ">") {
              selfClosing = true;
              j += 1;
              break;
            }
            j += 1;
          }
          if (html[j] === ">") {
            closed = true;
            j += 1;
            break;
          }
          const nameStart = j;
          while (
            j < html.length &&
            !isSpaceChar(html[j]) &&
            html[j] !== "=" &&
            html[j] !== ">" &&
            html[j] !== "/"
          ) {
            j += 1;
          }
          const attrName = html.slice(nameStart, j).toLowerCase();
          while (j < html.length && isSpaceChar(html[j])) j += 1;

          let attrValue = "";
          if (html[j] === "=") {
            j += 1;
            while (j < html.length && isSpaceChar(html[j])) j += 1;
            const quote = html[j];
            if (quote === '"' || quote === "'") {
              j += 1;
              const valStart = j;
              while (j < html.length && html[j] !== quote) j += 1;
              attrValue = html.slice(valStart, j);
              if (html[j] === quote) j += 1;
            } else {
              const valStart = j;
              while (j < html.length && !isSpaceChar(html[j]) && html[j] !== ">") j += 1;
              attrValue = html.slice(valStart, j);
            }
          }
          if (attrName && !attrs.has(attrName)) {
            attrs.set(attrName, decodeHtmlEntities(attrValue));
          }
        }

        if (closed) {
          flushText(i);
          tokens.push({
            kind: selfClosing || VOID_PASTE_TAGS.has(name) ? "self" : "open",
            name,
            attrs,
          });
          i = j;
          textStart = i;
          continue;
        }
      }
    }

    i += 1;
  }

  flushText(html.length);
  return tokens;
}

function sanitizeScannedHtml(
  html: string,
  allowedBlobUrls: ReadonlySet<string>,
  allowedHost: string | null | undefined,
  onBlocked: () => void
): string {
  const tokens = scanHtmlTokens(html);
  const output: string[] = [];
  const droppedStack: string[] = [];
  const anchorEmittedStack: boolean[] = [];

  for (const token of tokens) {
    if (token.kind === "text") {
      if (droppedStack.length === 0) {
        output.push(escapeHtmlText(token.text));
      }
      continue;
    }

    if (token.kind === "close") {
      if (droppedStack.length > 0) {
        if (droppedStack[droppedStack.length - 1] === token.name) {
          droppedStack.pop();
        }
        continue;
      }
      if (!ALLOWED_PASTE_TAGS.has(token.name) || VOID_PASTE_TAGS.has(token.name)) {
        continue;
      }
      if (token.name === "a") {
        if (anchorEmittedStack.pop()) {
          output.push("</a>");
        }
        continue;
      }
      output.push(`</${token.name}>`);
      continue;
    }

    if (droppedStack.length > 0) {
      if (token.kind === "open" && DROPPED_SUBTREE_TAGS.has(token.name)) {
        droppedStack.push(token.name);
      }
      continue;
    }

    if (DROPPED_SUBTREE_TAGS.has(token.name)) {
      if (token.kind === "open") {
        droppedStack.push(token.name);
      }
      continue;
    }

    if (!ALLOWED_PASTE_TAGS.has(token.name)) {
      continue;
    }

    if (token.name === "img") {
      const safeSrc = sanitizePreviewImageUrl(token.attrs.get("src"), allowedBlobUrls, allowedHost);
      if (!safeSrc) {
        onBlocked();
        continue;
      }
      const alt = escapeHtmlText(token.attrs.get("alt") ?? "");
      output.push(`<img src="${escapeHtmlText(safeSrc)}" alt="${alt}" />`);
      continue;
    }

    if (token.name === "a") {
      const safeHref = sanitizeExternalHttpsUrl(token.attrs.get("href"));
      if (token.kind === "open") {
        anchorEmittedStack.push(Boolean(safeHref));
      }
      if (safeHref) {
        output.push(`<a href="${escapeHtmlText(safeHref)}" rel="noopener noreferrer">`);
      }
      continue;
    }

    if (token.name === "input") {
      if (token.attrs.get("type")?.toLowerCase() === "checkbox") {
        const checkedAttr = token.attrs.has("checked") ? " checked" : "";
        output.push(`<input type="checkbox"${checkedAttr} disabled />`);
      }
      continue;
    }

    if (VOID_PASTE_TAGS.has(token.name)) {
      output.push(`<${token.name} />`);
      continue;
    }

    output.push(`<${token.name}>`);
  }

  return output.join("");
}

export function sanitizePastedHtml(
  html: string,
  allowedBlobUrls: ReadonlySet<string>,
  allowedHost?: string | null
): { html: string; blockedImages: boolean } {
  let blockedImages = false;
  const markBlocked = () => {
    blockedImages = true;
  };

  if (typeof DOMParser !== "undefined") {
    const doc = new DOMParser().parseFromString(html, "text/html");
    const cleaned = Array.from(doc.body.childNodes)
      .map((child) => sanitizeDomNode(child, allowedBlobUrls, allowedHost, markBlocked))
      .join("");
    return { html: cleaned, blockedImages };
  }

  return {
    html: sanitizeScannedHtml(html, allowedBlobUrls, allowedHost, markBlocked),
    blockedImages,
  };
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
  return buildStudioMarkdownExtensions(options, createHtmlStrippingMarked(options));
}

export function createStudioMarkdownManager(options: StudioMarkdownOptions): MarkdownManager {
  const markedInstance = createHtmlStrippingMarked(options);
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
