#!/bin/sh
set -eu
git config core.hooksPath .githooks
echo "git hooks path set to .githooks"
