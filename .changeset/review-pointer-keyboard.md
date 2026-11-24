---
"@zealakit/ui-engine": patch
---

Long press now drops its click suppressor after 400 ms (or on the next press) instead of swallowing
a later click, and its window scroll listener exists only while a press is pending.
`createRovingFocus` warns when the container is missing and attaches its listeners after a later
`refresh()`; typeahead normalizes each examined item at most once per key press.
