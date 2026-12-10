export function rewritePreviewLinks(html: string, token: string): string {
  const prefix = '/preview/' + encodeURIComponent(token)
  return html.replace(/(\\bhref\\s*=\\s*)(["'])\\/(?!\\/)([^"']*)\\2/gi, (_match, attribute, quote, destination: string) => {
    if (!destination || destination.startsWith('#')) return _match
    const suffixIndex = destination.search(/[?#]/)
    const pathname = suffixIndex < 0 ? destination : destination.slice(0, suffixIndex)
    const suffix = suffixIndex < 0 ? '' : destination.slice(suffixIndex)
    const target = pathname === '' ? prefix : prefix + '/' + pathname.replace(/^\\/+/, '')
    return attribute + quote + target + suffix + quote
  })
}
