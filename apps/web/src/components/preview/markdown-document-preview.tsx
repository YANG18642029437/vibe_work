import ReactMarkdown from "react-markdown"
import rehypeHighlight from "rehype-highlight"
import remarkGfm from "remark-gfm"

export function MarkdownDocumentPreview({ content }: { content: string }) {
  return (
    <div className="workspace-markdown-document">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeHighlight]}
        components={{
          pre({ children }) {
            return <pre className="workspace-markdown-pre">{children}</pre>
          },
          strong({ children }) {
            return <strong className="workspace-markdown-strong">{children}</strong>
          },
          em({ children }) {
            return <em className="workspace-markdown-em">{children}</em>
          },
          del({ children }) {
            return <del className="workspace-markdown-del">{children}</del>
          },
          code({ className, children, ...props }) {
            if (!className) {
              return (
                <code className="workspace-markdown-inline-code" {...props}>
                  {children}
                </code>
              )
            }
            return (
              <code className={className} {...props}>
                {children}
              </code>
            )
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}
