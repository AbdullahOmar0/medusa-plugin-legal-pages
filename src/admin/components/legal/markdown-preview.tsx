import { ReactNode, useMemo } from "react"
import { Divider, Heading, Text } from "@medusajs/ui"

// Why: Renders Markdown content into accessible React elements without `dangerouslySetInnerHTML`,
// completely preventing Stored-XSS in the authenticated Medusa Admin dashboard.
// Tricky logic: Inline tokens (**bold**, *italic*, `code`, and safe [label](url) links) are parsed
// into React nodes so React escapes all raw HTML characters automatically. Only http(s), mailto,
// and relative paths are permitted as link hrefs to block `javascript:` URIs.
// TODO: Add Markdown table and ordered list (`1. `) rendering if legal templates require them.

function isSafeHref(url: string): boolean {
  const trimmed = url.trim().toLowerCase()
  return (
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("mailto:") ||
    trimmed.startsWith("/")
  )
}

function renderInlineMarkdown(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = []
  // Match **bold**, `code`, [label](url), or *italic*
  const tokenRegex =
    /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\)|\*[^*]+\*)/g

  let lastIndex = 0
  let match: RegExpExecArray | null
  let tokenIndex = 0

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index))
    }

    const token = match[0]
    const key = `${keyPrefix}-t-${tokenIndex++}`

    if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(
        <strong key={key} className="text-ui-fg-base font-semibold">
          {token.slice(2, -2)}
        </strong>
      )
    } else if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code key={key} className="bg-ui-bg-subtle px-1 py-0.5 rounded text-xs font-mono">
          {token.slice(1, -1)}
        </code>
      )
    } else if (token.startsWith("[")) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token)
      if (linkMatch && isSafeHref(linkMatch[2])) {
        nodes.push(
          <a
            key={key}
            href={linkMatch[2].trim()}
            target="_blank"
            rel="noopener noreferrer"
            className="text-ui-fg-interactive underline hover:opacity-80"
          >
            {linkMatch[1]}
          </a>
        )
      } else {
        nodes.push(token)
      }
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(
        <em key={key} className="text-ui-fg-subtle italic">
          {token.slice(1, -1)}
        </em>
      )
    } else {
      nodes.push(token)
    }

    lastIndex = match.index + token.length
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex))
  }

  return nodes
}

interface MarkdownPreviewProps {
  content: string
  dir?: "ltr" | "rtl"
}

export const MarkdownPreview = ({ content, dir = "ltr" }: MarkdownPreviewProps) => {
  const renderedElements = useMemo(() => {
    if (!content) {
      return (
        <Text size="small" className="text-ui-fg-muted italic">
          No content yet. Start writing in the editor on the left.
        </Text>
      )
    }

    const lines = content.split("\n")
    const elements: ReactNode[] = []
    let inList = false
    let listItems: string[] = []

    const flushList = (keyPrefix: number) => {
      if (listItems.length > 0) {
        elements.push(
          <ul
            key={`list-${keyPrefix}`}
            className="list-disc ps-5 my-2 space-y-1 text-sm text-ui-fg-subtle"
          >
            {listItems.map((item, idx) => (
              <li key={`li-${keyPrefix}-${idx}`}>
                {renderInlineMarkdown(item, `li-${keyPrefix}-${idx}`)}
              </li>
            ))}
          </ul>
        )
        listItems = []
        inList = false
      }
    }

    lines.forEach((rawLine, index) => {
      const line = rawLine.trim()

      if (line.startsWith("- ") || line.startsWith("* ")) {
        inList = true
        listItems.push(line.substring(2))
        return
      }

      if (inList) {
        flushList(index)
      }

      if (!line) {
        elements.push(<div key={`space-${index}`} className="h-2" />)
      } else if (line.startsWith("# ")) {
        elements.push(
          <Heading key={`h1-${index}`} level="h1" className="text-xl font-bold mt-4 mb-2 text-ui-fg-base">
            {renderInlineMarkdown(line.substring(2), `h1-${index}`)}
          </Heading>
        )
      } else if (line.startsWith("## ")) {
        elements.push(
          <Heading key={`h2-${index}`} level="h2" className="text-lg font-semibold mt-3 mb-1.5 text-ui-fg-base">
            {renderInlineMarkdown(line.substring(3), `h2-${index}`)}
          </Heading>
        )
      } else if (line.startsWith("### ")) {
        elements.push(
          <Heading key={`h3-${index}`} level="h3" className="text-base font-medium mt-2.5 mb-1 text-ui-fg-base">
            {renderInlineMarkdown(line.substring(4), `h3-${index}`)}
          </Heading>
        )
      } else if (line === "---") {
        elements.push(<Divider key={`div-${index}`} className="my-3 border-ui-border-base" />)
      } else {
        elements.push(
          <p key={`p-${index}`} className="text-sm leading-relaxed text-ui-fg-subtle mb-1.5">
            {renderInlineMarkdown(line, `p-${index}`)}
          </p>
        )
      }
    })

    if (inList) {
      flushList(lines.length)
    }

    return elements
  }, [content])

  return (
    <div
      dir={dir}
      className="bg-ui-bg-subtle/50 p-6 rounded-lg border border-ui-border-base min-h-[420px] max-h-[700px] overflow-y-auto space-y-1"
    >
      {renderedElements}
    </div>
  )
}
