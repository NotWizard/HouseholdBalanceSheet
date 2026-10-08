export function importConsentKey(
  provider: { id: string; secret_scope: string; model: string } | undefined,
  domain: string,
  members: number[],
) {
  return provider
    ? JSON.stringify([
        provider.id,
        provider.secret_scope,
        provider.model,
        domain,
        [...members].sort((a, b) => a - b),
      ])
    : '';
}
