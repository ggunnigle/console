#!/usr/bin/env python3
"""Diffs two buf image JSON dumps and reports the messages, fields, and RPCs
added or removed between them. Used by hack/bump-protos.sh to report what a
pin bump changes on the wire.

Usage: diff-protos.py <old.json> <new.json>
"""
import json
import sys


def _walk_messages(msg, prefix):
    """Yields (full_name, msg) for msg and everything nested inside it."""
    full_name = f"{prefix}.{msg['name']}" if prefix else msg["name"]
    yield full_name, msg
    for nested in msg.get("nestedType", []):
        yield from _walk_messages(nested, full_name)


def symbols(image):
    """Returns (messages, fields, services, rpcs) as sets of full names."""
    messages, fields, services, rpcs = set(), set(), set(), set()
    for f in image.get("file", []):
        package = f.get("package", "")
        for msg in f.get("messageType", []):
            for full_name, m in _walk_messages(msg, package):
                messages.add(full_name)
                for field in m.get("field", []):
                    fields.add(f"{full_name}.{field['name']}")
        for svc in f.get("service", []):
            svc_name = f"{package}.{svc['name']}" if package else svc["name"]
            services.add(svc_name)
            for method in svc.get("method", []):
                rpcs.add(f"{svc_name}.{method['name']}")
    return messages, fields, services, rpcs


def report(label, old, new):
    added = sorted(new - old)
    removed = sorted(old - new)
    for name in added:
        print(f"+ {label} {name}")
    for name in removed:
        print(f"- {label} {name}")
    return bool(added or removed)


def main():
    if len(sys.argv) != 3:
        print("usage: diff-protos.py <old.json> <new.json>", file=sys.stderr)
        return 2
    with open(sys.argv[1]) as f:
        old_image = json.load(f)
    with open(sys.argv[2]) as f:
        new_image = json.load(f)

    old_messages, old_fields, old_services, old_rpcs = symbols(old_image)
    new_messages, new_fields, new_services, new_rpcs = symbols(new_image)

    changed = False
    changed |= report("message", old_messages, new_messages)
    changed |= report("field", old_fields, new_fields)
    changed |= report("service", old_services, new_services)
    changed |= report("rpc", old_rpcs, new_rpcs)

    if not changed:
        print("no message, field, or RPC changes")
    return 0


if __name__ == "__main__":
    sys.exit(main())
