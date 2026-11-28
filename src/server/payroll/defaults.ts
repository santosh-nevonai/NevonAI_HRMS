/** Starting salary structures (seeded; editable on the Salary structures page). Placeholders until the client's structures are confirmed. */
import type { StructureComponent } from './rules';

export type StructureSeed = { name: string; grades: string[]; department?: string; components: StructureComponent[] };

export const DEFAULT_STRUCTURES: StructureSeed[] = [
  {
    name: 'Standard — L1 to L4', grades: ['L1', 'L2', 'L3', 'L4'],
    components: [
      { code: 'BASIC', name: 'Basic', calc: { kind: 'PERCENT_OF_CTC', percent: 40 }, taxable: true },
      { code: 'HRA', name: 'House rent allowance', calc: { kind: 'PERCENT_OF_BASIC', percent: 50 }, taxable: true },
      { code: 'SPECIAL', name: 'Special allowance', calc: { kind: 'BALANCE' }, taxable: true },
    ],
  },
  {
    name: 'Leadership — L5 and above', grades: ['L5', 'L6', 'L7', 'L8'],
    components: [
      { code: 'BASIC', name: 'Basic', calc: { kind: 'PERCENT_OF_CTC', percent: 45 }, taxable: true },
      { code: 'HRA', name: 'House rent allowance', calc: { kind: 'PERCENT_OF_BASIC', percent: 50 }, taxable: true },
      { code: 'LTA', name: 'Leave travel allowance', calc: { kind: 'FIXED_ANNUAL', amount: 60000 }, taxable: true },
      { code: 'SPECIAL', name: 'Special allowance', calc: { kind: 'BALANCE' }, taxable: true },
    ],
  },
  {
    name: 'Sales', grades: ['L3', 'L4', 'L5', 'L6'], department: 'Sales',
    components: [
      { code: 'BASIC', name: 'Basic', calc: { kind: 'PERCENT_OF_CTC', percent: 40 }, taxable: true },
      { code: 'HRA', name: 'House rent allowance', calc: { kind: 'PERCENT_OF_BASIC', percent: 50 }, taxable: true },
      { code: 'CONVEYANCE', name: 'Conveyance allowance', calc: { kind: 'FIXED_ANNUAL', amount: 19200 }, taxable: true },
      { code: 'SPECIAL', name: 'Special allowance', calc: { kind: 'BALANCE' }, taxable: true },
    ],
  },
];

/** Which default structure an employee starts on: Sales by department, otherwise by grade. */
export function defaultStructureFor(grade: string, department: string) {
  if (department === 'Sales') return DEFAULT_STRUCTURES[2].name;
  return DEFAULT_STRUCTURES[1].grades.includes(grade) ? DEFAULT_STRUCTURES[1].name : DEFAULT_STRUCTURES[0].name;
}
