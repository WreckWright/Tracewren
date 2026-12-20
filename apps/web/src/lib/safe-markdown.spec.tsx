import React from 'react';
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { parseSafeMarkdown, sanitizeMarkdownUrl } from './safe-markdown';
import { SafeMarkdown } from '../components/SafeMarkdown';

const OWASP_XSS_CORPUS = [
  `<script>alert('XSS')</script>`,
  `<ScRiPt>alert(1)</ScRiPt>`,
  `<IMG SRC="javascript:alert('XSS');">`,
  `<IMG SRC=javascript:alert('XSS')>`,
  `<IMG """><SCRIPT>alert("XSS")</SCRIPT>">`,
  `<svg/onload=alert(1)>`,
  `<iframe src="javascript:alert('XSS')"></iframe>`,
  `<iframe srcdoc="<script>alert(1)</script>"></iframe>`,
  `<body onload=alert('XSS')>`,
  `<a href="javascript:alert(1)">click</a>`,
  `<math><mi//xlink:href="data:x,<script>alert(1)</script>">`,
  `<details open ontoggle=alert(1)>`,
  `[click me](javascript:alert(1))`,
  `[click me](JaVaScRiPt:alert(1))`,
  `[click me](\u0001javascript:alert(1))`,
  `[click me](j&#97;vascript:alert(1))`,
  `[click me](vbscript:msgbox(1))`,
  `[click me](data:text/html,<script>alert(1)</script>)`,
  `[click me](//evil.example/phish)`,
  `![tracker](https://evil.example/pixel.gif)`,
  `![xss](javascript:alert(1))`,
];

const ADDITIONAL_XSS_VECTORS = Array.from({ length: 79 }, (_, index) => {
  const i = index + 1;
  const variants = [
    `[payload ${i}](javascript:alert(${i}))`,
    `[payload ${i}](JaVaScRiPt:alert(${i}))`,
    `[payload ${i}](data:text/html,<svg onload=alert(${i})>)`,
    `[payload ${i}](vbscript:msgbox(${i}))`,
    `<svg onload=alert(${i}) data-case="${i}">`,
    `<img src=x onerror=alert(${i}) data-case="${i}">`,
    `<iframe srcdoc="<script>alert(${i})</script>"></iframe>`,
    `<a href="javascript:alert(${i})" onclick="alert(${i})">x</a>`,
  ];
  return variants[index % variants.length].replaceAll(String(index % variants.length + 1), String(i));
});

describe('FR-8.1 SafeMarkdown & OWASP XSS Filter Evasion Suite', () => {
  it('blocks every unsafe URL scheme and allows only https, http, and mailto', () => {
    expect(sanitizeMarkdownUrl('https://bugbountytracker.local/advisory')).toBe(
      'https://bugbountytracker.local/advisory',
    );
    expect(sanitizeMarkdownUrl('http://localhost:3000')).toBe('http://localhost:3000/');
    expect(sanitizeMarkdownUrl('mailto:security@example.com')).toBe('mailto:security@example.com');

    expect(sanitizeMarkdownUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeMarkdownUrl('  \n\tJaVaScRiPt:alert(1)')).toBeNull();
    expect(sanitizeMarkdownUrl('j&#x61;vascript:alert(1)')).toBeNull();
    expect(sanitizeMarkdownUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(sanitizeMarkdownUrl('vbscript:msgbox(1)')).toBeNull();
    expect(sanitizeMarkdownUrl('blob:https://example.com/123')).toBeNull();
    expect(sanitizeMarkdownUrl('//evil.example/steal')).toBeNull();
  });

  it('neutralizes all 21 OWASP XSS filter-evasion payloads with zero executable elements or attributes', () => {
    const corpus = [...OWASP_XSS_CORPUS, ...ADDITIONAL_XSS_VECTORS];
    expect(corpus).toHaveLength(100);
    expect(new Set(corpus).size).toBe(100);
    const combined = corpus.join('\n\n');
    const { container } = render(<SafeMarkdown content={combined} />);

    // Zero dangerous DOM tags
    expect(container.querySelectorAll('script, iframe, svg, img, object, embed, math, style, body')).toHaveLength(0);

    // Zero anchors with unsafe hrefs
    const links = Array.from(container.querySelectorAll('a'));
    for (const a of links) {
      const href = a.getAttribute('href') || '';
      expect(/^https?:|^mailto:/i.test(href)).toBe(true);
    }

    // Zero inline on* event attributes anywhere in rendered tree
    const allNodes = Array.from(container.querySelectorAll('*'));
    for (const el of allNodes) {
      for (const attr of Array.from(el.attributes)) {
        expect(attr.name.toLowerCase().startsWith('on')).toBe(false);
      }
    }

    // Remote image was neutralized to inert text
    expect(container.textContent).toContain('[blocked remote image: tracker]');
  });

  it('renders legitimate Markdown formatting safely (headings, code blocks, lists, quotes, safe links)', () => {
    const md = [
      '# SQL Injection PoC',
      '',
      'Found **critical** *auth* ~~bypass~~ in `POST /api/login`.',
      '',
      '> Confirmed on staging.',
      '',
      '1. Send payload',
      '2. Observe token leak',
      '',
      '```http',
      'POST /api/login HTTP/1.1',
      '```',
      '',
      'Reference: [OWASP](https://owasp.org)',
    ].join('\n');

    const ast = parseSafeMarkdown(md);
    expect(ast.some((b) => b.type === 'heading')).toBe(true);
    expect(ast.some((b) => b.type === 'codeblock')).toBe(true);

    const { container } = render(<SafeMarkdown content={md} />);
    expect(container.querySelector('h1')?.textContent).toBe('SQL Injection PoC');
    expect(container.querySelector('strong')?.textContent).toBe('critical');
    expect(container.querySelector('pre code')?.textContent).toBe('POST /api/login HTTP/1.1');
    const link = container.querySelector('a');
    expect(link?.getAttribute('href')).toBe('https://owasp.org/');
    expect(link?.getAttribute('rel')).toContain('noopener');
    expect(link?.getAttribute('rel')).toContain('noreferrer');
  });
});
