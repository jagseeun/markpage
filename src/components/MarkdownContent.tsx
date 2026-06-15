"use client";

import { memo, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import type { Components } from "react-markdown";
import { Check, Copy } from "lucide-react";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark, oneLight } from "react-syntax-highlighter/dist/esm/styles/prism";
import remarkGfm from "remark-gfm";

import type { ThemeMode } from "@/lib/client/settings";

type MarkdownContentProps = {
  markdown: string;
  theme: ThemeMode;
};

const remarkPlugins = [remarkGfm];

export const MarkdownContent = memo(function MarkdownContent({ markdown, theme }: MarkdownContentProps) {
  const components = useMemo<Components>(
    () => ({
      a({ children, ...props }) {
        return (
          <a {...props} target="_blank" rel="noopener noreferrer">
            {children}
          </a>
        );
      },
      code(props) {
        const { children, className } = props;
        const value = String(children).replace(/\n$/, "");
        const match = /language-(\w+)/.exec(className ?? "");
        const isBlock = value.includes("\n") || Boolean(match);

        if (!isBlock) {
          return <code className={className}>{children}</code>;
        }

        return (
          <CodeBlock value={value} language={match?.[1] ?? "text"} theme={theme} />
        );
      },
      pre({ children }) {
        return <>{children}</>;
      },
      img({ alt }) {
        return (
          <span className="image-placeholder" role="img" aria-label={alt ?? "Unsupported image"}>
            Image placeholder
          </span>
        );
      },
      table({ children }) {
        return (
          <span className="table-scroll" role="region" aria-label="Markdown table">
            <table>{children}</table>
          </span>
        );
      }
    }),
    [theme]
  );

  return (
    <ReactMarkdown
      remarkPlugins={remarkPlugins}
      components={components}
    >
      {markdown}
    </ReactMarkdown>
  );
});

function CodeBlock({ value, language, theme }: { value: string; language: string; theme: ThemeMode }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="code-block-shell">
      <div className="code-block-toolbar">
        <span>{language}</span>
        <button type="button" onClick={handleCopy} aria-label="Copy code">
          {copied ? <Check size={15} /> : <Copy size={15} />}
        </button>
      </div>
      <div className="code-block-scroll scroll-surface">
        <SyntaxHighlighter
          PreTag="div"
          language={language}
          style={theme === "dark" ? oneDark : oneLight}
          codeTagProps={{
            style: {
              background: "transparent",
              textShadow: "none"
            }
          }}
          customStyle={{
            margin: 0,
            borderRadius: 0,
            background: "transparent",
            fontSize: "0.92em",
            padding: "0.9rem"
          }}
        >
          {value}
        </SyntaxHighlighter>
      </div>
    </div>
  );
}
