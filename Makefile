# Short names for the commands that CONTRIBUTING.md explains.
PYTHON ?= python3

.PHONY: help build test check browser hook

help:
	@echo "make build     write index.html and the workbook from data/, web/ and gaia/"
	@echo "make test      run every Python and Node test, in about a minute"
	@echo "make check     build, and fail when a committed artifact is out of date"
	@echo "make browser   run the browser tests, see tests/browser"
	@echo "make hook      rebuild the artifacts by themselves with every commit"

build:
	$(PYTHON) build_site.py
	$(PYTHON) build_workbook.py

test:
	$(PYTHON) tests/run_all.py

check:
	$(PYTHON) tools/check_artifacts.py

browser:
	cd tests/browser && npm test

# A hook that is already there belongs to somebody, so it is never replaced.
hook:
	@hook=$$(git rev-parse --git-path hooks/pre-commit); \
	if [ -e "$$hook" ] && ! grep -q "tools/pre-commit" "$$hook"; then \
	  echo "$$hook exists. Add this line to it: sh tools/pre-commit"; exit 1; \
	fi; \
	mkdir -p "$$(dirname "$$hook")"; \
	printf '#!/bin/sh\n[ ! -f tools/pre-commit ] || exec sh tools/pre-commit\n' > "$$hook"; \
	chmod +x "$$hook"; \
	echo "Installed $$hook"
