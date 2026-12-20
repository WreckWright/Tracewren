'use client';

import React from 'react';
import { BlockNode, InlineNode, parseSafeMarkdown } from '../lib/safe-markdown';

function renderInline(nodes: InlineNode[], keyPrefix: string): React.ReactNode[] {
  return nodes.map((node, idx) => {
    const key = `${keyPrefix}-i-${idx}`;
    switch (node.type) {
      case 'text':
        return <React.Fragment key={key}>{node.value}</React.Fragment>;
      case 'code':
        return (
          <code
            key={key}
            style={{
              fontFamily: 'var(--font-mono, monospace)',
              fontSize: '0.88em',
              padding: '0.1em 0.35em',
              borderRadius: '4px',
              background: 'var(--mantine-color-gray-1, #f1f3f5)',
            }}
          >
            {node.value}
          </code>
        );
      case 'strong':
        return <strong key={key}>{renderInline(node.children, key)}</strong>;
      case 'em':
        return <em key={key}>{renderInline(node.children, key)}</em>;
      case 'del':
        return <del key={key}>{renderInline(node.children, key)}</del>;
      case 'link':
        return (
          <a
            key={key}
            href={node.href}
            target="_blank"
            rel="noopener noreferrer nofollow"
            style={{ textDecoration: 'underline' }}
          >
            {renderInline(node.children, key)}
          </a>
        );
    }
  });
}

function renderBlocks(blocks: BlockNode[], keyPrefix: string): React.ReactNode[] {
  return blocks.map((block, idx) => {
    const key = `${keyPrefix}-b-${idx}`;
    switch (block.type) {
      case 'heading': {
        const Tag = `h${block.depth}` as 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
        return (
          <Tag key={key} style={{ margin: '0.6em 0 0.3em', fontWeight: 700 }}>
            {renderInline(block.children, key)}
          </Tag>
        );
      }
      case 'paragraph':
        return (
          <p key={key} style={{ margin: '0.45em 0', whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>
            {renderInline(block.children, key)}
          </p>
        );
      case 'codeblock':
        return (
          <pre
            key={key}
            data-lang={block.lang || undefined}
            style={{
              fontFamily: 'var(--font-mono, monospace)',
              fontSize: '0.85em',
              padding: '0.75rem',
              borderRadius: '6px',
              overflowX: 'auto',
              background: 'var(--mantine-color-dark-7, #1a1b1e)',
              color: 'var(--mantine-color-gray-0, #f8f9fa)',
              margin: '0.5em 0',
            }}
          >
            <code>{block.value}</code>
          </pre>
        );
      case 'blockquote':
        return (
          <blockquote
            key={key}
            style={{
              margin: '0.5em 0',
              paddingLeft: '0.85rem',
              borderLeft: '3px solid var(--mantine-color-gray-4, #ced4da)',
              opacity: 0.9,
            }}
          >
            {renderBlocks(block.children, key)}
          </blockquote>
        );
      case 'list': {
        const ListTag = block.ordered ? 'ol' : 'ul';
        return (
          <ListTag key={key} style={{ margin: '0.45em 0', paddingLeft: '1.4rem' }}>
            {block.items.map((item, itemIdx) => (
              <li key={`${key}-li-${itemIdx}`} style={{ margin: '0.2em 0' }}>
                {renderInline(item, `${key}-li-${itemIdx}`)}
              </li>
            ))}
          </ListTag>
        );
      }
      case 'hr':
        return <hr key={key} style={{ border: 0, borderTop: '1px solid var(--mantine-color-gray-3, #dee2e6)', margin: '0.75em 0' }} />;
    }
  });
}

export function SafeMarkdown({ content, className }: { content: string; className?: string }) {
  const ast = React.useMemo(() => parseSafeMarkdown(content), [content]);
  return (
    <div className={className} data-testid="safe-markdown">
      {renderBlocks(ast, 'md')}
    </div>
  );
}
