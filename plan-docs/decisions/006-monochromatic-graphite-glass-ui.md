# ADR-006: Monochromatic Graphite Glass & Minimalist UI Design Language

> **Status:** Accepted  
> **Date:** 2026-11-24  
> **Deciders:** Ayush Raj (`ayushcmd`), Coding Agent  
> **Technical Scope:** Frontend Design System, UI Styling & Brand Identity

---

## 1. Context & Problem Statement
AyushLM serves as the centralized digital representative for Ayush Raj. The visual user interface must represent engineering precision, architectural restraint, and modern elegance.  
Common AI interfaces fall into two traps:
- Generic template look (plain white Bootstrap/Tailwind cards with no brand identity).
- Overly flashy aesthetic (neon rainbow gradients, excessive glowing animations, distracting particle backgrounds).

---

## 2. Decision
We adopt a **70% Graphite Glass and 30% Minimalist Design System**:
1. **Graphite Glass (70%):** Monochromatic black/obsidian palette (`#101010` base, `#1C1C1E` surface, `#303030` glass) layered with subtle backdrop blur ($12\text{--}24\text{ px}$) and thin translucent borders (`rgba(255, 255, 255, 0.08)`).
2. **Minimalist Restraint (30%):** Zero rainbow gradients. High negative space, deliberate padding, and clear typographic hierarchy.
3. **Typography:** Standardized on **Inter / Geist** for high-legibility UI prose and **JetBrains Mono** for code and technical identifiers.
4. **Icons:** Exclusively Lucide React outline icons for visual consistency.
5. **Branding Assets:** Preserves the official animated video intro (`intro.mp4`, `intro.webm`), webp logo, and gradient wordmark from `asset/public/branding/`.

---

## 3. Consequences

### Positive
- **Cohesive Identity:** Instantly recognizable as a sophisticated personal AI platform.
- **Visual Comfort:** Dark graphite reduces eye fatigue during extended interaction.
- **Fast Rendering:** Pure CSS backdrop filters and SVG outline icons add near-zero bundle weight compared to heavy component frameworks.

### Negative / Trade-offs
- Low-end mobile devices with legacy GPU drivers may struggle with heavy backdrop blur; CSS fallback (`background-color: #1C1C1E`) ensures graceful degradation.
