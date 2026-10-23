# Setup — OpenCode + MiniMax M3.1 Flash

This kit is tailored for the `personal-expense` repository. It does not change the selected model; OpenCode should continue using the model already configured in your environment.

## Files in this kit

- `AGENTS.md`: project-level agent rules automatically recognized by OpenCode.
- `opencode.json`: tells OpenCode to load `.agent/README.md` as an instruction file.
- `.agent/README.md`: memory index, first-run status, and maintenance workflow.
- `FIRST-RUN-ONBOARDING-PROMPT.md`: prompt to analyze the real repository and populate memory.
- `START-NEW-CHAT-PROMPT.md`: short fallback prompt if instructions are not loaded.

## Install

Copy the contents of this kit to the repository root, preserving paths. Merge with any existing `AGENTS.md` or `opencode.json`; do not overwrite existing project instructions/configuration blindly.

The expected root includes:

```text
personal-expense/
├── .agent/
│   └── README.md
├── AGENTS.md
├── opencode.json
├── api/
├── docs/
├── infra/
├── web/
├── package.json
└── pnpm-workspace.yaml
```

The original repository already has an `.agent/` directory. If `.agent/README.md` already exists, back it up and merge the workflow/index rather than discarding valuable notes.

## First run

1. Open the `personal-expense` root as the OpenCode workspace.
2. Run the contents of `FIRST-RUN-ONBOARDING-PROMPT.md` as the first task.
3. Review the files the agent creates under `.agent/`; the kit itself does not claim the code has already been inspected.
4. Keep the selected MiniMax model as configured. No model-specific setting is added by this kit.

## Future chats

OpenCode automatically loads root `AGENTS.md` and, through `opencode.json`, `.agent/README.md` as instructions. The agent should then read only the detailed memory files relevant to each task and verify important facts against the source code. This avoids a full repository scan every session.

If the agent does not appear to follow the instructions, confirm OpenCode was started in the repository root and that its project config is active. Use `START-NEW-CHAT-PROMPT.md` as a fallback. Do not put the whole memory archive into every prompt.

## If `opencode.json` already exists

Do not replace it with this kit's short config. Merge the following entry into its existing JSON config while preserving other settings:

```json
"instructions": [".agent/README.md"]
```

If an `instructions` array already exists, append `.agent/README.md` to the existing array rather than creating a second key.
