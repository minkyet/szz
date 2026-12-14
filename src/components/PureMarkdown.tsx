import React, { useMemo, useRef, useState } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { sanitizeExternalHttpsUrl, sanitizeR2ImageUrl } from "../lib/urlPolicy";

const MarkdownImage: React.FC<{ src: string; alt: string }> = ({ src, alt }) => {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (failedSrc === src) {
    return (
      <span
        role="img"
        aria-label={alt || "이미지를 불러올 수 없습니다"}
        className="flex items-center justify-center w-full aspect-video rounded-2xl bg-szz-surface-1 px-4 text-center text-xs text-szz-subtext-0 my-4"
      >
        {alt || "이미지를 불러올 수 없습니다"}
      </span>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      width={1280}
      height={720}
      loading="lazy"
      onError={() => setFailedSrc(src)}
      className="w-full h-auto rounded-2xl bg-szz-surface-1 my-4 block"
    />
  );
};

export interface PureMarkdownProps {
  content: string;
  allowedImageHost?: string;
  onRequestOpenExternal?: (safeUrl: string) => void;
  className?: string;
}

export const PureMarkdown: React.FC<PureMarkdownProps> = ({
  content,
  allowedImageHost,
  onRequestOpenExternal,
  className,
}) => {
  const onRequestOpenExternalRef = useRef(onRequestOpenExternal);
  onRequestOpenExternalRef.current = onRequestOpenExternal;

  const components = useMemo<Components>(
    () => ({
      h1: ({ children }) => (
        <h1 className="text-[32px] leading-tight font-bold text-szz-text border-b border-szz-border pb-2 mt-6 first:mt-0">
          {children}
        </h1>
      ),
      h2: ({ children }) => (
        <h2 className="text-2xl leading-snug font-bold text-szz-text mt-5 mb-2 first:mt-0">
          {children}
        </h2>
      ),
      h3: ({ children }) => (
        <h3 className="text-xl leading-snug font-bold text-szz-text mt-4 mb-1.5">
          {children}
        </h3>
      ),
      p: ({ children }) => (
        <p className="text-base leading-relaxed text-szz-subtext-1 my-2.5">
          {children}
        </p>
      ),
      ul: ({ children }) => (
        <ul className="list-disc pl-5 space-y-1.5 text-base leading-relaxed text-szz-subtext-1 my-2.5">
          {children}
        </ul>
      ),
      ol: ({ children }) => (
        <ol className="list-decimal pl-5 space-y-1.5 text-base leading-relaxed text-szz-subtext-1 my-2.5">
          {children}
        </ol>
      ),
      li: ({ children }) => <li className="leading-relaxed">{children}</li>,
      blockquote: ({ children }) => (
        <blockquote className="border-l-2 border-szz-matcha bg-szz-surface-1 px-4 py-2.5 rounded-r-lg text-base leading-relaxed text-szz-subtext-1 my-3">
          {children}
        </blockquote>
      ),
      pre: ({ children }) => (
        <pre className="p-3.5 rounded-xl bg-szz-crust text-xs font-mono text-szz-text overflow-x-auto my-3">
          {children}
        </pre>
      ),
      code: ({ children, className: codeClassName }) => {
        const isBlock = Boolean(codeClassName?.includes("language-"));
        if (isBlock) {
          return <code className="font-mono text-xs">{children}</code>;
        }
        return (
          <code className="px-1.5 py-0.5 rounded bg-szz-surface-1 font-mono text-xs text-szz-text">
            {children}
          </code>
        );
      },
      hr: () => <hr className="border-szz-border my-5" />,
      table: ({ children }) => (
        <div className="overflow-x-auto my-3 rounded-xl border border-szz-border">
          <table className="w-full text-left border-collapse text-base">
            {children}
          </table>
        </div>
      ),
      thead: ({ children }) => (
        <thead className="bg-szz-surface-1 text-szz-text font-bold">
          {children}
        </thead>
      ),
      th: ({ children }) => (
        <th className="px-3 py-2 border-b border-szz-border">{children}</th>
      ),
      td: ({ children }) => (
        <td className="px-3 py-2 border-t border-szz-border text-szz-subtext-1">
          {children}
        </td>
      ),
      strong: ({ children }) => (
        <strong className="font-bold text-szz-text">{children}</strong>
      ),
      img: ({ src, alt }) => {
        const safeSrc = sanitizeR2ImageUrl(
          typeof src === "string" ? src : null,
          allowedImageHost
        );
        if (!safeSrc) {
          return null;
        }
        return <MarkdownImage src={safeSrc} alt={alt ?? ""} />;
      },
      a: ({ href, children }) => {
        const safeHref = sanitizeExternalHttpsUrl(href);
        if (!safeHref) {
          return (
            <span
              className="text-szz-subtext-0 underline decoration-dotted cursor-not-allowed"
              title="보안 정책상 열 수 없는 링크입니다"
            >
              {children}
            </span>
          );
        }
        return (
          <button
            type="button"
            onClick={() => onRequestOpenExternalRef.current?.(safeHref)}
            className="text-szz-matcha underline hover:opacity-80 cursor-pointer text-left inline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-szz-matcha"
          >
            {children}
          </button>
        );
      },
    }),
    [allowedImageHost]
  );

  return (
    <div
      className={`select-text text-base leading-relaxed text-szz-text ${
        className ?? ""
      }`}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        skipHtml={true}
        components={components}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
};
