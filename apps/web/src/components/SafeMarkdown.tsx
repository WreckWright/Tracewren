'use client';

import React, { useMemo } from 'react';
import { Fragment, jsx, jsxs } from 'react/jsx-runtime';
import { toJsxRuntime } from 'hast-util-to-jsx-runtime';
import { markdownToSafeHast } from '../lib/markdown-pipeline';
import styles from './SafeMarkdown.module.css';

/** External links open in a new tab without referrer or opener access. */
function SafeLink(props: React.AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a href={props.href} target="_blank" rel="noopener noreferrer nofollow">{props.children}</a>;
}

/**
 * Renders decrypted Markdown through the FR-8.1 pipeline (unified / remark-parse / rehype-sanitize).
 * No raw HTML is ever passed to the DOM: output is built from the sanitized AST as React elements.
 */
export function SafeMarkdown({ content, className }: { content: string; className?: string }) {
  const rendered = useMemo(
    () => toJsxRuntime(markdownToSafeHast(content), { Fragment, jsx, jsxs, components: { a: SafeLink } }),
    [content],
  );
  return (
    <div className={className ? `${styles.root} ${className}` : styles.root} data-testid="safe-markdown">
      {rendered}
    </div>
  );
}
