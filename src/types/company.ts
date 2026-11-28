/* Response shapes of the Company endpoints (see src/server/services/company). */

export type CompanyProfile = {
  saved: boolean; legalName: string; shortName: string; addressLine1: string; addressLine2: string | null; city: string; state: string; postalCode: string;
  pan: string | null; tan: string | null; pfEstablishment: string | null; esiEmployerCode: string | null; financialYearStart: number; updatedAt: string | null;
};

export type DirectoryPerson = { id: string; code: string; name: string; designation: string; workEmail: string; location: string | null; department: string; subDepartment: string | null; manager: string | null };
export type DirectoryPage = { data: DirectoryPerson[]; total: number; page: number; pageSize: number; filters: { departments: { id: string; name: string }[]; locations: string[] } };

export type Holiday = { id: string; date: string; name: string; location: string | null; optional: boolean };
export type HolidayList = { year: number; data: Holiday[]; locations: string[]; today: string };
export type HolidaySaved = Holiday & { affectedLeaveRequests: number };

export type Birthday = { id: string; name: string; designation: string; department: string; date: string; today: boolean };
