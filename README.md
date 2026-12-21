# @zealakit/ui-engine

![Zealakit UI Engine cover](https://github.com/zealakit/ui-engine/blob/main/assets/images/ui-engine-cover.jpg?raw=true)

[English](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.en-US.md) · [Tiếng Việt](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.vi-VN.md) · [中文](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.zh-CN.md) · [Русский](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.ru-RU.md) · [Español](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.es-ES.md) · [日本語](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.ja-JP.md) · [ລາວ](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.lo-LA.md) · [Français](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.fr-FR.md) · [Deutsch](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.de-DE.md)

Framework-agnostic kernel shared by Zealakit UI packages: one page-wide runtime that coordinates layer dismissal, focus scopes, scroll locking, and ids for every copy of the engine on the page. Zero runtime dependencies, no framework runtime, no styling.

Status: **`1.0.0` — stable release; SemVer-frozen public API and Protocol v1.**

> **Note**
> `@zealakit/ui-engine` is a framework-agnostic kernel and set of utilities for building overlays, menus, and other layered UI. It is not a component library: it ships no components, no CSS, and no framework adapters. Install it once per page; Zealakit packages use it as a peer dependency.

## Highlights

- **Page-wide runtime**: Shares one layer stack, focus scope stack, scroll-lock count, and id counter across duplicate installs or micro-frontends via `Symbol.for` protocol v1 keys.
- **Zero dependencies**: Framework-agnostic TypeScript with no framework runtime, no styling, and subpath entries (`/pointer`, `/keyboard`, `/position`, `/floating`, `/presence`, `/drag`, `/clipboard`).
- **Overlay & accessibility primitives**: Coordinates Escape/outside-press dismissal, focus trapping, inert/aria-hidden modal backgrounds, and live-region announcements.

## Quick Install

```bash
npm install @zealakit/ui-engine
```

## Guides & Specs

- [Integration Guide](https://github.com/zealakit/ui-engine/blob/main/docs/guide/guide.en-US.md)
- [Agent Skill](https://github.com/zealakit/ui-engine/blob/main/skills/ui-engine.md)
- [Technical Specs](https://github.com/zealakit/ui-engine/blob/main/docs/specs/README.md) ([Protocol v1](https://github.com/zealakit/ui-engine/blob/main/docs/specs/protocol-v1/protocol-v1.en-US.md), [Engine Spec](https://github.com/zealakit/ui-engine/blob/main/docs/specs/ui-engine-spec/ui-engine-spec.en-US.md), [Decisions](https://github.com/zealakit/ui-engine/blob/main/docs/specs/decisions/decisions.en-US.md), [BRD](https://github.com/zealakit/ui-engine/blob/main/docs/specs/brd/brd.en-US.md))
- [API Reports](https://github.com/zealakit/ui-engine/blob/main/etc/ui-engine.api.md)

---

### 👉 [Read full documentation](https://github.com/zealakit/ui-engine/blob/main/docs/overview/overview.en-US.md)

---

## License

MIT. See [LICENSE](https://github.com/zealakit/ui-engine/blob/main/LICENSE).
