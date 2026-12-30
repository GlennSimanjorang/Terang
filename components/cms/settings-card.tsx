import type { ReactNode } from "react";
import { useLanguage } from "./core";
import { fieldIssue } from "./content-fields";
import { Icon } from "./icons";

export function SettingsCard({ title, description, icon, count, children }: {
  title: string; description: string; icon: string; count?: string; children: ReactNode;
}) {
  return <section className="cms-settings-card">
    <header>
      <span className="cms-settings-icon"><Icon path={icon} size={17} /></span>
      <div><h2>{title} {count !== undefined && <span className="cms-settings-count">{count}</span>}</h2><p>{description}</p></div>
    </header>
    {children}
  </section>;
}

export function SettingField({ label, name, idPrefix = "cms-settings", help, error, children }: {
  label: string; name: string; idPrefix?: string; help?: string; error: unknown;
  children: (attributes: { id: string; name: string; "aria-invalid"?: true; "aria-describedby"?: string }) => ReactNode;
}) {
  const { t } = useLanguage();
  const id = idPrefix + "-" + name;
  const issue = fieldIssue(error, name);
  const describedBy = [help && id + "-help", issue && id + "-error"].filter(Boolean).join(" ") || undefined;
  return <div className="cms-settings-field">
    <label htmlFor={id}>{label}</label>
    {children({ id, name, "aria-invalid": issue ? true : undefined, "aria-describedby": describedBy })}
    {help && <small id={id + "-help"}>{help}</small>}
    {issue && <small className="cms-field-issue" id={id + "-error"}>{t(issue.message, "Review this value.")}</small>}
  </div>;
}
