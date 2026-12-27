#!/usr/bin/env python3
"""YAML on stdin -> JSON on stdout. The only non-stdlib piece of the onboarding collector (needs PyYAML).

Node has no YAML parser in its standard library and the onboarding pages need request schemas, parameters and
responses out of the producers' OpenAPI documents, not just operation names. Dates stay strings.
"""
import json
import sys

try:
    import yaml
except ImportError:
    sys.stderr.write("yaml_to_json.py needs PyYAML: python3 -m pip install pyyaml\n")
    sys.exit(3)


class Loader(yaml.SafeLoader):
    """SafeLoader that keeps timestamps as the strings the spec author wrote."""


Loader.yaml_implicit_resolvers = {
    k: [(tag, rx) for tag, rx in v if tag != 'tag:yaml.org,2002:timestamp']
    for k, v in yaml.SafeLoader.yaml_implicit_resolvers.items()
}

json.dump(yaml.load(sys.stdin.read(), Loader=Loader), sys.stdout)
