import councilList from './councils.json'

/**
 * The single list of councils MyCouncil has a service pack for.
 * To add a council: add an entry to councils.json and a matching
 * public/data/councils/<id>.json pack. `npm run validate:data` checks both agree.
 */
export type CouncilEntry = {
  id: string
  /** Short name shown in the header chip. */
  name: string
  /** Name used when describing the service directory. */
  directoryName: string
  /** ONS GSS code for the administrative district returned by Postcodes.io. */
  gssCode: string
}

export const COUNCILS: readonly CouncilEntry[] = councilList

export function findCouncilById(id: string | null | undefined): CouncilEntry | undefined {
  return id ? COUNCILS.find((council) => council.id === id) : undefined
}

export function findCouncilByGssCode(code: string | null | undefined): CouncilEntry | undefined {
  return code ? COUNCILS.find((council) => council.gssCode === code) : undefined
}
