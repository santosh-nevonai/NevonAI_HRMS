/* Original self-service demo fixtures (leave, holidays, work week, announcements). */
import type { LeaveRequest } from '@/types/hrms';

export const demo = { email: 'demo@nevonai.example', password: 'NevonDemo26!', name:'Samir Thakur', title:'Tech Lead', id:'NV-001' };
export const leaveTypes = [
  { name:'Casual leave', balance:6, color:'#0ea5d3' },
  { name:'Sick leave', balance:5, color:'#6366e9' },
  { name:'Earned leave', balance:8, color:'#2db993' },
  { name:'Compensatory off', balance:1, color:'#f6af50' },
];
export const holidays = [
  { date:'2026-12-25', name:'Christmas Day' },
  { date:'2027-01-01', name:'New Year’s Day' },
  { date:'2027-01-26', name:'Republic Day' },
];
export const people = [
  {name:'Ananya Rao', initials:'AR', team:'People Operations', role:'People Operations Lead', birthday:'Nov 27', color:'pink'},
  {name:'Arjun Mehta', initials:'AM', team:'Engineering', role:'Senior Developer', birthday:'Nov 30', color:'blue'},
  {name:'Meera Joshi', initials:'MJ', team:'Product Design', role:'Product Designer', birthday:'Dec 2', color:'mint'},
  {name:'Vikram Nair', initials:'VN', team:'Engineering', role:'QA Engineer', birthday:'Dec 12', color:'violet'},
  {name:'Nisha Sharma', initials:'NS', team:'People Operations', role:'HR Specialist', birthday:'Dec 16', color:'amber'},
];
export const workWeek = [
  { day:'Mon', date:'Nov 16', minutes:490, clockIn:'9:05 AM', clockOut:'6:15 PM' },
  { day:'Tue', date:'Nov 17', minutes:465, clockIn:'9:10 AM', clockOut:'5:55 PM' },
  { day:'Wed', date:'Nov 18', minutes:510, clockIn:'8:55 AM', clockOut:'6:25 PM' },
  { day:'Thu', date:'Nov 19', minutes:505, clockIn:'9:00 AM', clockOut:'6:25 PM' },
  { day:'Fri', date:'Nov 20', minutes:490, clockIn:'9:10 AM', clockOut:'6:20 PM' },
];
export const announcements = [
  { title:'November all-hands', date:'Nov 27', summary:'Join the company all-hands at 4:00 PM IST for team updates and an open Q&A.', team:'People Operations' },
  { title:'December holiday calendar is live', date:'Nov 24', summary:'Check the holiday calendar before planning December leave.', team:'People Operations' },
];
export const initialRequests:LeaveRequest[] = [
  {id:'sample-1',type:'Casual leave',from:'2026-11-12',to:'2026-11-12',days:1,reason:'Personal appointment',status:'Approved'},
];
