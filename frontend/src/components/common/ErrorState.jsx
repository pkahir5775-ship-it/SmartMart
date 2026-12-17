import { AlertTriangle } from "lucide-react";
import { Button } from "./Button";

export const ErrorState = ({ message = "Something went wrong.", onRetry }) => {
  return (
    <div role="alert" className="flex flex-col items-center justify-center rounded-card border border-danger-200 bg-danger-50 px-6 py-8 text-center">
      <div aria-hidden="true" className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-control bg-danger-100 text-danger-700">
        <AlertTriangle className="h-5 w-5" />
      </div>
      <p className="text-sm font-medium text-danger-800">{message}</p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry} className="mt-4">
          Try again
        </Button>
      )}
    </div>
  );
};
