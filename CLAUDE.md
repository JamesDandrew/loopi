# Loopi — guidance for Claude Code

This is the complete editable Loopi source, including the question library and learning notes. Read README.md and HUONG-DAN-CLAUDE-CODE.md first.

- Keep the existing logo and original learning content. UI-only requests must not remove features or rewrite data.
- Keep both KnowledgeHub modes mounted from StudyApp: notes and chapter practice. Verify both subjects through the actual navigation after editing.
- public/data/catalog.json contains 1,219 questions; public/data/knowledge.json adds 120 questions, 20 chapters and 147 sections. The merged library has 1,339 questions. Exam-only counts exclude concept sets.
- Preserve question IDs, answer keys, explanations, sources and status. Ambiguous questions remain unscored.
- Preserve storage keys, authentication, account isolation, sync conflict handling and the D1 DB binding. Never commit user progress, local SQLite files, cookies, credentials or environment secrets.
- Brand accent: #9CDE71. Incorrect answers and warnings: #FE5C64. Original and monochrome logos are in public/brand/.
- Run pnpm typecheck, pnpm test and pnpm build. Verify home, both learning modes for both subjects, exams, review, progress and account/data pages in the browser.
- The included scripts/preview.mjs runs the built app and a separate local SQLite database. It does not access production learner data.
- .openai/hosting.json identifies the existing Site. Do not create a replacement project or change its audience when updating this website.

The downloadable source archive excludes build output, node_modules, .git, local runtime data and itself. It includes no production credentials or learner records.
