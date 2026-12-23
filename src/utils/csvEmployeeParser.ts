import { ShiftType, User } from '../types/attendance';

export interface ParsedEmployeeRow {
  rowNumber: number;
  name: string;
  email: string;
  department: string;
  jobTitle: string;
  shift: ShiftType;
  active: boolean;
  validationStatus: 'new' | 'duplicate_existing' | 'duplicate_csv' | 'invalid';
  errorReason?: string;
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function detectDelimiter(headerLine: string): string {
  const commaCount = (headerLine.match(/,/g) || []).length;
  const semiCount = (headerLine.match(/;/g) || []).length;
  const tabCount = (headerLine.match(/\t/g) || []).length;
  if (semiCount > commaCount && semiCount >= tabCount) return ';';
  if (tabCount > commaCount && tabCount > semiCount) return '\t';
  return ',';
}

function normalizeHeader(h: string): string {
  return h
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function mapHeaderToField(
  normalized: string
): 'name' | 'email' | 'department' | 'jobTitle' | 'shift' | 'active' | null {
  if (
    ['الاسم', 'الاسم الكامل', 'اسم الموظف', 'الموظف', 'name', 'full name', 'full_name'].includes(
      normalized
    )
  ) {
    return 'name';
  }
  if (
    [
      'البريد',
      'البريد الإلكتروني',
      'البريد الالكتروني',
      'الإيميل',
      'الايميل',
      'email',
      'e-mail',
      'mail',
    ].includes(normalized)
  ) {
    return 'email';
  }
  if (['القسم', 'الادارة', 'الإدارة', 'department', 'dept'].includes(normalized)) {
    return 'department';
  }
  if (
    [
      'المسمى',
      'المسمى الوظيفي',
      'الوظيفة',
      'job title',
      'job_title',
      'title',
      'position',
    ].includes(normalized)
  ) {
    return 'jobTitle';
  }
  if (['الوردية', 'الورديه', 'shift'].includes(normalized)) {
    return 'shift';
  }
  if (['الحالة', 'الحاله', 'نشط', 'status', 'active'].includes(normalized)) {
    return 'active';
  }
  return null;
}

function parseShiftValue(raw: string): ShiftType {
  const val = raw.trim().toLowerCase();
  if (
    val.includes('مسائ') ||
    val.includes('evening') ||
    val.includes('night') ||
    val === 'pm'
  ) {
    return 'evening';
  }
  return 'morning';
}

function parseActiveValue(raw: string): boolean {
  const val = raw.trim().toLowerCase();
  if (!val) return true;
  if (
    ['موقوف', 'معطل', 'غير نشط', 'لا', 'inactive', 'disabled', 'false', '0', 'no'].includes(
      val
    )
  ) {
    return false;
  }
  return true;
}

export function parseEmployeesCsv(
  csvText: string,
  existingUsers: User[]
): { rows: ParsedEmployeeRow[]; headerError?: string } {
  const cleaned = csvText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rawLines = cleaned
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (rawLines.length === 0) {
    return { rows: [], headerError: 'الملف فارغ ولا يحتوي على بيانات.' };
  }

  const delimiter = detectDelimiter(rawLines[0]);
  const firstCells = splitCsvLine(rawLines[0], delimiter);
  const mappedFields = firstCells.map((c) => mapHeaderToField(normalizeHeader(c)));

  const hasRecognizedHeader = mappedFields.some((f) => f === 'name' || f === 'email');

  let startIndex = 1;
  let colMap: Record<'name' | 'email' | 'department' | 'jobTitle' | 'shift' | 'active', number>;

  if (hasRecognizedHeader) {
    colMap = {
      name: mappedFields.indexOf('name'),
      email: mappedFields.indexOf('email'),
      department: mappedFields.indexOf('department'),
      jobTitle: mappedFields.indexOf('jobTitle'),
      shift: mappedFields.indexOf('shift'),
      active: mappedFields.indexOf('active'),
    };

    if (colMap.name === -1 || colMap.email === -1) {
      return {
        rows: [],
        headerError:
          'يجب أن يحتوي صف العناوين على عمود «الاسم» وعمود «البريد الإلكتروني» على الأقل.',
      };
    }
  } else {
    // Positional fallback: name, email, department, jobTitle, shift, active
    startIndex = 0;
    colMap = {
      name: 0,
      email: 1,
      department: 2,
      jobTitle: 3,
      shift: 4,
      active: 5,
    };
  }

  const existingEmails = new Set(existingUsers.map((u) => u.email.toLowerCase()));
  const seenCsvEmails = new Set<string>();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const parsedRows: ParsedEmployeeRow[] = [];

  for (let i = startIndex; i < rawLines.length; i++) {
    const cells = splitCsvLine(rawLines[i], delimiter);
    const name = (cells[colMap.name] || '').trim();
    const email = (cells[colMap.email] || '').trim().toLowerCase();
    const department =
      colMap.department !== -1 && cells[colMap.department]
        ? cells[colMap.department].trim()
        : 'عام';
    const jobTitle =
      colMap.jobTitle !== -1 && cells[colMap.jobTitle]
        ? cells[colMap.jobTitle].trim()
        : 'موظف';
    const shift =
      colMap.shift !== -1 && cells[colMap.shift]
        ? parseShiftValue(cells[colMap.shift])
        : 'morning';
    const active =
      colMap.active !== -1 && cells[colMap.active]
        ? parseActiveValue(cells[colMap.active])
        : true;

    let validationStatus: ParsedEmployeeRow['validationStatus'] = 'new';
    let errorReason: string | undefined;

    if (!name) {
      validationStatus = 'invalid';
      errorReason = 'الاسم مفقود';
    } else if (!email || !emailRegex.test(email)) {
      validationStatus = 'invalid';
      errorReason = 'صيغة البريد الإلكتروني غير صحيحة';
    } else if (seenCsvEmails.has(email)) {
      validationStatus = 'duplicate_csv';
      errorReason = 'مكرر داخل ملف CSV';
    } else if (existingEmails.has(email)) {
      validationStatus = 'duplicate_existing';
    }

    if (email) {
      seenCsvEmails.add(email);
    }

    parsedRows.push({
      rowNumber: i + 1,
      name,
      email,
      department: department || 'عام',
      jobTitle: jobTitle || 'موظف',
      shift,
      active,
      validationStatus,
      errorReason,
    });
  }

  return { rows: parsedRows };
}

export function downloadEmployeeCsvTemplate(): void {
  const headers = [
    'الاسم الكامل',
    'البريد الإلكتروني',
    'القسم',
    'المسمى الوظيفي',
    'الوردية',
    'الحالة',
  ];
  const sampleRows = [
    ['فهد الدوسري', 'fahad.dosari@company.sa', 'العمليات التشغيلية', 'أخصائي تشغيل', 'الوردية الصباحية', 'نشط'],
    ['ريم الحربي', 'reem.harbi@company.sa', 'تجربة العملاء', 'منسقة خدمة عملاء', 'الوردية المسائية', 'نشط'],
  ];

  const csvContent =
    '\uFEFF' +
    [headers.join(','), ...sampleRows.map((row) => row.join(','))].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'نموذج-استيراد-الموظفين.csv';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
