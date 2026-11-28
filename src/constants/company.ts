/**
 * Employer details printed on payslips and statements.
 * Placeholder values until the Company workstream stores the legal entity, registered address and statutory codes.
 */
export const COMPANY = {
  legalName: 'NevonAI Pvt. Ltd.',
  addressLines: ['4th Floor, Outer Ring Road, Bellandur', 'Bengaluru, Karnataka 560103'],
  /** EPFO establishment code; the PF number is this plus the member's account number. */
  pfEstablishment: 'KN/BNG/0012345',
} as const;
