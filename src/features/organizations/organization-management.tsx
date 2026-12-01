"use client";

import { useId, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useWorkspaceReady } from "@/features/offers/use-workspace-ready";
import { cn } from "@/lib/utils";

import {
  createOrganization,
  createOrganizationOffice,
  inviteOrganizationMember,
  revokeOrganizationMember,
} from "./actions";

type Office = { id: string; name: string; address: string | null; is_default: boolean };
type Member = {
  id: string;
  user_id: string;
  role: "owner" | "admin" | "agent";
  profiles: { full_name?: string | null; email?: string } | Array<{ full_name?: string | null; email?: string }>;
};
type Invitation = { id: string; email: string; role: "admin" | "agent"; expires_at: string };
type Feedback = { tone: "success" | "error"; text: string } | null;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const fieldLabel = "grid gap-1 text-xs font-semibold text-muted-foreground";
const selectClass = "h-11 w-full rounded-md border border-input bg-panel px-3 text-base text-ink disabled:cursor-not-allowed disabled:opacity-50 lg:h-9 lg:text-sm";

// Feedback sits directly under the control that caused it, so a result is never off-screen on a phone.
function Notice({ feedback, id }: { feedback: Feedback; id?: string }) {
  if (!feedback) return null;
  return (
    <p
      id={id}
      role="status"
      className={cn(
        "mt-3 rounded-md border px-3 py-2 text-sm",
        feedback.tone === "success"
          ? "border-status-success-border bg-status-success-surface text-status-success-text"
          : "border-status-error-border bg-status-error-surface text-status-error-text",
      )}
    >
      {feedback.text}
    </p>
  );
}

export function OrganizationManagement({
  organization,
  offices,
  members,
  invitations,
}: {
  organization: { organizationName: string; role: "owner" | "admin" | "agent" } | null;
  offices: Office[];
  members: Member[];
  invitations: Invitation[];
}) {
  const ready = useWorkspaceReady();
  const ids = useId();
  const [createPending, startCreate] = useTransition();
  const [invitePending, startInvite] = useTransition();
  const [officePending, startOffice] = useTransition();
  const [revokePending, startRevoke] = useTransition();
  const pending = createPending || invitePending || officePending || revokePending;

  const [organizationName, setOrganizationName] = useState("");
  const [slug, setSlug] = useState("");
  const [createFeedback, setCreateFeedback] = useState<Feedback>(null);

  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"admin" | "agent">("agent");
  const [officeId, setOfficeId] = useState("");
  const [inviteFeedback, setInviteFeedback] = useState<Feedback>(null);
  const [inviteUrl, setInviteUrl] = useState("");
  const [copied, setCopied] = useState(false);

  const [officeName, setOfficeName] = useState("");
  const [officeAddress, setOfficeAddress] = useState("");
  const [officeFeedback, setOfficeFeedback] = useState<Feedback>(null);

  const [memberFeedback, setMemberFeedback] = useState<Feedback>(null);

  if (!organization) {
    const submitOrganization = () => {
      const name = organizationName.trim();
      if (name.length < 2) return setCreateFeedback({ tone: "error", text: "Enter an organization name of at least 2 characters." });
      if (!SLUG_PATTERN.test(slug)) return setCreateFeedback({ tone: "error", text: "Use lowercase letters, numbers and single hyphens for the URL slug, like “sandton-rentals”." });
      setCreateFeedback(null);
      startCreate(async () => {
        const result = await createOrganization({ name, slug });
        setCreateFeedback(result.success ? { tone: "success", text: "Organization created. Refreshing your workspace…" } : { tone: "error", text: result.error });
        if (result.success) window.location.reload();
      });
    };
    return (
      <fieldset disabled={!ready || pending} className="min-w-0 border-0 p-0">
        <section className="min-w-0 rounded-xl border border-border bg-panel p-5">
          <h2 className="text-lg font-semibold text-ink">Create an organization</h2>
          <p className="mt-1 text-sm text-muted-foreground">Your existing personal listings stay personal and remain visible in your dashboard.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className={fieldLabel}>Name<Input value={organizationName} onChange={(event) => { setOrganizationName(event.target.value); setCreateFeedback(null); }} /></label>
            <label className={fieldLabel}>URL slug<Input value={slug} onChange={(event) => { setSlug(event.target.value.toLowerCase().replaceAll(/[^a-z0-9-]/g, "-")); setCreateFeedback(null); }} /></label>
          </div>
          <Button className="mt-4" onClick={submitOrganization}>{createPending ? "Creating organization…" : "Create organization"}</Button>
          <Notice feedback={createFeedback} />
        </section>
      </fieldset>
    );
  }

  const canManage = organization.role !== "agent";
  const profileOf = (member: Member) => Array.isArray(member.profiles) ? member.profiles[0] : member.profiles;
  const emailError = inviteFeedback?.tone === "error" && !EMAIL_PATTERN.test(email.trim());
  const officeNameError = officeFeedback?.tone === "error" && !officeName.trim();

  const submitInvite = () => {
    const address = email.trim();
    if (!address) return setInviteFeedback({ tone: "error", text: "Enter the email address of the person you’re inviting." });
    if (!EMAIL_PATTERN.test(address)) return setInviteFeedback({ tone: "error", text: "Enter a full email address, like name@agency.co.za." });
    setInviteFeedback(null);
    setInviteUrl("");
    setCopied(false);
    startInvite(async () => {
      const result = await inviteOrganizationMember({ email: address, role, officeId: officeId || null });
      if (!result.success) {
        setInviteFeedback({ tone: "error", text: result.error });
        return;
      }
      setInviteUrl(result.data.inviteUrl);
      setEmail("");
      setInviteFeedback({ tone: "success", text: `Invitation ready for ${address}. Copy the link below and send it to them. It works once and expires in 7 days.` });
    });
  };

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
    } catch {
      setCopied(false);
      setInviteFeedback({ tone: "error", text: "Your browser blocked copying. Tap the link, select it all, and copy it manually." });
    }
  };

  const submitOffice = () => {
    const name = officeName.trim();
    if (!name) return setOfficeFeedback({ tone: "error", text: "Give the office a name, like “Sandton branch”." });
    setOfficeFeedback(null);
    startOffice(async () => {
      const result = await createOrganizationOffice({ name, address: officeAddress.trim() });
      if (!result.success) {
        setOfficeFeedback({ tone: "error", text: result.error });
        return;
      }
      setOfficeFeedback({ tone: "success", text: `${name} added. You can now assign invited agents to it.` });
      setOfficeName("");
      setOfficeAddress("");
    });
  };

  return (
    <fieldset disabled={!ready || pending} className="min-w-0 border-0 p-0">
      <div className="grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="min-w-0 rounded-xl border border-border bg-panel p-5">
          <h2 className="text-lg font-semibold text-ink">Members</h2>
          <p className="mt-1 text-sm text-muted-foreground">Agents only manage assigned listings. Admins can manage organization listings and imports.</p>
          <div className="mt-4 divide-y divide-border rounded-md border border-border">
            {members.map((member) => {
              const profile = profileOf(member);
              const canRevoke = member.role !== "owner" && (organization.role === "owner" || member.role === "agent");
              return (
                <div key={member.id} className="flex min-h-14 items-center gap-3 px-3 py-2">
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-ink">{profile?.full_name || profile?.email || "Member"}</p><p className="text-xs capitalize text-muted-foreground">{member.role}</p></div>
                  {canRevoke ? <Button size="sm" variant="outline" onClick={() => startRevoke(async () => {
                    const result = await revokeOrganizationMember(member.id);
                    setMemberFeedback(result.success ? { tone: "success", text: "Membership revoked. They no longer have access to this organization." } : { tone: "error", text: result.error });
                  })}>Revoke</Button> : null}
                </div>
              );
            })}
          </div>
          <Notice feedback={memberFeedback} />
          <div className="mt-5 border-t border-border pt-4">
            <h3 className="text-sm font-semibold text-ink">Invite a member</h3>
            <p className="mt-1 text-sm text-muted-foreground">We create a private sign-up link. Nothing is emailed: you send the link yourself.</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className={cn(fieldLabel, "sm:col-span-2")}>Email address
                <Input
                  type="email"
                  inputMode="email"
                  autoComplete="off"
                  value={email}
                  aria-invalid={emailError || undefined}
                  aria-describedby={emailError ? `${ids}-invite` : undefined}
                  onChange={(event) => { setEmail(event.target.value); if (inviteFeedback?.tone === "error") setInviteFeedback(null); }}
                  onKeyDown={(event) => { if (event.key === "Enter") submitInvite(); }}
                  placeholder="agent@example.com"
                />
              </label>
              <label className={fieldLabel}>Role
                <select value={role} onChange={(event) => setRole(event.target.value as "admin" | "agent")} className={selectClass}>
                  <option value="agent">Agent</option>
                  {organization.role === "owner" ? <option value="admin">Admin</option> : null}
                </select>
              </label>
              <label className={fieldLabel}>Office
                <select value={officeId} onChange={(event) => setOfficeId(event.target.value)} className={selectClass}>
                  <option value="">No office assignment</option>
                  {offices.map((office) => <option key={office.id} value={office.id}>{office.name}</option>)}
                </select>
              </label>
            </div>
            <Button className="mt-4 w-full sm:w-auto" onClick={submitInvite}>{invitePending ? "Creating invitation…" : "Create seven-day invitation"}</Button>
            <Notice feedback={inviteFeedback} id={`${ids}-invite`} />
            {inviteUrl ? (
              <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto]">
                <Input readOnly aria-label="Invitation link" value={inviteUrl} className="font-mono text-xs" onFocus={(event) => event.currentTarget.select()} />
                <Button variant="outline" onClick={copyInvite}>{copied ? "Link copied" : "Copy link"}</Button>
              </div>
            ) : null}
            {invitations.length ? <p className="mt-3 text-xs text-muted-foreground">{invitations.length} invitation{invitations.length === 1 ? "" : "s"} awaiting acceptance.</p> : null}
            {!canManage ? <p className="mt-3 text-xs text-muted-foreground">Only owners and admins can invite members.</p> : null}
          </div>
        </section>

        <section className="min-w-0 rounded-xl border border-border bg-panel p-5">
          <h2 className="text-lg font-semibold text-ink">Offices</h2>
          <p className="mt-1 text-sm text-muted-foreground">Offices are optional. Add one to group agents by branch when you invite them.</p>
          <div className="mt-4 divide-y divide-border rounded-md border border-border">
            {offices.length ? offices.map((office) => (
              <div key={office.id} className="px-3 py-3"><p className="text-sm font-semibold text-ink">{office.name}{office.is_default ? " · Default" : ""}</p><p className="text-xs text-muted-foreground">{office.address || "No address"}</p></div>
            )) : <p className="p-3 text-sm text-muted-foreground">No offices added yet.</p>}
          </div>
          <div className="mt-5 grid gap-3">
            <label className={fieldLabel}>Office name
              <Input
                value={officeName}
                aria-invalid={officeNameError || undefined}
                aria-describedby={officeNameError ? `${ids}-office` : undefined}
                onChange={(event) => { setOfficeName(event.target.value); if (officeFeedback) setOfficeFeedback(null); }}
                placeholder="Sandton branch"
              />
            </label>
            <label className={fieldLabel}>Address <span className="font-normal">(optional)</span>
              <Input value={officeAddress} onChange={(event) => setOfficeAddress(event.target.value)} placeholder="Street, suburb, city" />
            </label>
            <Button onClick={submitOffice}>{officePending ? "Adding office…" : "Add office"}</Button>
          </div>
          <Notice feedback={officeFeedback} id={`${ids}-office`} />
        </section>
      </div>
    </fieldset>
  );
}
