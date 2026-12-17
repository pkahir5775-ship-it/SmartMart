export const PageHeader = ({ title, subtitle, actions, className = "mb-5" }) => {
  return (
    <div className={`flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between ${className}`}>
      <div className="min-w-0">
        <h1 className="text-xl font-bold tracking-tight text-content sm:text-2xl">
          {title}
        </h1>
        {subtitle && <p className="mt-1 text-xs leading-relaxed text-content-muted sm:text-sm">{subtitle}</p>}
      </div>
      {actions && <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto sm:justify-end">{actions}</div>}
    </div>
  );
};

export const PageBanner = ({ title, subtitle, actions, children, className = "" }) => {
  return (
    <section
      className={`rounded-panel border border-outline bg-surface p-4 shadow-card sm:p-6 ${className}`}
    >
      <PageHeader title={title} subtitle={subtitle} actions={actions} className="mb-0" />
      {children}
    </section>
  );
};
