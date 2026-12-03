# UX notes

## Annotation output

- **Verification:** CI verifies the project dataset and CSV download in Chromium Playwright. A frontend test verifies label counts and filtering across documents. The dataset, filter, and export screens have yet to receive a manual review.
- **Save time:** `saved_at` is the UTC time the document's annotation set was saved. Each span from that save shares the same timestamp.
- **Search:** Deferred until a larger project demonstrates a need for it.

Feature work for v0.1 is paused pending feedback from someone using the current tool. Watch how they review the dataset, whether the label filter matches how they group their work, and what they do with the CSV.

## Deferred UX observations

These observations came from the first-impressions review and are intentionally deferred for v0.1:

- **Distinguishing many documents:** Project rows show a text excerpt and a generic status. That may make a large list harder to scan, so revisit when projects commonly contain enough documents for this to matter.
- **Project-specific label editor (deferred):** `projects.schema` already supports custom label lists, so an editor would not require a database migration. The blocker is the product decision: is Tagflow sentiment-specific, a generic annotation tool, or both? Do not build the editor until that is answered; the answer determines whether labels should be free-form or constrained and locked at creation or editable later.
