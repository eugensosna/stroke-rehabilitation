# container_image

Builds a container image **locally with podman**, tags it, exports it as a
maximum-compressed `.tar.gz`, copies it to the target host(s) and loads it into
**podman** (default) or **docker** there. No registry required.

```
control node (podman)                         target host(s)
──────────────────────                        ──────────────────────────
resolve tag ─► podman build ─► podman save    ─► copy/rsync ─► podman|docker load
               (backend/)      | gzip -9 -n                     + extra tags
```

## Requirements

- Control node: `podman`, `git`, `gzip` (or `pigz`, used automatically when present).
- Target: `podman` or `docker` in `PATH` for the connecting (or `become`) user.
- `ansible.posix` collection only when `image_transfer_method: synchronize`.
- Ansible core >= 2.15.

## Version tag resolution

| `image_version` | Working tree | Resulting tag |
|---|---|---|
| `1.4.0` (any non-empty value) | ignored | `1.4.0`: Git and the draft suffix are **skipped** |
| `""` (default) | clean | `<short_sha>` e.g. `1e9b4cc` |
| `""` (default) | staged / unstaged / **untracked** changes | `<short_sha>-draft` |

The working tree is checked with `git status --porcelain --untracked-files=all`.
Any output, including a single untracked file, counts as dirty.

The image is tagged `<image_registry>/<image_name>:<tag>` plus every entry of
`image_extra_tags` (default `latest`), locally and on the target.

## Variables

| Variable | Default | Description |
|---|---|---|
| `image_version` | `""` | Explicit tag. Empty means it is derived from Git. |
| `image_draft_suffix` | `-draft` | Suffix added to the SHA when the tree is dirty. |
| `image_git_sha_length` | `""` | Short SHA length (`""` uses git's default). |
| `image_registry` | `localhost` | Name prefix (podman's default namespace for local images). |
| `image_name` | `backend` | Repository name. |
| `image_extra_tags` | `[latest]` | Additional tags. Use `[]` for none. |
| `image_build_context` | `""` | **Required.** Build context directory. |
| `image_containerfile` | `Dockerfile` | Containerfile path, relative to the context. |
| `image_git_dir` | `{{ image_build_context }}` | Where `git` is run. |
| `image_build_args` | `{}` | `--build-arg` values (dict). |
| `image_build_extra_args` | `[]` | Extra raw `podman build` arguments. |
| `image_build_platform` | `""` | `--platform`, e.g. `linux/amd64` when building on ARM. |
| `image_build_no_log` | `false` | Hide build args and output (secret build args). |
| `image_build_force` | `false` | Rebuild even if a clean Git-SHA tag already exists. |
| `image_archive_format` | `docker-archive` | `docker-archive` (podman + docker) or `oci-archive` (podman only). |
| `image_compressor` | `auto` | `auto`, `pigz` or `gzip`. |
| `image_compression_level` | `9` | 1–9. |
| `image_local_work_dir` | `/tmp/ansible-container-image` | Local archive directory (mode 0700). |
| `image_transfer_method` | `copy` | `copy` or `synchronize` (rsync; better for large or repeated transfers). |
| `image_remote_dir` | `/var/tmp/ansible-container-image` | Remote archive directory (mode 0700). |
| `target_container_runtime` | `podman` | `podman` or `docker`. Anything else fails validation. |
| `image_remote_become` | `false` | Run remote steps with `become` (e.g. for rootful docker). |
| `image_remote_become_user` | `root` | `become_user` when the above is enabled. |
| `image_remote_allow_root` | `false` | Allow loading into root's podman store (rootful). |
| `image_skip_if_present` | `true` | Skip export, transfer and load if the target already has the same image ID. |
| `image_cleanup_local` | `true` | Delete the local `.tar.gz` at the end (success or failure). |
| `image_cleanup_remote` | `true` | Delete the remote `.tar.gz` at the end (success or failure). |

## Behaviour notes

- **Idempotency**
  - A clean Git-SHA tag that already exists locally is not rebuilt.
  - Draft and explicit tags are always rebuilt (cheap thanks to the layer cache). They report `changed` only if the image ID actually changed.
  - Export, transfer and load are skipped for each host whose runtime already holds the same image ID.
  - Extra tags are re-applied only when they point elsewhere.
- **Docker compatibility**
  - The default `docker-archive` format loads on both runtimes.
  - `docker` combined with `oci-archive` is rejected during validation.
  - `docker load` and `podman load` both read gzip directly, so nothing is decompressed on the target.
- **Rootless podman** keeps a separate image store per user. Load the image as the user that runs the container: set `ansible_user`, or use `image_remote_become` with `image_remote_become_user`.
- **Failure safety**
  - `podman save` streams straight into the compressor, so no uncompressed tar touches the disk.
  - The archive is first written as a hidden `.partial` file and renamed only on success.
  - An `always` section removes partial files and, depending on the cleanup flags, the archives.
  - Archives are created with mode `0600` inside `0700` directories.
- **`--check`**
  - Git and inspect queries still run (read-only), so the resolved tag and the per-host "needs import" decision are real.
  - Build, export, transfer and load are skipped and reported.
- Build and export run once on `localhost` (`run_once` + `delegate_to`). Transfer and load run on every targeted host.

## Example playbook

```yaml
- name: Deliver backend container image
  hosts: backend
  gather_facts: false
  roles:
    - role: container_image
      vars:
        image_name: stroke-rehabilitation/backend
        image_build_context: "{{ playbook_dir | dirname | dirname }}/backend"
        # image_version: "1.4.0"            # pin instead of Git-derived tag
        # target_container_runtime: docker
```

```bash
cd ansible
cp inventory.example.ini inventory.ini        # adjust hosts

# Git-derived tag: 1e9b4cc, or 1e9b4cc-draft if anything is uncommitted/untracked
ansible-playbook playbooks/backend-image.yml

# explicit tag, used verbatim
ansible-playbook playbooks/backend-image.yml -e image_version=1.4.0

# docker target, rootful, keep the local archive
ansible-playbook playbooks/backend-image.yml \
  -e target_container_runtime=docker -e image_remote_become=true -e image_cleanup_local=false

# dry run
ansible-playbook playbooks/backend-image.yml --check
```
