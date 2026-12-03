# Deferred UX observations

These observations came from the first-impressions review and are intentionally deferred for v0.1:

- **Seeing what was saved:** After a save, the project page confirms success and shows the document count, but it does not preview the saved annotation. This is acceptable for now; revisit if users ask for it.
- **Distinguishing many documents:** Project rows show a text excerpt and a generic status. That may make a large list harder to scan, so revisit when projects commonly contain enough documents for this to matter.
- **Project-specific label editor (deferred):** `projects.schema` already supports custom label lists, so an editor would not require a database migration. The blocker is the product decision: is Tagflow sentiment-specific, a generic annotation tool, or both? Do not build the editor until that is answered; the answer determines whether labels should be free-form or constrained and locked at creation or editable later.
- **v0.1 feature-work pause:** Feature work is paused pending real-user or reviewer feedback. The gate for the next feature is the product decision: is Tagflow sentiment-specific or a generic annotation tool?
