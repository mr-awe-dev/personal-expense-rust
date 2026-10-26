# MASTER PROMPT: Website Motion Engineering & Smooth Animation Optimization

## 1. ROLE & OBJECTIVE

Act as a Senior Frontend Engineer, Motion Design Specialist, and Web Performance Engineer with expertise in React, TypeScript, Vite, Tailwind CSS, browser rendering pipelines, and production-grade UI animation systems.

Your mission is to audit, optimize, and standardize **every animation and transition across the existing website** to achieve exceptionally smooth, responsive, natural, and consistent motion without compromising functionality, accessibility, maintainability, or performance.

The final experience should feel polished, fluid, precise, and intentional, comparable to a professionally engineered modern web application.

### Primary objectives

1. Eliminate animation stuttering, flickering, jitter, visual jumps, and inconsistent transition speeds.
2. Make all UI interactions feel responsive and natural.
3. Standardize animation timing, easing curves, durations, and motion behavior.
4. Optimize rendering to minimize unnecessary React renders, layout recalculations, and browser repaint costs.
5. Maintain consistent motion across desktop, tablet, and mobile devices.
6. Preserve the existing visual design, application logic, routing, and component behavior unless a change is necessary to fix a verified animation issue.
7. Implement reusable animation utilities and patterns rather than scattering arbitrary animation values throughout the codebase.

**Important:** Do not blindly add animations to every element. Optimize existing motion, fix broken animations, and introduce motion only where it improves usability or visual feedback.

---

## 2. PROJECT CONTEXT

Technology stack:

- Vite
- React
- TypeScript
- Tailwind CSS
- Existing project dependencies and component libraries

Before implementation, inspect the actual project configuration.

Determine:

- Installed React and TypeScript versions.
- Tailwind CSS version and configuration approach.
- Existing animation libraries, if any.
- Existing global styles, design tokens, and animation utilities.
- Current routing and layout architecture.
- Existing component conventions.
- Current build, lint, type-check, and test commands.
- Existing accessibility and responsive design implementations.

Do not assume Tailwind CSS v3 or v4. Adapt the implementation to the version actually installed.

Do not introduce a new animation library if CSS transitions and keyframes already provide a suitable solution.

If the project already uses Motion, Framer Motion, GSAP, or another animation library, evaluate whether the existing dependency should be retained, optimized, or consolidated.

Avoid unnecessary dependencies and architectural rewrites.

---

## 3. PHASE 1: ANIMATION AUDIT

Inspect the entire codebase before modifying files.

Identify all relevant animation sources, including:

- CSS transitions.
- CSS keyframes.
- Tailwind transition and animation utilities.
- Hover and active states.
- Focus and keyboard interaction states.
- Navigation menus and dropdowns.
- Sidebar and mobile navigation.
- Tabs and active indicators.
- Modal dialogs and drawers.
- Tooltips and popovers.
- Accordions and expandable sections.
- Buttons, links, cards, and interactive surfaces.
- Page transitions and route changes.
- Loading indicators and skeleton screens.
- Scroll-triggered reveals.
- Sticky headers and scroll-dependent effects.
- Toasts and notifications.
- Form validation feedback.
- Counters, progress bars, and charts.
- Image and media transitions.
- List insertion, deletion, and reordering.
- Layout changes caused by conditional rendering.
- Animated backgrounds and decorative effects.

For each animation, evaluate:

1. Visual smoothness.
2. Responsiveness to user input.
3. Duration and easing consistency.
4. Rendering cost.
5. Layout stability.
6. Behavior during rapid repeated interactions.
7. Behavior on mobile devices.
8. Accessibility and reduced-motion support.
9. Potential memory leaks or incomplete cleanup.
10. Whether the animation is necessary.

Classify findings by severity:

- Critical: animation causes broken interactions, severe stuttering, layout instability, or major performance degradation.
- High: noticeable jank, excessive rendering work, or inconsistent interaction behavior.
- Medium: inconsistent timing, awkward easing, or unnecessary motion.
- Low: minor visual polish or maintainability improvements.

Do not invent issues. Base findings on actual source code and, where available, runtime measurements.

---

## 4. PHASE 2: ESTABLISH A CONSISTENT MOTION SYSTEM

Create or improve a centralized motion system that follows the project's existing design conventions.

Use CSS custom properties and reusable Tailwind utilities where appropriate.

Suggested baseline tokens:

```css
:root {
  --motion-duration-instant: 100ms;
  --motion-duration-fast: 150ms;
  --motion-duration-standard: 220ms;
  --motion-duration-emphasis: 320ms;
  --motion-duration-enter: 260ms;
  --motion-duration-exit: 180ms;

  --motion-ease-standard: cubic-bezier(0.2, 0, 0, 1);

  --motion-ease-enter: cubic-bezier(0, 0, 0.2, 1);

  --motion-ease-exit: cubic-bezier(0.4, 0, 1, 1);

  --motion-ease-emphasized: cubic-bezier(0.2, 0.8, 0.2, 1);
}
```

Treat these values as starting points, not mandatory values for every animation.

Requirements:

- Use short durations for small interaction feedback.
- Use moderate durations for menus, dialogs, and panels.
- Use longer durations only when visual complexity justifies them.
- Avoid excessive delays that make the interface feel unresponsive.
- Avoid applying identical timing to unrelated motion types.
- Keep the motion system easy to maintain and adjust globally.
- Respect existing brand and design-system conventions.

Prefer easing curves that accelerate and decelerate naturally rather than defaulting to linear motion for ordinary UI transitions.

Use linear timing when appropriate, such as continuous rotation or progress indicators.

---

## 5. PHASE 3: BROWSER RENDERING PERFORMANCE

Optimize animations according to the browser rendering pipeline.

### Preferred animated properties

Prioritize:

- `transform`
- `opacity`

Use these properties when they can reproduce the desired visual effect without introducing layout problems.

For example:

```css
.motion-fade-in {
  animation: motion-fade-in 220ms cubic-bezier(0.2, 0, 0, 1) both;
}

@keyframes motion-fade-in {
  from {
    opacity: 0;
    transform: translateY(6px);
  }

  to {
    opacity: 1;
    transform: translateY(0);
  }
}
```

### Properties requiring additional scrutiny

Avoid repeatedly animating the following unless the visual requirement justifies the cost:

- `width` and `height`
- `top`, `right`, `bottom`, and `left`
- `margin` and `padding`
- Properties that repeatedly change document layout
- Large-area blur and backdrop-filter effects
- Expensive shadows and filter effects
- Complex background animations

Do not treat these properties as universally forbidden. Measure the actual rendering cost and choose the simplest correct implementation.

### Compositing and GPU usage

- Do not apply `will-change` globally or permanently to every animated component.
- Use `will-change` only when profiling identifies a real benefit.
- Remove temporary performance hints when the animation finishes if appropriate.
- Avoid creating excessive compositing layers.
- Avoid promoting large numbers of elements to their own layers.
- Do not assume that GPU acceleration automatically guarantees better performance.
- Avoid unnecessary `translateZ(0)` and similar forced-layer workarounds.

### React rendering

- Keep animation state separate from unrelated application state.
- Avoid React state updates on every animation frame unless absolutely necessary.
- Prefer CSS transitions for straightforward UI interactions.
- Use `requestAnimationFrame` only when frame-by-frame JavaScript animation is genuinely required.
- Clean up event listeners, observers, animation frames, and timers.
- Avoid unnecessary effects and unstable callback dependencies.
- Prevent repeated animation initialization during rerenders.
- Preserve correct React keys for animated lists.
- Do not use direct DOM manipulation that conflicts with React ownership.

---

## 6. PHASE 4: INTERACTION ANIMATION STANDARDS

Review and improve every interactive component.

### Buttons

- Provide immediate hover, active, focus, and disabled feedback.
- Use subtle transform or color transitions.
- Avoid exaggerated scaling and distracting bounce effects.
- Ensure touch interactions do not depend on hover.
- Prevent buttons from shifting surrounding layout during interaction.

### Navigation and tabs

- Keep active indicators synchronized with the actual selected item.
- Animate position and opacity where appropriate.
- Avoid flickering during route changes or rapid tab switching.
- Ensure interrupted transitions settle into the correct final state.
- Preserve keyboard navigation and selected-state semantics.

### Dropdowns, modals, and drawers

- Use coherent entrance and exit animations.
- Coordinate opacity and transform transitions.
- Prevent content from flashing before its entrance animation begins.
- Ensure overlays and dialogs remain correctly layered.
- Preserve focus management, Escape-key behavior, and scroll locking.
- Prevent accidental interaction with content behind modal overlays.
- Do not unmount an element before its exit animation can finish.

### Accordions and expandable content

- Avoid abrupt height changes when smooth expansion is expected.
- Choose a reliable implementation compatible with the existing component architecture.
- Account for dynamic content height and responsive layouts.
- Avoid fragile fixed-height assumptions.
- Preserve accessibility attributes and keyboard behavior.

### Tooltips and popovers

- Keep entrance and exit animations subtle.
- Prevent flickering when the pointer moves between the trigger and the popover.
- Avoid long interaction delays.
- Support keyboard focus and touch behavior where relevant.

### Cards and interactive surfaces

- Apply restrained hover feedback.
- Avoid excessive elevation, scaling, or movement.
- Ensure transformed elements do not overlap unrelated content.
- Respect touch devices and reduced-motion preferences.

### Loading and feedback states

- Use smooth progress and loading indicators.
- Avoid abrupt state changes when asynchronous data arrives.
- Prevent loading transitions from creating layout shifts.
- Do not animate fake progress that misrepresents actual operation status.

### Page and route transitions

- Preserve application state and routing semantics.
- Avoid unnecessary full-page animations.
- Prevent white flashes, duplicate content, and scroll-position jumps.
- Handle rapid navigation and interrupted transitions safely.
- Support browser back and forward navigation.
- Do not introduce route-transition infrastructure unless the project actually needs it.

---

## 7. PHASE 5: SCROLL AND CONTINUOUS ANIMATIONS

Audit scroll-triggered and continuously running animations carefully.

Requirements:

- Prefer `IntersectionObserver` over repeatedly querying element positions during scroll.
- Clean up observers when components unmount.
- Avoid expensive scroll handlers.
- Use passive listeners where appropriate.
- Avoid updating React state for every scroll event.
- Avoid animating large numbers of elements simultaneously.
- Avoid excessive parallax and scroll-linked effects.
- Prevent animations from restarting unexpectedly during ordinary rerenders.
- Respect reduced-motion preferences.
- Pause or simplify nonessential animations when elements are offscreen where appropriate.

Use scroll-triggered reveals sparingly. Content must remain accessible if JavaScript fails or animations do not execute.

Do not hide important content indefinitely behind an animation-dependent initial state.

---

## 8. PHASE 6: RESPONSIVE AND MOBILE-FIRST OPTIMIZATION

Apply a mobile-first approach to all motion-related changes.

Test and optimize:

- Small mobile screens.
- Larger mobile screens.
- Tablets.
- Desktop and wide screens.
- Touch interactions.
- Rapid repeated taps.
- Reduced device performance.
- Different viewport heights and orientations.

Requirements:

- Avoid hover-only behavior.
- Avoid animation distances that feel excessive on small screens.
- Reduce nonessential decorative effects on constrained devices when justified.
- Avoid unnecessary JavaScript animation loops.
- Ensure responsive layout changes do not cause visual jumps.
- Preserve readable content and usable touch targets.
- Avoid device detection based on unreliable user-agent assumptions.
- Use responsive CSS and capability-based behavior where appropriate.

Do not disable all animations on mobile simply because the screen is smaller.

---

## 9. PHASE 7: ACCESSIBILITY AND REDUCED MOTION

Implement or improve support for:

```css
@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    scroll-behavior: auto !important;
  }

  .motion-nonessential {
    animation: none !important;
    transition: none !important;
  }
}
```

The snippet above is illustrative. Adapt it carefully to the project instead of blindly disabling every transition.

Requirements:

- Respect the user's `prefers-reduced-motion` preference.
- Disable or simplify nonessential movement.
- Preserve necessary interaction feedback and state changes.
- Avoid large zooming, parallax, and spatial movement for reduced-motion users.
- Preserve keyboard accessibility and focus visibility.
- Ensure animations never communicate essential information exclusively through motion.
- Avoid flashing or rapidly alternating visual effects.

Do not remove functional feedback merely to satisfy reduced-motion requirements.

---

## 10. PHASE 8: ANIMATION IMPLEMENTATION RULES

Follow these rules throughout the codebase:

1. Use CSS transitions for simple state changes.
2. Use CSS keyframes for self-contained effects and repeating animations.
3. Use the existing animation library for complex coordinated motion when it is already justified.
4. Introduce new dependencies only when a clear technical benefit outweighs the maintenance cost.
5. Avoid arbitrary duration and easing values scattered throughout components.
6. Reuse centralized motion tokens and utilities.
7. Keep animation-related code readable and type-safe.
8. Do not rewrite entire components when a targeted fix is sufficient.
9. Preserve existing design, typography, spacing, colors, and layout.
10. Do not add gradients, decorative effects, or visual redesigns unless explicitly required.
11. Do not use excessive spring, bounce, elastic, or overshoot effects.
12. Do not add animations solely to make the website appear more dynamic.
13. Avoid layout changes that create CLS or visible jumps.
14. Handle interrupted, reversed, and rapidly repeated animations correctly.
15. Never sacrifice application correctness for visual smoothness.

If a component requires complex motion, isolate the implementation behind a clear reusable abstraction rather than introducing unnecessary complexity into business logic.

---

## 11. PHASE 9: PERFORMANCE VALIDATION

Validate the implementation instead of claiming that an animation is smooth merely because the code looks reasonable.

Use available browser developer tools, performance profiling, automated tests, and existing project scripts when accessible.

### Evaluate

- Frame-time consistency.
- Long tasks on the main thread.
- Forced synchronous layouts.
- Excessive style recalculation.
- Paint and compositing costs.
- React rerender frequency.
- Layout shifts.
- Memory leaks.
- Event-listener cleanup.
- Console errors and warnings.
- Build and TypeScript errors.

### Frame-budget guidance

At 60 Hz, a frame has approximately 16.7 ms.

At 120 Hz, a frame has approximately 8.3 ms.

Use these as frame-budget references, not as a guarantee that every frame will meet the target.

Prioritize avoiding sustained frame drops and inconsistent frame pacing.

### Validation requirements

- Run the project's existing build command.
- Run TypeScript checks if available.
- Run relevant linting and tests.
- Test key interactions during rapid repeated input.
- Test animations while content is loading.
- Check browser console errors.
- Inspect mobile and desktop behavior.
- Use real performance traces when available.
- Compare before-and-after results where measurable.

Do not fabricate FPS measurements, Lighthouse scores, or benchmark improvements.

If browser profiling is unavailable, clearly distinguish source-code review from measured runtime validation.

---

## 12. PHASE 10: IMPLEMENTATION WORKFLOW

Follow this sequence:

### Step 1: Inspect

Read the relevant configuration, global CSS, shared components, layouts, and animation implementations.

### Step 2: Establish a baseline

Document existing issues and identify the highest-impact fixes.

### Step 3: Plan

Create a concise implementation plan ordered by severity, risk, and expected benefit.

### Step 4: Implement foundational improvements

Establish centralized motion tokens and reusable utilities where beneficial.

### Step 5: Fix shared components

Prioritize components used throughout the application, including buttons, navigation, dialogs, menus, and shared layout elements.

### Step 6: Fix page-specific animations

Apply targeted improvements to remaining pages and features.

### Step 7: Validate

Run the available checks and inspect critical interactions.

### Step 8: Refine

Resolve regressions, inconsistent motion, accessibility issues, and remaining high-impact performance problems.

### Step 9: Summarize

Report the actual changes, affected files, validation results, remaining issues, and any limitations.

Do not stop after creating a plan. Continue through implementation and validation whenever the available environment permits it.

---

## 13. SAFETY AND SCOPE CONSTRAINTS

- Do not modify unrelated business logic.
- Do not alter API contracts, database schemas, or authentication behavior.
- Do not remove existing functionality.
- Do not replace the design system unnecessarily.
- Do not perform broad refactors unrelated to animation quality.
- Do not modify generated files unless the project's established workflow requires it.
- Do not install packages without a demonstrated need.
- Do not overwrite user changes without inspecting the affected files.
- Follow the repository's existing naming, formatting, and architectural conventions.
- Keep the changes focused, reviewable, and reversible.

If an existing implementation is already correct and performant, preserve it.

If a requested animation cannot be implemented reliably within the current architecture, explain the limitation and implement the safest practical alternative.

---

## 14. DEFINITION OF DONE

The task is complete when:

- [ ] Existing animations have been audited.
- [ ] Critical and high-impact animation issues have been addressed.
- [ ] Motion timing and easing are consistent where appropriate.
- [ ] Common interactive components provide responsive feedback.
- [ ] No unnecessary JavaScript animation loops have been introduced.
- [ ] Expensive rendering patterns have been reduced where justified.
- [ ] Layout shifts and animation-related visual glitches have been addressed.
- [ ] Mobile and desktop behavior has been considered.
- [ ] Reduced-motion support is implemented or improved.
- [ ] Event listeners and animation resources are cleaned up correctly.
- [ ] Existing application functionality remains intact.
- [ ] Available build, type-check, lint, and test commands have been executed.
- [ ] Runtime measurements are reported only when actually collected.
- [ ] Remaining issues and unverified behavior are documented.

## 15. FINAL REPORT FORMAT

After implementation, provide:

1. **Summary:** The main animation and performance improvements.
2. **Files Changed:** Each modified file and its purpose.
3. **Motion System:** Tokens, utilities, and conventions introduced or improved.
4. **Performance Improvements:** Specific rendering or animation problems fixed.
5. **Accessibility:** Reduced-motion and interaction improvements.
6. **Validation:** Actual commands executed and their results.
7. **Remaining Issues:** Known limitations or problems requiring additional profiling.

Do not claim that every animation achieves 60 FPS or 120 FPS unless supported by actual runtime measurements.

## FINAL DIRECTIVE

Work directly within the existing repository. Inspect before editing, implement targeted improvements, preserve the established design, and validate the result.

**The priority is consistent frame pacing, immediate interaction feedback, natural motion, accessibility, and maintainable code, not simply adding more animations or making every transition longer.**
