/**
 * FR-8.1: decrypted Class B / Class C Markdown is parsed to an AST and sanitized with
 * unified -> remark-parse -> remark-rehype -> rehype-sanitize before any of it reaches the DOM.
 *
 * Defence in depth, in order:
 *  1. remark-rehype runs without allowDangerousHtml, so every raw HTML node in the Markdown is
 *     dropped rather than converted (no <script>, <iframe>, <svg>, <object>, inline style, on*).
 *  2. rehype-sanitize applies a strict allowlist: a small set of text tags, and only `href` on links.
 *     Images are not allowed at all (no tracking pixels, no data: or javascript: sources).
 *  3. A final pass removes any link whose href is not an absolute http(s): or mailto: URL, which also
 *     rejects protocol-relative (//host) and relative links that rehype-sanitize would otherwise keep.
 */
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import rehypeSanitize, { type Options as SanitizeSchema } from 'rehype-sanitize';
import type { Element, ElementContent, Root, RootContent } from 'hast';

const ALLOWED_TAGS = [
  'p', 'br', 'hr', 'strong', 'em', 'del', 'code', 'pre', 'blockquote',
  'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'a',
  'table', 'thead', 'tbody', 'tr', 'th', 'td',
];

export const SAFE_MARKDOWN_SCHEMA: SanitizeSchema = {
  strip: ['script', 'style', 'iframe', 'object', 'embed', 'svg', 'math', 'template', 'noscript'],
  tagNames: ALLOWED_TAGS,
  attributes: { a: ['href'] },
  protocols: { href: ['http', 'https', 'mailto'] },
  clobberPrefix: 'md-',
  allowComments: false,
  allowDoctypes: false,
};

const SAFE_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);

/** Accepts only absolute http(s)/mailto URLs; returns the normalized URL or null. */
export function sanitizeMarkdownUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.replace(/[\u0000-\u001F\u007F\s]+/g, '');
  if (!cleaned || cleaned.startsWith('//')) return null;
  try {
    const parsed = new URL(cleaned);
    return SAFE_PROTOCOLS.has(parsed.protocol.toLowerCase()) ? parsed.toString() : null;
  } catch {
    return null; // relative or malformed
  }
}

function guardLinks(nodes: Array<RootContent | ElementContent>): void {
  for (const node of nodes) {
    if (node.type !== 'element') continue;
    const el = node as Element;
    if (el.tagName === 'a') {
      const href = sanitizeMarkdownUrl(el.properties?.href);
      el.properties = href ? { href } : {};
    }
    guardLinks(el.children);
  }
}

const processor = unified()
  .use(remarkParse)
  .use(remarkRehype, { allowDangerousHtml: false })
  .use(rehypeSanitize, SAFE_MARKDOWN_SCHEMA);

/** Parses and sanitizes Markdown into a hast tree that is safe to render. */
export function markdownToSafeHast(markdown: string): Root {
  const input = typeof markdown === 'string' ? markdown : '';
  const tree = processor.runSync(processor.parse(input)) as Root;
  guardLinks(tree.children);
  return tree;
}
