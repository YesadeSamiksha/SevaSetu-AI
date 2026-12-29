"use client";

import { AuthGuard } from "@/components/auth/AuthGuard";
import { EmployeeInboxWorkspace } from "@/components/employee/inbox/EmployeeInboxWorkspace";

export default function EmployeeDashboardPage() {
  return (
    <AuthGuard requiredRole="employee">
      {(authUser) => <EmployeeInboxWorkspace initialUser={authUser} />}
    </AuthGuard>
  );
}
