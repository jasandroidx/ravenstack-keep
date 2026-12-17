---
name: raven-pages-health
description: >
  Knows every Raven Pages door, its loopback port, Tailscale Serve port,
  start command, and how to run a read-only health check. Use when an
  agent needs to see which rooms are up or how to restart one safely.
---

# Raven Pages Health

## Rules
- Tailnet only. Never Funnel. Never bind 0.0.0.0.
- Read-only until Jason says yes for a restart.
- Free only.

## Doors (loopback → Serve)

| Room | Loopback | Serve | Start |
|------|----------|-------|-------|
| Citadel | 7864 | 8443 | citadel/start.sh |
| Keep Gate | 8799 | 8444 | keep-gate/start.sh |
| Raven Radio | 8795 | 8445 | raven-console/start.sh |
| Recon | 8798 | 8446 | recon/start.sh |
| Health Panel | 7863 | 8463 | freellmapi-panel/run.sh |
| RavenSploit | 8797 | 8487 | (proving-ground) |
| RavenSearch | 3020 | 8490 | ravensearch/start.sh |
| Oracle | 8899 | — | oracle/start.sh |
| Keep Voice | 5555 | — | keep-voice (no UI) |
| Raven Brain | 8811 | — | raven-brain |
| SearXNG | 8888 | 8888 | searxng/rebuild.sh |

## Health check
On ravenserve:

```bash
./scripts/raven-pages-health.sh
```

## Restart one room (needs Jason yes)
```bash
# example — Raven Radio
kill "$(cat /root/keep-pc/out/raven-console/server.pid)"
cd /root/keep-pc/apps/raven-console && ./start.sh
```

Prefer `start-all.sh` only when Jason asks for a full restart.
