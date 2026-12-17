import { Link } from "react-router-dom";
import { PageTransition } from "../components/motion/PageTransition";
import { Button } from "../components/common/Button";

export const NotFoundPage = () => {
  return (
    <PageTransition className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center">
      <div className="max-w-md rounded-3xl border border-slate-200/80 bg-white p-8 shadow-sm">
        <span className="inline-flex rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-indigo-600 ring-1 ring-indigo-100">
          404
        </span>
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-content sm:text-3xl">Page not found</h1>
        <p className="mt-2 text-sm text-content-muted">
          The page you requested could not be found or may have been moved.
        </p>
        <Link to="/" className="mt-6 inline-block">
          <Button>Back to Dashboard</Button>
        </Link>
      </div>
    </PageTransition>
  );
};
