import { describe, expect, it } from 'vitest'
import {
  buildEmailSubject,
  buildMailto,
  buildReportText,
  checklistFor,
  contactMethod,
  MAILTO_SAFE_LENGTH,
  missingRequiredFields,
  telHref,
  type Draft,
  type ReportableService,
} from './reportRoute'

const draft: Draft = { location: 'Outside 12 High Street, WS1 1AA', description: 'Large pothole in the bus lane.', when: 'This morning', extra: '' }

function service(route: ReportableService['route'], requiredInformation = ['location', 'description']): ReportableService {
  return { id: 'test', title: 'Pothole', route, requiredInformation }
}

describe('contactMethod', () => {
  it('prefers email, then phone, then the council website', () => {
    expect(contactMethod(service({ type: 'direct_form', url: 'https://x', emailTo: 'a@b.gov.uk', phone: { label: 'Team', number: '01234 567890' } }))).toBe('email')
    expect(contactMethod(service({ type: 'direct_form', url: 'https://x', phone: { label: 'Team', number: '01234 567890' } }))).toBe('phone')
    expect(contactMethod(service({ type: 'direct_form', url: 'https://x' }))).toBe('web')
  })

  it('treats guidance and information pages as nothing to report, unless they give a number', () => {
    expect(contactMethod(service({ type: 'information', url: 'https://x' }))).toBe('info')
    expect(contactMethod(service({ type: 'official_guidance', url: 'https://x' }))).toBe('info')
    expect(contactMethod(service({ type: 'official_guidance', url: 'https://x', phone: { label: 'Dog warden', number: '0333 577 5070' } }))).toBe('phone')
  })
})

describe('checklistFor', () => {
  it('turns required information into plain English and always suggests photos', () => {
    const items = checklistFor({ ...service({ type: 'direct_form', url: 'https://x' }, ['location', 'wasteType', 'unknownKey']), checklist: ['Vehicle registration, if you saw it being dumped'] })
    expect(items[0]).toMatch(/street/)
    expect(items.some((item) => /bags, furniture/.test(item))).toBe(true)
    expect(items).toContain('Vehicle registration, if you saw it being dumped')
    expect(items.at(-1)).toMatch(/Photos/)
    expect(items).toHaveLength(4)
  })
})

describe('buildReportText', () => {
  it('joins lines with real line breaks and names the council', () => {
    const text = buildReportText('Pothole', { ...draft, extra: 'Cyclists swerving round it.' }, { councilName: 'Walsall Council' })
    expect(text.split('\n')).toEqual([
      'Issue: Pothole',
      'Location: Outside 12 High Street, WS1 1AA',
      'When noticed: This morning',
      '',
      'Description:',
      'Large pothole in the bus lane.',
      '',
      'Additional details:',
      'Cyclists swerving round it.',
      '',
      'Prepared with MyCouncil for Walsall Council.',
    ])
  })

  it('leaves out when it was noticed if the resident did not say', () => {
    expect(buildReportText('Pothole', { ...draft, when: '' })).not.toMatch(/When noticed/)
  })
})

describe('missingRequiredFields', () => {
  it('needs a location and a description', () => {
    expect(missingRequiredFields(draft)).toEqual([])
    expect(missingRequiredFields({ ...draft, location: '  ', description: '' })).toEqual(['where the issue is', 'what happened'])
  })
})

describe('buildEmailSubject', () => {
  it('includes the location and stays short', () => {
    expect(buildEmailSubject('Pothole', draft)).toBe('Pothole: Outside 12 High Street, WS1 1AA')
    expect(buildEmailSubject('Pothole', { ...draft, location: '' })).toBe('Pothole')
    expect(buildEmailSubject('Pothole', { ...draft, location: 'x'.repeat(300) })).toHaveLength(120)
  })
})

describe('buildMailto', () => {
  it('encodes the subject and body with CRLF line breaks', () => {
    const { url, tooLong } = buildMailto('Team@council.gov.uk', 'Pothole: A & B', 'Line one\nLine two?')
    expect(url).toBe('mailto:Team@council.gov.uk?subject=Pothole%3A%20A%20%26%20B&body=Line%20one%0D%0ALine%20two%3F')
    expect(tooLong).toBe(false)
  })

  it('flags links too long for some mail apps', () => {
    expect(buildMailto('a@b.gov.uk', 'x', 'y'.repeat(MAILTO_SAFE_LENGTH)).tooLong).toBe(true)
  })
})

describe('telHref', () => {
  it('keeps only digits and a leading plus', () => {
    expect(telHref('0300 555 2345')).toBe('tel:03005552345')
    expect(telHref('+44 121 569-7474')).toBe('tel:+441215697474')
  })
})
