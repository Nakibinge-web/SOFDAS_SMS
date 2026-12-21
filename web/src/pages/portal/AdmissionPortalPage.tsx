import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  CheckCircle2,
  ClipboardList,
  FileText,
  GraduationCap,
  LogIn,
  Paperclip,
  Printer,
  Send,
  Upload,
  User,
  Users,
  X,
} from 'lucide-react';
import { portalApi } from '../../api/endpoints';
import { extractApiError } from '../../api/client';
import type { Admission, SchoolClass } from '../../types';
import { Badge } from '../../components/Badge';
import { useToast } from '../../contexts/ToastContext';
import { formatDate } from '../../utils/format';
import { useJqueryValidation } from '../../hooks/useJqueryValidation';

interface PortalFormState {
  first_name: string;
  middle_name: string;
  last_name: string;
  gender: 'male' | 'female' | 'other';
  date_of_birth: string;
  email: string;
  phone: string;
  address: string;
  previous_school: string;
  class_id: string;
  stream_id: string;
  academic_year: string;
  term: string;
  guardian_name: string;
  guardian_phone: string;
  guardian_email: string;
  guardian_relationship: 'mother' | 'father' | 'guardian' | 'other';
  remarks: string;
}

interface SelectedDocument {
  id: string;
  label: string;
  file: File;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const initialForm = (year: string): PortalFormState => ({
  first_name: '',
  middle_name: '',
  last_name: '',
  gender: 'female',
  date_of_birth: '',
  email: '',
  phone: '',
  address: '',
  previous_school: '',
  class_id: '',
  stream_id: '',
  academic_year: year,
  term: 'First Term',
  guardian_name: '',
  guardian_phone: '',
  guardian_email: '',
  guardian_relationship: 'guardian',
  remarks: '',
});

export function AdmissionPortalPage() {
  const toast = useToast();
  const currentYear = String(new Date().getFullYear());

  const [schoolName, setSchoolName] = useState(
    import.meta.env.VITE_APP_NAME || 'School Management System'
  );
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [terms, setTerms] = useState<string[]>(['First Term', 'Second Term', 'Third Term']);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [optionsError, setOptionsError] = useState<string | null>(null);

  const formRef = useRef<HTMLFormElement>(null);
  const [form, setForm] = useState<PortalFormState>(() => initialForm(currentYear));
  const [documents, setDocuments] = useState<SelectedDocument[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<Admission | null>(null);

  const { validate } = useJqueryValidation(formRef, {
    enabled: !submitted,
    rules: {
      first_name: { required: true, maxlength: 100 },
      middle_name: { maxlength: 100 },
      last_name: { required: true, maxlength: 100 },
      gender: { required: true },
      date_of_birth: { required: true, pastDate: true },
      phone: { phoneNumber: true },
      email: { email: true },
      address: { maxlength: 255 },
      class_id: { required: true },
      academic_year: { required: true, minlength: 4, maxlength: 20 },
      term: { required: true },
      previous_school: { maxlength: 150 },
      guardian_name: { required: true, maxlength: 150 },
      guardian_phone: { required: true, phoneNumber: true },
      guardian_email: { email: true },
      guardian_relationship: { required: true },
      remarks: { maxlength: 1000 },
    },
    messages: {
      first_name: { required: 'Please enter the student\'s first name.' },
      last_name: { required: 'Please enter the student\'s last name.' },
      gender: { required: 'Please select a gender.' },
      date_of_birth: {
        required: 'Please enter the student\'s date of birth.',
        pastDate: 'Date of birth must be in the past.',
      },
      email: { email: 'Please enter a valid student email address.' },
      class_id: { required: 'Please select the class you are applying for.' },
      academic_year: {
        required: 'Please enter the academic year.',
        minlength: 'Enter a valid academic year (e.g. 2026).',
      },
      term: { required: 'Please select an entry term.' },
      guardian_name: { required: 'Please enter the parent or guardian\'s full name.' },
      guardian_phone: {
        required: 'Please enter the guardian\'s phone number.',
        phoneNumber: 'Please enter a valid phone number (at least 7 digits).',
      },
      guardian_email: { email: 'Please enter a valid guardian email address.' },
    },
  });

  useEffect(() => {
    let active = true;
    portalApi
      .admissionOptions()
      .then((res) => {
        if (!active) return;
        const data = res.data.data;
        if (data.school_name) setSchoolName(data.school_name);
        setClasses(data.classes || []);
        if (data.terms?.length) {
          setTerms(data.terms);
          setForm((prev) => ({
            ...prev,
            term: data.terms.includes(prev.term) ? prev.term : data.terms[0],
          }));
        }
        if (data.default_academic_year) {
          setForm((prev) => ({ ...prev, academic_year: data.default_academic_year }));
        }
      })
      .catch((err) => {
        if (active) setOptionsError(extractApiError(err, 'Unable to load available classes.'));
      })
      .finally(() => {
        if (active) setLoadingOptions(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const selectedClass = classes.find((c) => String(c.id) === form.class_id);

  const addDocuments = (label: string, fileList: FileList | null, replaceLabel = false) => {
    if (!fileList || fileList.length === 0) return;
    const incoming = Array.from(fileList);

    setDocuments((prev) => {
      const base = replaceLabel ? prev.filter((d) => d.label !== label) : prev;
      const remainingSlots = Math.max(0, 10 - base.length);
      if (remainingSlots === 0) {
        toast.error('Maximum of 10 documents can be attached per application.');
        return prev;
      }

      const added: SelectedDocument[] = incoming.slice(0, remainingSlots).map((file, idx) => ({
        id: `${Date.now()}-${idx}-${file.name}`,
        label,
        file,
      }));
      return [...base, ...added];
    });
  };

  const removeDocument = (id: string) => {
    setDocuments((prev) => prev.filter((d) => d.id !== id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setSubmitError(null);
    setSubmitting(true);

    try {
      const baseFields: Record<string, string | number | null> = {
        first_name: form.first_name.trim(),
        middle_name: form.middle_name.trim() || null,
        last_name: form.last_name.trim(),
        gender: form.gender,
        date_of_birth: form.date_of_birth,
        email: form.email.trim() || null,
        phone: form.phone.trim() || null,
        address: form.address.trim() || null,
        previous_school: form.previous_school.trim() || null,
        class_id: Number(form.class_id),
        stream_id: form.stream_id ? Number(form.stream_id) : null,
        academic_year: form.academic_year.trim() || currentYear,
        term: form.term,
        guardian_name: form.guardian_name.trim(),
        guardian_phone: form.guardian_phone.trim(),
        guardian_email: form.guardian_email.trim() || null,
        guardian_relationship: form.guardian_relationship,
        remarks: form.remarks.trim() || null,
      };

      let payload: Record<string, any> | FormData = baseFields;
      if (documents.length > 0) {
        const fd = new FormData();
        Object.entries(baseFields).forEach(([key, value]) => {
          if (value !== null && value !== '') {
            fd.append(key, String(value));
          }
        });
        documents.forEach((doc) => {
          fd.append('documents[]', doc.file);
          fd.append('document_labels[]', doc.label);
        });
        payload = fd;
      }

      const { data } = await portalApi.submitAdmission(payload);
      setSubmitted(data.data);
      window.dispatchEvent(new Event('sms:admissions-updated'));
      toast.success('Admission application submitted!');
      if (typeof window.scrollTo === 'function') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (err) {
      const msg = extractApiError(err, 'Failed to submit admission application.');
      setSubmitError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setSubmitted(null);
    setSubmitError(null);
    setDocuments([]);
    setForm(initialForm(form.academic_year || currentYear));
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur no-print">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900 leading-tight">{schoolName}</p>
              <p className="text-xs text-slate-500">Student Online Admission Portal</p>
            </div>
          </div>
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <LogIn className="h-3.5 w-3.5" /> Portal Sign In
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 space-y-6">
        <section className="rounded-2xl bg-gradient-to-br from-slate-900 via-blue-950 to-indigo-950 p-6 sm:p-8 text-white shadow-sm">
          <div className="max-w-2xl space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/15 px-3 py-1 text-xs font-medium text-blue-200">
              <ClipboardList className="h-3.5 w-3.5" /> Admissions Open ({form.academic_year})
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Student Admission Application
            </h1>
            <p className="text-sm text-slate-300">
              Complete the form below to apply for admission. Once submitted, your application is
              sent directly to the school admissions office for review and enrollment.
            </p>
          </div>

          <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl bg-white/10 border border-white/10 px-4 py-3">
              <p className="font-semibold text-blue-200">1. Fill Details</p>
              <p className="mt-0.5 text-slate-300">Student, target class, and guardian contacts</p>
            </div>
            <div className="rounded-xl bg-white/10 border border-white/10 px-4 py-3">
              <p className="font-semibold text-blue-200">2. Receive Reference</p>
              <p className="mt-0.5 text-slate-300">Instant application reference number</p>
            </div>
            <div className="rounded-xl bg-white/10 border border-white/10 px-4 py-3">
              <p className="font-semibold text-blue-200">3. School Review</p>
              <p className="mt-0.5 text-slate-300">Admissions office approves &amp; enrolls you</p>
            </div>
          </div>
        </section>

        {submitted ? (
          <section className="rounded-2xl border border-emerald-200 bg-white p-6 sm:p-8 shadow-xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 border-b border-slate-100 pb-6">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <div className="space-y-1">
                <h2 className="text-xl font-bold text-slate-900">
                  Admission Application Submitted!
                </h2>
                <p className="text-sm text-slate-600">
                  Your application has been received by the school admissions office. Please keep
                  your reference number for follow-up.
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-emerald-700">
                  Application Reference Number
                </p>
                <p className="text-2xl font-bold font-mono text-emerald-950">
                  {submitted.application_number}
                </p>
              </div>
              <Badge tone="amber">{submitted.status.replace('_', ' ')}</Badge>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="rounded-xl bg-slate-50 p-3.5">
                <dt className="text-xs text-slate-500">Applicant Name</dt>
                <dd className="mt-0.5 font-semibold text-slate-900">{submitted.full_name}</dd>
              </div>
              <div className="rounded-xl bg-slate-50 p-3.5">
                <dt className="text-xs text-slate-500">Applying For</dt>
                <dd className="mt-0.5 font-semibold text-slate-900">
                  {submitted.class_name || 'Pending placement'}
                  {submitted.stream_name ? ` (${submitted.stream_name})` : ''}
                </dd>
              </div>
              <div className="rounded-xl bg-slate-50 p-3.5">
                <dt className="text-xs text-slate-500">Academic Year &amp; Term</dt>
                <dd className="mt-0.5 font-semibold text-slate-900">
                  {submitted.academic_year}{submitted.term ? ` • ${submitted.term}` : ''}
                </dd>
              </div>
              <div className="rounded-xl bg-slate-50 p-3.5">
                <dt className="text-xs text-slate-500">Date Submitted</dt>
                <dd className="mt-0.5 font-semibold text-slate-900">
                  {formatDate(submitted.application_date)}
                </dd>
              </div>
              <div className="rounded-xl bg-slate-50 p-3.5 sm:col-span-2">
                <dt className="text-xs text-slate-500">Parent / Guardian Contact</dt>
                <dd className="mt-0.5 font-semibold text-slate-900">
                  {submitted.guardian_name} ({submitted.guardian_relationship || 'guardian'}) —{' '}
                  {submitted.guardian_phone}
                  {submitted.guardian_email ? ` • ${submitted.guardian_email}` : ''}
                </dd>
              </div>
              {submitted.documents && submitted.documents.length > 0 && (
                <div className="rounded-xl bg-slate-50 p-3.5 sm:col-span-2">
                  <dt className="text-xs text-slate-500 mb-2">
                    Submitted Documents ({submitted.documents.length})
                  </dt>
                  <dd className="space-y-1.5">
                    {submitted.documents.map((doc) => (
                      <div key={doc.index} className="flex items-center justify-between text-xs text-slate-800">
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <Paperclip className="h-3.5 w-3.5 text-slate-400" />
                          <span>{doc.label}:</span>
                          <span className="text-slate-600">{doc.original_name}</span>
                        </span>
                        <span className="text-slate-400">{formatFileSize(doc.size)}</span>
                      </div>
                    ))}
                  </dd>
                </div>
              )}
            </dl>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <Printer className="h-4 w-4" /> Print Confirmation
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
              >
                Submit Another Application
              </button>
            </div>
          </section>
        ) : (
          <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-6">
            {optionsError && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                {optionsError}
              </div>
            )}

            {submitError && (
              <div
                className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
                role="alert"
              >
                {submitError}
              </div>
            )}

            {/* Section 1: Student Personal Details */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                  <User className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Student Personal Details</h2>
                  <p className="text-xs text-slate-500">Enter the applicant&apos;s official details.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="first_name" className="block text-xs font-medium text-slate-700 mb-1">
                    First Name *
                  </label>
                  <input
                    id="first_name"
                    name="first_name"
                    value={form.first_name}
                    onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                    placeholder="e.g. Sarah"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <div>
                  <label htmlFor="middle_name" className="block text-xs font-medium text-slate-700 mb-1">
                    Middle Name
                  </label>
                  <input
                    id="middle_name"
                    name="middle_name"
                    value={form.middle_name}
                    onChange={(e) => setForm({ ...form, middle_name: e.target.value })}
                    placeholder="Optional"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <div>
                  <label htmlFor="last_name" className="block text-xs font-medium text-slate-700 mb-1">
                    Last Name *
                  </label>
                  <input
                    id="last_name"
                    name="last_name"
                    value={form.last_name}
                    onChange={(e) => setForm({ ...form, last_name: e.target.value })}
                    placeholder="e.g. Nakato"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <div>
                  <label htmlFor="gender" className="block text-xs font-medium text-slate-700 mb-1">
                    Gender *
                  </label>
                  <select
                    id="gender"
                    name="gender"
                    value={form.gender}
                    onChange={(e) =>
                      setForm({ ...form, gender: e.target.value as 'male' | 'female' | 'other' })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="female">Female</option>
                    <option value="male">Male</option>
                    <option value="other">Other</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="date_of_birth" className="block text-xs font-medium text-slate-700 mb-1">
                    Date of Birth *
                  </label>
                  <input
                    id="date_of_birth"
                    name="date_of_birth"
                    type="date"
                    value={form.date_of_birth}
                    onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <div>
                  <label htmlFor="phone" className="block text-xs font-medium text-slate-700 mb-1">
                    Student Phone (Optional)
                  </label>
                  <input
                    id="phone"
                    name="phone"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="+256 700 000000"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="email" className="block text-xs font-medium text-slate-700 mb-1">
                    Student Email (Optional)
                  </label>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="student@example.com"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label htmlFor="address" className="block text-xs font-medium text-slate-700 mb-1">
                    Home Address
                  </label>
                  <input
                    id="address"
                    name="address"
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    placeholder="Residential address / village / district"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>
            </section>

            {/* Section 2: Academic Placement */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                  <BookOpen className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Academic Information</h2>
                  <p className="text-xs text-slate-500">Select the class you are applying to join.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="class_id" className="block text-xs font-medium text-slate-700 mb-1">
                    Applying for Class *
                  </label>
                  <select
                    id="class_id"
                    name="class_id"
                    disabled={loadingOptions}
                    value={form.class_id}
                    onChange={(e) => setForm({ ...form, class_id: e.target.value, stream_id: '' })}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-100"
                  >
                    <option value="">
                      {loadingOptions ? 'Loading classes...' : 'Select class *'}
                    </option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="stream_id" className="block text-xs font-medium text-slate-700 mb-1">
                    Preferred Stream (Optional)
                  </label>
                  <select
                    id="stream_id"
                    name="stream_id"
                    disabled={!selectedClass?.streams?.length}
                    value={form.stream_id}
                    onChange={(e) => setForm({ ...form, stream_id: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-100"
                  >
                    <option value="">No preference / school decides</option>
                    {selectedClass?.streams?.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="academic_year" className="block text-xs font-medium text-slate-700 mb-1">
                    Academic Year *
                  </label>
                  <input
                    id="academic_year"
                    name="academic_year"
                    value={form.academic_year}
                    onChange={(e) => setForm({ ...form, academic_year: e.target.value })}
                    placeholder="2026"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <div>
                  <label htmlFor="term" className="block text-xs font-medium text-slate-700 mb-1">
                    Entry Term *
                  </label>
                  <select
                    id="term"
                    name="term"
                    value={form.term}
                    onChange={(e) => setForm({ ...form, term: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    {terms.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="previous_school" className="block text-xs font-medium text-slate-700 mb-1">
                    Previous School Attended
                  </label>
                  <input
                    id="previous_school"
                    name="previous_school"
                    value={form.previous_school}
                    onChange={(e) => setForm({ ...form, previous_school: e.target.value })}
                    placeholder="Name of your previous primary or secondary school"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>
            </section>

            {/* Section 3: Parent / Guardian Information */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                  <Users className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Parent / Guardian Contact</h2>
                  <p className="text-xs text-slate-500">
                    The school will contact your parent or guardian regarding admission status.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="guardian_name" className="block text-xs font-medium text-slate-700 mb-1">
                    Guardian Full Name *
                  </label>
                  <input
                    id="guardian_name"
                    name="guardian_name"
                    value={form.guardian_name}
                    onChange={(e) => setForm({ ...form, guardian_name: e.target.value })}
                    placeholder="e.g. Mary Nakato"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <div>
                  <label htmlFor="guardian_phone" className="block text-xs font-medium text-slate-700 mb-1">
                    Guardian Phone Number *
                  </label>
                  <input
                    id="guardian_phone"
                    name="guardian_phone"
                    value={form.guardian_phone}
                    onChange={(e) => setForm({ ...form, guardian_phone: e.target.value })}
                    placeholder="+256 772 000000"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <div>
                  <label htmlFor="guardian_email" className="block text-xs font-medium text-slate-700 mb-1">
                    Guardian Email (Optional)
                  </label>
                  <input
                    id="guardian_email"
                    name="guardian_email"
                    type="email"
                    value={form.guardian_email}
                    onChange={(e) => setForm({ ...form, guardian_email: e.target.value })}
                    placeholder="guardian@example.com"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                <div>
                  <label htmlFor="guardian_relationship" className="block text-xs font-medium text-slate-700 mb-1">
                    Relationship *
                  </label>
                  <select
                    id="guardian_relationship"
                    name="guardian_relationship"
                    value={form.guardian_relationship}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        guardian_relationship: e.target.value as 'mother' | 'father' | 'guardian' | 'other',
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="mother">Mother</option>
                    <option value="father">Father</option>
                    <option value="guardian">Guardian</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>
            </section>

            {/* Section 4: Supporting Documents */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                  <FileText className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Supporting Documents</h2>
                  <p className="text-xs text-slate-500">
                    Upload school admission documents (PDF, JPG, PNG, WEBP, DOC, DOCX — max 5 MB per file).
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3.5 space-y-2">
                  <label htmlFor="doc_photo" className="block text-xs font-semibold text-slate-800">
                    Passport Photo
                  </label>
                  <input
                    id="doc_photo"
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp,image/*"
                    onChange={(e) => {
                      addDocuments('Passport Photo', e.target.files, true);
                      e.target.value = '';
                    }}
                    className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-blue-700 hover:file:bg-blue-100"
                  />
                </div>

                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3.5 space-y-2">
                  <label htmlFor="doc_birth_cert" className="block text-xs font-semibold text-slate-800">
                    Birth Certificate
                  </label>
                  <input
                    id="doc_birth_cert"
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.webp"
                    onChange={(e) => {
                      addDocuments('Birth Certificate', e.target.files, true);
                      e.target.value = '';
                    }}
                    className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-blue-700 hover:file:bg-blue-100"
                  />
                </div>

                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3.5 space-y-2">
                  <label htmlFor="doc_report" className="block text-xs font-semibold text-slate-800">
                    Previous School Report / Pass Slip (PLE / UCE)
                  </label>
                  <input
                    id="doc_report"
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
                    onChange={(e) => {
                      addDocuments('Previous Report / Pass Slip', e.target.files, true);
                      e.target.value = '';
                    }}
                    className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-blue-700 hover:file:bg-blue-100"
                  />
                </div>

                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3.5 space-y-2">
                  <label htmlFor="doc_other" className="block text-xs font-semibold text-slate-800">
                    Transfer Letter / Other Documents
                  </label>
                  <input
                    id="doc_other"
                    type="file"
                    multiple
                    accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
                    onChange={(e) => {
                      addDocuments('Supporting Document', e.target.files, false);
                      e.target.value = '';
                    }}
                    className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-blue-700 hover:file:bg-blue-100"
                  />
                </div>
              </div>

              {documents.length > 0 ? (
                <div className="space-y-2 pt-1">
                  <p className="text-xs font-semibold text-slate-700">
                    Attached Files ({documents.length}/10)
                  </p>
                  <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/60">
                    {documents.map((doc) => (
                      <li key={doc.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Upload className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-800 truncate">{doc.file.name}</p>
                            <p className="text-[11px] text-slate-500">
                              {doc.label} • {formatFileSize(doc.file.size)}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeDocument(doc.id)}
                          className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Remove file"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-xs text-slate-400">No documents attached yet.</p>
              )}
            </section>

            {/* Section 5: Additional Notes */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
              <label htmlFor="remarks" className="block text-sm font-semibold text-slate-900">
                Additional Notes / Special Information (Optional)
              </label>
              <textarea
                id="remarks"
                name="remarks"
                rows={3}
                value={form.remarks}
                onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                placeholder="Share any relevant medical notes, previous exam grades (e.g., PLE/UCE aggregate), or transfer details..."
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </section>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500">
                Fields marked with <span className="font-semibold text-slate-700">*</span> are required.
              </p>
              <button
                type="submit"
                disabled={submitting || loadingOptions}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50 transition-colors"
              >
                <Send className="h-4 w-4" />
                {submitting ? 'Submitting Application...' : 'Submit Admission Application'}
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
