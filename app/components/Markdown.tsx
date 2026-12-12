'use client';

import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

/**
 * Renders a waypoint's description or notes as Markdown (Dec 11,
 * markdown-descriptions). No raw HTML: react-markdown drops it by default.
 * Links open in a new tab and never start the surrounding click-to-edit.
 * Single newlines inside a paragraph stay line breaks (`whitespace-pre-line`
 * on paragraphs), as the old plain-text rendering kept them.
 */
export function Markdown({ text }: { text: string }) {
  return (
    <div
      className={
        'break-words ' +
        '[&_p]:whitespace-pre-line [&_p]:my-1 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0 ' +
        '[&_ul]:list-disc [&_ul]:pl-5 [&_ul]:my-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:my-1 ' +
        '[&_li]:my-0.5 [&_strong]:font-semibold [&_em]:italic ' +
        '[&_code]:rounded [&_code]:bg-gray-100 [&_code]:px-1 [&_code]:text-[0.9em] [&_code]:font-mono ' +
        '[&_a]:text-blue-600 [&_a]:underline ' +
        '[&_table]:border-collapse [&_th]:border [&_th]:border-gray-300 [&_th]:px-2 [&_th]:text-left ' +
        '[&_td]:border [&_td]:border-gray-300 [&_td]:px-2'
      }
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ node: _node, ...props }) => (
            <a
              {...props}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
            />
          ),
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
