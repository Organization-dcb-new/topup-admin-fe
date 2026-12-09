/** How people read a payment gateway's code. A code not listed here is shown as it is. */
const GATEWAY_NAMES: Record<string, string> = {
  paylabs: 'Paylabs',
  artopay: 'ArtoPay',
  // Removed 2026-12-08; its payments and logs keep the name.
  angkasapay: 'AngkasaPay',
  redision: 'Redision',
}

export function gatewayLabel(code: string | undefined): string {
  if (!code) return ''
  return GATEWAY_NAMES[code] ?? code
}
