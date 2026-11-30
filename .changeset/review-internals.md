---
"@zealakit/ui-engine": patch
---

Internal hardening: layer regions are resolved once per event, descendant lookup is linear,
modality input resets share one timer, cross-realm Sets and listener records are accepted only
when method shapes match, and a single `isImeComposing` helper is used by Escape and typeahead.
No public API change.
