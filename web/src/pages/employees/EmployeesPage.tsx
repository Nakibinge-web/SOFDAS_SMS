import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BadgeCheck,
  Banknote,
  Briefcase,
  Building2,
  Clock,
  Eye,
  FileText,
  Pencil,
  Phone,
  Plus,
  Power,
  Search,
  ShieldCheck,
  Trash2,
  UserCircle2,
  Users,
} from 'lucide-react';
import { employeesApi } from '../../api/endpoints';
import { extractApiError } from '../../api/client';
import type { Employee, EmployeeSummary, PaginationMeta } from '../../types';
import { DataTable, type Column } from '../../components/DataTable';
import { Badge, statusTone } from '../../components/Badge';
import { Modal } from '../../components/Modal';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { StatCard } from '../../components/StatCard';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { useDebounce } from '../../hooks/useDebounce';
import { useJqueryValidation } from '../../hooks/useJqueryValidation';
import { formatCurrency, formatDate } from '../../utils/format';

const DEFAULT_EMPLOYEE_TYPES: Array<{ value: string; label: string }> = [
  { value: 'teacher', label: 'Teacher' },
  { value: 'administrator', label: 'Administrator' },
  { value: 'accountant', label: 'Accountant / Bursar' },
  { value: 'librarian', label: 'Librarian' },
  { value: 'lab_technician', label: 'Lab Technician' },
  { value: 'nurse', label: 'School Nurse' },
  { value: 'counselor', label: 'Counselor' },
  { value: 'ict_support', label: 'ICT Support' },
  { value: 'security', label: 'Security' },
  { value: 'cleaner', label: 'Cleaner / Janitor' },
  { value: 'driver', label: 'Driver' },
  { value: 'catering', label: 'Catering / Kitchen' },
  { value: 'maintenance', label: 'Maintenance / Grounds' },
  { value: 'support_staff', label: 'Support Staff' },
];

interface EmployeeFormState {
  first_name: string;
  middle_name: string;
  last_name: string;
  gender: string;
  date_of_birth: string;
  national_id: string;
  nationality: string;
  marital_status: string;
  phone: string;
  email: string;
  address: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  emergency_contact_relationship: string;
  tin: string;
  employee_type: string;
  custom_employee_type: string;
  department: string;
  job_title: string;
  qualification: string;
  employment_type: 'full_time' | 'part_time';
  salary: string;
  salary_currency: string;
  pay_frequency: 'monthly' | 'biweekly' | 'weekly' | 'hourly';
  bank_name: string;
  bank_account_number: string;
  hire_date: string;
  status: 'active' | 'on_leave' | 'suspended' | 'terminated' | 'inactive';
  notes: string;
}

const createEmptyForm = (): EmployeeFormState => ({
  first_name: '',
  middle_name: '',
  last_name: '',
  gender: '',
  date_of_birth: '',
  national_id: '',
  nationality: '',
  marital_status: '',
  phone: '',
  email: '',
  address: '',
  emergency_contact_name: '',
  emergency_contact_phone: '',
  emergency_contact_relationship: '',
  tin: '',
  employee_type: 'support_staff',
  custom_employee_type: '',
  department: '',
  job_title: '',
  qualification: '',
  employment_type: 'full_time',
  salary: '',
  salary_currency: 'UGX',
  pay_frequency: 'monthly',
  bank_name: '',
  bank_account_number: '',
  hire_date: new Date().toISOString().slice(0, 10),
  status: 'active',
  notes: '',
});

export function EmployeesPage() {
  const { hasAnyPermission } = useAuth();
  const canCreate = hasAnyPermission(['employees.create', 'staff.create']);
  const canUpdate = hasAnyPermission(['employees.update', 'staff.update']);
  const canDelete = hasAnyPermission(['employees.delete', 'staff.delete']);
  const toast = useToast();

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | undefined>(undefined);
  const [summary, setSummary] = useState<EmployeeSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [typeFilter, setTypeFilter] = useState('');
  const [scheduleFilter, setScheduleFilter] = useState<'' | 'full_time' | 'part_time'>('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  // Modals
  const formRef = useRef<HTMLFormElement>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [viewingEmployee, setViewingEmployee] = useState<Employee | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Employee | null>(null);
  const [form, setForm] = useState<EmployeeFormState>(createEmptyForm);

  const employeeTypeOptions = useMemo(() => {
    const base = summary?.employee_type_options?.length
      ? [...summary.employee_type_options]
      : [...DEFAULT_EMPLOYEE_TYPES];
    const known = new Set(base.map((o) => o.value));
    for (const item of summary?.by_type ?? []) {
      if (!known.has(item.employee_type)) {
        base.push({ value: item.employee_type, label: item.label });
        known.add(item.employee_type);
      }
    }
    return base;
  }, [summary]);

  const loadSummary = useCallback(async () => {
    try {
      const { data } = await employeesApi.summary();
      setSummary(data.data);
    } catch {
      // Ignore summary load errors if table still loads
    }
  }, []);

  const loadEmployees = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await employeesApi.list({
        search: debouncedSearch || undefined,
        employee_type: typeFilter || undefined,
        employment_type: scheduleFilter || undefined,
        status: statusFilter || undefined,
        page,
        per_page: 15,
      });
      setEmployees(data.data);
      setMeta(data.meta);
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, typeFilter, scheduleFilter, statusFilter, page, toast]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    loadEmployees();
  }, [loadEmployees]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, typeFilter, scheduleFilter, statusFilter]);

  const { validate } = useJqueryValidation(formRef, {
    enabled: modalOpen,
    resetKey: editingEmployee?.id ?? (modalOpen ? 'new' : 'closed'),
    rules: {
      emp_first_name: { required: true, maxlength: 80 },
      emp_last_name: { required: true, maxlength: 80 },
      emp_email: { email: true, maxlength: 150 },
      emp_phone: { phoneNumber: true },
      emp_dob: { pastDate: true },
      emp_tin: { maxlength: 50 },
      emp_type: { required: true },
      emp_custom_type: {
        required: {
          depends: () => form.employee_type === '__custom__',
        },
        maxlength: 60,
      },
      emp_employment_type: { required: true },
      emp_salary: { required: true, number: true, min: 0 },
    },
    messages: {
      emp_first_name: { required: 'Please enter the employee first name.' },
      emp_last_name: { required: 'Please enter the employee last name.' },
      emp_type: { required: 'Please choose the employee type.' },
      emp_custom_type: { required: 'Please enter a custom employee type.' },
      emp_employment_type: { required: 'Please select Full Time or Part Time.' },
      emp_salary: {
        required: 'Please enter the employee salary.',
        number: 'Salary must be a valid number.',
        min: 'Salary cannot be negative.',
      },
    },
  });

  const openCreate = () => {
    setEditingEmployee(null);
    setForm(createEmptyForm());
    setModalOpen(true);
  };

  const openEdit = (emp: Employee) => {
    const isKnownType = employeeTypeOptions.some((opt) => opt.value === emp.employee_type);
    setEditingEmployee(emp);
    setForm({
      first_name: emp.first_name ?? '',
      middle_name: emp.middle_name ?? '',
      last_name: emp.last_name ?? '',
      gender: emp.gender ?? '',
      date_of_birth: emp.date_of_birth ?? '',
      national_id: emp.national_id ?? '',
      nationality: emp.nationality ?? '',
      marital_status: emp.marital_status ?? '',
      phone: emp.phone ?? '',
      email: emp.email ?? '',
      address: emp.address ?? '',
      emergency_contact_name: emp.emergency_contact_name ?? '',
      emergency_contact_phone: emp.emergency_contact_phone ?? '',
      emergency_contact_relationship: emp.emergency_contact_relationship ?? '',
      tin: emp.tin ?? '',
      employee_type: isKnownType ? emp.employee_type : '__custom__',
      custom_employee_type: isKnownType ? '' : emp.employee_type,
      department: emp.department ?? '',
      job_title: emp.job_title ?? '',
      qualification: emp.qualification ?? '',
      employment_type: emp.employment_type === 'part_time' ? 'part_time' : 'full_time',
      salary: emp.salary ?? '',
      salary_currency: emp.salary_currency || 'UGX',
      pay_frequency: (emp.pay_frequency as EmployeeFormState['pay_frequency']) || 'monthly',
      bank_name: emp.bank_name ?? '',
      bank_account_number: emp.bank_account_number ?? '',
      hire_date: emp.hire_date ?? '',
      status: emp.status ?? 'active',
      notes: emp.notes ?? '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    const resolvedType =
      form.employee_type === '__custom__'
        ? form.custom_employee_type.trim().toLowerCase().replace(/\s+/g, '_')
        : form.employee_type;

    if (!resolvedType) {
      toast.error('Please specify an employee type.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        first_name: form.first_name.trim(),
        middle_name: form.middle_name.trim() || null,
        last_name: form.last_name.trim(),
        gender: form.gender || null,
        date_of_birth: form.date_of_birth || null,
        national_id: form.national_id.trim() || null,
        nationality: form.nationality.trim() || null,
        marital_status: form.marital_status || null,
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        address: form.address.trim() || null,
        emergency_contact_name: form.emergency_contact_name.trim() || null,
        emergency_contact_phone: form.emergency_contact_phone.trim() || null,
        emergency_contact_relationship: form.emergency_contact_relationship.trim() || null,
        tin: form.tin.trim() || null,
        employee_type: resolvedType,
        department: form.department.trim() || null,
        job_title: form.job_title.trim() || null,
        qualification: form.qualification.trim() || null,
        employment_type: form.employment_type,
        salary: Number(form.salary),
        salary_currency: form.salary_currency || 'UGX',
        pay_frequency: form.pay_frequency,
        bank_name: form.bank_name.trim() || null,
        bank_account_number: form.bank_account_number.trim() || null,
        hire_date: form.hire_date || null,
        status: form.status,
        notes: form.notes.trim() || null,
      };

      if (editingEmployee) {
        await employeesApi.update(editingEmployee.id, payload);
        toast.success('Employee record updated successfully.');
      } else {
        await employeesApi.create(payload);
        toast.success('Employee registered successfully.');
      }

      setModalOpen(false);
      await Promise.all([loadEmployees(), loadSummary()]);
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (emp: Employee) => {
    try {
      await employeesApi.toggleStatus(emp.id);
      toast.success(
        `${emp.full_name} marked as ${emp.status === 'active' ? 'inactive' : 'active'}.`,
      );
      await Promise.all([loadEmployees(), loadSummary()]);
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      await employeesApi.remove(deleteTarget.id);
      toast.success(`Removed ${deleteTarget.full_name} from the employee directory.`);
      setDeleteTarget(null);
      await Promise.all([loadEmployees(), loadSummary()]);
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const columns: Column<Employee>[] = [
    {
      key: 'employee',
      header: 'Employee',
      render: (emp) => (
        <div>
          <p className="font-semibold text-slate-900">{emp.full_name}</p>
          <p className="text-xs text-slate-500">
            <span className="font-mono">{emp.employee_number}</span>
            {emp.job_title ? ` • ${emp.job_title}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Type & Dept',
      render: (emp) => (
        <div>
          <Badge tone="slate">{emp.employee_type_label}</Badge>
          {emp.department && <p className="mt-1 text-xs text-slate-500">{emp.department}</p>}
        </div>
      ),
    },
    {
      key: 'schedule',
      header: 'Schedule',
      render: (emp) => (
        <Badge tone={statusTone(emp.employment_type)}>
          {emp.employment_type === 'part_time' ? 'Part Time' : 'Full Time'}
        </Badge>
      ),
    },
    {
      key: 'tin',
      header: 'TIN',
      render: (emp) =>
        emp.tin ? (
          <span className="font-mono text-xs font-medium text-slate-800">{emp.tin}</span>
        ) : (
          <span className="text-xs italic text-slate-400">Not provided</span>
        ),
    },
    {
      key: 'salary',
      header: 'Salary',
      render: (emp) => (
        <div>
          <p className="font-semibold text-slate-900">
            {formatCurrency(emp.salary, 'UGX')}
          </p>
          <p className="text-[11px] capitalize text-slate-500">{emp.pay_frequency || 'monthly'}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (emp) => <Badge tone={statusTone(emp.status)}>{emp.status.replace('_', ' ')}</Badge>,
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (emp) => (
        <div className="inline-flex items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={() => setViewingEmployee(emp)}
            title="View full profile"
            aria-label={`View ${emp.full_name}`}
            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-blue-700"
          >
            <Eye className="h-4 w-4" />
          </button>
          {canUpdate && (
            <>
              <button
                type="button"
                onClick={() => openEdit(emp)}
                title="Edit employee"
                aria-label={`Edit ${emp.full_name}`}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-blue-700"
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => handleToggleStatus(emp)}
                title={emp.status === 'active' ? 'Mark inactive' : 'Activate employee'}
                aria-label={`Toggle status for ${emp.full_name}`}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-amber-50 hover:text-amber-700"
              >
                <Power className="h-4 w-4" />
              </button>
            </>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={() => setDeleteTarget(emp)}
              title="Delete employee"
              aria-label={`Delete ${emp.full_name}`}
              className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2.5">
            <BadgeCheck className="h-6 w-6 text-blue-600" />
            Employees Directory
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            School-wide HR employee registry for personal info, optional TIN, employee types, full-time/part-time schedules, and salaries. Employees stored here are not system login users.
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 transition-colors"
          >
            <Plus className="h-4 w-4" />
            Add Employee
          </button>
        )}
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Employees"
          value={summary?.total_employees ?? employees.length}
          subtext={`${summary?.active_employees ?? 0} active • ${summary?.inactive_employees ?? 0} inactive`}
          icon={<Users className="h-5 w-5" />}
          accent="blue"
        />
        <StatCard
          label="Full-Time Staff"
          value={summary?.full_time_count ?? 0}
          subtext="Permanent & full-time schedules"
          icon={<Briefcase className="h-5 w-5" />}
          accent="emerald"
        />
        <StatCard
          label="Part-Time Staff"
          value={summary?.part_time_count ?? 0}
          subtext="Flexible & part-time schedules"
          icon={<Clock className="h-5 w-5" />}
          accent="indigo"
        />
        <StatCard
          label="Active Payroll"
          value={formatCurrency(summary?.total_payroll ?? 0, 'UGX')}
          subtext={`${summary?.with_tin_count ?? 0} with TIN • ${summary?.without_tin_count ?? 0} without TIN`}
          icon={<Banknote className="h-5 w-5" />}
          accent="amber"
        />
      </div>

      {/* Filter Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, ID, TIN, phone, title..."
              aria-label="Search employees"
              className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <select
            aria-label="Filter by employee type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          >
            <option value="">All Employee Types</option>
            {employeeTypeOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by employment schedule"
            value={scheduleFilter}
            onChange={(e) => setScheduleFilter(e.target.value as '' | 'full_time' | 'part_time')}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          >
            <option value="">Full Time & Part Time</option>
            <option value="full_time">Full Time Only</option>
            <option value="part_time">Part Time Only</option>
          </select>

          <select
            aria-label="Filter by employee status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="on_leave">On Leave</option>
            <option value="suspended">Suspended</option>
            <option value="terminated">Terminated</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
      </div>

      {/* DataTable */}
      <DataTable
        columns={columns}
        data={employees}
        loading={loading}
        meta={meta}
        onPageChange={setPage}
        emptyTitle="No employees found"
        emptyDescription="Register school employees to track their personal info, TIN, type, full/part-time status, and salary."
      />

      {/* ================================================================= */}
      {/* VIEW FULL EMPLOYEE PROFILE MODAL                                  */}
      {/* ================================================================= */}
      <Modal
        open={Boolean(viewingEmployee)}
        title="Employee Profile"
        onClose={() => setViewingEmployee(null)}
        maxWidth="max-w-3xl"
      >
        {viewingEmployee && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-600/10 text-blue-700 font-bold text-lg">
                  {viewingEmployee.first_name.charAt(0)}
                  {viewingEmployee.last_name.charAt(0)}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">{viewingEmployee.full_name}</h3>
                  <p className="text-xs text-slate-500">
                    <span className="font-mono">{viewingEmployee.employee_number}</span>
                    {viewingEmployee.job_title ? ` • ${viewingEmployee.job_title}` : ''}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <Badge tone="slate">{viewingEmployee.employee_type_label}</Badge>
                    <Badge tone={statusTone(viewingEmployee.employment_type)}>
                      {viewingEmployee.employment_type === 'part_time' ? 'Part Time' : 'Full Time'}
                    </Badge>
                    <Badge tone={statusTone(viewingEmployee.status)}>
                      {viewingEmployee.status.replace('_', ' ')}
                    </Badge>
                    <Badge tone="amber">Non-System User</Badge>
                  </div>
                </div>
              </div>

              {canUpdate && (
                <button
                  type="button"
                  onClick={() => {
                    const target = viewingEmployee;
                    setViewingEmployee(null);
                    openEdit(target);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit Record
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Personal Info */}
              <div className="rounded-xl border border-slate-200 p-4 space-y-2 text-sm">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <UserCircle2 className="h-4 w-4 text-blue-600" />
                  Personal Information
                </h4>
                <dl className="grid grid-cols-2 gap-y-2 gap-x-3 text-xs pt-1">
                  <dt className="text-slate-500">Gender</dt>
                  <dd className="font-medium text-slate-900 capitalize">{viewingEmployee.gender || '—'}</dd>
                  <dt className="text-slate-500">Date of Birth</dt>
                  <dd className="font-medium text-slate-900">{formatDate(viewingEmployee.date_of_birth)}</dd>
                  <dt className="text-slate-500">National ID</dt>
                  <dd className="font-mono text-slate-900">{viewingEmployee.national_id || '—'}</dd>
                  <dt className="text-slate-500">Nationality</dt>
                  <dd className="font-medium text-slate-900">{viewingEmployee.nationality || '—'}</dd>
                  <dt className="text-slate-500">Marital Status</dt>
                  <dd className="font-medium text-slate-900 capitalize">{viewingEmployee.marital_status || '—'}</dd>
                  <dt className="text-slate-500">Phone</dt>
                  <dd className="font-medium text-slate-900">{viewingEmployee.phone || '—'}</dd>
                  <dt className="text-slate-500">Contact Email</dt>
                  <dd className="font-medium text-slate-900 break-all">{viewingEmployee.email || '—'}</dd>
                  <dt className="text-slate-500">Address</dt>
                  <dd className="font-medium text-slate-900">{viewingEmployee.address || '—'}</dd>
                </dl>
              </div>

              {/* Employment & Compensation */}
              <div className="rounded-xl border border-slate-200 p-4 space-y-2 text-sm">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Building2 className="h-4 w-4 text-blue-600" />
                  Employment, Salary & Tax
                </h4>
                <dl className="grid grid-cols-2 gap-y-2 gap-x-3 text-xs pt-1">
                  <dt className="text-slate-500">Employee Type</dt>
                  <dd className="font-semibold text-slate-900">{viewingEmployee.employee_type_label}</dd>
                  <dt className="text-slate-500">Schedule</dt>
                  <dd className="font-semibold text-slate-900">{viewingEmployee.employment_type_label}</dd>
                  <dt className="text-slate-500">Department</dt>
                  <dd className="font-medium text-slate-900">{viewingEmployee.department || '—'}</dd>
                  <dt className="text-slate-500">Qualification</dt>
                  <dd className="font-medium text-slate-900">{viewingEmployee.qualification || '—'}</dd>
                  <dt className="text-slate-500">Hire Date</dt>
                  <dd className="font-medium text-slate-900">{formatDate(viewingEmployee.hire_date)}</dd>
                  <dt className="text-slate-500">TIN</dt>
                  <dd className="font-mono font-semibold text-slate-900">
                    {viewingEmployee.tin || <span className="font-sans font-normal italic text-slate-400">Not provided</span>}
                  </dd>
                  <dt className="text-slate-500">Salary</dt>
                  <dd className="font-bold text-emerald-700">
                    {formatCurrency(viewingEmployee.salary, 'UGX')}{' '}
                    <span className="font-normal text-slate-500 capitalize">({viewingEmployee.pay_frequency})</span>
                  </dd>
                  <dt className="text-slate-500">Bank Details</dt>
                  <dd className="font-medium text-slate-900">
                    {viewingEmployee.bank_name
                      ? `${viewingEmployee.bank_name}${viewingEmployee.bank_account_number ? ` • ${viewingEmployee.bank_account_number}` : ''}`
                      : '—'}
                  </dd>
                </dl>
              </div>
            </div>

            {/* Emergency Contact & Notes */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 p-4 text-xs space-y-1.5">
                <h4 className="font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 text-blue-600" />
                  Emergency Contact
                </h4>
                <p className="text-slate-900 font-semibold">
                  {viewingEmployee.emergency_contact_name || 'Not recorded'}
                  {viewingEmployee.emergency_contact_relationship
                    ? ` (${viewingEmployee.emergency_contact_relationship})`
                    : ''}
                </p>
                <p className="text-slate-600">{viewingEmployee.emergency_contact_phone || '—'}</p>
              </div>

              <div className="rounded-xl border border-slate-200 p-4 text-xs space-y-1.5">
                <h4 className="font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 text-blue-600" />
                  HR Notes
                </h4>
                <p className="text-slate-700 whitespace-pre-wrap">{viewingEmployee.notes || 'No notes recorded.'}</p>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* ================================================================= */}
      {/* CREATE / EDIT EMPLOYEE MODAL                                      */}
      {/* ================================================================= */}
      <Modal
        open={modalOpen}
        title={editingEmployee ? `Edit Employee — ${editingEmployee.employee_number}` : 'Register School Employee'}
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-3xl"
      >
        <form ref={formRef} onSubmit={handleSave} noValidate className="space-y-5">
          <div className="rounded-xl border border-blue-100 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-800 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-blue-600 shrink-0" />
            This record is stored exclusively in the school employee registry and does not create a system login account.
          </div>

          {/* Section 1: Personal Info */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-1.5">
              1. Personal Information
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="emp_first_name" className="block text-xs font-semibold text-slate-700 mb-1">
                  First Name *
                </label>
                <input
                  id="emp_first_name"
                  name="emp_first_name"
                  type="text"
                  value={form.first_name}
                  onChange={(e) => setForm((f) => ({ ...f, first_name: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="emp_middle_name" className="block text-xs font-semibold text-slate-700 mb-1">
                  Middle Name
                </label>
                <input
                  id="emp_middle_name"
                  name="emp_middle_name"
                  type="text"
                  value={form.middle_name}
                  onChange={(e) => setForm((f) => ({ ...f, middle_name: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="emp_last_name" className="block text-xs font-semibold text-slate-700 mb-1">
                  Last Name *
                </label>
                <input
                  id="emp_last_name"
                  name="emp_last_name"
                  type="text"
                  value={form.last_name}
                  onChange={(e) => setForm((f) => ({ ...f, last_name: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="emp_gender" className="block text-xs font-semibold text-slate-700 mb-1">
                  Gender
                </label>
                <select
                  id="emp_gender"
                  name="emp_gender"
                  value={form.gender}
                  onChange={(e) => setForm((f) => ({ ...f, gender: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                >
                  <option value="">Select gender</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label htmlFor="emp_dob" className="block text-xs font-semibold text-slate-700 mb-1">
                  Date of Birth
                </label>
                <input
                  id="emp_dob"
                  name="emp_dob"
                  type="date"
                  value={form.date_of_birth}
                  onChange={(e) => setForm((f) => ({ ...f, date_of_birth: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="emp_marital_status" className="block text-xs font-semibold text-slate-700 mb-1">
                  Marital Status
                </label>
                <select
                  id="emp_marital_status"
                  name="emp_marital_status"
                  value={form.marital_status}
                  onChange={(e) => setForm((f) => ({ ...f, marital_status: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                >
                  <option value="">Select status</option>
                  <option value="single">Single</option>
                  <option value="married">Married</option>
                  <option value="divorced">Divorced</option>
                  <option value="widowed">Widowed</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="emp_national_id" className="block text-xs font-semibold text-slate-700 mb-1">
                  National ID / Passport
                </label>
                <input
                  id="emp_national_id"
                  name="emp_national_id"
                  type="text"
                  value={form.national_id}
                  onChange={(e) => setForm((f) => ({ ...f, national_id: e.target.value }))}
                  placeholder="Optional ID number"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="emp_nationality" className="block text-xs font-semibold text-slate-700 mb-1">
                  Nationality
                </label>
                <input
                  id="emp_nationality"
                  name="emp_nationality"
                  type="text"
                  value={form.nationality}
                  onChange={(e) => setForm((f) => ({ ...f, nationality: e.target.value }))}
                  placeholder="e.g. Ugandan"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="emp_phone" className="block text-xs font-semibold text-slate-700 mb-1">
                  Phone Number
                </label>
                <input
                  id="emp_phone"
                  name="emp_phone"
                  type="text"
                  value={form.phone}
                  onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                  placeholder="+256700000000"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="emp_email" className="block text-xs font-semibold text-slate-700 mb-1">
                  Contact Email (Optional, not a login)
                </label>
                <input
                  id="emp_email"
                  name="emp_email"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                  placeholder="employee@example.com"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="emp_address" className="block text-xs font-semibold text-slate-700 mb-1">
                  Residential Address
                </label>
                <input
                  id="emp_address"
                  name="emp_address"
                  type="text"
                  value={form.address}
                  onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                  placeholder="Home address"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Type & Employment Schedule */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-1.5">
              2. Employee Type & Employment Schedule
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="emp_type" className="block text-xs font-semibold text-slate-700 mb-1">
                  Employee Type *
                </label>
                <select
                  id="emp_type"
                  name="emp_type"
                  value={form.employee_type}
                  onChange={(e) => setForm((f) => ({ ...f, employee_type: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                >
                  {employeeTypeOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                  <option value="__custom__">Other / Custom Type...</option>
                </select>
              </div>

              <div>
                <label htmlFor="emp_employment_type" className="block text-xs font-semibold text-slate-700 mb-1">
                  Part Time or Full Time *
                </label>
                <select
                  id="emp_employment_type"
                  name="emp_employment_type"
                  value={form.employment_type}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      employment_type: e.target.value as 'full_time' | 'part_time',
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                >
                  <option value="full_time">Full Time</option>
                  <option value="part_time">Part Time</option>
                </select>
              </div>
            </div>

            {form.employee_type === '__custom__' && (
              <div>
                <label htmlFor="emp_custom_type" className="block text-xs font-semibold text-slate-700 mb-1">
                  Custom Employee Type *
                </label>
                <input
                  id="emp_custom_type"
                  name="emp_custom_type"
                  type="text"
                  value={form.custom_employee_type}
                  onChange={(e) => setForm((f) => ({ ...f, custom_employee_type: e.target.value }))}
                  placeholder="e.g. Dormitory Matron, Gardener, Chaplain"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="emp_department" className="block text-xs font-semibold text-slate-700 mb-1">
                  Department
                </label>
                <input
                  id="emp_department"
                  name="emp_department"
                  type="text"
                  value={form.department}
                  onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
                  placeholder="e.g. Transport, Security"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="emp_job_title" className="block text-xs font-semibold text-slate-700 mb-1">
                  Job Title / Position
                </label>
                <input
                  id="emp_job_title"
                  name="emp_job_title"
                  type="text"
                  value={form.job_title}
                  onChange={(e) => setForm((f) => ({ ...f, job_title: e.target.value }))}
                  placeholder="e.g. Senior Bus Driver"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="emp_qualification" className="block text-xs font-semibold text-slate-700 mb-1">
                  Qualification
                </label>
                <input
                  id="emp_qualification"
                  name="emp_qualification"
                  type="text"
                  value={form.qualification}
                  onChange={(e) => setForm((f) => ({ ...f, qualification: e.target.value }))}
                  placeholder="e.g. Diploma, Certificate"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="emp_hire_date" className="block text-xs font-semibold text-slate-700 mb-1">
                  Hire Date
                </label>
                <input
                  id="emp_hire_date"
                  name="emp_hire_date"
                  type="date"
                  value={form.hire_date}
                  onChange={(e) => setForm((f) => ({ ...f, hire_date: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="emp_status" className="block text-xs font-semibold text-slate-700 mb-1">
                  Employment Status
                </label>
                <select
                  id="emp_status"
                  name="emp_status"
                  value={form.status}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      status: e.target.value as EmployeeFormState['status'],
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                >
                  <option value="active">Active</option>
                  <option value="on_leave">On Leave</option>
                  <option value="suspended">Suspended</option>
                  <option value="terminated">Terminated</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
            </div>
          </div>

          {/* Section 3: Salary & Tax (TIN) */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-1.5">
              3. Salary & Tax Information
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="emp_salary" className="block text-xs font-semibold text-slate-700 mb-1">
                  Salary (UGX) *
                </label>
                <input
                  id="emp_salary"
                  name="emp_salary"
                  type="number"
                  step="1"
                  min="0"
                  value={form.salary}
                  onChange={(e) => setForm((f) => ({ ...f, salary: e.target.value }))}
                  placeholder="0"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="emp_currency" className="block text-xs font-semibold text-slate-700 mb-1">
                  Currency
                </label>
                <input
                  id="emp_currency"
                  name="emp_currency"
                  type="text"
                  value="UGX"
                  readOnly
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="emp_pay_frequency" className="block text-xs font-semibold text-slate-700 mb-1">
                  Pay Frequency
                </label>
                <select
                  id="emp_pay_frequency"
                  name="emp_pay_frequency"
                  value={form.pay_frequency}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      pay_frequency: e.target.value as EmployeeFormState['pay_frequency'],
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                >
                  <option value="monthly">Monthly</option>
                  <option value="biweekly">Bi-Weekly</option>
                  <option value="weekly">Weekly</option>
                  <option value="hourly">Hourly</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="emp_tin" className="block text-xs font-semibold text-slate-700 mb-1">
                  TIN (Optional)
                </label>
                <input
                  id="emp_tin"
                  name="emp_tin"
                  type="text"
                  value={form.tin}
                  onChange={(e) => setForm((f) => ({ ...f, tin: e.target.value }))}
                  placeholder="Leave blank if none"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="emp_bank_name" className="block text-xs font-semibold text-slate-700 mb-1">
                  Bank Name
                </label>
                <input
                  id="emp_bank_name"
                  name="emp_bank_name"
                  type="text"
                  value={form.bank_name}
                  onChange={(e) => setForm((f) => ({ ...f, bank_name: e.target.value }))}
                  placeholder="Optional bank name"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="emp_bank_account" className="block text-xs font-semibold text-slate-700 mb-1">
                  Bank Account Number
                </label>
                <input
                  id="emp_bank_account"
                  name="emp_bank_account"
                  type="text"
                  value={form.bank_account_number}
                  onChange={(e) => setForm((f) => ({ ...f, bank_account_number: e.target.value }))}
                  placeholder="Optional account no."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Section 4: Emergency Contact & Notes */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-1.5">
              4. Emergency Contact & Notes
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="emp_emergency_name" className="block text-xs font-semibold text-slate-700 mb-1">
                  Emergency Contact Name
                </label>
                <input
                  id="emp_emergency_name"
                  name="emp_emergency_name"
                  type="text"
                  value={form.emergency_contact_name}
                  onChange={(e) => setForm((f) => ({ ...f, emergency_contact_name: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="emp_emergency_phone" className="block text-xs font-semibold text-slate-700 mb-1">
                  Emergency Phone
                </label>
                <input
                  id="emp_emergency_phone"
                  name="emp_emergency_phone"
                  type="text"
                  value={form.emergency_contact_phone}
                  onChange={(e) => setForm((f) => ({ ...f, emergency_contact_phone: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="emp_emergency_rel" className="block text-xs font-semibold text-slate-700 mb-1">
                  Relationship
                </label>
                <input
                  id="emp_emergency_rel"
                  name="emp_emergency_rel"
                  type="text"
                  value={form.emergency_contact_relationship}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, emergency_contact_relationship: e.target.value }))
                  }
                  placeholder="e.g. Spouse, Sibling"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label htmlFor="emp_notes" className="block text-xs font-semibold text-slate-700 mb-1">
                HR Notes
              </label>
              <textarea
                id="emp_notes"
                name="emp_notes"
                rows={2}
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="Shift details, contract remarks, or other HR notes..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : editingEmployee ? 'Update Employee' : 'Save Employee'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Confirm Delete */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Employee Record"
        message={
          deleteTarget
            ? `Remove ${deleteTarget.full_name} (${deleteTarget.employee_number}) from the school employee directory?`
            : ''
        }
        confirmLabel="Delete Employee"
        loading={submitting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
