#!/bin/bash

cd "$(dirname "$0")" && python -B -m unittest test_scan
