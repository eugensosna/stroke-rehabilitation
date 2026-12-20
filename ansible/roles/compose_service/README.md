# compose_service

Deploys a compose project to the target host and runs it with **podman-compose**
under a **systemd** unit:

```
/opt/compose-services/<project>/
├── compose.yml          # rendered from compose_template (0640)
├── .env                 # copied from compose_env_src   (0600, never diffed)
└── <compose_directories> e.g. postgresql/ for bind mounts
/etc/systemd/system/compose-<project>.service
    ExecStart  = podman-compose -p <project> -f compose.yml up -d --remove-orphans
    ExecReload = (same: applies changes without stopping everything)
    ExecStop   = podman-compose -p <project> -f compose.yml down
```

The unit is `Type=oneshot` + `RemainAfterExit=yes`, enabled at boot. The
containers' own `restart:` policy keeps them running.

## Rootless podman

The project runs as `compose_run_as`, which defaults to the SSH user (`ansible_user`).
Root is refused unless `compose_allow_root: true`.

- **systemd:** a system unit with `User=`, `XDG_RUNTIME_DIR` and the user's D-Bus
  address, ordered after `user@<uid>.service`. Lingering is enabled, so the
  containers survive logout and start at boot.
- **Pre-checks:**
  - the user needs `/etc/subuid` and `/etc/subgid` entries;
  - the play fails, without removing anything, if containers from an earlier
    **rootful** deployment of the project still exist.
- **Image store:** the image must be in this user's podman store. With the
  `container_image` role, set `image_remote_become: false`, so the image is loaded
  as the SSH user.
- **Privileges:** sudo is still needed for `/opt`, `/etc/systemd/system`,
  `loginctl` and package install. Podman itself never runs as root.

## Variables

| Variable | Default | Description |
|---|---|---|
| `compose_project_name` | `""` | **Required.** Directory name, `--project-name`, unit suffix. |
| `compose_template` | `compose.yml.j2` | Jinja2 template for `compose.yml`: a relative name is looked up in the role's `templates/`, an absolute path is used as-is. |
| `compose_env_src` | `""` | Local `.env` to copy (`""` means `.env` is not managed). |
| `compose_env_required` | `true` | Fail if `compose_env_src` is set but missing. |
| `compose_base_dir` | `/opt/compose-services` | Parent directory. |
| `compose_project_dir` | `<base>/<project>` | Project directory. |
| `compose_file_name` | `compose.yml` | Compose file name. |
| `compose_run_as` | `{{ ansible_user }}` | Owner of the files and rootless podman user. |
| `compose_allow_root` | `false` | Allow `compose_run_as: root` (rootful podman). |
| `compose_directories` | `[]` | Relative directories to create (bind-mount sources). |
| `compose_directories_mode` | `0750` | Mode for the above. |
| `compose_external_networks` | `[]` | Networks to create if they don't exist (`external: true`). |
| `compose_install_podman_compose` | `true` | Install the package if `podman-compose` is not found. |
| `compose_podman_compose_package` | `podman-compose` | Package name. |
| `compose_systemd_unit` | `compose-<project>` | Unit name without `.service`. |
| `compose_service_enabled` | `true` | Enable at boot. |
| `compose_service_state` | `started` | `started` or `stopped`. |
| `compose_restart_on_change` | `true` | Restart when `compose.yml`, `.env` or the unit changed. |
| `compose_up_extra_args` | `[--remove-orphans]` | Extra `up` arguments. |
| `compose_down_timeout` | `30` | `down --timeout`. |
| `compose_start_timeout` | `600` | `TimeoutStartSec`. |
| `compose_journal_lines` | `60` | Journal lines shown when the unit fails. |

## Behaviour

- **Idempotent.** The unit restarts only when something it uses changed. Put the
  exact image tag into the template (e.g. `container_image_ref` from the
  `container_image` role), so every new image changes `compose.yml` and triggers
  a restart.
- **Failure output.** If the unit fails to start, the play fails and shows the
  last journal lines.
- **Check mode.** `--check --diff` shows the template and unit diffs. `.env` is
  never diffed.
- **Privileges.** Needs `become` (sudo) for `/opt`, `/etc/systemd/system` and the
  package install.

## Example

```yaml
- hosts: backend
  gather_facts: false
  roles:
    - role: compose_service
      vars:
        compose_project_name: stroke-rehabilitation
        compose_template: compose.yml.j2   # relative: role templates/, or an absolute path
        compose_env_src: "{{ playbook_dir }}/../../.env.prod"
        compose_directories: [postgresql]
        compose_external_networks: [proxy, postgres, pgadmin]
```

On the host:

```bash
systemctl status compose-stroke-rehabilitation
systemctl reload compose-stroke-rehabilitation    # podman-compose up -d
journalctl -u compose-stroke-rehabilitation -f
```
