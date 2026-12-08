<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Application architecture
- Keep routable pages in `src/routes`, reusable interface modules in `src/components/thrive`, domain types in `src/types`, and replaceable mock API operations in `src/services`; this preserves TanStack routing and a clean future REST boundary.
- Use one root-mounted in-memory prototype provider across employee, admin, and display views; demo mutations must not pretend to persist or implement backend authentication.
- Keep brand font, colors, and visual treatments in `src/styles.css` and the shared brand component; future brand asset swaps should not require page rewrites.

- Keep theme preference in a root-mounted theme provider; only the theme may use local storage because learning mutations remain session-only.
- Use unique post-ID routes for employee conversations and main-page filters for favorites; this keeps comment scope and deep links aligned without duplicate employee pages.
- Centralize date/time conversion and publication input validation in the publishing service; never advance schedules or send notifications from browser timers because the external backend owns publication events.
- Keep Outlook rendering pure and document its REST/outbox contract; no Graph credentials or simulated delivery enter the frontend.
- Measure available TV wall space before grouping or splitting whole-word slides; keep presentation-only parts consecutive and schedule rotation by reading duration so original comments remain intact.
- Validate public display API payloads and preserve the last successful live snapshot on errors; never substitute prototype statistics for failed live requests.
- Existing-entry saves preserve publication status; only creation and explicit Activities publication actions may publish, preventing accidental republishing while editing.
