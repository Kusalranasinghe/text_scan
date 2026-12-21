export const APPLICATION_FORM_FIELDS = [
  {
    key: 'center',
    label: 'Exam / Class Center',
    kind: 'choice',
    options: ['GAMPAHA', 'NUGEGODA', 'RATHNAPURA'],
  },
  { key: 'fullName', label: 'Full Name (Q1)', kind: 'text' },
  { key: 'address', label: 'Address (Q2)', kind: 'text' },
  { key: 'school', label: 'School (Q3)', kind: 'text' },
  { key: 'dateOfBirth', label: 'Date of Birth (Q4)', kind: 'text' },
  { key: 'residentialDistrict', label: 'District / Area (Q5)', kind: 'text' },
  { key: 'phoneNumber', label: 'Phone Number (Q6)', kind: 'text' },
  { key: 'whatsappNumber', label: 'WhatsApp Number (Q6)', kind: 'text' },
  { key: 'guardianName', label: 'Guardian Name (Q7)', kind: 'text' },
  { key: 'guardianPhone', label: 'Guardian Phone Number (Q8)', kind: 'text' },
  { key: 'nationalId', label: 'National ID Number (Q9)', kind: 'text' },
  {
    key: 'gender',
    label: 'Gender (Q10)',
    kind: 'choice',
    options: ['ස්ත්‍රී', 'පුරුෂ'],
  },
  {
    key: 'studySection',
    label: 'A/L Study Section (Q11)',
    kind: 'choice',
    options: ['විද්‍යා අංශය', 'ගණිත අංශය'],
  },
  {
    key: 'attendedBefore',
    label: 'Attended Classes at This Institute Before? (Q12)',
    kind: 'choice',
    options: ['ඔව්', 'නැත'],
  },
  { key: 'formNumber', label: 'Form Number (top-right box)', kind: 'text' },
] as const;

export type ApplicationFieldKey = (typeof APPLICATION_FORM_FIELDS)[number]['key'];
export type ApplicationFormData = Record<ApplicationFieldKey, string>;

export const createEmptyApplicationForm = (): ApplicationFormData =>
  Object.fromEntries(APPLICATION_FORM_FIELDS.map(({ key }) => [key, ''])) as ApplicationFormData;
