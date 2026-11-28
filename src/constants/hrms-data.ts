/* Sample fixtures for the HRMS demo. All people and figures are fictional. */

import type { ApprovalRequest, AuditEntry, AvatarColor, Candidate, Claim, Employee, Lifecycle, Stage, Ticket } from '@/types/hrms';

const e = (id: string, name: string, color: AvatarColor, dept: string, subDept: string, post: string, grade: string, managerId: string | null, location: string, joined: string, ctc: number, status: Employee['status'] = 'Active'): Employee => {
  const initials = name.split(' ').map(part => part[0]).join('').slice(0, 2);
  const slug = name.toLowerCase().replace(/[^a-z]+/g, '.');
  const n = Number(id.slice(3));
  return {
    id, name, initials, color, dept, subDept, post, grade, managerId, location, joined, status, ctc,
    email: `${slug}@nevonai.example`, phone: `+91 98${String(450000 + n * 7319).slice(0, 3)} ${String(10000 + n * 4211).slice(0, 5)}`,
    bank: `HDFC Bank ···· ${String(1000 + n * 373).slice(-4)}`, pan: `ABCP${initials[0]}${String(1000 + n * 97).slice(-4)}K`,
    uan: `1008${String(20000000 + n * 7351).slice(0, 8)}`,
  };
};

export const employees: Employee[] = [
  e('NV-010', 'Kavita Iyer', 'violet', 'Leadership', 'Executive office', 'Chief Executive Officer', 'L8', null, 'Bengaluru', '2019-04-01', 9600000),
  e('NV-011', 'Rahul Verma', 'blue', 'Engineering', 'Platform', 'VP Engineering', 'L7', 'NV-010', 'Bengaluru', '2019-06-17', 6400000),
  e('NV-001', 'Samir Thakur', 'navy', 'Engineering', 'Platform', 'Tech Lead', 'L5', 'NV-011', 'Bengaluru', '2021-02-08', 3600000),
  e('NV-014', 'Arjun Mehta', 'blue', 'Engineering', 'Platform', 'Senior Developer', 'L4', 'NV-001', 'Bengaluru', '2022-07-11', 2600000),
  e('NV-017', 'Vikram Nair', 'violet', 'Engineering', 'Quality', 'QA Engineer', 'L3', 'NV-001', 'Pune', '2023-01-09', 1500000),
  e('NV-021', 'Priya Menon', 'pink', 'Engineering', 'Platform', 'Software Engineer', 'L3', 'NV-001', 'Bengaluru', '2025-09-15', 1700000, 'Probation'),
  e('NV-019', 'Dev Patel', 'mint', 'Engineering', 'Infrastructure', 'DevOps Engineer', 'L4', 'NV-011', 'Remote', '2022-11-21', 2300000),
  e('NV-013', 'Karan Malhotra', 'amber', 'Product Design', 'Experience design', 'Design Manager', 'L6', 'NV-010', 'Mumbai', '2020-03-02', 3900000),
  e('NV-015', 'Meera Joshi', 'mint', 'Product Design', 'Experience design', 'Product Designer', 'L4', 'NV-013', 'Mumbai', '2022-05-23', 2100000),
  e('NV-012', 'Ananya Rao', 'pink', 'People Operations', 'HR business partners', 'People Operations Lead', 'L6', 'NV-010', 'Bengaluru', '2020-01-13', 3200000),
  e('NV-018', 'Nisha Sharma', 'amber', 'People Operations', 'HR business partners', 'HR Specialist', 'L3', 'NV-012', 'Bengaluru', '2023-04-03', 1200000),
  e('NV-022', 'Ishita Bose', 'violet', 'People Operations', 'Talent acquisition', 'Talent Acquisition Partner', 'L3', 'NV-012', 'Kolkata', '2024-08-19', 1300000),
  e('NV-016', 'Rohan Gupta', 'blue', 'Finance', 'Controllership', 'Finance Manager', 'L6', 'NV-010', 'Mumbai', '2020-10-05', 3400000),
  e('NV-020', 'Sneha Pillai', 'mint', 'Finance', 'Payroll', 'Payroll Officer', 'L3', 'NV-016', 'Mumbai', '2023-06-12', 1100000),
  e('NV-023', 'Aditya Kulkarni', 'navy', 'Sales', 'Enterprise', 'Sales Head', 'L6', 'NV-010', 'Delhi', '2021-08-30', 4200000),
  e('NV-024', 'Farah Khan', 'pink', 'Sales', 'Enterprise', 'Account Executive', 'L3', 'NV-023', 'Delhi', '2024-02-26', 1400000, 'Notice period'),
];
export const me = employees.find(emp => emp.id === 'NV-001')!;
export const byId = (id: string | null | undefined) => employees.find(emp => emp.id === id);

export const departments = [
  { code: 'ENG', name: 'Engineering', head: 'NV-011', costCenter: 'CC-1100', subs: ['Platform', 'Quality', 'Infrastructure'], budget: 42 },
  { code: 'PDS', name: 'Product Design', head: 'NV-013', costCenter: 'CC-1200', subs: ['Experience design'], budget: 8 },
  { code: 'POP', name: 'People Operations', head: 'NV-012', costCenter: 'CC-2100', subs: ['HR business partners', 'Talent acquisition'], budget: 6 },
  { code: 'FIN', name: 'Finance', head: 'NV-016', costCenter: 'CC-2200', subs: ['Controllership', 'Payroll'], budget: 5 },
  { code: 'SAL', name: 'Sales', head: 'NV-023', costCenter: 'CC-3100', subs: ['Enterprise'], budget: 12 },
  { code: 'EXO', name: 'Leadership', head: 'NV-010', costCenter: 'CC-0001', subs: ['Executive office'], budget: 2 },
];

export const designations = [
  { title: 'Chief Executive Officer', dept: 'Leadership', grade: 'L8', band: '₹80L – ₹1.2Cr', eligibility: 'Board appointment' },
  { title: 'VP Engineering', dept: 'Engineering', grade: 'L7', band: '₹55L – ₹75L', eligibility: '15+ yrs, 5+ yrs leading managers' },
  { title: 'Design Manager', dept: 'Product Design', grade: 'L6', band: '₹32L – ₹45L', eligibility: '10+ yrs, people management' },
  { title: 'People Operations Lead', dept: 'People Operations', grade: 'L6', band: '₹28L – ₹38L', eligibility: '10+ yrs HR generalist' },
  { title: 'Finance Manager', dept: 'Finance', grade: 'L6', band: '₹30L – ₹40L', eligibility: 'CA, 8+ yrs' },
  { title: 'Sales Head', dept: 'Sales', grade: 'L6', band: '₹35L – ₹50L + variable', eligibility: '12+ yrs enterprise sales' },
  { title: 'Tech Lead', dept: 'Engineering', grade: 'L5', band: '₹30L – ₹42L', eligibility: '8+ yrs, led a team of 3+' },
  { title: 'Senior Developer', dept: 'Engineering', grade: 'L4', band: '₹20L – ₹30L', eligibility: '5+ yrs' },
  { title: 'DevOps Engineer', dept: 'Engineering', grade: 'L4', band: '₹18L – ₹28L', eligibility: '4+ yrs, cloud certification' },
  { title: 'Product Designer', dept: 'Product Design', grade: 'L4', band: '₹16L – ₹26L', eligibility: '4+ yrs, portfolio review' },
  { title: 'Software Engineer', dept: 'Engineering', grade: 'L3', band: '₹12L – ₹20L', eligibility: '1+ yrs' },
  { title: 'QA Engineer', dept: 'Engineering', grade: 'L3', band: '₹10L – ₹17L', eligibility: '2+ yrs' },
  { title: 'HR Specialist', dept: 'People Operations', grade: 'L3', band: '₹9L – ₹14L', eligibility: 'MBA HR or 3+ yrs' },
  { title: 'Talent Acquisition Partner', dept: 'People Operations', grade: 'L3', band: '₹10L – ₹15L', eligibility: '3+ yrs tech hiring' },
  { title: 'Payroll Officer', dept: 'Finance', grade: 'L3', band: '₹9L – ₹13L', eligibility: '3+ yrs Indian payroll' },
  { title: 'Account Executive', dept: 'Sales', grade: 'L3', band: '₹10L – ₹16L + variable', eligibility: '2+ yrs B2B sales' },
];

export const employeeDocuments = [
  { name: 'Aadhaar card', kind: 'ID proof', uploaded: '2021-02-08', verified: true },
  { name: 'PAN card', kind: 'ID proof', uploaded: '2021-02-08', verified: true },
  { name: 'B.Tech degree certificate', kind: 'Certificate', uploaded: '2021-02-09', verified: true },
  { name: 'Employment contract', kind: 'Contract', uploaded: '2021-02-08', verified: true },
  { name: 'Address proof (2026)', kind: 'ID proof', uploaded: '2026-11-20', verified: false },
];

export const lifecycle: Lifecycle[] = [
  { id: 'L1', name: 'Rhea Kapoor', post: 'Software Engineer · Platform', date: '2026-12-07', kind: 'Onboarding', tasks: [
    { label: 'Offer accepted & documents collected', owner: 'Talent acquisition', done: true },
    { label: 'Background verification', owner: 'HR', done: true },
    { label: 'Laptop & ID card issued', owner: 'IT', done: false },
    { label: 'Payroll & bank setup', owner: 'Payroll', done: false },
    { label: 'Buddy assigned & day-one plan', owner: 'Manager', done: false },
  ] },
  { id: 'L2', name: 'Kabir Sethi', post: 'Account Executive · Enterprise', date: '2026-12-14', kind: 'Onboarding', tasks: [
    { label: 'Offer accepted & documents collected', owner: 'Talent acquisition', done: true },
    { label: 'Background verification', owner: 'HR', done: false },
    { label: 'Laptop & ID card issued', owner: 'IT', done: false },
    { label: 'Payroll & bank setup', owner: 'Payroll', done: false },
  ] },
  { id: 'L3', name: 'Farah Khan', post: 'Account Executive · Enterprise', date: '2026-12-31', kind: 'Offboarding', tasks: [
    { label: 'Resignation accepted', owner: 'Manager', done: true },
    { label: 'Knowledge transfer plan', owner: 'Manager', done: true },
    { label: 'Asset return (laptop, ID card)', owner: 'IT', done: false },
    { label: 'Exit interview', owner: 'HR', done: false },
    { label: 'Full & final settlement', owner: 'Payroll', done: false },
  ] },
];

export const assets = [
  { tag: 'LAP-0412', type: 'Laptop', model: 'MacBook Pro 14" M3', holder: 'NV-001', issued: '2024-03-04', condition: 'Good' },
  { tag: 'LAP-0388', type: 'Laptop', model: 'ThinkPad X1 Carbon G11', holder: 'NV-014', issued: '2023-08-21', condition: 'Good' },
  { tag: 'LAP-0455', type: 'Laptop', model: 'ThinkPad T14s', holder: 'NV-021', issued: '2025-09-15', condition: 'New' },
  { tag: 'LAP-0301', type: 'Laptop', model: 'Dell Latitude 7440', holder: 'NV-024', issued: '2024-02-26', condition: 'Return due' },
  { tag: 'IDC-1024', type: 'ID card', model: 'Access card · Bengaluru', holder: 'NV-001', issued: '2021-02-08', condition: 'Good' },
  { tag: 'IDC-1108', type: 'ID card', model: 'Access card · Delhi', holder: 'NV-024', issued: '2024-02-26', condition: 'Return due' },
  { tag: 'MON-0210', type: 'Monitor', model: 'Dell U2723QE 27"', holder: 'NV-015', issued: '2022-05-23', condition: 'Good' },
  { tag: 'PHN-0033', type: 'Phone', model: 'Pixel 8 · sales device', holder: 'NV-023', issued: '2025-01-06', condition: 'Good' },
  { tag: 'LAP-0460', type: 'Laptop', model: 'ThinkPad T14s', holder: null, issued: '', condition: 'In stock' },
];

/* ───────── Approvals routed through the employee tree ───────── */
export const approvalRequests: ApprovalRequest[] = [
  { id: 'AP-311', kind: 'Leave', employeeId: 'NV-014', summary: 'Earned leave · 22–24 Dec', detail: 'Family trip to Kochi', submitted: '2026-11-25', days: 3, slaHours: 18,
    chain: [{ level: 'Reporting manager', approver: 'Samir Thakur', status: 'Pending' }, { level: 'Department head', approver: 'Rahul Verma', status: 'Waiting' }, { level: 'HR', approver: 'Nisha Sharma', status: 'Waiting' }], status: 'Pending' },
  { id: 'AP-312', kind: 'Regularization', employeeId: 'NV-017', summary: 'Missed punch · 3 days', detail: 'Biometric was down at the Pune office', submitted: '2026-11-26', dates: ['2026-11-18', '2026-11-19', '2026-11-20'], slaHours: 30,
    chain: [{ level: 'Reporting manager', approver: 'Samir Thakur', status: 'Pending' }, { level: 'HR sign-off', approver: 'Nisha Sharma', status: 'Waiting' }], status: 'Pending' },
  { id: 'AP-309', kind: 'Leave', employeeId: 'NV-021', summary: 'Sick leave · 26 Nov', detail: 'Fever — doctor’s note attached', submitted: '2026-11-26', days: 1, slaHours: -4,
    chain: [{ level: 'Reporting manager', approver: 'Samir Thakur', status: 'Escalated' }, { level: 'Department head', approver: 'Rahul Verma', status: 'Pending' }], status: 'Pending' },
  { id: 'AP-305', kind: 'Regularization', employeeId: 'NV-021', summary: 'Work from home · 21 Nov', detail: 'Plumbing emergency at home', submitted: '2026-11-21', dates: ['2026-11-21'], slaHours: 0,
    chain: [{ level: 'Reporting manager', approver: 'Samir Thakur', status: 'Approved' }, { level: 'HR sign-off', approver: 'Nisha Sharma', status: 'Approved' }], status: 'Approved' },
  { id: 'AP-298', kind: 'Leave', employeeId: 'NV-017', summary: 'Casual leave · 14 Nov', detail: 'Personal errand', submitted: '2026-11-10', days: 1, slaHours: 0,
    chain: [{ level: 'Reporting manager', approver: 'Samir Thakur', status: 'Rejected' }], status: 'Rejected' },
];

/* ───────── Time ───────── */
export const shifts = [
  { code: 'G', name: 'General', time: '9:00 AM – 6:00 PM', grace: '15 min', count: 11 },
  { code: 'M', name: 'Morning', time: '6:00 AM – 3:00 PM', grace: '10 min', count: 2 },
  { code: 'N', name: 'Night (support)', time: '10:00 PM – 7:00 AM', grace: '10 min', count: 1 },
];
export const rosterWeek = ['Mon 30', 'Tue 1', 'Wed 2', 'Thu 3', 'Fri 4', 'Sat 5', 'Sun 6'];
export const roster: { id: string; days: string[] }[] = [
  { id: 'NV-001', days: ['G', 'G', 'G', 'G', 'G', 'O', 'O'] },
  { id: 'NV-014', days: ['G', 'G', 'G', 'G', 'G', 'O', 'O'] },
  { id: 'NV-017', days: ['M', 'M', 'M', 'L', 'M', 'O', 'O'] },
  { id: 'NV-021', days: ['G', 'G', 'G', 'G', 'G', 'O', 'O'] },
  { id: 'NV-019', days: ['N', 'N', 'O', 'O', 'N', 'N', 'N'] },
  { id: 'NV-015', days: ['G', 'G', 'L', 'L', 'G', 'O', 'O'] },
];
export const overtime = [
  { id: 'OT-88', employeeId: 'NV-019', date: '2026-11-22', shift: 'Night (support)', hours: 3.5, reason: 'Production incident — DB failover', status: 'Pending' },
  { id: 'OT-87', employeeId: 'NV-014', date: '2026-11-20', shift: 'General', hours: 2, reason: 'Release cut-over', status: 'Approved' },
  { id: 'OT-86', employeeId: 'NV-017', date: '2026-11-19', shift: 'Morning', hours: 1.5, reason: 'Regression run for hotfix', status: 'Approved' },
  { id: 'OT-84', employeeId: 'NV-019', date: '2026-11-15', shift: 'Night (support)', hours: 4, reason: 'Weekend patching window', status: 'Paid' },
];
export const teamLeave = [
  { id: 'NV-014', from: 22, to: 24, approved: false },
  { id: 'NV-015', from: 2, to: 3, approved: true },
  { id: 'NV-017', from: 3, to: 3, approved: true },
  { id: 'NV-021', from: 23, to: 26, approved: true },
  { id: 'NV-019', from: 28, to: 31, approved: true },
];
export const regularizationByDept = [
  { dept: 'Engineering', requests: 14, approved: 11, rejected: 1, repeat: 2, attendance: 96.1 },
  { dept: 'Product Design', requests: 4, approved: 4, rejected: 0, repeat: 0, attendance: 97.4 },
  { dept: 'People Operations', requests: 3, approved: 3, rejected: 0, repeat: 0, attendance: 98.2 },
  { dept: 'Finance', requests: 2, approved: 1, rejected: 1, repeat: 0, attendance: 97.9 },
  { dept: 'Sales', requests: 9, approved: 6, rejected: 2, repeat: 3, attendance: 92.8 },
];
export const checkins = [
  { id: 'NV-001', time: '9:04 AM', mode: 'Web · geo-tagged', place: 'Bengaluru HQ (within 120 m)', ok: true },
  { id: 'NV-014', time: '9:12 AM', mode: 'Web · geo-tagged', place: 'Bengaluru HQ (within 80 m)', ok: true },
  { id: 'NV-017', time: '6:02 AM', mode: 'Biometric', place: 'Pune office', ok: true },
  { id: 'NV-019', time: '9:58 PM', mode: 'Web', place: 'Remote (WFH approved)', ok: true },
  { id: 'NV-024', time: '10:41 AM', mode: 'Web · geo-tagged', place: 'Outside geofence (3.2 km)', ok: false },
];

/* ───────── Payroll ───────── */
export const payrollSteps = ['Attendance & inputs locked', 'Gross-to-net computed', 'Variance review', 'Finance approval', 'Bank file & payslips'];
export const salaryStructures = [
  { name: 'Standard — L3/L4', grades: 'L3, L4', components: [
    { name: 'Basic', type: 'Earning', rule: '40% of CTC' }, { name: 'House rent allowance', type: 'Earning', rule: '50% of Basic' },
    { name: 'Special allowance', type: 'Earning', rule: 'Balancing figure' }, { name: 'Employer PF', type: 'Employer', rule: '12% of Basic (capped ₹1,800)' },
    { name: 'Gratuity', type: 'Employer', rule: '4.81% of Basic' }, { name: 'Professional tax', type: 'Deduction', rule: 'As per state slab' },
  ] },
  { name: 'Leadership — L5+', grades: 'L5–L8', components: [
    { name: 'Basic', type: 'Earning', rule: '45% of CTC' }, { name: 'House rent allowance', type: 'Earning', rule: '50% of Basic' },
    { name: 'Leave travel allowance', type: 'Earning', rule: '₹60,000 / year' }, { name: 'Special allowance', type: 'Earning', rule: 'Balancing figure' },
    { name: 'Employer PF', type: 'Employer', rule: '12% of Basic' }, { name: 'Gratuity', type: 'Employer', rule: '4.81% of Basic' },
    { name: 'Performance bonus', type: 'Variable', rule: 'Up to 15% of CTC' },
  ] },
  { name: 'Sales — with commission', grades: 'L3–L6 (Sales)', components: [
    { name: 'Basic', type: 'Earning', rule: '40% of fixed' }, { name: 'House rent allowance', type: 'Earning', rule: '50% of Basic' },
    { name: 'Special allowance', type: 'Earning', rule: 'Balancing figure' }, { name: 'Sales commission', type: 'Variable', rule: 'Quarterly, per plan' },
    { name: 'Employer PF', type: 'Employer', rule: '12% of Basic (capped ₹1,800)' },
  ] },
];
export const statutoryFilings = [
  { code: 'PF', name: 'Provident Fund — ECR', period: 'Nov 2026', due: '2026-12-15', amount: 412800, status: 'Ready' },
  { code: 'ESI', name: 'Employees’ State Insurance', period: 'Nov 2026', due: '2026-12-15', amount: 18420, status: 'Ready' },
  { code: 'TDS', name: 'TDS on salary — challan 281', period: 'Nov 2026', due: '2026-12-07', amount: 1286500, status: 'Draft' },
  { code: 'PT', name: 'Professional tax — Karnataka', period: 'Nov 2026', due: '2026-12-20', amount: 4800, status: 'Ready' },
  { code: 'TDS', name: 'Form 24Q — Q2', period: 'Jul–Sep 2026', due: '2026-10-31', amount: 0, status: 'Filed' },
  { code: 'PF', name: 'Provident Fund — ECR', period: 'Oct 2026', due: '2026-11-15', amount: 409600, status: 'Filed' },
  { code: 'GRAT', name: 'Gratuity provision (actuarial)', period: 'FY 2026-27', due: '2027-03-31', amount: 2140000, status: 'Scheduled' },
];
export const claims: Claim[] = [
  { id: 'CLM-552', employeeId: 'NV-001', category: 'Internet', date: '2026-11-05', amount: 1499, note: 'November broadband', status: 'Approved' },
  { id: 'CLM-559', employeeId: 'NV-023', category: 'Travel', date: '2026-11-18', amount: 18640, note: 'Client visit — Gurugram', status: 'Manager approved' },
  { id: 'CLM-561', employeeId: 'NV-014', category: 'Learning', date: '2026-11-20', amount: 7999, note: 'Kubernetes course', status: 'Submitted' },
  { id: 'CLM-563', employeeId: 'NV-024', category: 'Meals', date: '2026-11-21', amount: 2350, note: 'Team dinner with client', status: 'Manager approved' },
  { id: 'CLM-548', employeeId: 'NV-015', category: 'Equipment', date: '2026-10-29', amount: 4200, note: 'Ergonomic keyboard', status: 'Paid' },
];
export const loans = [
  { id: 'LN-031', employeeId: 'NV-017', type: 'Salary advance', amount: 60000, emi: 10000, paid: 4, tenure: 6, status: 'Active' },
  { id: 'LN-029', employeeId: 'NV-018', type: 'Personal loan', amount: 200000, emi: 16667, paid: 9, tenure: 12, status: 'Active' },
  { id: 'LN-034', employeeId: 'NV-021', type: 'Relocation advance', amount: 50000, emi: 0, paid: 0, tenure: 5, status: 'Requested' },
  { id: 'LN-022', employeeId: 'NV-014', type: 'Salary advance', amount: 40000, emi: 10000, paid: 4, tenure: 4, status: 'Closed' },
];
export const settlement = {
  employeeId: 'NV-024', resigned: '2026-11-30', lastDay: '2026-12-31',
  lines: [
    { label: 'Salary for December (31 days)', amount: 98400, kind: 'Earning' },
    { label: 'Leave encashment (7 days earned leave)', amount: 22200, kind: 'Earning' },
    { label: 'Pending reimbursement (CLM-563)', amount: 2350, kind: 'Earning' },
    { label: 'Notice period shortfall', amount: 0, kind: 'Deduction' },
    { label: 'Asset recovery — pending return', amount: 0, kind: 'Deduction' },
    { label: 'TDS', amount: 14300, kind: 'Deduction' },
  ],
};

/* ───────── Performance ───────── */
export const goals = [
  { id: 'G1', ownerId: 'NV-001', type: 'OKR', title: 'Cut p95 API latency to under 250 ms', weight: 30, progress: 72, due: 'Q4 2026', krs: ['Profile top 10 endpoints', 'Add read replicas', 'Cache hot paths'] },
  { id: 'G2', ownerId: 'NV-001', type: 'KRA', title: 'Grow the platform team’s delivery capability', weight: 25, progress: 60, due: 'FY 2026-27', krs: ['Hire 2 engineers', 'Run monthly design reviews'] },
  { id: 'G3', ownerId: 'NV-001', type: 'KPI', title: 'Release change-failure rate below 10%', weight: 20, progress: 88, due: 'Monthly', krs: [] },
  { id: 'G4', ownerId: 'NV-014', type: 'OKR', title: 'Ship the attendance geofencing service', weight: 40, progress: 45, due: 'Q4 2026', krs: ['Design review', 'Beta in Pune office', 'GA'] },
  { id: 'G5', ownerId: 'NV-017', type: 'KPI', title: 'Automated regression coverage ≥ 80%', weight: 35, progress: 66, due: 'Q4 2026', krs: [] },
  { id: 'G6', ownerId: 'NV-021', type: 'OKR', title: 'Complete onboarding milestones', weight: 50, progress: 90, due: 'Dec 2026', krs: ['Ship first feature', 'Own one on-call rotation'] },
];
export const feedback = [
  { from: 'NV-011', to: 'NV-001', date: '2026-11-24', kind: 'Praise', text: 'The incident review for the failover was clear and blameless — great model for the team.' },
  { from: 'NV-001', to: 'NV-014', date: '2026-11-21', kind: 'Constructive', text: 'Break the geofencing PRs into smaller slices so reviews land faster.' },
  { from: 'NV-015', to: 'NV-001', date: '2026-11-18', kind: 'Praise', text: 'Thanks for pairing on the leave calendar interactions.' },
];
export const oneOnOnes = [
  { with: 'NV-014', date: '2026-12-01', agenda: ['Geofencing beta scope', 'Conference talk proposal'], status: 'Upcoming' },
  { with: 'NV-021', date: '2026-11-27', agenda: ['Probation check-in', 'On-call readiness'], status: 'Today' },
  { with: 'NV-017', date: '2026-11-20', agenda: ['Automation roadmap', 'Leave planning'], status: 'Done' },
];
export const appraisalCycle = {
  name: 'H2 2026 performance review', window: '1 Dec 2026 – 15 Jan 2027',
  phases: ['Goal lock', 'Self-assessment', '360 peer feedback', 'Manager review', 'Calibration', 'Release'],
  current: 1,
  participants: [
    { id: 'NV-001', self: 'Submitted', peers: '3 / 4', manager: 'Not started' },
    { id: 'NV-014', self: 'In progress', peers: '1 / 3', manager: 'Not started' },
    { id: 'NV-017', self: 'Submitted', peers: '3 / 3', manager: 'In progress' },
    { id: 'NV-021', self: 'Not started', peers: '0 / 2', manager: 'Not started' },
    { id: 'NV-015', self: 'Submitted', peers: '4 / 4', manager: 'Submitted' },
  ],
};
export const pips = [
  { id: 'PIP-07', employeeId: 'NV-024', owner: 'NV-023', start: '2026-10-01', end: '2026-12-31', status: 'Closed — exit', milestones: [
    { label: 'Pipeline of ₹40L qualified', done: false }, { label: 'Weekly CRM hygiene', done: true }, { label: 'Two enterprise demos', done: true },
  ] },
  { id: 'PIP-08', employeeId: 'NV-017', owner: 'NV-001', start: '2026-11-15', end: '2027-02-15', status: 'Active', milestones: [
    { label: 'Regression suite runs nightly', done: true }, { label: 'Defect leakage below 5%', done: false }, { label: 'Own release sign-off for 2 sprints', done: false },
  ] },
];
export const ratings = [
  { id: 'NV-001', perf: 3, potential: 3, rating: 4.4, recommendation: 'Promote to Engineering Manager (L6)' },
  { id: 'NV-014', perf: 3, potential: 2, rating: 4.1, recommendation: 'Merit increase 12%' },
  { id: 'NV-015', perf: 2, potential: 3, rating: 3.9, recommendation: 'Promote to Senior Product Designer (L5)' },
  { id: 'NV-017', perf: 1, potential: 2, rating: 2.8, recommendation: 'Continue PIP' },
  { id: 'NV-019', perf: 2, potential: 2, rating: 3.6, recommendation: 'Merit increase 8%' },
  { id: 'NV-021', perf: 2, potential: 3, rating: 3.8, recommendation: 'Confirm after probation' },
  { id: 'NV-018', perf: 2, potential: 1, rating: 3.4, recommendation: 'Merit increase 6%' },
];

/* ───────── Recruitment ───────── */
export const requisitions = [
  { id: 'REQ-41', title: 'Senior Backend Engineer', dept: 'Engineering', openings: 2, raisedBy: 'NV-001', budget: '₹28L – ₹36L', status: 'Approved', chain: 'Manager ✓ · Dept head ✓ · Finance ✓' },
  { id: 'REQ-42', title: 'Product Designer', dept: 'Product Design', openings: 1, raisedBy: 'NV-013', budget: '₹18L – ₹24L', status: 'Pending finance', chain: 'Manager ✓ · Dept head ✓ · Finance …' },
  { id: 'REQ-43', title: 'Enterprise Account Executive', dept: 'Sales', openings: 1, raisedBy: 'NV-023', budget: '₹12L – ₹16L + variable', status: 'Approved', chain: 'Backfill · auto-approved' },
  { id: 'REQ-44', title: 'Payroll Analyst', dept: 'Finance', openings: 1, raisedBy: 'NV-016', budget: '₹8L – ₹11L', status: 'Draft', chain: '—' },
];
export const pipelineStages: readonly Stage[] = ['Applied', 'Screening', 'Interview', 'Final round', 'Offer', 'Hired'];
export const candidates: Candidate[] = [
  { id: 'C-201', name: 'Aisha Siddiqui', role: 'Senior Backend Engineer', source: 'LinkedIn', exp: '7 yrs', rating: 4, stage: 'Final round', color: 'violet' },
  { id: 'C-202', name: 'Neel Desai', role: 'Senior Backend Engineer', source: 'Referral', exp: '6 yrs', rating: 5, stage: 'Offer', color: 'blue' },
  { id: 'C-203', name: 'Tanvi Reddy', role: 'Product Designer', source: 'Careers page', exp: '4 yrs', rating: 4, stage: 'Interview', color: 'pink' },
  { id: 'C-204', name: 'Manish Yadav', role: 'Senior Backend Engineer', source: 'Naukri', exp: '8 yrs', rating: 3, stage: 'Screening', color: 'amber' },
  { id: 'C-205', name: 'Sara Thomas', role: 'Enterprise Account Executive', source: 'Agency', exp: '5 yrs', rating: 4, stage: 'Interview', color: 'mint' },
  { id: 'C-206', name: 'Harsh Vora', role: 'Product Designer', source: 'Dribbble', exp: '3 yrs', rating: 3, stage: 'Applied', color: 'navy' },
  { id: 'C-207', name: 'Lakshmi Iyer', role: 'Senior Backend Engineer', source: 'Careers page', exp: '5 yrs', rating: 0, stage: 'Applied', color: 'pink' },
  { id: 'C-208', name: 'Rhea Kapoor', role: 'Software Engineer', source: 'Campus', exp: '1 yr', rating: 5, stage: 'Hired', color: 'mint' },
  { id: 'C-209', name: 'Kabir Sethi', role: 'Enterprise Account Executive', source: 'Referral', exp: '4 yrs', rating: 4, stage: 'Hired', color: 'blue' },
];
export const interviews = [
  { candidate: 'Aisha Siddiqui', round: 'System design', when: '2026-11-28 · 11:00 AM', panel: ['NV-001', 'NV-011'], mode: 'Video', feedback: null as null | { score: number; verdict: string } },
  { candidate: 'Tanvi Reddy', round: 'Portfolio review', when: '2026-11-28 · 3:00 PM', panel: ['NV-013', 'NV-015'], mode: 'On-site · Mumbai', feedback: null },
  { candidate: 'Sara Thomas', round: 'Hiring manager', when: '2026-12-01 · 12:00 PM', panel: ['NV-023'], mode: 'Video', feedback: null },
  { candidate: 'Neel Desai', round: 'Coding', when: '2026-11-21 · 10:00 AM', panel: ['NV-014'], mode: 'Video', feedback: { score: 4.6, verdict: 'Strong hire' } },
  { candidate: 'Neel Desai', round: 'System design', when: '2026-11-24 · 2:00 PM', panel: ['NV-001'], mode: 'Video', feedback: { score: 4.4, verdict: 'Hire' } },
];
export const preboarding = [
  { candidate: 'Rhea Kapoor', joining: '2026-12-07', docs: { 'Signed offer': true, 'ID proof': true, 'Education certificates': true, 'Previous payslips': false, 'Bank details': true, 'Photo': true } },
  { candidate: 'Kabir Sethi', joining: '2026-12-14', docs: { 'Signed offer': true, 'ID proof': true, 'Education certificates': false, 'Previous payslips': false, 'Bank details': false, 'Photo': true } },
];

/* ───────── Learning ───────── */
export const trainings = [
  { id: 'TR-61', title: 'POSH awareness (mandatory)', date: '2026-12-03', mode: 'Virtual', trainer: 'External — SafeWork', seats: 60, nominated: 48, mandatory: true },
  { id: 'TR-62', title: 'Leading through feedback', date: '2026-12-09', mode: 'Bengaluru HQ', trainer: 'Ananya Rao', seats: 20, nominated: 14, mandatory: false },
  { id: 'TR-63', title: 'AWS Solutions Architect bootcamp', date: '2026-12-15', mode: 'Virtual', trainer: 'Cloud Academy', seats: 15, nominated: 15, mandatory: false },
  { id: 'TR-64', title: 'Information security refresher', date: '2027-01-08', mode: 'Self-paced + quiz', trainer: 'Internal IT', seats: 200, nominated: 120, mandatory: true },
];
export const courses = [
  { title: 'Effective 1:1s for new managers', kind: 'Video course', length: '1h 20m', level: 'Intermediate', enrolled: 18, progress: 40 },
  { title: 'Indian labour law essentials', kind: 'Reading pack', length: '45m', level: 'Beginner', enrolled: 9, progress: 0 },
  { title: 'Designing resilient APIs', kind: 'Video course', length: '3h 05m', level: 'Advanced', enrolled: 22, progress: 100 },
  { title: 'Data privacy (DPDP Act) basics', kind: 'Interactive', length: '30m', level: 'Beginner', enrolled: 64, progress: 100 },
  { title: 'Negotiation for enterprise sales', kind: 'Workshop recording', length: '2h', level: 'Intermediate', enrolled: 7, progress: 0 },
  { title: 'Accessibility in product design', kind: 'Video course', length: '1h 40m', level: 'Intermediate', enrolled: 11, progress: 65 },
];
export const certifications = [
  { employeeId: 'NV-019', name: 'AWS Solutions Architect – Associate', issuer: 'Amazon Web Services', issued: '2024-01-10', expires: '2027-01-10' },
  { employeeId: 'NV-001', name: 'Certified Kubernetes Administrator', issuer: 'CNCF', issued: '2024-12-02', expires: '2026-12-02' },
  { employeeId: 'NV-017', name: 'ISTQB Foundation', issuer: 'ISTQB', issued: '2023-03-14', expires: '' },
  { employeeId: 'NV-012', name: 'SHRM-CP', issuer: 'SHRM', issued: '2023-09-01', expires: '2026-12-31' },
  { employeeId: 'NV-016', name: 'Chartered Accountant', issuer: 'ICAI', issued: '2014-07-20', expires: '' },
];
export const trainingFeedback = [
  { title: 'Designing resilient APIs', responses: 19, rating: 4.6, applied: 82, preScore: 58, postScore: 84 },
  { title: 'Data privacy (DPDP Act) basics', responses: 61, rating: 4.2, applied: 70, preScore: 49, postScore: 88 },
  { title: 'Effective 1:1s for new managers', responses: 8, rating: 4.4, applied: 75, preScore: 55, postScore: 79 },
  { title: 'Fire safety drill', responses: 112, rating: 3.7, applied: 60, preScore: 62, postScore: 81 },
];

/* ───────── Compliance ───────── */
export const registers = [
  { name: 'Register of employees', act: 'Shops & Establishments Act', updated: '2026-11-26', entries: 16 },
  { name: 'Muster roll & attendance register', act: 'Code on Wages', updated: '2026-11-27', entries: 352 },
  { name: 'Register of wages', act: 'Code on Wages', updated: '2026-10-31', entries: 16 },
  { name: 'Leave with wages register', act: 'Shops & Establishments Act', updated: '2026-11-25', entries: 74 },
  { name: 'Overtime register', act: 'Code on Wages', updated: '2026-11-22', entries: 9 },
  { name: 'Register of fines & deductions', act: 'Code on Wages', updated: '2026-09-30', entries: 0 },
  { name: 'Maternity benefit register', act: 'Maternity Benefit Act', updated: '2026-08-12', entries: 1 },
];
export const policies = [
  { title: 'Code of conduct', version: 'v4.1', updated: '2026-07-01', acknowledged: 15, total: 16, mandatory: true },
  { title: 'Leave & holiday policy', version: 'v3.0', updated: '2026-04-01', acknowledged: 16, total: 16, mandatory: true },
  { title: 'POSH policy', version: 'v2.2', updated: '2026-02-15', acknowledged: 14, total: 16, mandatory: true },
  { title: 'Remote work policy', version: 'v1.3', updated: '2026-10-10', acknowledged: 11, total: 16, mandatory: false },
  { title: 'Expense & reimbursement policy', version: 'v2.0', updated: '2026-09-01', acknowledged: 12, total: 16, mandatory: true },
  { title: 'Information security policy', version: 'v5.0', updated: '2026-11-15', acknowledged: 6, total: 16, mandatory: true },
];
export const auditLog: AuditEntry[] = [
  { at: '2026-11-27 10:42', actor: 'Sneha Pillai', role: 'Finance/Payroll Officer', action: 'Viewed', target: 'Payroll run · Nov 2026', detail: 'Opened variance report' },
  { at: '2026-11-27 10:15', actor: 'Ananya Rao', role: 'HR Admin', action: 'Updated', target: 'Employee NV-021', detail: 'Probation end date → 15 Mar 2027' },
  { at: '2026-11-27 09:58', actor: 'Samir Thakur', role: 'Reporting Manager', action: 'Approved', target: 'Regularization AP-305', detail: 'Remarks: approved, WFH logged' },
  { at: '2026-11-26 18:20', actor: 'System', role: 'Workflow engine', action: 'Escalated', target: 'Leave AP-309', detail: 'SLA 24h breached → Rahul Verma' },
  { at: '2026-11-26 16:02', actor: 'Kavita Iyer', role: 'Super Admin', action: 'Changed permission', target: 'Role · HR Executive', detail: 'Recruitment: +edit' },
  { at: '2026-11-26 11:31', actor: 'Nisha Sharma', role: 'HR Executive', action: 'Created', target: 'Onboarding · Rhea Kapoor', detail: 'Checklist template: Engineering' },
  { at: '2026-11-25 15:47', actor: 'Rohan Gupta', role: 'Finance/Payroll Officer', action: 'Exported', target: 'Payroll cost report', detail: 'Format: Excel' },
  { at: '2026-11-25 09:12', actor: 'Auditor (external)', role: 'Auditor', action: 'Viewed', target: 'Register of wages', detail: 'Read-only session' },
];
export const cases = [
  { id: 'GRV-014', kind: 'Grievance', subject: 'Shift allocation fairness', raisedBy: 'Anonymous', against: '—', opened: '2026-11-12', owner: 'NV-012', status: 'Investigating', severity: 'Medium' },
  { id: 'DSC-006', kind: 'Disciplinary', subject: 'Repeated geofence violations', raisedBy: 'NV-023', against: 'NV-024', opened: '2026-11-04', owner: 'NV-018', status: 'Hearing scheduled', severity: 'High' },
  { id: 'GRV-012', kind: 'Grievance', subject: 'Reimbursement delays', raisedBy: 'NV-015', against: '—', opened: '2026-10-21', owner: 'NV-016', status: 'Resolved', severity: 'Low' },
];

/* ───────── Analytics ───────── */
export const months = ['Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'];
export const headcountTrend = [62, 63, 65, 66, 66, 68, 70, 71, 73, 74, 75, 75];
export const attritionTrend = [1.6, 1.1, 0.9, 1.5, 1.4, 0.8, 1.2, 1.9, 1.3, 0.7, 1.0, 1.3];
export const attendanceTrend = [95.2, 94.1, 95.8, 96.0, 95.4, 94.9, 96.3, 96.8, 96.1, 95.7, 96.4, 96.0];
export const headcountByDept = [
  { label: 'Engineering', value: 38 }, { label: 'Sales', value: 12 }, { label: 'Product Design', value: 8 },
  { label: 'People Operations', value: 7 }, { label: 'Finance', value: 6 }, { label: 'Leadership', value: 4 },
];
/** Monthly payroll cost in ₹ lakh — fixed pay, variable pay, employer contributions. */
export const payrollCost = months.slice(6).map((label, i) => ({
  label, values: { fixed: [142, 145, 149, 151, 153, 154][i], variable: [12, 9, 28, 11, 10, 31][i], employer: [11, 11, 12, 12, 12, 12][i] },
}));
export const costByDept = [
  { label: 'Engineering', value: 96.4 }, { label: 'Sales', value: 31.2 }, { label: 'Product Design', value: 17.8 },
  { label: 'Leadership', value: 21.5 }, { label: 'People Operations', value: 12.9 }, { label: 'Finance', value: 10.4 },
];

/* ───────── Engagement ───────── */
export const surveys = [
  { id: 'SV-9', title: 'Q4 engagement pulse', kind: 'Survey', closes: '2026-12-05', responses: 41, audience: 75, anonymous: true,
    question: 'How likely are you to recommend NevonAI as a place to work?', options: ['Very likely', 'Likely', 'Neutral', 'Unlikely'], votes: [17, 14, 7, 3] },
  { id: 'PL-22', title: 'Year-end party theme', kind: 'Poll', closes: '2026-12-01', responses: 58, audience: 75, anonymous: false,
    question: 'Pick a theme for the year-end party', options: ['Retro Bollywood', 'Masquerade', 'Beach evening', 'Board-game night'], votes: [24, 11, 15, 8] },
];
export const tickets: Ticket[] = [
  { id: 'HD-1042', subject: 'Form 16 for FY 2025-26 not visible', category: 'Payroll & tax', raisedBy: 'NV-001', opened: '2026-11-25', priority: 'Medium', status: 'In progress', assignee: 'NV-020' },
  { id: 'HD-1039', subject: 'Update emergency contact', category: 'Profile', raisedBy: 'NV-001', opened: '2026-11-19', priority: 'Low', status: 'Resolved', assignee: 'NV-018' },
  { id: 'HD-1045', subject: 'Leave balance mismatch after comp-off', category: 'Leave', raisedBy: 'NV-017', opened: '2026-11-26', priority: 'High', status: 'Open', assignee: 'NV-018' },
  { id: 'HD-1046', subject: 'Need employment verification letter', category: 'Letters', raisedBy: 'NV-015', opened: '2026-11-27', priority: 'Medium', status: 'Waiting on you', assignee: 'NV-018' },
];

/* ───────── Administration ───────── */
export const workflows = [
  { name: 'Leave', trigger: 'Employee applies leave', levels: ['Reporting manager', 'Department head (> 3 days)', 'HR'], sla: 24, escalate: true },
  { name: 'Attendance regularization', trigger: 'Missed punch, wrong in/out, WFH', levels: ['Reporting manager', 'HR sign-off'], sla: 48, escalate: true },
  { name: 'Expense claim', trigger: 'Claim submitted', levels: ['Reporting manager', 'Finance (> ₹10,000)'], sla: 72, escalate: true },
  { name: 'Job requisition', trigger: 'Requisition raised', levels: ['Department head', 'HR Admin', 'Finance'], sla: 72, escalate: false },
  { name: 'Loan / advance', trigger: 'Request submitted', levels: ['Reporting manager', 'HR Admin', 'Finance'], sla: 96, escalate: false },
];

