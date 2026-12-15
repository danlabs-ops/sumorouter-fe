/**
 * The account's name for display. An account can be created without one (the backend stores an empty string, and a
 * stray space or a missing value is possible too), so every place that shows a name goes through here and falls back to
 * the email when this is empty.
 */
export const nameOf = (me?: { name?: string | null } | null): string => (me?.name ?? '').trim()

/** The first word of the name, for greetings; empty when there is no name. */
export const firstNameOf = (me?: { name?: string | null } | null): string => nameOf(me).split(/\s+/)[0] ?? ''
