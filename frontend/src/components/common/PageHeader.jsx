export const PageHeader = ({ title, subtitle, actions, className = "mb-5" }) => {
  return (
    <div className={`flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between ${className}`}>
      <div className="min-w-0">
        <h1 className="break-words text-xl font-bold tracking-[-0.02em] text-content sm:text-[1.625rem] sm:leading-tight">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1 text-xs leading-relaxed text-content-muted sm:text-sm">
            {subtitle}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
          {actions}
        </div>
      )}
    </div>
  );
};

export const PageBanner = ({ title, subtitle, actions, children, className = "" }) => {
  return (
    <section
      className={`sm-surface-banner p-4 sm:p-6 ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full bg-primary-100/45 blur-3xl"
      />
      <div className="relative">
        <PageHeader title={title} subtitle={subtitle} actions={actions} className="mb-0" />
        {children}
      </div>
    </section>
  );
};
