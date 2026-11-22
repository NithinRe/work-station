// docs/api-contract.md: "The screen decides 'local path' as: link does not start with
// http:// or https://."
export function isWebLink(link: string): boolean {
  return /^https?:\/\//i.test(link.trim());
}
