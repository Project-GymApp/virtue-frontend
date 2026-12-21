import type { Plugin } from 'vite'

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "connect-src 'self'",
  "img-src 'self' data:",
  "style-src 'self'",
  "base-uri 'none'",
  "form-action 'self'",
].join('; ')

/** A <meta> policy cannot forbid framing; only a header can, so whatever serves the client sends it. */
export const FRAMING = { 'Content-Security-Policy': "frame-ancestors 'none'" }

/**
 * The policy goes into the built page only: the dev server injects an inline
 * React Refresh preamble and <style> elements, which this policy blocks.
 */
export function contentSecurityPolicy(): Plugin {
  return {
    name: 'virtue-csp',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
    ],
  }
}
