import { useState } from 'react'
import {
  buildEmailSubject,
  buildMailto,
  buildReportText,
  checklistFor,
  contactMethod,
  missingRequiredFields,
  primaryPhone,
  telHref,
  type Contact,
  type Draft,
  type ReportableService,
} from './reportRoute'

export type Service = ReportableService & {
  category: string
  aliases: string[]
  serviceLabel: string
  guidance: string
  sourceUrls: string[]
  status: string
  confidence: string
  responsibility?: { authorityType: string; authorityName: string; status: 'verified' | 'conditional' | 'unknown'; notes: string; sourceUrls: string[] }
}

const emptyDraft: Draft = { location: '', description: '', when: '', extra: '' }

function draftStorageKey(serviceId: string) {
  return `mycouncil-draft-${serviceId}`
}

function persistDraft(serviceId: string, draft: Draft) {
  try {
    const hasContent = Object.values(draft).some((value) => value.trim())
    // Only keep drafts the resident has actually started, so opening a service leaves nothing behind.
    if (hasContent) localStorage.setItem(draftStorageKey(serviceId), JSON.stringify(draft))
    else localStorage.removeItem(draftStorageKey(serviceId))
    window.dispatchEvent(new Event('mycouncil-storage-change'))
  } catch {
    // Storage is optional; the report can still be prepared in this session.
  }
}

function loadDraft(serviceId: string): Draft {
  try {
    const saved = localStorage.getItem(draftStorageKey(serviceId))
    return saved ? { ...emptyDraft, ...JSON.parse(saved) as Partial<Draft> } : emptyDraft
  } catch {
    return emptyDraft
  }
}

function PhoneLink({ contact, className }: { contact: Contact; className?: string }) {
  return <a className={className} href={telHref(contact.number)}>
    <span>{contact.label}</span>
    <strong>{contact.number}</strong>
    {contact.hours && <small>{contact.hours}</small>}
  </a>
}

function Checklist({ service, heading }: { service: Service; heading: string }) {
  return <section className="report-checklist" aria-labelledby="checklist-heading">
    <h3 id="checklist-heading">{heading}</h3>
    <ul>{checklistFor(service).map((item) => <li key={item}>{item}</li>)}</ul>
  </section>
}

function OtherRoutes({ service, skipUrl }: { service: Service; skipUrl?: string }) {
  const routes = (service.route.additionalRoutes ?? []).filter((route) => route.url !== skipUrl)
  if (!routes.length) return null
  return <div className="report-other-routes">
    <span>Other ways to contact the council</span>
    {routes.map((route) => <a key={route.url} href={route.url} target={route.url.startsWith('tel:') ? undefined : '_blank'} rel="noreferrer">{route.label}{route.url.startsWith('tel:') ? '' : ' ↗'}</a>)}
  </div>
}

type Props = { service: Service; councilName: string; onClose: () => void }

/**
 * One service's reporting panel. Email routes get a short form that becomes
 * a ready-to-send email. Phone and web routes get a checklist instead, since
 * anything typed here would have to be typed again on the call or the
 * council's own form.
 */
export default function ReportPanel({ service, councilName, onClose }: Props) {
  const [draft, setDraft] = useState<Draft>(() => loadDraft(service.id))
  const [copied, setCopied] = useState<'' | 'text' | 'address'>('')
  const [attempted, setAttempted] = useState(false)
  const method = contactMethod(service)
  const { route } = service
  const phone = primaryPhone(service)

  function updateDraft(field: keyof Draft, value: string) {
    const next = { ...draft, [field]: value }
    setDraft(next)
    persistDraft(service.id, next)
  }

  async function copy(text: string, what: 'text' | 'address') {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(what)
      window.setTimeout(() => setCopied(''), 2200)
    } catch {
      setCopied('')
      window.prompt(what === 'text' ? 'Copy your report text:' : 'Copy the email address:', text)
    }
  }

  const reportText = buildReportText(service.title, draft, { councilName })
  const missing = missingRequiredFields(draft)
  const email = route.emailTo
    ? buildMailto(route.emailTo, buildEmailSubject(service.title, draft), reportText)
    : null

  return (
    <section className="report-panel" role="dialog" aria-modal="true" aria-labelledby="report-title">
      <div className="panel-top"><button className="back-button" onClick={onClose}>← Back to services</button><button className="close-button" onClick={onClose} aria-label="Close">×</button></div>
      <p className="eyebrow">{service.serviceLabel.toUpperCase()}</p>
      <h2 id="report-title">{service.title}</h2>
      <p className="guidance">{service.guidance}</p>

      {service.responsibility && <section className={`responsibility-panel responsibility-${service.responsibility.status}`} aria-label="Who is responsible for this service?"><div className="responsibility-heading"><span>WHO HANDLES THIS?</span><strong>{service.responsibility.authorityName}</strong></div><p>{service.responsibility.notes}</p><span className="responsibility-status">{service.responsibility.status === 'verified' ? 'Responsibility checked against official guidance' : service.responsibility.status === 'conditional' ? 'Depends on location, asset ownership or land management' : 'Responsibility not yet confirmed'}</span></section>}

      {route.urgent && <section className="report-urgent" aria-labelledby="urgent-heading">
        <h3 id="urgent-heading">If it’s dangerous, call instead</h3>
        <p>{route.urgent.when}</p>
        <div className="report-urgent-numbers">{route.urgent.contacts.map((contact) => <PhoneLink key={contact.number} contact={contact} />)}</div>
      </section>}

      {method === 'email' && email && route.emailTo && <>
        <div className="report-method"><span className="route-label">HOW TO REPORT · EMAIL</span><strong>{route.actionLabel ?? 'Email the council team'}</strong><span className="route-email">{route.emailTo}</span></div>
        <div className="form-heading"><h3>Your report</h3><span>Saved on this device</span></div>
        <label className="field-label">Where is the issue? <span>Required</span><input value={draft.location} onChange={(e) => updateDraft('location', e.target.value)} placeholder="Street, nearby landmark or postcode" aria-invalid={attempted && !draft.location.trim()} /></label>
        <label className="field-label">When did you notice it?<input value={draft.when} onChange={(e) => updateDraft('when', e.target.value)} placeholder="e.g. This morning, or 12 June" /></label>
        <label className="field-label">Describe what happened <span>Required</span><textarea value={draft.description} onChange={(e) => updateDraft('description', e.target.value)} rows={4} placeholder="Explain what you saw, where it is, and why it needs attention…" aria-invalid={attempted && !draft.description.trim()} /></label>
        <label className="field-label">Anything else the council should know?<textarea value={draft.extra} onChange={(e) => updateDraft('extra', e.target.value)} rows={3} placeholder="Optional details, hazards, access issues…" /></label>
        <div className="report-preview"><div className="preview-head"><strong>Your email</strong><span>Preview</span></div><pre>{reportText}</pre></div>

        {missing.length > 0
          ? <>
            <button type="button" className="primary-button primary-button-waiting" onClick={() => setAttempted(true)} aria-describedby="report-missing">Open the email <span>↗</span></button>
            <p id="report-missing" className={`report-missing${attempted ? ' report-missing-shown' : ''}`} role={attempted ? 'alert' : undefined}>Add {missing.join(' and ')} first.</p>
          </>
          : email.tooLong
            ? <div className="report-too-long" role="status">
              <p><strong>This report is too long to open in some email apps.</strong> Copy the text, then paste it into a new email to {route.emailTo}.</p>
              <div><button type="button" className="copy-button" onClick={() => copy(reportText, 'text')}>{copied === 'text' ? 'Copied ✓' : 'Copy report text'}</button><button type="button" className="copy-button" onClick={() => copy(route.emailTo!, 'address')}>{copied === 'address' ? 'Copied ✓' : 'Copy email address'}</button></div>
            </div>
            : <a className="primary-button" href={email.url}>Open the email <span>↗</span></a>}
        {missing.length === 0 && !email.tooLong && <p className="report-next-step">Your email app opens with everything filled in. Check it, add any photos, then press Send.</p>}

        <details className="report-no-mail-app">
          <summary>No email app on this device?</summary>
          <p>Copy the address and your report, then paste them into whichever email service you use.</p>
          <div><button type="button" className="copy-button" onClick={() => copy(route.emailTo!, 'address')}>{copied === 'address' ? 'Copied ✓' : `Copy ${route.emailTo}`}</button><button type="button" className="copy-button" onClick={() => copy(reportText, 'text')}>{copied === 'text' ? 'Copied ✓' : 'Copy report text'}</button></div>
        </details>
        {phone && <div className="report-other-routes"><span>Rather call?</span><PhoneLink contact={phone} className="report-inline-phone" /></div>}
        <OtherRoutes service={service} skipUrl={phone ? telHref(phone.number) : undefined} />
        <p className="privacy-note">Your draft is stored only in this browser on this device. MyCouncil never sends it anywhere: you send the email yourself, from your own email app.</p>
        <button className="delete-draft" onClick={() => { setDraft(emptyDraft); persistDraft(service.id, emptyDraft); setAttempted(false) }}>Clear this saved draft</button>
      </>}

      {method === 'phone' && <>
        <div className="report-method"><span className="route-label">HOW TO REPORT · PHONE</span><strong>Call the council</strong></div>
        {phone && <PhoneLink contact={phone} className="report-call" />}
        <Checklist service={service} heading="Before you call, have ready" />
        {!route.url.startsWith('tel:') && route.type !== 'official_guidance' && <div className="report-other-routes"><span>Rather report online?</span><a href={route.url} target="_blank" rel="noreferrer">{route.actionLabel ?? 'Use the council’s online form'} ↗</a></div>}
        <OtherRoutes service={service} skipUrl={phone ? telHref(phone.number) : undefined} />
      </>}

      {method === 'web' && <>
        <div className="report-method"><span className="route-label">HOW TO REPORT · COUNCIL WEBSITE</span><strong>{councilName} takes these reports through its own website.</strong></div>
        <Checklist service={service} heading="Before you start, have ready" />
        <a className="primary-button" href={route.url} target="_blank" rel="noreferrer">{route.actionLabel ?? 'Continue to the council’s website'} <span>↗</span></a>
        {(route.type === 'council_report_hub' || route.type === 'council_service_page') && <p className="report-next-step">This opens the council’s page for this service. Choose the option that matches your issue.</p>}
        {route.type === 'portal' && <p className="report-next-step">You may need to sign in or create an account with the council.</p>}
        <OtherRoutes service={service} />
      </>}

      {method === 'info' && <>
        <div className="report-method"><span className="route-label">OFFICIAL INFORMATION</span><strong>{route.actionLabel ?? 'Official council information'}</strong></div>
        <a className="primary-button" href={route.url} target="_blank" rel="noreferrer">{route.actionLabel ?? 'Open the council’s page'} <span>↗</span></a>
        <OtherRoutes service={service} />
      </>}
    </section>
  )
}
