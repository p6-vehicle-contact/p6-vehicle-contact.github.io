// What the organization form sends. The core rejects an empty parentId on update, so an edit sends the parent only
// when the person changed it; a rename alone never carries it (bug found in UAT 2026-12-10, "HTTP_403" on save).
export function organizationPayload(form, organization) {
  const name = form.name.trim()
  if (!organization) return { name, parentId: form.parentId }
  const payload = { organizationId: organization.organizationId, name }
  if (form.parentId !== (organization.parentId || '')) payload.parentId = form.parentId
  return payload
}
