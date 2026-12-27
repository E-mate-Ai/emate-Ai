/** Accept credentials only from the app's own OAuth callback. */
export function readOpenRouterKey(event: MessageEvent<unknown>, origin: string): string | null {
  const data = event.data;
  if (
    event.origin !== origin ||
    !data ||
    typeof data !== 'object' ||
    !('type' in data) ||
    data.type !== 'OPENROUTER_AUTH_SUCCESS' ||
    !('key' in data) ||
    typeof data.key !== 'string'
  )
    return null;
  return data.key.trim() || null;
}
