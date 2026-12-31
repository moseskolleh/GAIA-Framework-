"""Checks GAIA report files against schemas/gaia-report.schema.json.

    python3 schemas/validate.py report.json [more.json ...]
    python3 schemas/validate.py -        one JSON document per line on standard input

One line per problem, exit code 1 when a file breaks the schema. Needs the
package "jsonschema" (requirements-dev.txt).
"""
import json
import sys
from pathlib import Path

try:
    import jsonschema
except ImportError:
    sys.exit("The package jsonschema is missing. Install it with: pip install -r requirements-dev.txt")

SCHEMA = Path(__file__).resolve().parent / "gaia-report.schema.json"


def load(text):
    """JSON as the standard has it: NaN and Infinity are not numbers."""
    def refuse(word):
        raise ValueError(word + " is not JSON")
    return json.loads(text, parse_constant=refuse)


def documents(args):
    """Yields (name, text) for every document to check."""
    if args == ["-"]:
        for number, line in enumerate(sys.stdin.buffer.read().decode("utf-8").split("\n"), 1):
            if line.strip():
                yield "line %d" % number, line
        return
    for name in args:
        yield name, Path(name).read_text(encoding="utf-8")


def problems(validator, text):
    try:
        document = load(text)
    except ValueError as error:
        return ["not valid JSON: %s" % error]
    out = []
    for error in validator.iter_errors(document):
        # "oneOf" alone says little, so the closest of its reasons is named.
        cause = jsonschema.exceptions.best_match([error])
        place = "/".join(str(part) for part in cause.absolute_path) or "document"
        out.append("%s: %s" % (place, cause.message[:300]))
    return out


def main(args):
    if not args:
        sys.exit(__doc__)
    schema = json.loads(SCHEMA.read_text(encoding="utf-8"))
    jsonschema.Draft202012Validator.check_schema(schema)
    validator = jsonschema.Draft202012Validator(schema, format_checker=jsonschema.Draft202012Validator.FORMAT_CHECKER)
    checked = failed = 0
    for name, text in documents(args):
        checked += 1
        found = problems(validator, text)
        failed += bool(found)
        for line in found:
            print("%s: %s" % (name, line))
    print("%d checked, %d not valid" % (checked, failed))
    return 1 if failed or not checked else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
