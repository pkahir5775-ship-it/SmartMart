import { Link } from "react-router-dom";
import { Layers } from "lucide-react";
import { useRoleAccess } from "../../hooks/useRoleAccess";
import { PageTransition } from "../../components/motion/PageTransition";
import { AnimatedCard } from "../../components/motion/AnimatedCard";
import { PageBanner } from "../../components/common/PageHeader";
import { Badge } from "../../components/common/Badge";
import { Button } from "../../components/common/Button";

export const ModulePlaceholderPage = ({ title, description, icon: Icon = Layers }) => {
  const { isAdmin } = useRoleAccess();

  return (
    <PageTransition>
      <div className="mx-auto w-full max-w-5xl space-y-5">
        <PageBanner
          title={title}
          subtitle={description}
          actions={<Badge tone="neutral">Upcoming Phase</Badge>}
        />

        <AnimatedCard className="flex flex-col items-center justify-center py-12 text-center">
          <div className="mb-4 rounded-card bg-primary-50 p-4 text-primary-700 ring-1 ring-primary-100">
            <Icon className="h-8 w-8" />
          </div>
          <h2 className="text-lg font-semibold text-content">
            {title} module is scheduled for an upcoming phase
          </h2>
          <p className="mt-1.5 max-w-md text-sm text-content-muted">
            Navigation and route protection are wired cleanly so this module plugs directly
            into the existing SmartMart layout without restructuring.
          </p>
          <Link to={isAdmin ? "/dashboard" : "/"} className="mt-6">
            <Button variant="outline">
              {isAdmin ? "Back to Dashboard" : "Back to Home"}
            </Button>
          </Link>
        </AnimatedCard>
      </div>
    </PageTransition>
  );
};
