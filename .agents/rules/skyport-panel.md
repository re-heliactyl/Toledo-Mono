# Skyport Panel Frontend Integration

Rules for interacting with Skyport Panel v1 proxied endpoints and `skyportd` WebSocket streams from the React frontend.

## When this applies

- Building or modifying server pages (`Overview`, `FileManagerPage`, `Backups`, `Settings`, `UserManagerPage`, `Network`, `Servers`) or admin pages (`Nodes`, `Eggs`, `Servers`, `Tickets`, `Overview`).
- Handling `skyportd` WebSocket console output, stats, or SFTP connection details.

## Rules

- **WebSocket Stats Parsing**: ALWAYS parse WebSocket `stats` payloads via `src/lib/skyportStats.js` (`parseSkyportStats`). `skyportd` sends `message.args[0]` as a JSON object (`{ running, state, disk_bytes, stats: { CPUPerc, MemUsage, NetIO } }`), never assume a JSON string.
- **Console Stream**: Handle both `console output` and `daemon message` WebSocket events cleanly without legacy Pterodactyl/Wings string rewrites.
- **Direct Multipart File Uploads**: Upload files directly to `POST /api/server/:id/files/upload?directory=...` via `FormData` (`files`/`file`) through the Toledo proxy (100 MB limit). Never construct `new URL()` on relative proxy paths or show Wings CORS warnings.
- **Backups & Restore**: Identify backups using `backup.attributes.id ?? backup.attributes.uuid`, support optional backup names, and expose Skyport native restore (`POST /api/server/:id/backups/:backupId/restore`) with confirmation dialogs.
- **Cargo Docker Image & Startup Command**: Update Cargo-approved Docker images via `PATCH /api/server/:id/docker-image` (`{ docker_image }`), and allow server owners to customize or reset their startup command override via `PATCH /api/server/:id/startup-command` (`{ startup_command }`, `null` to reset to the Cargo template default).
- **SFTP Format & Passwords**: Display Skyport SFTP usernames as `<panel_email>.<server_id>` and guide users to Skyport's 12+ character mixed-complexity password requirements.
- **Dynamic Node Capacity**: Handle Skyport nodes with `memory === 0` or `disk === 0` gracefully ("Dynamic" / "Managed by Skyport") without dividing by zero or displaying `NaN%`.
- **Panel Terminology & Deep Links**: Use Skyport terminology ("Skyport", "Cargo", "skyportd") in all user-facing UI copy, read `publicSettings?.skyport || publicSettings?.panelUrl || publicSettings?.pterodactyl` for backward compatibility, and open panel server links at `${panelDomain}/server/${id}/console`.
