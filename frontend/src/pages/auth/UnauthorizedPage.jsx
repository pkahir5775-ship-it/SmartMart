import { Link } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { useAuthStore } from "../../store/useAuthStore";
import { PageTransition } from "../../components/motion/PageTransition";
import { Button } from "../../components/common/Button";

export const UnauthorizedPage = () => {
  const user = useAuthStore((state) => state.user);

  return (
    <PageTransition className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center">
      <div className="w-full max-w-md rounded-panel border border-outline bg-surface p-6 shadow-card sm:p-8">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-card bg-danger-50 text-danger-600 ring-1 ring-danger-200/80">
          <ShieldAlert className="h-7 w-7" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-content">Access Denied</h1>
        <p className="mt-2 text-sm text-content-muted">
          Your current role ({user?.role || "Guest"}) does not have permission to view this page.
        </p>
        <Link to="/" className="mt-6 inline-block">
          <Button>Return to Dashboard</Button>
        </Link>
      </div>
    </PageTransition>
  );
};
