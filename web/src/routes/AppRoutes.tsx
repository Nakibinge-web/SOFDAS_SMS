import { Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './ProtectedRoute';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { LoginPage } from '../pages/auth/LoginPage';
import { ForgotPasswordPage } from '../pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from '../pages/auth/ResetPasswordPage';
import { DashboardPage } from '../pages/dashboard/DashboardPage';
import { StudentsPage } from '../pages/students/StudentsPage';
import { StaffPage } from '../pages/staff/StaffPage';
import { EmployeesPage } from '../pages/employees/EmployeesPage';
import { AttendancePage } from '../pages/attendance/AttendancePage';
import { BiometricsPortalPage } from '../pages/biometrics/BiometricsPortalPage';
import { SubjectsPage } from '../pages/subjects/SubjectsPage';
import { ClassesPage } from '../pages/classes/ClassesPage';
import { AcademicYearsPage } from '../pages/academics/AcademicYearsPage';
import { AcademicCalendarPage } from '../pages/calendar/AcademicCalendarPage';
import { ExaminationsPage } from '../pages/examinations/ExaminationsPage';
import { GradingSystemPage } from '../pages/grading/GradingSystemPage';
import { TimetablesPage } from '../pages/timetables/TimetablesPage';
import { AdmissionsPage } from '../pages/admissions/AdmissionsPage';
import { AdmissionPortalPage } from '../pages/portal/AdmissionPortalPage';
import { ProfilePage } from '../pages/profile/ProfilePage';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/portal/admission" element={<AdmissionPortalPage />} />
      <Route
        path="/biometrics"
        element={
          <ProtectedRoute permissions={['biometrics.view', 'biometrics.manage', 'attendance.record']}>
            <BiometricsPortalPage />
          </ProtectedRoute>
        }
      />
      <Route path="/biometrics-portal" element={<Navigate to="/biometrics" replace />} />
      <Route path="/portal/biometrics" element={<Navigate to="/biometrics" replace />} />

      <Route
        element={
          <ProtectedRoute>
            <DashboardLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route
          path="/students"
          element={
            <ProtectedRoute permissions={['students.view']}>
              <StudentsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/staff"
          element={
            <ProtectedRoute permissions={['staff.view', 'teachers.view']}>
              <StaffPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/employees"
          element={
            <ProtectedRoute permissions={['employees.view', 'staff.view']}>
              <EmployeesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/attendance"
          element={
            <ProtectedRoute permissions={['attendance.view']}>
              <AttendancePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/subjects"
          element={
            <ProtectedRoute permissions={['subjects.view', 'academic.view']}>
              <SubjectsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/classes"
          element={
            <ProtectedRoute permissions={['classes.view', 'academic.view']}>
              <ClassesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/academic-years"
          element={
            <ProtectedRoute permissions={['academic.view', 'classes.view']}>
              <AcademicYearsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/academic-calendar"
          element={
            <ProtectedRoute permissions={['calendar.view', 'academic.view']}>
              <AcademicCalendarPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/examinations"
          element={
            <ProtectedRoute permissions={['exams.view', 'results.view', 'academic.view']}>
              <ExaminationsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/grading"
          element={
            <ProtectedRoute permissions={['grading.view', 'academic.view', 'classes.view']}>
              <GradingSystemPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/timetables"
          element={
            <ProtectedRoute permissions={['timetables.view', 'academic.view']}>
              <TimetablesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admissions"
          element={
            <ProtectedRoute permissions={['admissions.view']}>
              <AdmissionsPage />
            </ProtectedRoute>
          }
        />
        <Route path="/profile" element={<ProfilePage />} />
      </Route>

      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
