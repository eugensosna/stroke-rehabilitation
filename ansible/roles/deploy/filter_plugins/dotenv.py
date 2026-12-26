"""dotenv_parse: read a .env file the way docker compose does.

Supports comments, ``export`` prefixes, single quotes (literal), double quotes
(escapes + interpolation), unquoted values with `` #`` inline comments, and
``$VAR``, ``${VAR}``, ``${VAR:-default}``, ``${VAR-default}``,
``${VAR:?error}``, ``${VAR?error}``, ``$$`` interpolation against the keys
defined earlier in the file.
"""

import re

from ansible.errors import AnsibleFilterError

_KEY = re.compile(r"^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_.-]*)\s*=\s*(.*)$")
_VAR = re.compile(
    r"\$\$"
    r"|\$\{(?P<braced>[A-Za-z_][A-Za-z0-9_]*)(?:(?P<op>:?[-?+])(?P<arg>[^}]*))?\}"
    r"|\$(?P<plain>[A-Za-z_][A-Za-z0-9_]*)"
)
_ESCAPES = {"n": "\n", "r": "\r", "t": "\t", '"': '"', "\\": "\\", "$": "$$"}


def _interpolate(value, env, lineno):
    def repl(match):
        if match.group(0) == "$$":
            return "$"
        name = match.group("braced") or match.group("plain")
        op = match.group("op")
        arg = _interpolate(match.group("arg") or "", env, lineno)
        current = env.get(name)
        if op in (":-", ":?", ":+"):
            is_set = bool(current)
        else:
            is_set = current is not None
        if op in (":-", "-"):
            return current if is_set else arg
        if op in (":?", "?"):
            if not is_set:
                raise AnsibleFilterError(
                    "dotenv line %d: %s" % (lineno, arg or "%s is not set" % name)
                )
            return current
        if op in (":+", "+"):
            return arg if is_set else ""
        return current or ""

    return _VAR.sub(repl, value)


def dotenv_parse(content):
    if not isinstance(content, str):
        raise AnsibleFilterError("dotenv_parse expects the file content as a string")
    env = {}
    lines = content.splitlines()
    i = 0
    while i < len(lines):
        lineno = i + 1
        line = lines[i]
        i += 1
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        match = _KEY.match(line)
        if not match:
            raise AnsibleFilterError("dotenv line %d: expected KEY=VALUE" % lineno)
        key, raw = match.group(1), match.group(2)

        if raw[:1] in ("'", '"'):
            quote = raw[0]
            body = raw[1:]
            # multi-line quoted values
            while not _closed(body, quote) and i < len(lines):
                body += "\n" + lines[i]
                i += 1
            end = _closing_index(body, quote)
            if end < 0:
                raise AnsibleFilterError("dotenv line %d: unterminated %s quote" % (lineno, quote))
            body = body[:end]
            if quote == "'":
                value = body
            else:
                body = re.sub(r"\\(.)", lambda m: _ESCAPES.get(m.group(1), "\\" + m.group(1)), body)
                value = _interpolate(body, env, lineno)
        else:
            value = re.split(r"\s+#", raw, maxsplit=1)[0].strip()
            value = _interpolate(value, env, lineno)
        env[key] = value
    return env


def _closing_index(body, quote):
    escaped = False
    for idx, char in enumerate(body):
        if quote == '"' and char == "\\" and not escaped:
            escaped = True
            continue
        if char == quote and not escaped:
            return idx
        escaped = False
    return -1


def _closed(body, quote):
    return _closing_index(body, quote) >= 0


def dotenv_paths(keys, env):
    """{KEY: fallback, ...} -> [env[KEY] or fallback, ...] (empty values dropped)."""
    if not isinstance(keys, dict):
        raise AnsibleFilterError("dotenv_paths expects a mapping KEY: fallback")
    paths = []
    for key, fallback in keys.items():
        value = env.get(key) or fallback
        if value:
            paths.append(value)
    return paths


class FilterModule(object):
    def filters(self):
        return {"dotenv_parse": dotenv_parse, "dotenv_paths": dotenv_paths}
