/** The longest Account name kept, as `account.rename` allows. */
export const ACCOUNT_NAME_MAX = 80;

/**
 * An Account name as one line: runs of whitespace (line breaks, tabs)
 * collapse to a single space and it is cut at ACCOUNT_NAME_MAX. The name is
 * printed into Contrats and Reconnaissances that carry the consultant's
 * signature and stamp; a line break there would let a Client add a heading or
 * a clause of their own.
 */
export const oneLineName = (name: string): string => name.replace(/\s+/g, ' ').trim().slice(0, ACCOUNT_NAME_MAX).trim();
