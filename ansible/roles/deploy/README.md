# deploy

Builds the stroke-rehabilitation image locally and ships it to the targets
without a registry. There it runs the compose project with **podman-compose** or
**docker compose** under a systemd unit. Podman quadlets are used only for the
shared (`external: true`) networks.

| Step | File | Where | Tag |
|---|---|---|---|
| 1. Build + archive | `tasks/build.yml` | control node (`delegate_to: localhost`, `run_once`) | `build` |
| 2. Transfer + extract/import | `tasks/transfer.yml` | every target | `transfer` |
| 3. Compose + services | `tasks/services.yml` | every target | `services` |

```
control node                                   target (as deploy_run_as)
─────────────────────────────────────────      ──────────────────────────────────────────
git tag ─► gradlew buildFullStack ─► podman     copy/rsync ─► podman|docker load ─► :latest
build ─► podman save | gzip -9 -n                compose.yml (template, changes rarely)  
  ~/.cache/ansible-deploy/<img>-<tag>-<id>.tar.gz .env = local .env + BACKEND_IMAGE/BACKEND_VERSION
                                                 networks: <name>.network quadlets (podman)
                                                 compose-<project>.service ─► compose up -d
```

## Requirements

- Collections (`ansible-galaxy collection install -r requirements-ansible.yml`):
  - `containers.podman`: images, load, tags and network quadlets on podman hosts,
    plus image checks and tags on the control node;
  - `community.docker`: images, load, tags and networks on docker hosts;
  - `ansible.posix`: `synchronize` (rsync) transfer.
- Docker targets: Python `requests` (e.g. `python3-requests`) for the
  `community.docker` modules.
- Control node: podman, git, gzip or pigz, rsync.

## Image and version in `.env`

`templates/compose.yml.j2` references the backend as
`${BACKEND_IMAGE}:${BACKEND_VERSION}`, so a new release only changes `.env` on the
server:

```
# Set by ansible (deploy role) on every deploy
BACKEND_IMAGE=localhost/stroke-rehabilitation/backend
BACKEND_VERSION=1e9b4cc            # git sha, <sha>-draft, or -e deploy_image_version=1.4.0
```

Each deploy copies the local `deploy_env_src` and drops any `BACKEND_IMAGE` or
`BACKEND_VERSION` lines it contains. It then appends the two lines above. The key
names are set by `deploy_env_image_key` and `deploy_env_version_key`.

If `.env`, `compose.yml` or the unit changed, the unit restarts (compose
`down` + `up -d`).

`--tags services` alone keeps the `BACKEND_VERSION` already on the server, so a
config-only run never changes the image by accident.

## Networks

Every service joins the private project network `deploy_internal_network`
(`stroke`), plus its own shared networks, declared `external: true`:

```yaml
deploy_external_db_networks: [postgres, backup]   # PostgreSQL
deploy_external_backend_networks: [proxy]         # app
```

The lists act as sets: duplicates are dropped, and a network may appear in both.
Their union, `deploy_external_networks`, is what the role ensures on the target
before compose starts (podman quadlet or `docker network create`).

## Steps

**1. Build (control node)**
- The tag is `deploy_image_version`, or `<short_sha>` from Git, with `-draft`
  added for a dirty tree.
- A clean Git-SHA image that already exists is not rebuilt.
- The archive name includes the image ID, so an unchanged image is not compressed
  again. Old archives are pruned.

**2. Transfer (targets)**
- Skipped when the target already has the same image ID.
- `podman load` / `docker load` read the gzip directly.
- The remote archive is deleted afterwards.

**3. Services (targets)**
- Files go to `deploy_project_dir` (`/opt/compose-services/<project>`):
  - `compose.yml`, rendered from `deploy_compose_template` (default
    `templates/compose.yml.j2`), mode 0640;
  - `.env`, mode 0600 and never shown in diffs.
- Missing bind-mount directories from `deploy_env_directories` / `deploy_directories` are
  created (existing ones are never chowned). There are none by default: postgres data lives in the named volume
  `<project>_pgdata` (e.g. `stroke-rehabilitation-dev_pgdata`).
- External networks:
  - **podman:** a `<name>.network` quadlet is created if none exists (existing
    ones are never overwritten). `<name>-network.service` is started, and the
    compose unit has `Wants=` and `After=` on it.
  - **docker:** `docker network create` runs when the network is missing.
- The unit `compose-<project>.service` (`Type=oneshot`, enabled at boot) has
  the same name as in the former `compose_service` role, so an existing
  deployment is taken over in place.
- With rootless podman (`deploy_run_as` other than root) the unit gets `User=`
  and lingering is enabled.

See `defaults/main.yml` for every variable.

```bash
ansible-playbook playbooks/deploy.yml                    # all three steps
ansible-playbook playbooks/deploy.yml -e deploy_container_runtime=docker
ansible-playbook playbooks/deploy.yml --tags build       # local build + archive only
ansible-playbook playbooks/deploy.yml --tags services    # config only, keeps deployed version
ansible-playbook playbooks/deploy.yml --check --diff

# on the host
systemctl status compose-stroke-rehabilitation-dev
systemctl reload compose-stroke-rehabilitation-dev           # compose up -d
journalctl -u compose-stroke-rehabilitation-dev -f
```
