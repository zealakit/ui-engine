---
"@zealakit/ui-engine": patch
---

Isolate throwing application handlers and subscribers: one failing layer handler, layer
subscriber, modality subscriber, or shared-hub listener no longer stops the others, and a
`release()` still finishes its state changes.
