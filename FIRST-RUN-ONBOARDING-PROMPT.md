# First-run onboarding prompt — OpenCode

Read the project instructions and `.agent/README.md`, then build the initial persistent project memory for this repository. Do not modify application behavior during this onboarding task.

1. Inspect root manifests and workspace configuration, especially `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `.gitignore`, and existing agent instructions.
2. Inspect `api/`, `web/`, `docs/`, `infra/`, `.github/`, and existing `.agent/` files in dependency-aware stages.
3. Verify the actual languages, frameworks, runtime versions, entry points, scripts, workspace dependencies, architecture, API/data flows, persistence, business rules, integrations, tests, configuration, and deployment procedures where present. Do not guess from folder names.
4. Reconcile existing docs and memory with source code. Preserve accurate existing notes. Never replace `.agent/` blindly.
5. Create or update only relevant memory files listed in `.agent/README.md`. Include useful repository-relative source paths, known constraints, and confirmed commands. Never store secrets.
6. Track inspected and uninspected areas explicitly. Do not claim full project coverage until meaningful areas have actually been reviewed.
7. Do not recursively inspect `node_modules/`, caches, generated files, or build output unless necessary.
8. Validate referenced paths and important claims against the implementation.
9. Update `.agent/README.md` with onboarding progress and remaining gaps.
10. At the end, report the memory files created/updated, areas inspected, validation actually performed, and remaining limitations.

Keep memory concise, evidence-based, and useful for future tasks. Do not create empty documents merely to match a template.
